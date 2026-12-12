# 易居城市｜当前经营状态（唯一仓库状态文件）

> 权威总账：GitHub Issue #112 https://github.com/Jihai123/ClaudeTest/issues/112
> 本文件 ≤200 行，只维护未关闭项、观察项、近期索引与口径字典索引；完整日志/原始证据在总账评论与本地 `artifacts/<日期>/`。
> 最近更新：2026-12-12（北京时间，V2.1 长期自主经营第 2 轮）
> 12-12 补记：主线「城市内容与图片建设」；4 张授权图转存自有图床；修复 `release_sha=null` 回归并恢复精确 SHA 公网回读；独立复核后又加固指纹校验（`f7b2ee5`）。
> 分支：`claude/livable-cities-ranking-0112UFYCzLLMXat6n8Tjc83c`（仓库默认分支）
> 初始化基准 `d2e353adb2fd30a120a9134296d0d3c54dc7401b`；初始化提交 `b72a7d656bf17e4469b612a3c8ca74c64ece7ad1`

## 0. 规则版本与冲突处理
- 最新有效规则：V2.1「易居城市自主运营负责人」（2026-12-11 下发）。GPT 已退出审核；长期持续经营、无固定截止日；自主决策、执行、证据化自审、验收、修复。
- #112 正文标题「30天经营期 2026-11-11—12-10」为旧版；V2.1 为负责人最新明确授权，优先恢复经营，不等于绕过红线。
- 当日主线（1 个做透）：**城市内容与图片建设**。今日顺延：产品体验改进、SEO 增长专项（冷却期内）、竞品研究落地（12-11 周度已交付）。
- P1 回归修复属「必做底线发现的问题处理」，先于主线执行，不占主线方向名额。
- 幂等：同一北京日期只维护一条运营评论；12-12 新建一条（12-11 唯一评论 `7612073425` 保留不动）。
- 审批授权（12-11 16:57）：负责人授权代行高风险红线中的人工审批环节，前提为快照、可执行回滚、测试与证据齐备；**不解除**绝对禁止项。
- 追加授权（12-11 17:58）：CF Zone 与 GSC / 百度 / Bing 只读权限已授予，但本机与生产均无凭据落地，且禁止读取浏览器会话令牌 → 记为数据缺口，不因该项停滞。

## 1. 未关闭 P0 / P1
| ID | 级别 | 问题 | 状态 | 证据 | 下一步最小动作 |
|---|---|---|---|---|---|
| P0 | — | 12-12 巡检未发现线上故障、核心接口不可用或大面积数据错误 | 无 P0 | `prod_audit_raw.json`、`daily_quality_check.txt` | 继续每日巡检 |
| P1-03 | P1 | Wikimedia 防盗链直链未转存。12-12 已处理 4 张（id 1729/1731/1732/1733，4 城），**剩余 20 张 / 16 城**；`city_images` 无 `source_url` 字段（schema 变更属红线，不做） | **部分 VERIFIED**（4 张已上线） | `r2_http_verify_raw.json`、`db_write_raw.txt`、`prod_image_transfer_verify_raw.json` | 下轮分批转存仍守 10 城/50 条红线；来源 URL 记在证据与总账，不改字段 |
| P1-04 | P1 | 561 城详情页静态 HTML 共用 Title、静态 canonical `href=""`；带 query 时运行时 canonical 带入参数；`id=999999` 软 404 | PENDING（14 天冷却期内不动） | `seo_audit_raw.json`、`browser_audit_raw.json` | 需服务端预渲染，2026-12-25 后评估 |
| P1-05 | P1 | `/api/cities/1003` evaluation「浙商之源就在衡州」（衡州为衡阳古称，与浙江衢州不符） | BLOCKED（字段审批） | `prod_audit_raw.json` 12-12 复验仍在 | 走字段审批提案（CAS / 两独立来源），禁止直改生产 SQLite 字段 |
| P1-06 | P1 | 线上 `/robots.txt` 由 Cloudflare 托管，第 80–81 行 `Baiduspider / Disallow: /` | BLOCKED（无 CF 凭据） | `prod_audit_raw.json` 12-12 复验 `baiduspider_disallow_all=true` | 有凭据后改托管规则；源站改动无效 |
| P1-08 | P1 | sitemap 561 详情页含 #147 待核 ID 1023/1087；薄内容准入门槛未逐页核验 | PENDING | `prod_audit_raw.json`（568 loc / 561 详情 / 两 ID 均在） | 变更已收录 URL 属红线，须快照 + 回滚 + 已测试 301 方案 |
| ~~发布指纹~~ | — | **已关闭（12-12 VERIFIED）**：`release_sha=null` 根因为指纹校验只认旧备份布局，而 `backup-20261211105020/` 仅有 41MB `rollback.tar.gz`。`7beb884` 兼容两种布局并保持 fail-closed；部署器重建旧布局备份后公网回读精确 SHA | VERIFIED（已上线） | `fingerprint_layout_verify.txt`、`deployer_once_raw.txt`、`ci_local_dryrun_raw.json` | 无需后续动作；指纹回归测试已纳入 release gate |

