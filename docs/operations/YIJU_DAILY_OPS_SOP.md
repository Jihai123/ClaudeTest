# 易居城市｜日常运营 SOP（Antigravity 接管版）

> 适用范围：`https://yiju.zhibeimao.com`（Web 端 + Express/SQLite 后端）+ 微信小程序（`wx6a6c578fd5452045`）
> 权威状态文件：`ops/current_state.md` ｜ 权威总账：GitHub Issue `#112`

## 1. 每日静默巡检（建议 09:00 北京时间，异常告警制）
- 运行 `python3 scripts/ops/yiju_daily_health.py`：
  - 验证 `/api/health`（含精确 `release_sha`）、核心页面 HTTP 200、`/robots.txt` 持续放行 `Baiduspider`、精选 9 城无下架脏 ID、`/api/cities/match` 正常。
  - **正常不刷屏**：全部 PASS 时不发无效日报，仅在出现 P0/P1 异常时即时告警并自动定位/修复。

## 2. 每周 2–3 次实质迭代（数据 / SEO / 双端体验）
- **数据扩充**：按访问量队列继续补齐热门城市统一口径 `avg_rent`、`avg_temp`、官方统计公报人口/GDP/医疗事实。写入一律先备份 `/root/yiju-backups/` 并走自带 `/api/admin/city-data/changes` 审计表，保证可回滚。
- **内容与 SEO**：扩展高意图专题页（`/guides/*.html`），确保每页均含 GA4（`G-H41YCVV2ZX`）+ 百度统计（`3eaf50ddfdbaf68b66a16e8d4674f4c2`）+ 真实核验数据。
- **发布门禁**：所有代码修改须通过本地测试 + GitHub Actions `yiju-release-gate`（Node 22/24 双矩阵）→ 生产机 10 分钟精确 SHA 自动发布 → 公网复验。

## 3. 每周日真实流量与经营周报
- 通过 `ssh aeos-prod` 运行 `scripts/ops/yiju_weekly_traffic.py 7`，汇总近 7 日真实 Nginx 数据（独立页面 IP、API 活跃度、微信请求、`Baiduspider`/`Googlebot`/`Bingbot` 抓取量、`5xx` 错误数）及 OpenSEO/GA4/百度统计读数。
- 同步更新 `ops/current_state.md`（保持 ≤200 行）并在 Issue `#112` 留存周度审计记录。
