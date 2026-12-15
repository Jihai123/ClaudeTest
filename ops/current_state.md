# 易居城市｜当前经营状态（唯一仓库状态文件）

> 权威总账：GitHub Issue #112 https://github.com/Jihai123/ClaudeTest/issues/112
> 本文件 ≤200 行，只维护未关闭项、观察项、近期索引与口径字典索引；完整日志/原始证据在总账评论与本地 `artifacts/<日期>/`。
> 最近更新：2026-12-15（北京时间，V2.1 长期自主经营第 4 轮）
> 12-15 补记：主线「城市内容与图片建设」；5 张授权图转存自有图床（5 城），4 张补齐许可标签使前台渲染协议链接；独立只读复核 S1/S2/S4 已处置，S3 列下轮模板修正项。
> 分支：`claude/livable-cities-ranking-0112UFYCzLLMXat6n8Tjc83c`（仓库默认分支）
> 初始化基准 `d2e353adb2fd30a120a9134296d0d3c54dc7401b`；初始化提交 `b72a7d656bf17e4469b612a3c8ca74c64ece7ad1`

## 0. 规则版本与冲突处理
- 最新有效规则：V2.1「易居城市自主运营负责人」（2026-12-11 下发）。GPT 已退出审核；长期持续经营、无固定截止日；自主决策、执行、证据化自审、验收、修复。
- #112 正文标题「30天经营期 2026-11-11—12-10」为旧版；V2.1 为负责人最新明确授权，优先恢复经营，不等于绕过红线。
- 当日主线（1 个做透）：**城市内容与图片建设**。今日顺延：产品体验改进、SEO 增长专项（冷却期内）、竞品研究落地（12-11 周度已交付 C1–C6，7 日内不重复）。
- 幂等：同一北京日期只维护一条运营评论；12-15 新建一条（12-11 `7612073425`、12-12 `7642212172`、12-13 `7664470478` 保留不动）。
- 审批授权（12-11 16:57）：负责人授权代行高风险红线中的人工审批环节，前提为快照、可执行回滚、测试与证据齐备；**不解除**绝对禁止项。本轮未触发红线，无需代行审批。
- 追加授权（12-11 17:58）：CF Zone 与 GSC / 百度 / Bing 只读权限已授予，但本机与生产均无凭据落地，且禁止读取浏览器会话令牌 → 记为数据缺口，不因该项停滞。

## 1. 未关闭 P0 / P1
| ID | 级别 | 问题 | 状态 | 证据 | 下一步最小动作 |
|---|---|---|---|---|---|
| P0 | — | 12-15 写前/写后巡检均未发现线上故障、核心接口不可用或大面积数据错误 | 无 P0 | `prod_audit_raw.json`、`prod_audit_final_raw.json` | 继续每日巡检 |
| P1-03 | P1 | Wikimedia 防盗链直链未转存。累计已处理 14 张（12-12 4 + 12-13 5 + 12-15 5），**剩余 10 张 / 9 城**；`city_images` 无 `source_url` 字段（schema 变更属红线，不做） | **部分 VERIFIED**（14 张已上线） | `remaining_direct_links_after.json`、`r2_http_verify_raw.json`、`db_write_raw.txt` | 下轮分批转存仍守 10 城/50 条红线；写入模板先修 S3 的 CC0 标签生成缺陷与恒真断言 |
| P1-04 | P1 | 561 城详情页静态 HTML 共用 Title、静态 canonical `href=""`；带 query 时运行时 canonical 带入参数；`id=999999` 软 404 | PENDING（14 天冷却期内不动） | `prod_audit_raw.json`、`browser_audit_raw.json` | 需服务端预渲染，2026-12-25 后评估 |
| P1-05 | P1 | `/api/cities/1003` evaluation「浙商之源就在衡州」（衡州为衡阳古称，与浙江衢州不符） | BLOCKED（字段审批） | `prod_audit_raw.json` 12-15 复验 `has_hengzhou_wording=true` | 走字段审批提案（CAS / 两独立来源），禁止直改生产 SQLite 字段 |
| P1-06 | P1 | 线上 `/robots.txt` 由 Cloudflare 托管，第 80–81 行 `Baiduspider / Disallow: /` | BLOCKED（无 CF 凭据） | `prod_audit_raw.json` 12-15 复验 `baiduspider_disallow_all=true` | 有凭据后改托管规则；源站改动无效 |
| P1-08 | P1 | sitemap 561 详情页含 #147 待核 ID 1023/1087；薄内容准入门槛未逐页核验 | PENDING | `prod_audit_raw.json`（568 loc / 561 详情 / 两 ID 均在） | 变更已收录 URL 属红线，须快照 + 回滚 + 已测试 301 方案 |
| ~~发布指纹~~ | — | **已关闭（12-12 VERIFIED）**：`release_sha=null` 根因为备份布局不匹配；12-15 公网回读 `0fa3b35…` 一致，无回归 | VERIFIED（已上线） | 写前/写后巡检 health | 无需后续动作 |