## 2. 历史未完成 / 阻塞项（继承，未虚构为成果）
- 生产基线（12-12 10:08 更新）：运行目录 `/www/wwwroot/yijucity/ClaudeTest`，部署器每 10 分钟按精确 SHA 发布；`status.json=DEPLOYED 7beb884…`，`/api/health release_sha` 公网可读。84 项生产改动全部保留，禁止 `reset/clean`；两份 `PROTECTED_DATA` 不进 Git、部署跳过。
- 搜索平台数据缺口：曝光/点击/CTR/关键词/收录/转化仍 **UNKNOWN**，不虚构数值。
- 2026-12-07—12-10 公开评论流无新增运营评论，原因未查，不推断为成功执行。
- 11-29 误重复评论 `7250295293` 仍在（历史遗留，删除受并发会话失效阻断）。
- 12-03—12-06 新增事实均为 evidence-only（原城市字段零变更）；如需前台数值展示须走字段审批门禁。
- 并行定时任务 `86d80f50`「30天自闭环」11:30 仍 ACTIVE，与本任务并行；**未擅自修改自动化配置**，等待负责人一句话确认是否暂停。

## 3. 观察期实验与到期日
- **SEO 冷却期（到期 2026-12-25）**：首页内容结构/脚本版本号、详情页新增字典页内链、字典页 Title/H1 到期前禁止再改（P0 故障除外）。12-12 未触碰。
- **PENDING（效果观察，到期 2026-12-25）**：12-05 / 12-06 各 6 个 IndexNow URL，GSC 不可得无法评估；到期仍无真实数据则标「无法验证」并淘汰「以提交次数等同增长」策略。
- **PENDING（准入门槛观察）**：P1-04/P1-08 若修复需观察 14 天并以收录数据验证，未到期不得宣称增长。
- **PENDING（稳定性观察，到期 2026-12-19）**：12-12 转存的 4 张自有图床图，7 天内复核 HTTP200、前台署名与详情页无回归；非流量实验，不得宣称增长效果。

## 4. 近期已完成事项索引（仅索引，非本轮新增以外）
| 日期 | 总账评论 / commit | 摘要 |
|---|---|---|
| 2026-12-12 | 当日唯一评论；`7beb884` | 4 张授权图转存 + 发布指纹回归修复 + CI 回归覆盖 |
| 2026-12-11 | `7612073425`；`3d209eb`→`bf0a6b2` | 恢复受控发布、口径字典、前台署名、周度竞品研究 C1–C6 |
| 2026-12-06 | `7451048495` | 4 城 24 事实、5 张授权图、Hero 诚实标注、IndexNow |
| 2026-12-05 | `7431598659` | 4 城 24 事实、5 张授权图、预算诚实标注、IndexNow |
| 2026-12-04 及以前 | `7404977554` 等 | 自闭环前两日与候选证据包阶段，见 #112 正文 D16 看板 |

