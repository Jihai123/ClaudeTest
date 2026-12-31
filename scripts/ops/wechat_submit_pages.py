#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
易居城市微信小程序 — 微信搜一搜官方页面主动推送脚本（wxaapi_submitpages）

官方接口文档：
  POST https://api.weixin.qq.com/wxa/search/wxaapi_submitpages?access_token=ACCESS_TOKEN
  单次最多提交 1,000 个页面路径，用于主动加速微信搜一搜对小程序核心页面与城市详情页的收录。

使用方式：
  1) 仅预览将要推送的页面清单（不联网、不需要 AppSecret）：
     python3 scripts/ops/wechat_submit_pages.py --dry-run

  2) 推送核心工具页 + 当前全部深度档案城市（Top 80+）：
     WECHAT_APPID=wx6a6c578fd5452045 WECHAT_APPSECRET=你的AppSecret \
       python3 scripts/ops/wechat_submit_pages.py

  3) 推送核心工具页 + 全站 554 个线上已审核城市详情页：
     WECHAT_APPID=wx6a6c578fd5452045 WECHAT_APPSECRET=你的AppSecret \
       python3 scripts/ops/wechat_submit_pages.py --all-cities

  4) 如果已有现成 access_token：
     python3 scripts/ops/wechat_submit_pages.py --access-token YOUR_TOKEN

注意事项：
  - AppSecret 请仅通过环境变量传入，严禁写入 Git 仓库！
  - 如遇 errcode=40164，请先在「微信公众平台 -> 开发管理 -> 开发设置 -> IP白名单」添加本机或服务器出口 IP。
  - 新版小程序过审发布后执行一次全量推送，后续每新增一批深度档案城市再执行一次增量推送即可。
