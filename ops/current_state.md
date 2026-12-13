# 易居城市｜当前经营状态（唯一仓库状态文件）

> 权威总账：GitHub Issue #112 https://github.com/Jihai123/ClaudeTest/issues/112
> 本文件 ≤200 行，只维护未关闭项、观察项、近期索引与口径字典索引；完整日志/原始证据在总账评论与本地 `artifacts/<日期>/`。
> 最近更新：2026-12-13（北京时间，V2.1 长期自主经营第 3 轮）
> 12-13 补记：主线「城市内容与图片建设」；5 张授权图转存自有图床（5 城），其中 3 张补齐许可标签使前台渲染协议链接；独立只读复核后修复回滚完整性并补齐证据可复现链。
> 分支：`claude/livable-cities-ranking-0112UFYCzLLMXat6n8Tjc83c`（仓库默认分支）
> 初始化基准 `d2e353adb2fd30a120a9134296d0d3c54dc7401b`；初始化提交 `b72a7d656bf17e4469b612a3c8ca74c64ece7ad1`

## 0. 规则版本与冲突处理
- 最新有效规则：V2.1「易居城市自主运营负责人」（2026-12-11 下发）。GPT 已退出审核；长期持续经营、无固定截止日；自主决策、执行、证据化自审、验收、修复。
- #112 正文标题「30天经营期 2026-11-11—12-10」为旧版；V2.1 为负责人最新明确授权，优先恢复经营，不等于绕过红线。
- 当日主线（1 个做透）：**城市内容与图片建设**。今日顺延：产品体验改进、SEO 增长专项（冷却期内）、竞品研究落地（12-11 周度已交付 C1–C6）。
- 幂等：同一北京日期只维护一条运营评论；12-13 新建一条（12-11 `7612073425`、12-12 `7642212172` 保留不动）。
- 审批授权（12-11 16:57）：负责人授权代行高风险红线中的人工审批环节，前提为快照、可执行回滚、测试与证据齐备；**不解除**绝对禁止项。本轮未触发红线，无需代行审批。
- 追加授权（12-11 17:58）：CF Zone 与 GSC / 百度 / Bing 只读权限已授予，但本机与生产均无凭据落地，且禁止读取浏览器会话令牌 → 记为数据缺口，不因该项停滞。

## 1. 未关闭 P0 / P1
| ID | 级别 | 问题 | 状态 | 证据 | 下一步最小动作 |
|---|---|---|---|---|---|
| P0 | — | 12-13 写前/写后巡检均未发现线上故障、核心接口不可用或大面积数据错误 | 无 P0 | `prod_audit_raw.json`、`prod_audit_final_raw.json` | 继续每日巡检 |
| P1-03 | P1 | Wikimedia 防盗链直链未转存。累计已处理 9 张（12-12 4 张 + 12-13 5 张），**剩余 15 张 / 12 城**；`city_images` 无 `source_url` 字段（schema 变更属红线，不做） | **部分 VERIFIED**（9 张已上线） | `remaining_direct_links_after.json`、`r2_http_verify_raw.json`、`db_write_raw.txt` | 下轮分批转存仍守 10 城/50 条红线；写入脚本改用绑定 `gate_pass` 的加固模板 |
| P1-04 | P1 | 561 城详情页静态 HTML 共用 Title、静态 canonical `href=""`；带 query 时运行时 canonical 带入参数；`id=999999` 软 404 | PENDING（14 天冷却期内不动） | `prod_audit_raw.json`、`browser_audit_raw.json` | 需服务端预渲染，2026-12-25 后评估 |
| P1-05 | P1 | `/api/cities/1003` evaluation「浙商之源就在衡州」（衡州为衡阳古称，与浙江衢州不符） | BLOCKED（字段审批） | `prod_audit_raw.json` 12-13 复验 `has_hengzhou_wording=true` | 走字段审批提案（CAS / 两独立来源），禁止直改生产 SQLite 字段 |
| P1-06 | P1 | 线上 `/robots.txt` 由 Cloudflare 托管，第 80–81 行 `Baiduspider / Disallow: /` | BLOCKED（无 CF 凭据） | `prod_audit_raw.json` 12-13 复验 `baiduspider_disallow_all=true` | 有凭据后改托管规则；源站改动无效 |
| P1-08 | P1 | sitemap 561 详情页含 #147 待核 ID 1023/1087；薄内容准入门槛未逐页核验 | PENDING | `prod_audit_raw.json`（568 loc / 561 详情 / 两 ID 均在） | 变更已收录 URL 属红线，须快照 + 回滚 + 已测试 301 方案 |
| ~~发布指纹~~ | — | **已关闭（12-12 VERIFIED）**：`release_sha=null` 根因为备份布局不匹配；12-13 公网/源站三次回读 `edf033f…` 一致，无回归 | VERIFIED（已上线） | `deployer_state_final_raw.txt`、两次巡检 health | 无需后续动作 |

