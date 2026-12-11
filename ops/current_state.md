# 易居城市｜当前经营状态（唯一仓库状态文件）

> 权威总账：GitHub Issue #112 https://github.com/Jihai123/ClaudeTest/issues/112
> 本文件 ≤200 行，只维护未关闭项、观察项、近期索引与口径字典索引；完整日志/原始证据在总账评论。
> 最近更新：2026-12-11（北京时间，V2.1 长期自主经营首轮初始化 + 独立只读复核后修订）
> 16:57 补记：负责人授权代行人工审批；只读复核更正 5 项（总账当日评论 §11），生产通道可用但现场基线待确认。
> 17:16 补记：溯源上一任运营，三项生产基线疑问已自答；定位 `release_sha=null` 根因为部署器 `BLOCKED_SHA`；恢复 P1-06（16:57 的撤回为误判）。
> 分支：`claude/livable-cities-ranking-0112UFYCzLLMXat6n8Tjc83c`（仓库默认分支）
> 初始化基准 commit SHA：`d2e353adb2fd30a120a9134296d0d3c54dc7401b`；初始化提交 `b72a7d656bf17e4469b612a3c8ca74c64ece7ad1`

## 0. 规则版本与冲突处理
- 最新有效规则：V2.1「易居城市自主运营负责人」（2026-12-11 下发）。GPT 已退出审核；长期持续经营、无固定截止日；WorkBuddy 自主决策、执行、证据化自审、验收、修复。
- 冲突：#112 正文标题写「30天经营期 2026-11-11—12-10」，当日 14:16 评论 `7612073425` 据经营期结束做「收官只读审计」。V2.1 为负责人最新明确授权，优先恢复经营；但恢复经营不等于绕过红线或允许无凭据写入生产。
- 当日主线（聚焦 2 个）：① SEO 增长专项（技术缺陷审计与立项）；② 竞争力研究落地。顺延：城市内容与图片建设、产品体验改进（原因见 §6）。
- 幂等：同一北京日期只维护一条运营评论；12-11 已存在 `7612073425`，本轮**编辑同一条**，不新增第二条。
- 审批授权（2026-12-11 16:57 CST）：负责人明确「我授权你代替我进行审批」。高风险红线中的人工审批环节由本运营负责人代行，前提仍是快照、可执行回滚、测试与证据齐备；**不解除**绝对禁止项（浏览器会话令牌、scoring/schema/auth、删除已收录 URL 无 301、虚构数据）。

## 1. 未关闭 P0 / P1