"""

import argparse
import datetime
import json
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

DEFAULT_APPID = "wx6a6c578fd5452045"
REPO_ROOT = Path(__file__).resolve().parents[2]
INDEX_PATH = REPO_ROOT / "public" / "data" / "dossiers-index.json"
API_BASE = "https://yiju.zhibeimao.com/api"
LOG_PATH = REPO_ROOT / "ops" / "logs" / "wechat_submitpages_last.json"

CORE_PAGES = [
    {"path": "pages/index/index", "query": ""},
    {"path": "pages/recommend/recommend", "query": ""},
    {"path": "pages/city-compare/city-compare", "query": ""},
    {"path": "pages/ranking/ranking", "query": "tab=china"},
    {"path": "pages/ranking/ranking", "query": "tab=layflat"},
    {"path": "pages/ranking/ranking", "query": "tab=world"},
    {"path": "pages/city-list/city-list", "query": "title=%E6%B2%BF%E6%B5%B7%E5%AE%9C%E5%B1%85&coastal=true"},
    {"path": "pages/city-list/city-list", "query": "title=%E9%80%82%E5%90%88%E5%85%BB%E8%80%81&sort=elderly_care&order=DESC"},
    {"path": "pages/city-list/city-list", "query": "title=%E4%BD%8E%E6%88%90%E6%9C%AC%E5%9F%8E%E5%B8%82&sort=avg_rent&order=ASC"},
    {"path": "pages/city-list/city-list", "query": "title=%E7%A9%BA%E6%B0%94%E8%B4%A8%E9%87%8F%E5%A5%BD&sort=air_quality&order=DESC"},
]


def load_dossier_city_ids():
    if not INDEX_PATH.exists():
        return []
    data = json.loads(INDEX_PATH.read_text(encoding="utf-8"))
    ids = []
    seen = set()
    for c in data.get("cities", []):
        cid = int(c["city_id"])
        if cid not in seen:
            seen.add(cid)
            ids.append(cid)
    return ids


def fetch_all_prod_city_ids():
    # Use curl to avoid Cloudflare default urllib UA block
    url = f"{API_BASE}/cities?limit=1000&sort=overall_score&order=DESC"
    out = subprocess.check_output(
        ["curl", "-sS", "--max-time", "20", "-A", "Mozilla/5.0", url],
        stderr=subprocess.DEVNULL,
    )
    payload = json.loads(out.decode("utf-8"))
    return [int(c["id"]) for c in payload.get("cities", []) if c.get("id")]


def build_page_list(include_all_cities=False, max_pages=1000):
    pages = list(CORE_PAGES)
    seen = {(p["path"], p["query"]) for p in pages}

    # Priority 1: Top deep-dossier cities (highest conversion & richest SEO content)
    dossier_ids = load_dossier_city_ids()
    for cid in dossier_ids:
        entry = ("pages/city-detail/city-detail", f"id={cid}")
        if entry not in seen:
            seen.add(entry)
            pages.append({"path": entry[0], "query": entry[1]})

    # Priority 2: Remaining approved cities from production API
    if include_all_cities:
        for cid in fetch_all_prod_city_ids():
            entry = ("pages/city-detail/city-detail", f"id={cid}")
            if entry not in seen:
                seen.add(entry)
                pages.append({"path": entry[0], "query": entry[1]})

    return pages[:max_pages]


def get_access_token(appid, secret):
    qs = urllib.parse.urlencode({
        "grant_type": "client_credential",
        "appid": appid,
        "secret": secret,
    })
    url = f"https://api.weixin.qq.com/cgi-bin/token?{qs}"
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    if "access_token" not in data:
        raise RuntimeError(f"Failed to fetch access_token: {json.dumps(data, ensure_ascii=False)}")
    return data["access_token"]


def submit_batch(access_token, pages_batch):
    url = f"https://api.weixin.qq.com/wxa/search/wxaapi_submitpages?access_token={urllib.parse.quote(access_token)}"
    body = json.dumps({"pages": pages_batch}, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main():
    parser = argparse.ArgumentParser(description="WeChat Miniprogram Search wxaapi_submitpages push tool")
    parser.add_argument("--appid", default=os.environ.get("WECHAT_APPID", DEFAULT_APPID))
    parser.add_argument("--secret", default=os.environ.get("WECHAT_APPSECRET") or os.environ.get("WECHAT_SECRET", ""))
    parser.add_argument("--access-token", default=os.environ.get("WECHAT_ACCESS_TOKEN", ""))
    parser.add_argument("--all-cities", action="store_true", help="Include all approved production cities (up to 1000)")
    parser.add_argument("--batch-size", type=int, default=200, help="Pages per API request (max 1000)")
    parser.add_argument("--dry-run", action="store_true", help="Preview pages without calling WeChat API")
    args = parser.parse_args()

    pages = build_page_list(include_all_cities=args.all_cities, max_pages=1000)
    print(f"[INFO] AppID={args.appid} | Prepared {len(pages)} pages (core={len(CORE_PAGES)}, cities={len(pages) - len(CORE_PAGES)})")

    if args.dry_run:
        print("[DRY-RUN] First 15 pages:")
        for p in pages[:15]:
            q = f"?{p['query']}" if p["query"] else ""
            print(f"  - {p['path']}{q}")
        if len(pages) > 15:
            print(f"  ... ({len(pages) - 15} more pages)")
        return 0

    token = args.access_token.strip()
    if not token:
        if not args.secret.strip():
            print("[ERROR] Missing WECHAT_APPSECRET (or --access-token). Run with --dry-run to preview.", file=sys.stderr)
            return 2
        token = get_access_token(args.appid, args.secret.strip())

    batch_size = max(1, min(1000, args.batch_size))
    results = []
    ok_total = 0
    for start in range(0, len(pages), batch_size):
        chunk = pages[start:start + batch_size]
        res = submit_batch(token, chunk)
        results.append({"start": start, "count": len(chunk), "response": res})
        errcode = res.get("errcode", -1)
        print(f"[BATCH {start // batch_size + 1}] count={len(chunk)} errcode={errcode} errmsg={res.get('errmsg')}")
        if errcode == 0:
            ok_total += len(chunk)
        elif errcode == 40164:
            print("[HINT] errcode=40164: 请在微信公众平台「开发管理 -> 开发设置 -> IP白名单」添加当前出口IP后重试。", file=sys.stderr)
            break

    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    LOG_PATH.write_text(
        json.dumps(
            {
                "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                "appid": args.appid,
                "total_prepared": len(pages),
                "total_submitted_ok": ok_total,
                "batches": results,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"[DONE] Submitted OK: {ok_total}/{len(pages)} pages. Log saved to {LOG_PATH}")
    return 0 if ok_total == len(pages) else 1


if __name__ == "__main__":
    sys.exit(main())
