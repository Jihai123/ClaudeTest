#!/usr/bin/env python3
"""
Yiju City Calibrated Dual-End Traffic & Conversion Funnel Analyzer (Run on aeos-prod via SSH)
Strictly implements COO-20261230-04 metric iron rules:
1. Separates web browser UV (Nginx proxy + first-party visitor_hash), WeChat H5,
   Mini Program unique IPs / visitor_hash, and WeChat/MP API requests — NEVER sums across channels.
2. Computes formal DoD comparison ONLY between complete natural days (D-1 vs D-2);
   current incomplete live window (D-0) is isolated and excluded from DoD.
3. Filters bots, AI indexers, vulnerability scanners, and health/release probes;
   flags Cloudflare edge IP ratio distortion in Nginx logs.
4. Reads first-party deduplicated SQLite funnel table `city_funnel_events` (read-only)
   for true visitor-ID UV & same-visitor detail -> compare/favorite/simulator conversion.
"""
import datetime
import glob
import gzip
import json
import os
import re
import sqlite3
import sys
from collections import Counter

BOT_MARKERS = [
    "bot", "spider", "crawler", "curl", "python", "wget", "http", "go-http", "axios",
    "headless", "antigravity", "scrapy", "ahrefs", "semrush", "bytespider", "petalbot", "yandex",
    "gptbot", "claudebot", "facebookexternalhit", "slurp", "duckduck",
    "webindexer", "keenable", "visionheight", "geedoshop", "yijureleasecheck",
    "yiju-daily-health", "yijudiag", "uptime", "monitor", "probe", "java/",
    "libwww", "zgrab", "censys", "masscan", "nmap", "postman"
]
NAMED_BOTS = [
    "Baiduspider", "Googlebot", "Bingbot", "Sogou", "360Spider",
    "Bytespider", "GPTBot", "ClaudeBot", "HeadlessChrome"
]
STATIC_EXT_RE = re.compile(r"\.(css|js|png|jpg|jpeg|webp|ico|svg|xml|txt|json|woff2?|map)$", re.I)
SCANNER_PATH_RE = re.compile(
    r"(^/\.(env|git|hg|svn|DS_Store|htaccess)|wp-login|wp-admin|xmlrpc|phpinfo|\.php$|\.asp$|\.jsp$|/cgi-bin|/admin/config)",
    re.I,
)
BROWSER_RE = re.compile(r"Mozilla/5\.0.*(?:Chrome|Safari|Firefox|Edg|MicroMessenger)", re.I)
CF_EDGE_PREFIXES = (
    "104.16.", "104.17.", "104.18.", "104.19.", "104.20.", "104.21.", "104.22.", "104.23.",
    "104.24.", "104.25.", "104.26.", "104.27.", "162.158.", "162.159.",
    "172.64.", "172.65.", "172.66.", "172.67.", "172.68.", "172.69.", "172.70.", "172.71.",
    "108.162.", "141.101.", "188.114.", "190.93.", "197.234.", "198.41.", "173.245.",
)
LOG_RE = re.compile(r'^(\S+) \S+ \S+ \[([^\]]+)\] "(\S+) (\S+) [^"]*" (\d{3}) \d+ "([^"]*)" "([^"]*)"')
TS_MONTHS = {
    "Jan": "01", "Feb": "02", "Mar": "03", "Apr": "04", "May": "05", "Jun": "06",
    "Jul": "07", "Aug": "08", "Sep": "09", "Oct": "10", "Nov": "11", "Dec": "12",
}


def parse_traffic_day(ts_str):
    if not ts_str:
        return None
    m = re.match(r"^(\d{2})/([A-Za-z]{3})/(\d{4}):", ts_str)
    if not m:
        return None
    dd, mon, yyyy = m.groups()
    mm = TS_MONTHS.get(mon)
    return f"{yyyy}-{mm}-{dd}" if mm else None


def is_cf_ip(ip):
    return ip.startswith(CF_EDGE_PREFIXES)