| ID | 级别 | 问题 | 首次发现 | 状态 | 证据 | 下一步最小动作 |
|---|---|---|---|---|---|---|
| P0 | — | 今日巡检未发现线上故障、核心接口不可用或大面积数据错误 | 2026-12-11 | 无 P0 | prod_audit_raw.json | 继续每日巡检 |
| P1-01 | P1 | `release_sha=null` 根因已定位：生产自动部署器 `/root/yiju-autodeploy.py`（root cron 每 10 分钟）自 12-04 的 `d2e353a` 起持续 `BLOCKED_SHA`，错误固定为「Deployed tracked file has new local edits; refusing to overwrite: public/city-evidence-explorer.js」，今日 `5e55e80` 仍被拒。生产 HEAD `2c34c3f`(11-11) 与仓库分叉 | 历史遗留 | BLOCKED（部署器冲突未归并） | `prod_forensics_1716.txt`（status.json + cron.log）、`docs/operations/production-13-file-reconciliation.md` | 按受控切换流程归并该文件的生产独有改动 → 精确 SHA release gate → staging 演练 → 公网精确 SHA 回读 |
| P1-02 | P1 | CC BY-SA / CC BY 图片署名**仅存于 `<img alt>`**，前台正文不可见：4 城 `visible_attribution` 六项全 false；1003 详情页 `figcaption_count=0`、无 img title。违反 V2.1 第四节 | 2026-12-11 新发现 | BLOCKED | browser_detail_focus_raw.json、focus2_raw.json | 生产前端渲染可见署名+协议，带回滚 |
| P1-03 | P1 | 历史授权图仍用 `upload.wikimedia.org` 第三方直链，未转存自有图床，违反 V2.1 图片防失效要求 | 2026-12-11 新发现 | BLOCKED | focus2_raw.json | 转存自有图床 + HTTP200/分辨率校验 |
| P1-04 | P1 | 561 个城市详情页静态 HTML 共用 Title「城市详情 - 宜居城市指南」、无 meta description、canonical `href=""`；运行时 JS 才改写为城市专属 Title 与自指 canonical。不执行 JS 的爬虫只会看到重复 Title 与空 canonical | 2026-12-11 新发现 | BLOCKED | seo_audit_raw.json、browser_audit_v2_raw.json | 静态化 Title/Description/Canonical；属全站模板改动，需测试+审查+独立环境验证+生产发布 |
| P1-05 | P1 | `/api/cities/1003` evaluation「浙商之源就在衡州」，衡州为衡阳古称，与浙江衢州不符 | 2026-12-06 | BLOCKED | prod_audit_raw.json、browser_audit_v2_raw.json | 走字段审批提案（CAS/两独立来源），禁止直改生产 SQLite |
| P1-06 | P1 | **恢复为真实缺陷**：线上 `/robots.txt` 由 Cloudflare 托管返回，第 80–81 行 `User-agent: Baiduspider / Disallow: /`；源站 `public/robots.txt` 的 `Allow: /` + `Crawl-delay: 1` 只是拼接在后（第 152 行起）。16:57 仅看源站文件就宣布「误报」是误判，已撤回该撤回 | 历史遗留 | BLOCKED（人工审批已授权代行，需 CF Zone 权限） | `prod_forensics_1716.txt`（线上 robots 全文 + 响应头 `server: cloudflare`） | 源站改动无法影响 CF 托管版本，须 Cloudflare Zone/规则权限；改 robots 属高风险红线 |
| P1-07 | P1 | 全站《核心指标口径字典》尚未建立（除本文件外仓库无独立字典文件；线上 3 个候选 URL 均 404） | 2026-12-11 新发现 | PENDING | §8、dictionary_probe.txt | 建立字段级口径定义后再新增跨城可比指标 |
| P1-08 | P1 | sitemap 的 561 个城市详情页含 #147 待核 ID 1023/1087；薄内容准入门槛未逐页核验 | 2026-12-11 新发现 | BLOCKED（生产基线待确认） | seo_audit_raw.json、data_consistency.txt | 人工审批已由负责人授权代行；仍需逐页核验完整度、快照与可执行回滚 |

## 2. 历史未完成 / 阻塞项（继承，未虚构为成果）
- 生产 git 与仓库分叉（17:16 溯源完成）：运行目录 `/www/wwwroot/yijucity/ClaudeTest`（pid 25255 监听 3007），HEAD `2c34c3f`(11-11)、**84 个未提交改动**。**84 项均为有意保留**：`docs/operations/production-13-file-reconciliation.md` 与 `controlled-patch-retirement.md` 记载「13 文件生产补丁 + 4 个 tracked 改动 + 40 项同名 untracked 资产 + 196 条 SHA256 基线」，明确禁止 `reset/clean` 或覆盖两份生产独有数据；上一任运营 12-02—12-06 的服务器直改亦留 `.bak-时间戳` 备份。权威库为 `DB_PATH=./database.sqlite` → `ClaudeTest/database.sqlite`（561 城，17:04 仍在写）；其余 4 份为 2025 年旧备份（627 城/空库），非线上。并行写入者：root cron 每 10 分钟 `yiju-autodeploy.py --once`（当前 BLOCKED_SHA，不写生产）；近 30 小时 `public/server` 文件变更数 = 0。
- GSC / OpenSEO 连接器不可得：曝光、点击、关键词、页面收录、转化均 **UNKNOWN**，不虚构数值。
- 2026-12-07—12-10 公开评论流无新增运营评论，原因未查，不推断为成功执行。
- 11-29 误重复评论 `7250295293` 仍在（历史遗留，删除受并发会话失效阻断）。
- 12-03—12-06 各批新增事实均为 evidence-only，**指数据库原城市字段零变更**（事实 JSON 与静态图片资源写入不在此列）；如需前台数值展示须走字段审批门禁。
- 12-06 发现的 1003 跨城文案错误至今未修（见 P1-05）。