## 2. 历史未完成 / 阻塞项（继承，未虚构为成果）
- 生产基线：运行目录 `/www/wwwroot/yijucity/ClaudeTest`，部署器每 10 分钟按精确 SHA 发布；开工与收尾 `/api/health release_sha=0fa3b357…`（12-13 最终发布），本轮无功能代码变更。84 项生产改动全部保留，禁止 `reset/clean`；两份 `PROTECTED_DATA` 不进 Git、部署跳过。
- 搜索平台数据缺口：曝光/点击/CTR/关键词/收录/转化仍 **UNKNOWN**，不虚构数值。
- 12-14 公开评论流无运营评论（本自动化上一轮未产生记录），原因未查，不推断为成功执行；12-07—12-10 同类情况仍未查。
- 11-29 误重复评论 `7250295293` 仍在（历史遗留，删除受并发会话失效阻断）。
- 12-03—12-06 新增事实均为 evidence-only（原城市字段零变更）；如需前台数值展示须走字段审批门禁。
- 并行定时任务 `86d80f50`「30天自闭环」11:30 仍 ACTIVE，与本任务并行；**未擅自修改自动化配置**，等待负责人一句话确认是否暂停。
- 前台 `licensedCredit()` 仅识别 `cc-by(-sa)?-<版本>` 标签；CC0 图片（剩余池含 1719/1723）无法渲染协议链接，只能显示「协议信息待核实」。属既有实现限制，非本轮故障，下轮若处理 CC0 图片需先评估该展示口径。

## 3. 观察期实验与到期日
- **SEO 冷却期（到期 2026-12-25）**：首页内容结构/脚本版本号、详情页新增字典页内链、字典页 Title/H1 到期前禁止再改（P0 故障除外）。12-15 未触碰。
- **PENDING（效果观察，到期 2026-12-25）**：12-05 / 12-06 各 6 个 IndexNow URL，GSC 不可得无法评估；到期仍无真实数据则标「无法验证」并淘汰「以提交次数等同增长」策略。
- **PENDING（准入门槛观察）**：P1-04/P1-08 若修复需观察 14 天并以收录数据验证，未到期不得宣称增长。
- **PENDING（稳定性观察，到期 2026-12-19）**：12-12 转存 4 图；12-15 复核 4/4 HTTP200 且 SHA256 一致，未到期不作效果结论。
- **PENDING（稳定性观察，到期 2026-12-20）**：12-13 转存 5 图；12-15 复核 5/5 HTTP200 且 SHA256 一致，未到期不作效果结论。
- **PENDING（稳定性观察，到期 2026-12-22）**：12-15 转存 5 图，7 天内复核 HTTP200、前台署名与详情页无回归；非流量实验，不得宣称增长效果。

## 4. 近期已完成事项索引（仅索引）
| 日期 | 总账评论 / commit | 摘要 |
|---|---|---|
| 2026-12-15 | 当日唯一评论；状态文件同步 | 5 张授权图转存 + 4 张许可标签闭环 + 独立复核问题处置 |
| 2026-12-13 | `7664470478`；`0fa3b35` | 5 张授权图转存 + 3 张许可标签补齐 + 回滚完整性与证据链加固 |
| 2026-12-12 | `7642212172`；`edf033f` | 4 张授权图转存 + 发布指纹回归修复 + CI 回归覆盖 |
| 2026-12-11 | `7612073425`；`3d209eb`→`bf0a6b2` | 恢复受控发布、口径字典、前台署名、周度竞品研究 C1–C6 |
| 2026-12-06 及以前 | `7451048495` 等 | 自闭环阶段与候选证据包阶段，见 #112 正文 D16 看板 |