def analyze_file(path, is_complete_day):
    opener = gzip.open if path.endswith(".gz") else open
    total = 0
    api_calls = 0
    err5xx = 0
    first_ts = None
    last_ts = None

    web_browser_ips = set()
    web_browser_pv = 0
    wx_h5_ips = set()
    mp_unique_ips = set()
    mp_requests = 0
    mp_api_requests = 0
    scanner_ips = set()
    cf_req_count = 0

    bots = Counter()
    refs = Counter()
    sibling_refs = Counter()
    top_pages = Counter()

    with opener(path, "rt", errors="replace") as fh:
        for line in fh:
            total += 1
            m = LOG_RE.match(line)
            if not m:
                continue
            ip, ts, method, req_path, status, ref, ua = m.groups()
            if not first_ts:
                first_ts = ts
            last_ts = ts
            if is_cf_ip(ip):
                cf_req_count += 1

            clean_path = req_path.split("?")[0]
            if status.startswith("5"):
                err5xx += 1
            if clean_path.startswith("/api/"):
                api_calls += 1

            ual = ua.lower()
            is_mp = ("servicewechat.com" in ref) or ("miniprogram" in ual)
            is_wx_h5 = (not is_mp) and ("micromessenger" in ual)

            if is_mp:
                mp_unique_ips.add(ip)
                mp_requests += 1
                if clean_path.startswith("/api/"):
                    mp_api_requests += 1
            elif is_wx_h5 and not clean_path.startswith("/api/") and not STATIC_EXT_RE.search(clean_path):
                wx_h5_ips.add(ip)

            is_bot = (not ua.strip()) or (ua.strip() == "-") or any(k in ual for k in BOT_MARKERS)
            if is_bot:
                for b in NAMED_BOTS:
                    if b.lower() in ual:
                        bots[b] += 1
                        break
                else:
                    bots["other_bot"] += 1
            elif SCANNER_PATH_RE.search(clean_path):
                scanner_ips.add(ip)
            elif (not is_mp) and (not clean_path.startswith("/api/")) and (not STATIC_EXT_RE.search(clean_path)):
                if BROWSER_RE.search(ua) and status in ("200", "304"):
                    if not is_wx_h5:
                        web_browser_ips.add(ip)
                    web_browser_pv += 1
                    top_pages[clean_path] += 1

            if ref and ref != "-" and "yiju.zhibeimao.com" not in ref:
                host = re.sub(r"^https?://([^/]+).*$", r"\1", ref)
                refs[host] += 1
                if any(d in host for d in ("zhibeimao.com", "chatgpt5x.com", "jobtest")):
                    sibling_refs[host] += 1

    return {
        "file": path.split("/")[-1],
        "traffic_day": parse_traffic_day(first_ts),
        "is_complete_day": is_complete_day,
        "window_start": first_ts,
        "window_end": last_ts,
        "total_requests": total,
        "api_calls": api_calls,
        "err_5xx": err5xx,
        "web_browser_uv_nginx_ip": len(web_browser_ips),
        "web_browser_pv": web_browser_pv,
        "wx_h5_uv_nginx_ip": len(wx_h5_ips),
        "mp_unique_ips": len(mp_unique_ips),
        "mp_requests": mp_requests,
        "mp_api_requests": mp_api_requests,
        "scanner_ips": len(scanner_ips),
        "cf_edge_ip_ratio": round(cf_req_count / total, 3) if total else 0.0,
        "search_bots": {k: bots.get(k, 0) for k in ["Baiduspider", "Googlebot", "Bingbot", "Sogou", "360Spider"]},
        "sibling_refs": dict(sibling_refs.most_common(8)),
        "top_refs": dict(refs.most_common(6)),
        "top_pages": dict(top_pages.most_common(10)),
    }