## 3. 观察期实验与到期日
- 本轮**未**修改任何页面 Title / H1 / 核心内容结构 / 内链策略 → 无新增 14 天冷却期记录。
- 既有内容结构改动：12-05 首页预算筛选诚实标注、12-06 Hero 快捷筛选诚实标注，本轮复核仍在线（`quick-tag-note`×2、`budget-note`×2、「历史区间·待核实」×4）。若再次调整，须按 V2.1 登记冷却到期日。
- PENDING（效果观察）：12-05 / 12-06 各提交 6 个 IndexNow URL，因 GSC 不可得无法评估真实收录与流量效果；**观察到期日 2026-12-25**。到期仍无真实数据则标记「无法验证」并淘汰「以提交次数等同增长」的策略。
- PENDING（准入门槛观察）：P1-04/P1-08 的技术缺陷若修复，需观察 14 天并以 GSC/收录数据验证，未到期不得宣称增长。

## 4. 近期已完成事项索引（仅索引，非本轮新增）
| 日期 | 总账评论 | 摘要 |
|---|---|---|
| 2026-12-11 14:16 | `7612073425` | 经营期后收官只读审计（本轮幂等更新为当日唯一运营评论） |
| 2026-12-06 | `7451048495` | 4 城 24 事实、5 张授权图、Hero 快捷筛选诚实标注、IndexNow |
| 2026-12-05 | `7431598659` | 4 城 24 事实、5 张授权图、首页预算诚实标注、IndexNow |
| 2026-12-04 | `7404977554` | 自闭环第 2 日：4 城事实、4 图、PR#201 体验改进、IndexNow |
| 2026-12-03 | `7367193853` | 自闭环第 1 日：GPT 退出审核后的首次生产写入 |
| 2026-12-01/02、11-27—30 | `7300003872` 等 | 候选证据包阶段（未改生产） |
| 2026-11-23 及以前 | D16 看板 | 见 #112 正文，EXIT_GATE_FAIL 状态保留 |