## 2. 历史未完成 / 阻塞项（继承，未虚构为成果）
- 生产基线：运行目录 `/www/wwwroot/yijucity/ClaudeTest`，部署器每 10 分钟按精确 SHA 发布；12-13 开工时 `status.json=DEPLOYED edf033fa…`（12-12 发布），本轮仅有状态文档同步提交、无功能代码变更；最终线上 SHA 以当日评论与公网 `/api/health` 无缓存回读为准。84 项生产改动全部保留，禁止 `reset/clean`；两份 `PROTECTED_DATA` 不进 Git、部署跳过。
- 搜索平台数据缺口：曝光/点击/CTR/关键词/收录/转化仍 **UNKNOWN**，不虚构数值。
- 口径修正（不追认为成果）：12-12 状态文件写「剩余 20 张 / 16 城」，按 `wikimedia_images_snapshot_1213.json` 精确去重为 **20 张 / 17 城**；12-13 转存 5 张后为 15 张 / 12 城。
- 2026-12-07—12-10 公开评论流无新增运营评论，原因未查，不推断为成功执行。
- 11-29 误重复评论 `7250295293` 仍在（历史遗留，删除受并发会话失效阻断）。
- 12-03—12-06 新增事实均为 evidence-only（原城市字段零变更）；如需前台数值展示须走字段审批门禁。
- 并行定时任务 `86d80f50`「30天自闭环」11:30 仍 ACTIVE，与本任务并行；**未擅自修改自动化配置**，等待负责人一句话确认是否暂停。

## 3. 观察期实验与到期日
- **SEO 冷却期（到期 2026-12-25）**：首页内容结构/脚本版本号、详情页新增字典页内链、字典页 Title/H1 到期前禁止再改（P0 故障除外）。12-13 未触碰。
- **PENDING（效果观察，到期 2026-12-25）**：12-05 / 12-06 各 6 个 IndexNow URL，GSC 不可得无法评估；到期仍无真实数据则标「无法验证」并淘汰「以提交次数等同增长」策略。
- **PENDING（准入门槛观察）**：P1-04/P1-08 若修复需观察 14 天并以收录数据验证，未到期不得宣称增长。
- **PENDING（稳定性观察，到期 2026-12-19）**：12-12 转存的 4 张自有图床图，7 天内复核 HTTP200、前台署名与详情页无回归；12-13 早检 4/4 HTTP200 且 SHA256 与 12-12 一致（`previous_transfer_stability_1213.json`），**未到期，不作效果结论**。
- **PENDING（稳定性观察，到期 2026-12-20）**：12-13 转存的 5 张自有图床图，7 天内复核 HTTP200、前台署名与详情页无回归；非流量实验，不得宣称增长效果。

## 4. 近期已完成事项索引（仅索引，非本轮新增以外）
| 日期 | 总账评论 / commit | 摘要 |
|---|---|---|
| 2026-12-13 | 当日唯一评论；状态文件同步 | 5 张授权图转存 + 3 张许可标签补齐 + 回滚完整性与证据链加固 |
| 2026-12-12 | `7642212172`；`edf033f` | 4 张授权图转存 + 发布指纹回归修复 + CI 回归覆盖 |
| 2026-12-11 | `7612073425`；`3d209eb`→`bf0a6b2` | 恢复受控发布、口径字典、前台署名、周度竞品研究 C1–C6 |
| 2026-12-06 | `7451048495` | 4 城 24 事实、5 张授权图、Hero 诚实标注、IndexNow |
| 2026-12-05 | `7431598659` | 4 城 24 事实、5 张授权图、预算诚实标注、IndexNow |
| 2026-12-04 及以前 | `7404977554` 等 | 自闭环前两日与候选证据包阶段，见 #112 正文 D16 看板 |

