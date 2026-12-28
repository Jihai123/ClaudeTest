#!/usr/bin/env python3
"""
Yiju City Weekly Real Traffic & Crawler Analyzer (Run on aeos-prod via SSH)
Parses /www/wwwlogs/yiju.zhibeimao.com.log* for the last N days and outputs clean JSON:
- Daily total requests, non-bot page IPs (approx UV), API calls, WeChat/Miniprogram traffic, 5xx errors
- Search engine crawler counts (Baiduspider, Googlebot, Bingbot, Sogou, 360Spider)
- Top external referrers and top city/guide pages
"""
import glob
import gzip
import json
import re
import sys
from collections import Counter

BOT_MARKERS = [
    "bot", "spider", "crawler", "curl", "python", "wget", "http",
    "headless", "scrapy", "ahrefs", "semrush", "bytespider", "petalbot",
    "yandex", "gptbot", "claudebot", "facebookexternalhit", "slurp", "duckduck"
]
NAMED_BOTS = [
    "Baiduspider", "Googlebot", "Bingbot", "Sogou", "360Spider",
    "Bytespider", "GPTBot", "ClaudeBot", "HeadlessChrome"
]
STATIC_EXT_RE = re.compile(r"\.(css|js|png|jpg|jpeg|webp|ico|svg|xml|txt|json|woff2?|map)$", re.I)
LOG_RE = re.compile(r'^(\S+) .*? "(\S+) (\S+) [^"]*" (\d{3}) \d+ "([^"]*)" "([^"]*)"')

def analyze_file(path):
    opener = gzip.open if path.endswith(".gz") else open
    total = 0; human_ips = set(); api_calls = 0; wx_calls = 0; err5xx = 0
    bots = Counter(); refs = Counter(); top_pages = Counter()
    with opener(path, "rt", errors="replace") as fh:
        for line in fh:
            total += 1
            m = LOG_RE.match(line)
            if not m:
                continue
            ip, method, req_path, status, ref, ua = m.groups()
            clean_path = req_path.split("?")[0]
            if status.startswith("5"):
                err5xx += 1
            if clean_path.startswith("/api/"):
                api_calls += 1
            if "MicroMessenger" in ua or "miniprogram" in ua.lower():
                wx_calls += 1
            ual = ua.lower()
            if any(k in ual for k in BOT_MARKERS):
                for b in NAMED_BOTS:
                    if b.lower() in ual:
                        bots[b] += 1
                        break
                else:
                    bots["other_bot"] += 1
            else:
                if not clean_path.startswith("/api/") and not STATIC_EXT_RE.search(clean_path):
                    human_ips.add(ip)
                    top_pages[clean_path] += 1
            if ref and ref != "-" and "yiju.zhibeimao.com" not in ref:
                host = re.sub(r"^https?://([^/]+).*$", r"\1", ref)
                refs[host] += 1
    return {
        "file": path.split("/")[-1],
        "total_requests": total,
        "human_page_ips": len(human_ips),
        "api_calls": api_calls,
        "wechat_requests": wx_calls,
        "err_5xx": err5xx,
        "search_bots": {k: bots.get(k, 0) for k in ["Baiduspider", "Googlebot", "Bingbot", "Sogou", "360Spider"]},
        "top_refs": dict(refs.most_common(5)),
        "top_pages": dict(top_pages.most_common(8))
    }

def main():
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 7
    gz_files = sorted(glob.glob("/www/wwwlogs/yiju.zhibeimao.com.log-safe-*.gz"))[-days:]
    files = gz_files + ["/www/wwwlogs/yiju.zhibeimao.com.log"]
    results = []
    for f in files:
        try:
            results.append(analyze_file(f))
        except Exception as e:
            results.append({"file": f, "error": str(e)})
    print(json.dumps({"days": results}, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