## 5. 本轮（2026-12-12）成果状态
- VERIFIED｜每日质量巡检：17/17 HTTP200（852—2298ms）；桌面/移动真实 Chrome 换批、搜索、诚实标注、0 控制台错误、0 4xx；精选 9 城无 1023/1087；facts 41 城；sitemap 568/561。证据 `prod_audit_raw.json`、`browser_audit_raw.json`、`daily_quality_check.txt`。
- VERIFIED｜P1 发布指纹回归修复：`7beb884` 上线，release gate CI `48916389961` success，本地 20 步全量预跑 `TOTAL_FAILED_STEPS=0`，公网 `/api/health release_sha=7beb884…` 三次无缓存回读一致。**线上恢复由代码修复与部署器重建旧布局备份共同达成，不单独归因于代码**。独立只读复核挑出 17 项（2 项代码真问题：gzip 校验只认 2 字节 magic 且测试夹具非法、symlink 备份目录可逃逸），已用 `f7b2ee5` 修复（真实 gzip 前缀解压 + tar 头含 `database.sqlite` + `lstat` 拒绝 symlink），测试夹具改为真实 gzip、新增损坏流与 symlink 用例；`48917897953` success、20 步预跑 0 失败；加固版对 12-11 真实 `rollback.tar.gz` 归档参数化验证返回正确 SHA。最终公网 `release_sha=f7b2ee5747f7814b73345b814e0ac0a576c43f1c`。
- VERIFIED｜城市图片建设：4 张 Commons 授权图（4 城）经 Commons API 逐张核验作者/协议后，取官方 1920px 缩略版转存 `cityimg.zhibeimao.com`；4/4 HTTP200、字节 SHA256 与已核验缩略图一致、短边 ≥1079px；DB 事务更新 4 条记录且 `alt_text`/`tags`/`status` 未变。证据 `image_license_verify_raw.json`、`r2_http_verify_raw.json`、`db_write_raw.txt`、`prod_image_transfer_verify_raw.json`。
- 剔除项（不计成果）：候选 1730（衢州全景）官方缩略图短边 274px，未过清晰度门槛，未转存。
- 本轮**未**新增城市数据/事实、**未**改评分/字段/权限/robots/sitemap/canonical、**未**提交 IndexNow、**未**做产品体验或 SEO 改动、**未**读取会话令牌或导出凭据值。

## 6. 数据缺口、边界与今日顺延
- 流量与收录数据 UNKNOWN（GSC / 百度 / Bing 无凭据落地）；CF Zone 规则改动仍无实际凭据。生产发布通道正常（`aeos-prod` + 部署器精确 SHA 门禁 + CDN fresh）。
- 今日顺延｜产品体验改进：巡检未发现明确转化阻塞或真实数据异常，按克制原则不立项。
- 今日顺延｜SEO 增长专项：14 天冷却期至 2026-12-25，且无真实数据支持新立项；不做无依据提交。
- 今日顺延｜竞品研究落地：12-11 周度研究已交付 C1–C6 可执行候选，不重复执行。
- 仍禁止：绕开部署器直接 SSH 改生产 tracked 文件、字典建立前新增跨城可比指标、混用市辖区/全市口径、写入未核实数据。

## 7. 竞争力研究落地（2026-12-11 周度 → 候选优化项，仍有效）
| 编号 | 优先级 | 候选优化项 | 前置 / 红线 | 状态 |
|---|---|---|---|---|
| C1 | P1 | 详情页静态渲染「数据年份 + 来源层级 + 统计口径 + 采集时间」 | 冷却期至 2026-12-25 | PENDING(冷却期) |
| C2 | P1 | 建立《核心指标口径字典》页面与仓库文档 | 已完成上线 | VERIFIED |
| C3 | P2 | 城市卡片增加「适合人群/场景标签」+ 已核验事实摘要 | 须先口径对齐 | PENDING |
| C4 | P2 | 增加「数据方法论 / 评分说明」公开页 | 只做说明，不改评分规则 | PENDING |
| C5 | P2 | 前台可见图片署名 + 自有图床转存 | 署名已上线；图床转存 12-12 推进 4 张 | 部分 VERIFIED / P1-03 PENDING |
| C6 | P3 | sitemap 薄内容准入治理 + 1023/1087 复核 | 变更已收录 URL 属红线，须快照/回滚/301 | PENDING |