## 5. 本轮（2026-12-13）成果状态
- VERIFIED｜每日质量巡检：写前 17/17 HTTP200（829—3126ms）、写后 17/17 HTTP200（833—2361ms）；桌面 1365×900 与移动 390×844 真实 Chrome 换批/搜索/诚实标注全通过、0 控制台错误、0 4xx；精选 9 城无 1023/1087；facts 41 城；sitemap 568/561。证据 `prod_audit_raw.json`、`prod_audit_final_raw.json`、`browser_audit_raw.json`、`postdeploy_readback.txt`。
- VERIFIED｜城市图片建设（5 张 / 5 城）：Commons API 对 11 个候选逐张核验作者/协议/许可 URL/原始来源路径/官方缩略图，11/11 过门槛；选 5 张高价值城市页（1720/4 厦门、1721/7 苏州、1722/1227 郑州、1726/1075 荆州、1728/1049 达州）取官方 1920px 档缩略图经站内 `/api/upload` 转存 `cityimg.zhibeimao.com`。5/5 HTTP200、`image/jpeg`、字节 SHA256 与已核验缩略图一致、短边 ≥1080px、单图 0.51—1.81MB。证据 `image_license_verify_raw.json`、`r2_http_verify_raw.json`、`r2_upload_raw.txt`、`selected_transfer_plan.json`。
- VERIFIED｜前台协议署名闭环：3 张（1720/1721/1722）`tags` 由 `[]` 补为 `["wikimedia-commons","cc-by-sa-4.0","2026-12-13-commons-verified"]`（源自当日 Commons 核验），使生产 `licensedCredit()` 从「协议信息待核实」改为渲染 `CC BY-SA 4.0 授权条款` 链接。5 城线上 API 均 `r2_url_present=true`、`wikimedia_direct_links=0`、`license_tag_present=true`、`alt_text_unchanged=true`；5 个桌面详情页 `broken=0`、署名块作者/协议/链接正确；5 城移动 390×844 无横向溢出、署名与协议链接在场。证据 `prod_image_transfer_verify_raw.json`、`credit_cause_repro.json`、`transfer_url_crosscheck.json`。
- VERIFIED｜写入与回滚完备：5 条记录 / 5 城事务写入，前置逐字段快照比对、写后字段断言；写入前快照 + 带守卫回滚 SQL（含 `updated_at` 恢复）+ 内存副本演练（5 条守卫语句影响 5 行、22 字段全复原）。证据 `city_images_before_20261213.json`、`db_write_raw.txt`、`rollback_20261213_guarded.sql`、`rollback_drill.json`、`snapshot_copy_verify.json`。
- 本轮**未**新增城市数据/事实、**未**改评分/字段结构/权限/robots/sitemap/canonical、**未**做代码发布（`release_sha` 仍 `edf033f…`）、**未**提交 IndexNow、**未**做产品体验或 SEO 改动、**未**读取会话令牌或导出凭据值。

## 6. 数据缺口、边界与今日顺延
- 流量与收录数据 UNKNOWN（GSC / 百度 / Bing 无凭据落地）；CF Zone 规则改动仍无实际凭据。生产发布通道正常但本轮无代码发布。
- 今日顺延｜产品体验改进：巡检未发现明确转化阻塞或真实数据异常，按克制原则不立项。
- 今日顺延｜SEO 增长专项：14 天冷却期至 2026-12-25，且无真实数据支持新立项；不做无依据提交。
- 今日顺延｜竞品研究落地：12-11 周度研究已交付 C1–C6 可执行候选，7 日内不重复执行。
- 仍禁止：绕开部署器直接 SSH 改生产 tracked 文件、字典建立前新增跨城可比指标、混用市辖区/全市口径、写入未核实数据。

## 7. 竞争力研究落地（2026-12-11 周度 → 候选优化项，仍有效）
| 编号 | 优先级 | 候选优化项 | 前置 / 红线 | 状态 |
|---|---|---|---|---|
| C1 | P1 | 详情页静态渲染「数据年份 + 来源层级 + 统计口径 + 采集时间」 | 冷却期至 2026-12-25 | PENDING(冷却期) |
| C2 | P1 | 建立《核心指标口径字典》页面与仓库文档 | 已完成上线 | VERIFIED |
| C3 | P2 | 城市卡片增加「适合人群/场景标签」+ 已核验事实摘要 | 须先口径对齐 | PENDING |
| C4 | P2 | 增加「数据方法论 / 评分说明」公开页 | 只做说明，不改评分规则 | PENDING |
| C5 | P2 | 前台可见图片署名 + 自有图床转存 | 署名已上线；累计转存 9 张（4+5），3 张补齐协议链接 | 部分 VERIFIED / P1-03 PENDING |
| C6 | P3 | sitemap 薄内容准入治理 + 1023/1087 复核 | 变更已收录 URL 属红线，须快照/回滚/301 | PENDING |