def load_first_party_funnel(days=7):
    db_path = "/www/wwwroot/yijucity/ClaudeTest/database.sqlite"
    if not os.path.exists(db_path):
        return []
    try:
        conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
        conn.row_factory = sqlite3.Row
        exists = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='city_funnel_events'"
        ).fetchone()
        if not exists:
            conn.close()
            return []
        today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8)).strftime("%Y-%m-%d")
        since = (
            datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8) - datetime.timedelta(days=days - 1)
        ).strftime("%Y-%m-%d")
        cols = {r[1] for r in conn.execute("PRAGMA table_info(city_funnel_events)").fetchall()}
        has_medium = "medium" in cols
        sel = "SELECT day, client, visitor_hash, event_type, city_id, source, medium FROM city_funnel_events WHERE day >= ? ORDER BY day DESC" if has_medium else "SELECT day, client, visitor_hash, event_type, city_id, source, '' AS medium FROM city_funnel_events WHERE day >= ? ORDER BY day DESC"
        rows = conn.execute(sel, (since,)).fetchall()
        conn.close()
    except Exception:
        return []

    WEB_LAUNCH_DAY = "2026-12-30"
    WEB_FIRST_COMPLETE_DAY = "2026-12-31"
    by_day = {}
    for r in rows:
        b = by_day.setdefault(r["day"], {"web": [], "mp": []})
        if r["client"] in b:
            b[r["client"]].append(dict(r))

    def summarize(items):
        all_v = set()
        by_v = {}
        sources = {}
        source_mediums = {}
        landings = {}
        compare_cities = {}
        for it in items:
            vh = it["visitor_hash"]
            all_v.add(vh)
            by_v.setdefault(vh, set()).add(it["event_type"])
            src = it.get("source") or ""
            med = it.get("medium") or ""
            cid = int(it.get("city_id") or 0)
            if it["event_type"] in ("compare_view", "compare_add") and cid > 0:
                compare_cities.setdefault(cid, set()).add(vh)
            if src:
                sources.setdefault(src, set()).add(vh)
                sm = f"{src} / {med}" if med else src
                source_mediums.setdefault(sm, set()).add(vh)
                if it["event_type"] == "landing_city" and cid > 0:
                    landings.setdefault((cid, sm), set()).add(vh)
        detail = [v for v, evs in by_v.items() if "detail_view" in evs]
        d_n = len(detail)
        cmp_n = sum(1 for v in detail if ("compare_add" in by_v[v] or "compare_view" in by_v[v]))
        fav_n = sum(1 for v in detail if "favorite_add" in by_v[v])
        sim_n = sum(1 for v in detail if "simulator_use" in by_v[v])
        chk_n = sum(1 for v in detail if "checklist_click" in by_v[v])
        any_n = sum(1 for v in detail if ({"compare_add", "compare_view", "favorite_add", "simulator_use", "checklist_click"} & by_v[v]))
        st_home = sum(1 for evs in by_v.values() if "home_view" in evs)
        st_land = sum(1 for evs in by_v.values() if "landing_city" in evs)
        st_rec = sum(1 for evs in by_v.values() if "recommend_view" in evs)
        st_cmp = sum(1 for evs in by_v.values() if ("compare_add" in evs or "compare_view" in evs))
        st_fav = sum(1 for evs in by_v.values() if "favorite_add" in evs)
        st_sim = sum(1 for evs in by_v.values() if "simulator_use" in evs)
        st_chk = sum(1 for evs in by_v.values() if "checklist_click" in evs)
        st_any = sum(1 for evs in by_v.values() if ({"compare_add", "compare_view", "favorite_add", "simulator_use", "checklist_click"} & evs))
        pct = lambda a, b: round(a * 100.0 / b, 1) if b else None
        return {
            "uv": len(all_v),
            "detail_uv": d_n,
            "compare_uv": cmp_n,
            "favorite_uv": fav_n,
            "simulator_uv": sim_n,
            "checklist_uv": chk_n,
            "any_decision_uv": any_n,
            "standalone_home_uv": st_home,
            "standalone_landing_city_uv": st_land,
            "standalone_recommend_uv": st_rec,
            "standalone_compare_uv": st_cmp,
            "standalone_favorite_uv": st_fav,
            "standalone_simulator_uv": st_sim,
            "standalone_checklist_uv": st_chk,
            "standalone_any_decision_uv": st_any,
            "compare_rate_pct": pct(cmp_n, d_n),
            "favorite_rate_pct": pct(fav_n, d_n),
            "simulator_rate_pct": pct(sim_n, d_n),
            "checklist_rate_pct": pct(chk_n, d_n),
            "any_decision_rate_pct": pct(any_n, d_n),
            "sources": {k: len(v) for k, v in sorted(sources.items(), key=lambda kv: -len(kv[1]))[:8]},
            "source_mediums": {k: len(v) for k, v in sorted(source_mediums.items(), key=lambda kv: -len(kv[1]))[:10]},
            "landing_cities": [
                {"city_id": cid, "source_medium": sm, "uv": len(vs)}
                for (cid, sm), vs in sorted(landings.items(), key=lambda kv: -len(kv[1]))[:8]
            ],
            "standalone_compare_cities": [
                {"city_id": cid, "compare_uv": len(vs)}
                for cid, vs in sorted(compare_cities.items(), key=lambda kv: (-len(kv[1]), kv[0]))[:8]
            ],
        }

    now_sh = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8)
    day_list = [(now_sh - datetime.timedelta(days=i)).strftime("%Y-%m-%d") for i in range(days)]
    for d in by_day.keys():
        if d not in day_list:
            day_list.append(d)
    day_list.sort(reverse=True)

    out = []
    for day in day_list:
        buckets = by_day.get(day, {"web": [], "mp": []})
        event_rows_count = len(buckets["web"]) + len(buckets["mp"])
        has_event_rows = event_rows_count > 0
        if day < WEB_LAUNCH_DAY and not has_event_rows:
            out.append({
                "day": day,
                "day_status": "pre_launch",
                "is_complete_day": False,
                "has_event_rows": False,
                "event_rows_count": 0,
                "web_uv": None,
                "mp_uv": None,
                "mp_telemetry_coverage": "pending_next_mp_release",
                "web_funnel": None,
                "mp_funnel": None,
                "web_sources": {},
                "web_source_mediums": {},
                "web_landing_cities": [],
                "web_standalone_compare_cities": [],
            })
            continue
        w = summarize(buckets["web"])
        m = summarize(buckets["mp"])
        day_status = "live_incomplete" if day >= today else ("partial_launch_day" if day < WEB_FIRST_COMPLETE_DAY else "complete")
        out.append({
            "day": day,
            "day_status": day_status,
            "is_complete_day": day_status == "complete",
            "has_event_rows": has_event_rows,
            "event_rows_count": event_rows_count,
            "web_uv": w["uv"],
            "mp_uv": m["uv"],
            "mp_telemetry_coverage": "pending_next_mp_release",
            "web_funnel": {k: v for k, v in w.items() if k not in ("uv", "sources", "source_mediums", "landing_cities", "standalone_compare_cities")},
            "mp_funnel": {k: v for k, v in m.items() if k not in ("uv", "sources", "source_mediums", "landing_cities", "standalone_compare_cities")},
            "web_sources": w["sources"],
            "web_source_mediums": w["source_mediums"],
            "web_landing_cities": w["landing_cities"],
            "web_standalone_compare_cities": w["standalone_compare_cities"],
        })
    return out