## 8. 全站《核心指标口径字典》索引
- 权威源 `docs/metrics-dictionary.md` v1.0（生效 2026-12-11）；站内页 `https://yiju.zhibeimao.com/metric-dictionary.html`（12-12 巡检 HTTP200、单一 H1、canonical 自指）。
- 索引：commit `3d209ebedc3ef825fb215b48454fdd477868f9f9`；回归测试 `tests_js/metric-credit-attribution.test.js`（纳入 `npm run test:city-data` 与 release gate）。
- 最接近的前置物：`/city-official-facts-2025.json` 的 `policy` 与 41 城 `sources`/`source_note`/`source_level`（政策声明与来源记录，**不是**字段级口径定义）。
- 硬约束：不得新增跨城市可比对指标，不得混用「市辖区」与「全市」口径，不得写入未经核实或推测生成的数据。

## 9. 回滚与证据凭证
- 代码：基准 `bf0a6b27ba2d5aa20e745772e0c463998f373a9d` → `7beb884`（指纹兼容）→ `a34c7bd`（状态同步）→ `f7b2ee5747f7814b73345b814e0ac0a576c43f1c`（复核加固，当前线上）。逐层回滚 `git revert f7b2ee5747f7814b73345b814e0ac0a576c43f1c`（回滚提交同样需过 release gate 才生效）。部署器最新备份 `/root/yiju-autodeploy/backup-20261212021549`；`status.json=DEPLOYED f7b2ee5…`，公网与源站 `/api/health` 回读一致，17/17 核心 URL HTTP200，CDN `cdnPendingPaths=[]`。未触发回滚。
- 数据：`/root/yiju-ops-snapshots/2026-12-12/city_images_before_20261212.json`（4 条完整记录，SHA256 `3b5e7299…`）+ `rollback_20261212.sql`（`BEGIN IMMEDIATE` + 4 条 `UPDATE` + `COMMIT`）；本机 `artifacts/2026-12-12/` 有副本。写入脚本 `apply_image_transfer.py` 带逐字段前置比对与事务断言。未触发回滚。
- 红线核对（12-12）：4 条记录 / 4 城 < 10 城 / 50 条；未改 schema/migrations/auth/scoring/robots.txt 或部署配置；未删除或变更已收录 URL；未读取会话令牌、未导出凭据值。
- 原始证据目录：`artifacts/2026-12-12/`：巡检 `prod_audit_raw.json`、`browser_audit_raw.json`、`daily_quality_check.txt`、`prod_audit_final_raw.json`、`postdeploy_readback.txt`；测试 `ci_local_dryrun_raw.json`、`ci_runs_raw.json`；授权 `image_license_verify_raw.json`、`wikimedia_images_snapshot.json`、`artist_crosscheck.json`；图床 `r2_upload_raw.txt`、`r2_http_verify_raw.json`、`transfer_url_crosscheck.json`；写入 `db_snapshot_raw.txt`、`db_write_raw.txt`、`city_images_before_20261212.json`、`rollback_20261212.sql`、`rollback_20261212_guarded.sql`、`rollback_drill.json`；线上 `prod_image_transfer_verify_raw.json`、`lightbox_placeholder_verify_raw.json`、`featured_ids_crosscheck.txt`、`fingerprint_layout_verify.txt`、`deployer_*_raw.txt`；评论与回读凭证 `daily_comment_final.md`、`issue_comment_verify_1212.json`。