## 8. 全站《核心指标口径字典》索引
- 权威源 `docs/metrics-dictionary.md` v1.0（生效 2026-12-11）；站内页 `https://yiju.zhibeimao.com/metric-dictionary.html`（12-13 巡检 HTTP200、单一 H1、canonical 自指）。
- 索引：commit `3d209ebedc3ef825fb215b48454fdd477868f9f9`；回归测试 `tests_js/metric-credit-attribution.test.js`（纳入 `npm run test:city-data` 与 release gate）。
- 最接近的前置物：`/city-official-facts-2025.json` 的 `policy` 与 41 城 `sources`/`source_note`/`source_level`（政策声明与来源记录，**不是**字段级口径定义）。
- 硬约束：不得新增跨城市可比对指标，不得混用「市辖区」与「全市」口径，不得写入未经核实或推测生成的数据。

## 9. 回滚与证据凭证
- 代码：本轮**无功能代码提交**，基准 `edf033fa19450b56b8a610012628b3429a8cced2`；状态文件同步提交 `97d04a9`（release gate `49056492171` success）及随后一次状态补记仅改 `ops/current_state.md`，均由部署器按精确 SHA 发布；最终线上 SHA、CI 结论与公网 `/api/health` 回读以当日唯一运营评论 §6 为准。回滚命令 `git revert <状态同步提交 SHA>`（回滚提交同样需通过 release gate 才生效）。`cdnPendingPaths=[]`。**注意**：`deployer_state_final_raw.txt` 主体是 12-12 部署状态，不能单独作为 12-13 代码发布证据。
- 数据：`/root/yiju-ops-snapshots/2026-12-13/city_images_before_20261213.json`（5 条完整记录，SHA256 `556d263a…`）+ `rollback_20261213_guarded.sql`（SHA256 `678272d2…`，含 `updated_at` 恢复与 `id+image_url+tags` 守卫）；本机 `artifacts/2026-12-13/` 有副本，双端哈希 `all_byte_identical=true`。演练仅内存副本、未触碰生产。未触发回滚。
- 红线核对（12-13）：5 条记录 / 5 城 < 10 城 / 50 条；未改 schema/migrations/auth/scoring/robots.txt 或部署配置；未删除或变更已收录 URL；未读取会话令牌、未导出凭据值。`city_images.tags` 为图片元数据，仅被前台 `licensedCredit()` 消费，非评分/权限字段。
- 独立复核：无历史上下文只读子代理挑 S1–S14；真问题 3 项已处理（S1 回滚漏 `updated_at` → 已修并重演练；S2 写入脚本未绑定 `gate_pass` → 本轮以 `transfer_url_crosscheck.json` 事后闭合、下轮用 `apply_image_transfer_hardened_TEMPLATE_NOT_EXECUTED.py` 前置断言；S3 TOCTOU 窗口 → 单写者低风险，写入模板已改为锁内复核）。证据链补强：移动端覆盖 5/5 城、补标签因果复现、派生结论可复现脚本 `evidence_repro.py`（`all_reproducible=true`）、双端哈希结论。
- 原始证据目录：`artifacts/2026-12-13/`：巡检 `prod_audit_raw.json`、`prod_audit_final_raw.json`、`browser_audit_raw.json`、`postdeploy_readback.txt`；授权 `image_license_verify_raw.json`、`wikimedia_images_snapshot_1213.json`、`selected_transfer_plan.json`；图床 `r2_upload_raw.txt`、`r2_http_verify_raw.json`、`r2_verified_urls.json`；写入 `db_write_raw.txt`、`city_images_before_20261213.json`、`rollback_20261213_guarded.sql`、`rollback_drill.json`、`snapshot_copy_verify.json`；线上 `prod_image_transfer_verify_raw.json`、`credit_cause_repro.json`、`transfer_url_crosscheck.json`、`remaining_direct_links_after.json`、`previous_transfer_stability_1213.json`、`deployer_state_final_raw.txt`；复现 `evidence_repro.json`、`issue_comment_verify_1213.json`。
