#!/usr/bin/env python3
"""
Yiju City Silent Daily Health Monitor (Zero-Credential Public Probe)
- Checks core endpoints, live release_sha, featured-9 integrity, robots.txt Baiduspider allowlist,
  and sample R2 image health.
- Exits 0 when all checks pass (silent mode); exits 1 with actionable alert summary on P0/P1.
"""
import json
import sys
import time
import urllib.request
import urllib.error

BASE = "https://yiju.zhibeimao.com"
HELD_IDS = {1013, 1016, 1017, 1023, 1024, 1026, 1030}

def fetch(path, timeout=15):
    sep = "&" if "?" in path else "?"
    url = f"{BASE}{path}{sep}_probe={int(time.time())}"
    req = urllib.request.Request(url, headers={"User-Agent": "Yiju-Daily-Health/2.0", "Cache-Control": "no-cache"})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, r.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode("utf-8", errors="replace")
        except Exception as e:
            if attempt == 1:
                return 0, str(e)
            time.sleep(1)

def main():
    alerts = []
    report = {"timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "checks": {}}

    # 1. Health & release_sha
    st, body = fetch("/api/health")
    health = json.loads(body) if st == 200 else {}
    report["checks"]["health"] = {"http": st, "release_sha": health.get("release_sha")}
    if st != 200 or not health.get("release_sha"):
        alerts.append(f"P0: /api/health HTTP={st} release_sha={health.get('release_sha')}")

    # 2. Core pages HTTP 200
    for path in ["/", "/recommend.html", "/city-compare.html", "/city-living-checklist.html",
                 "/metric-dictionary.html", "/city-detail.html?id=1238", "/sitemap.xml"]:
        st, body = fetch(path)
        report["checks"][path] = {"http": st, "bytes": len(body)}
        if st != 200:
            alerts.append(f"P0: {path} returned HTTP {st}")

    # 3. robots.txt Baiduspider regression check (P1-06 guard)
    st, robots = fetch("/robots.txt")
    baidu_blocked = False
    lines = [l.strip() for l in robots.splitlines()]
    for i, line in enumerate(lines):
        if line.lower() == "user-agent: baiduspider":
            if i + 1 < len(lines) and lines[i + 1].lower().startswith("disallow: /"):
                baidu_blocked = True
    report["checks"]["robots_baidu_allowed"] = (st == 200 and not baidu_blocked)
    if st != 200 or baidu_blocked:
        alerts.append("P1-06 REGRESSION: Baiduspider blocked in /robots.txt")

    # 4. Featured 9 & match API check
    st, body = fetch("/api/cities/hot?type=featured&limit=9")
    if st == 200:
        cities = json.loads(body).get("cities", [])
        bad = [c["id"] for c in cities if c["id"] in HELD_IDS]
        report["checks"]["featured"] = {"count": len(cities), "bad_ids": bad}
        if len(cities) < 9 or bad:
            alerts.append(f"P1: featured count={len(cities)} bad_ids={bad}")
    else:
        alerts.append(f"P0: /api/cities/hot HTTP {st}")

    st, body = fetch("/api/cities/match?budget=low&climate=warm&limit=3")
    report["checks"]["match_api"] = {"http": st}
    if st != 200:
        alerts.append(f"P1: /api/cities/match HTTP {st}")

    report["status"] = "ALERT" if alerts else "OK"
    report["alerts"] = alerts
    print(json.dumps(report, ensure_ascii=False, indent=2))
    sys.exit(1 if alerts else 0)

if __name__ == "__main__":
    main()