## 5. 本轮（2026-12-15）成果状态
- VERIFIED｜每日质量巡检：写前 17/17 HTTP200（846—4031ms）、写后 17/17（958—3035ms）；桌面 1365×900 与移动 390×844 真实 Chrome 首页换批/搜索/诚实标注全通过，**首页两视口** `console_errors=0`、`http>=400=[]`；精选 9 城无 1023/1087；facts 41 城；sitemap 568/561。证据 `prod_audit_raw.json`、`prod_audit_final_raw.json`、`browser_audit_raw.json`。详情页历史噪声不计 P0：灯箱占位 `<img src="">`、`favicon.ico` 404、`id=999999` 软 404。
- VERIFIED｜城市图片建设（5 张 / 5 城）：Commons API 对 8 个候选逐张核验作者/协议/许可 URL/原始来源路径/官方缩略图，8/8 过门槛；选 1712/1088 三明、1715/1399 玉溪、1717/1309 湘潭、1718/1362 黄冈、1724/1009 保定，取官方 1920px 档缩略图经站内 `/api/upload` 转存 `cityimg.zhibeimao.com`。5/5 HTTP200、`image/jpeg`、字节 SHA256 与已核验缩略图一致、短边 1280—1440px（**门槛为 min(size)>=800，非 1280**）、单图 389,120—1,004,132 字节。证据 `image_license_verify_raw.json`、`r2_http_verify_raw.json`、`r2_upload_raw.txt`、`selected_transfer_plan.json`、`upload_trace_1215.txt`。
- VERIFIED｜前台协议署名闭环：4 张补齐/追加许可标签（1712、1717、1718 `cc-by-sa-4.0`；1715 `cc-by-sa-3.0`），使生产 `licensedCredit()` 从「协议信息待核实」改为渲染对应 `CC BY-SA 4.0 / 3.0 授权条款` 链接；1724 已有合规标签未变。5 城线上 API 均 `r2_url_present=true`、`tags_expected=true`、`alt_text_unchanged=true`、`status=approved`；5 个桌面详情页 `broken=0`、署名块与协议链接正确；5 城移动 390×844 无横向溢出、署名与协议链接在场。证据 `prod_image_transfer_verify_raw.json`、`credit_cause_repro.json`（**函数级复现，非写前截图**）、`transfer_url_crosscheck.json`。
- VERIFIED｜写入与回滚完备：5 条记录 / 5 城事务写入；写入脚本前置绑定 `gate_pass`/字节一致/分辨率/协议断言并在 `BEGIN IMMEDIATE` 锁内复核快照；写入前快照 + 守卫回滚 SQL + 内存副本演练（5 行 22 字段全复原，含 `updated_at` 与 4 个 tags 变更）。独立复核 S4 后补 `rollback_1215_exec.py`（逐语句 `rowcount==1` 断言、不匹配即 ROLLBACK）：`--check-only` 5/5 守卫实时匹配、`--drill` 5/5 行复原，均不触碰生产。证据 `city_images_before_20261215.json`、`rollback_20261215_guarded.sql`、`rollback_drill.json`、`rollback_guard_live_check.json`、`rollback_exec_drill.json`、`db_write_raw.txt`。
- VERIFIED｜证据可复现：`evidence_repro.py` 18 项选定检查 `all_reproducible=true`；`credit_cause_repro.js` `all_closed=true`；9 张历史转存图稳定性复核 9/9 HTTP200 且 SHA256 一致（未到期，仅无回归证据）；剩余直链精确 10 张 / 9 城（15−5 集合算术成立）。证据 `evidence_repro.json`、`pending_stability_1215.json`、`remaining_direct_links_after.json`、`snapshot_copy_verify.json`。
- 本轮**未**新增城市数据/事实、**未**改评分/字段结构/权限/robots/sitemap/canonical、**未**做功能代码发布（`release_sha` 仍 `0fa3b35…`）、**未**提交 IndexNow、**未**做产品体验或 SEO 改动、**未**读取会话令牌或导出凭据值。

## 6. 数据缺口、边界与今日顺延
- 流量与收录数据 UNKNOWN（GSC / 百度 / Bing 无凭据落地）；CF Zone 规则改动仍无实际凭据。生产发布通道正常但本轮无功能代码发布。
- 今日顺延｜产品体验改进：巡检未发现明确转化阻塞或真实数据异常，按克制原则不立项。
- 今日顺延｜SEO 增长专项：14 天冷却期至 2026-12-25，且无真实数据支持新立项；不做无依据提交。
- 今日顺延｜竞品研究落地：12-11 周度研究已交付 C1–C6 可执行候选，7 日内不重复执行（12-18 后可再评估）。
- 仍禁止：绕开部署器直接 SSH 改生产 tracked 文件、字典建立前新增跨城可比指标、混用市辖区/全市口径、写入未核实数据。