## 5. 本轮（2026-12-11）成果状态
- VERIFIED｜每日质量巡检：14/14 核心 URL HTTP200（1.126—2.572s）；桌面 1365×900 真实 Chrome 换批 ID 变化、搜索命中、21/21 图加载、诚实标注在场；移动 390×844 换批/搜索/诚实标注通过、`total=21 / loaded=16 / broken=0`（懒加载）；**首页两视口** `console_errors=0`、`http>=400=[]`；精选 9 城无 1023/1087（以 `data_consistency.txt` 为准）；facts 41 城；sitemap 共 **568 个 loc，其中 561 个城市详情页**（`city_detail_count`/`unique_city_ids`）。证据：`prod_audit_raw.json`、`browser_audit_v2_raw.json`、`seo_audit_raw.json`、`data_consistency.txt`。
- VERIFIED｜SEO 技术缺陷审计：见 P1-04/06/08、§6 及 `seo_audit_raw.json`，均为只读实测。
- VERIFIED｜竞争力研究：4 站研究 → §7 六项可执行候选（非纯报告）；工具返回原文摘录见 `competitor_research_raw.md`，未实施、未上线。
- VERIFIED｜状态文件初始化并提交（本文件，93 行），含基准 SHA 与可执行回滚命令；独立只读复核后已按 §5 末「复核修订」逐条修正。
- 说明｜当日唯一运营评论的幂等编辑与无缓存回读凭证记录在总账当日评论；本文件不对自身写入动作自标 VERIFIED，避免循环自证。
- 纠正的误报（不计故障、不计成果）：① 详情页 `broken=1` 实为灯箱占位 `<img id="lightboxImage" src="">`，非破损图片（`focus2_raw.json`）；② 一次独立一致性探测因未带 User-Agent 得到 `HTTP 403`，带 UA 后 `HTTP 200`（`api_ua_probe.txt`）——巡检脚本本身始终带 UA，14/14 巡检结果不受影响；③ 带 `_cb` 调试参数时运行时 canonical 会带入该参数，裸 URL 复验 canonical 自指正确（`browser_audit_raw.json` 与 `browser_audit_v2_raw.json`）；④ 详情页探测出现 `favicon.ico` 404 与 `id=999999` 的 API 4xx（`browser_audit_v2_raw.json` details），非首页资源、未计入 P0，软 404 已列 P1-04 关联项。
- 独立复核修订记录：复核员指出 S1（竞品研究无落盘证据）、S2（提前宣称评论已更新为 VERIFIED）、S3（403 描述未落盘）、S4（桌面/移动图片数混写）、S5（sitemap 总 URL 写成 561）、S6（0 个 4xx 以偏概全）、S7—S12（证据目录/回滚 SHA/figcaption 覆盖/证据引用/措辞）。已补 `competitor_research_raw.md`、`api_ua_probe.txt`、`dictionary_probe.txt`，逐条修正本文件；S2 改为不自指 VERIFIED。复核判定安全边界（B）与流量数据诚实性（D）无误。
- BLOCKED / 顺延：见 §1、§6。本轮**未**写生产数据、图片、代码，**未**提交 IndexNow，**未**改 robots/sitemap/canonical，**未**触碰评分/权限/字段/付费服务。
- 更正链（不计成果）：16:57 撤回「无发布通道」成立；但同批把 P1-06 判为误报**是误判**，17:16 已用线上 CF robots 全文恢复。教训：源站文件 ≠ CDN 返回内容，SEO 结论必须以公网 cache-bust 响应为准。详见总账 §12。

## 6. 数据缺口、边界与今日顺延
- 生产写入通道（17:16 最终结论）：`aeos-prod` SSH 可用；上一轮「无发布通道」与 16:57「需负责人确认三项」均已由溯源自答，**不再需要用户拍板**。真正阻塞是部署器 `BLOCKED_SHA`：`public/city-evidence-explorer.js` 的生产独有本地改动触发「拒绝覆盖」，导致精确 SHA release gate 无法通过、`release_sha` 长期为 null。恢复发布必须走 `docs/operations/` 的受控切换（排他锁 → 196 项基线核对 → 私有清单与 mode 文件 → 精确 SHA push gate → staging 演练 → 公网 smoke），属部署/基础架构配置变更红线，人工审批已由负责人代行但独立复审与测试不可省略。**不得绕开部署器直接 SSH 改生产文件**——那正是上一任造成基线分裂的做法。仍禁止读取浏览器会话令牌、未提取 adminToken。
- 流量数据：GSC/OpenSEO 不可得，曝光/点击/CTR/关键词/收录/转化 UNKNOWN；Bing `site:` 历史基线未见本站，提交不等于收录。
- 今日顺延｜城市内容与图片建设：无合规生产写入通道，且新发现历史图片需先整改署名可见性与图床转存（P1-02/03），在此之前新增图片会放大合规缺口。
- 今日顺延｜产品体验改进：巡检未发现新的转化阻塞或真实数据异常，按克制原则不立项、不做无意义视觉微调。
- 今日未做 IndexNow：本轮零页面变更、无新增有源城市/图片，且无 GSC 效果闭环，避免无依据动作与把提交次数当增长。