def compute_dod(complete_days):
    if len(complete_days) < 2:
        return None
    d2, d1 = complete_days[-2], complete_days[-1]
    cf_distorted = (d1.get("cf_edge_ip_ratio", 0) >= 0.5) or (d2.get("cf_edge_ip_ratio", 0) >= 0.5)
    def pct_delta(cur, prev):
        if cf_distorted or prev == 0:
            return None
        return round((cur - prev) * 100.0 / prev, 1)
    return {
        "d1_day": d1.get("traffic_day"),
        "d2_day": d2.get("traffic_day"),
        "cf_edge_ip_distorted": cf_distorted,
        "web_browser_uv_nginx_ip": {"d1": d1["web_browser_uv_nginx_ip"], "d2": d2["web_browser_uv_nginx_ip"], "dod_pct": pct_delta(d1["web_browser_uv_nginx_ip"], d2["web_browser_uv_nginx_ip"])},
        "mp_unique_ips": {"d1": d1["mp_unique_ips"], "d2": d2["mp_unique_ips"], "dod_pct": pct_delta(d1["mp_unique_ips"], d2["mp_unique_ips"])},
        "mp_requests": {"d1": d1["mp_requests"], "d2": d2["mp_requests"], "dod_pct": pct_delta(d1["mp_requests"], d2["mp_requests"])},
        "note": (
            "Nginx 独立 IP 受 Cloudflare 边缘节点干扰（cf_edge_ip_ratio>=0.5），已禁止计算正式增长环比，仅作边缘代理参考；正式日活与环比以 first_party_funnel_daily 完整自然日（>=2026-12-31）为准。"
            if cf_distorted
            else "正式环比仅对比完整自然日 D-1 vs D-2；严禁将官网与小程序或请求次数异口径相加。"
        ),
    }


def main():
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 2
    gz_files = sorted(glob.glob("/www/wwwlogs/yiju.zhibeimao.com.log-safe-*.gz"))[-days:]
    results = []
    for f in gz_files:
        try:
            results.append(analyze_file(f, is_complete_day=True))
        except Exception as e:
            results.append({"file": f, "is_complete_day": True, "error": str(e)})

    live_path = "/www/wwwlogs/yiju.zhibeimao.com.log"
    try:
        live = analyze_file(live_path, is_complete_day=False)
    except Exception as e:
        live = {"file": "yiju.zhibeimao.com.log", "is_complete_day": False, "error": str(e)}

    complete_ok = [d for d in results if "error" not in d]
    payload = {
        "metric_rules": "web_browser_uv_nginx_ip、mp_unique_ips、mp_requests 严格分列禁止相加；Nginx IP 受 Cloudflare 边缘节点比例影响，以 first_party_funnel_daily 去重 visitor_hash 为准。",
        "complete_days": results,
        "dod_complete_days": compute_dod(complete_ok),
        "live_incomplete_day": live,
        "first_party_funnel_daily": load_first_party_funnel(max(days + 1, 7)),
    }
    print(json.dumps(payload, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