## 7. 竞争力研究落地（2026-12-11 周度 → 候选优化项，仍有效）
| 编号 | 优先级 | 候选优化项 | 前置 / 红线 | 状态 |
|---|---|---|---|---|
| C1 | P1 | 详情页静态渲染「数据年份 + 来源层级 + 统计口径 + 采集时间」 | 冷却期至 2026-12-25 | PENDING(冷却期) |
| C2 | P1 | 建立《核心指标口径字典》页面与仓库文档 | 已完成上线 | VERIFIED |
| C3 | P2 | 城市卡片增加「适合人群/场景标签」+ 已核验事实摘要 | 须先口径对齐 | PENDING |
| C4 | P2 | 增加「数据方法论 / 评分说明」公开页 | 只做说明，不改评分规则 | PENDING |
| C5 | P2 | 前台可见图片署名 + 自有图床转存 | 署名已上线；累计转存 14 张（4+5+5），7 张补齐协议链接 | 部分 VERIFIED / P1-03 PENDING |
| C6 | P3 | sitemap 薄内容准入治理 + 1023/1087 复核 | 变更已收录 URL 属红线，须快照/回滚/301 | PENDING |

## 8. 全站《核心指标口径字典》索引
- 权威源 `docs/metrics-dictionary.md` v1.0（生效 2026-12-11）；站内页 `https://yiju.zhibeimao.com/metric-dictionary.html`（12-15 巡检 HTTP200、单一 H1、canonical 自指）。
- 索引：commit `3d209ebedc3ef825fb215b48454fdd477868f9f9`；回归测试 `tests_js/metric-credit-attribution.test.js`（纳入 `npm run test:city-data` 与 release gate）。
- 最接近的前置物：`/city-official-facts-2025.json` 的 `policy` 与 41 城 `sources`/`source_note`/`source_level`（政策声明与来源记录，**不是**字段级口径定义）。
- 硬约束：不得新增跨城市可比对指标，不得混用「市辖区」与「全市」口径，不得写入未经核实或推测生成的数据。

## 9. 回滚与证据凭证
- 代码：本轮**无功能代码提交**，基准 `0fa3b35744e15f6b989744a7c3ec4ffa6b13fd1b`；状态文档同步提交经 release gate 后由部署器按精确 SHA 发布，最终线上 SHA 与公网 `/api/health` 回读以当日唯一运营评论 §6 为准。回滚命令 `git revert <状态同步提交 SHA>`（回滚提交同样需通过 release gate 才生效）。
- 数据：`/root/yiju-ops-snapshots/2026-12-15/city_images_before_20261215.json`（5 条完整记录，SHA256 `0f3376cd…`）+ `rollback_20261215_guarded.sql`（SHA256 `196e55c4…`，恢复 image_url/thumbnail_url/tags/updated_at 全部 4 个变更字段，带 `id+image_url+tags` 守卫）；本机 `artifacts/2026-12-15/` 有副本，双端哈希 `all_byte_identical=true`。演练仅内存副本、未触碰生产。未触发回滚。可执行入口 `rollback_1215_exec.py`（默认只读；真实回滚需显式 `--execute` 与人工动作）。
- 红线核对（12-15）：5 条记录 / 5 城 < 10 城 / 50 条；未改 schema/migrations/auth/scoring/robots.txt 或部署配置；未删除或变更已收录 URL；未读取会话令牌、未导出凭据值。`city_images.tags` 为图片元数据，仅被前台 `licensedCredit()` 消费，非评分/权限字段。
- 独立复核：无执行历史上下文只读子代理挑 S1–S14。真问题已处置：S1/S2 清理两个未执行且带错误 ID/陈述的残留脚本；S4 补带 rowcount 断言的回滚入口并做实时守卫校验；S8 补 `upload_trace_1215.txt`；S5/S6/S7/S10/S14 收窄口径（0 控制台错误仅首页两视口、可复现范围为 18 项选定检查、门槛 min>=800、因果链为函数级复现、演练用合成时间戳）；S9 由本轮日报/状态文件/回读闭环。S3（写入脚本恒真断言、CC0 标签生成缺陷）本轮未触发，列为下轮模板修正项，不宣称「脚本无缺陷」。S11–S13 为复核确认无误或误报，不计故障。
- 熔断：**未触发**。两次本地证据脚本调试与一次 CDP 首次启动失败均在第二次成功，非「同一故障连续 2 次自动修复仍未通过」；所有 BLOCKED 均为外部权限/审批缺口。