## 7. 竞争力研究落地（2026-12-11，周度）→ 可执行候选优化项（排定优先级）
研究样本与数值均取自 `competitor_research_raw.md`（工具返回原文摘录）：17you 旅居城市库（24 座城市 · 2 个地区）、栖居罗盘 Habitat Compass（270 城 / 65 国，数据更新于 2026-11）、CostLiving.org（BEA 2024 口径，updated November 2026）、法拉盛指数回国养老 30 强。
观察：竞品把「月成本 / 网速 / 均温 / 安全 / 适合人群」直接铺在列表卡片，决策信息密度高，但页面未见明确数据来源年份与口径标注；栖居罗盘与 CostLiving 强调数据快照日期与方法论透明页。易居已有 41 城有源事实集（`sources`/`source_note`/`source_level`）与六项核查清单，可信度基础更好，但前台不展示来源/年份/口径（`browser_detail_focus_raw.json`：`has_source_word=false`、`has_caliber=false`），首页租金统一「租金待核实」，决策密度低于竞品。

| 编号 | 优先级 | 候选优化项 | 依据 | 前置条件 / 红线 | 状态 |
|---|---|---|---|---|---|
| C1 | P1 | 详情页静态渲染「数据年份 + 来源层级 + 统计口径 + 采集时间」，复用现有 facts 字段，不新增未经核实数据 | 竞品透明度实践 | 部署器 BLOCKED_SHA 解除 + 受控发布；若改 Title/核心内容须登记 14 天冷却期 | BLOCKED(部署器冲突) |
| C2 | P1 | 建立《核心指标口径字典》页面与仓库文档，定义人口（全市/市辖区）、收入、医疗、气候、房价、交通口径与年份 | V2.1 硬性要求，当前缺失 | 口径定义需人工审定，禁止推测 | PENDING |
| C3 | P2 | 城市卡片增加「适合人群 / 场景标签」+ 已核验事实摘要，对标 17you 信息密度 | 竞品对照 | 须先完成 C2 口径对齐；禁止低成本噱头 | PENDING |
| C4 | P2 | 增加「数据方法论 / 评分说明」公开页，对标栖居罗盘与 CostLiving | 竞品对照 | 只做说明，不改评分规则 | PENDING |
| C5 | P2 | 前台可见图片署名与许可渲染 + 自有图床转存（生产 `IMAGE_UPLOAD_METHOD=r2`、R2 bucket/domain 已配置） | P1-02 / P1-03，V2.1 合规要求 | 部署器 BLOCKED_SHA 解除 + 受控发布 + 图片快照 + Cloudflare 缓存刷新 | BLOCKED(部署器冲突) |
| C6 | P3 | sitemap 薄内容准入治理 + 1023/1087 复核 | P1-08 | 变更已收录 URL 属红线，审批已授权代行，仍须受控发布/快照/回滚 | PENDING(待发布通道) |

## 8. 全站《核心指标口径字典》索引
- 状态：**尚未建立**。除本状态文件自身外，仓库无独立「口径字典 / 核心指标口径」文件；线上 `/metric-dictionary.html`、`/data-caliber.html`、`/core-metrics-dictionary.html` 均 HTTP404，`/verified-city-facts.html` HTTP200 但为事实核查页、非字典（`dictionary_probe.txt`，另经独立只读复核外部复验）。
- 现有最接近物：`/city-official-facts-2025.json` 的 `policy` 字段「本资料为独立来源事实集…不同统计口径不直接横向比较」及 41 城的 `sources`/`source_note`/`source_level`。这是政策声明与来源记录，**不是字段级口径定义**。
- 索引占位：C2 完成后在此登记字典 URL、commit SHA 与生效日期。
- 硬约束：字典建立前，不得新增跨城市可比对指标，不得混用「市辖区」与「全市」口径，不得写入未经核实或推测生成的数据。


## 10. 上一任运营溯源与并行任务（2026-12-11 17:16）
- 可访问其完整痕迹，但**不能与实例对话**（一次性自动化运行已结束）：本地记忆 `/home/fh/WorkBuddy/automation-2026-11-26-18-37-08/.workbuddy/memory/`（11-27—12-11 每日日志 + `automations/86d80f50-.../memory.md` 102 行）、历史会话、`#112` 的 63 条运营评论、服务器 `docs/operations/*.md`、`.bak-时间戳`、部署脚本与 crontab。
- 84 项改动归属：12-02 用户授权直连服务器后，上一任以「服务器独立维护 HTML」方式直改生产（12-02 删研发视角卡片、12-05 预算诚实标注、12-06 Hero 快捷筛选说明），每次留 `.bak-2026MMDD-HHMM` 与回滚命令；更早的 13 文件补丁由 `production-13-file-reconciliation.md` 归档。**全部有意保留，禁止清理或覆盖**。
- 并行定时任务（风险项）：`7c9a7cab-...`「宜居城市网站长期运营」每天 09:49 ACTIVE；`86d80f50-...`「易居30天自主运营-每日自闭环任务」每天 11:30 **仍 ACTIVE**，但其经营期已于 12-10 结束、12-11 已做收官审计 → 存在重复运营/重复写生产风险。建议暂停后者；暂停动作待负责人一句话确认，**本轮未擅自修改自动化配置**。
- 部署器状态（决定性）：`/root/yiju-autodeploy/status.json` = `BLOCKED_SHA`，sha `5e55e80...`，错误「Deployed tracked file has new local edits; refusing to overwrite: public/city-evidence-explorer.js」；cron.log 显示自 `d2e353a` 起每 10 分钟重复 NO_GO。近 30 小时 `public/server` 变更数 0，部署器未写入生产。
## 9. 回滚与证据凭证
- 本文件初始化基准 SHA：`d2e353adb2fd30a120a9134296d0d3c54dc7401b`；初始化提交 `b72a7d656bf17e4469b612a3c8ca74c64ece7ad1`。
- 可执行回滚：`git revert b72a7d656bf17e4469b612a3c8ca74c64ece7ad1`（回退初始化）；或 `git rm ops/current_state.md && git commit` 删除状态文件；随后用 GitHub API 带随机参数 + no-cache 回读确认。复核修订提交与当天评论写入凭证记录在总账当日评论。
- 本轮无生产数据/代码变更 → 无需数据修改前快照，未执行任何回滚。
- 本地原始证据目录：`artifacts/2026-12-11/`：`prod_audit_raw.json`、`browser_audit_raw.json`（v1，含 `_cb` canonical 原始记录）、`browser_audit_v2_raw.json`、`seo_audit_raw.json`、`browser_detail_focus_raw.json`、`focus2_raw.json`、`data_consistency.txt`、`api_ua_probe.txt`、`dictionary_probe.txt`、`competitor_research_raw.md`；线上原始结论同步于总账当日评论。
- 未触碰高风险量化红线：无批量数据更新、无 schema/auth/scoring/robots.txt/部署配置改动、无已收录 URL 删除或变更。
- 17:16 溯源原始证据落盘 `artifacts/2026-12-11/prod_forensics_1716.txt`（237 行，本地留存）：线上/源站 robots 全文、部署器目录与 `status.json`/`cron.log` 尾部、五份 `database.sqlite` 清单与城市数、crontab、进程、近 30 小时变更数；结论摘要同步于总账 §12。16:57 只读核查（SSH 认证、进程 cwd、生产 HEAD/dirty=84、线上 robots.txt、`.env` 键名与 `IMAGE_UPLOAD_METHOD=r2`、响应头 `server: cloudflare`、GitHub 连接器 `get_me=Jihai123`）命令与回显见总账 §11，证据仍有效；两次核查均未写生产、未导出任何凭据值。
