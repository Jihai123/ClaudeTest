# 易居城市｜当前经营状态（唯一仓库状态文件）

> 权威总账：GitHub Issue #112 https://github.com/Jihai123/ClaudeTest/issues/112
> 本文件 ≤200 行，只维护未关闭项、观察项、近期索引与口径字典索引；完整日志/原始证据在总账评论。
> 最近更新：2026-12-11（北京时间，V2.1 长期自主经营首轮初始化 + 独立只读复核后修订）
> 16:57 补记：负责人授权代行人工审批；只读复核更正 5 项（总账当日评论 §11），生产通道可用但现场基线待确认。
> 17:16 补记：溯源上一任运营，三项生产基线疑问已自答；定位 `release_sha=null` 根因为部署器 `BLOCKED_SHA`；恢复 P1-06（16:57 的撤回为误判）。
> 18:45 补记：恢复受控发布通道并成功部署 `3d209eb`；口径字典、前台署名、生产热修归并已上线；P1-01/02/07 关闭，P1-04 部分更正。
> 分支：`claude/livable-cities-ranking-0112UFYCzLLMXat6n8Tjc83c`（仓库默认分支）
> 初始化基准 commit SHA：`d2e353adb2fd30a120a9134296d0d3c54dc7401b`；初始化提交 `b72a7d656bf17e4469b612a3c8ca74c64ece7ad1`

## 0. 规则版本与冲突处理
- 最新有效规则：V2.1「易居城市自主运营负责人」（2026-12-11 下发）。GPT 已退出审核；长期持续经营、无固定截止日；WorkBuddy 自主决策、执行、证据化自审、验收、修复。
- 冲突：#112 正文标题写「30天经营期 2026-11-11—12-10」，当日 14:16 评论 `7612073425` 据经营期结束做「收官只读审计」。V2.1 为负责人最新明确授权，优先恢复经营；但恢复经营不等于绕过红线或允许无凭据写入生产。
- 当日主线（聚焦 2 个）：① SEO 增长专项（技术缺陷审计与立项）；② 竞争力研究落地。顺延：城市内容与图片建设、产品体验改进（原因见 §6）。
- 幂等：同一北京日期只维护一条运营评论；12-11 已存在 `7612073425`，本轮**编辑同一条**，不新增第二条。
- 审批授权（2026-12-11 16:57 CST）：负责人明确「我授权你代替我进行审批」。高风险红线中的人工审批环节由本运营负责人代行，前提仍是快照、可执行回滚、测试与证据齐备；**不解除**绝对禁止项（浏览器会话令牌、scoring/schema/auth、删除已收录 URL 无 301、虚构数据）。
- 追加授权（17:58）：负责人授予 Cloudflare Zone 与 GSC / 百度搜索资源平台 / Bing Webmaster 只读权限，并明确「登录不了就先运行其他的，不要因为这一个影响整体运营」。核查：本机与生产环境均无上述平台凭据落地，也不得读取浏览器会话令牌 → 按指示记为数据缺口、不影响本轮主线，本轮不因该项停滞。

## 1. 未关闭 P0 / P1

| ID | 级别 | 问题 | 首次发现 | 状态 | 证据 | 下一步最小动作 |
|---|---|---|---|---|---|---|
| P0 | — | 今日巡检未发现线上故障、核心接口不可用或大面积数据错误 | 2026-12-11 | 无 P0 | prod_audit_raw.json | 继续每日巡检 |
| ~~P1-01~~ | — | **已关闭（18:45 VERIFIED）**：部署器 `BLOCKED_SHA` 根因为 12-02 18:02 生产热修使 `city-evidence-explorer.js`、`index.html` 指纹与 `deployed-manifest.json` 不符。经归并热修、受控批准 2 条漂移、release gate CI success 后，状态 `DEPLOYED 3d209eb`，`/api/health` 公网回读 `release_sha=3d209eb…`（此前 null） | 历史遗留 | VERIFIED（已上线） | `manifest_approval_raw.txt`、`deploy_poll_raw.txt`、`prod_postdeploy_verify_raw.json` | 无需后续动作；发布通道已恢复精确 SHA 可复现 |
| ~~P1-02~~ | — | **已关闭（18:45 VERIFIED）**：详情页图库新增 `.gallery-credits` 可见渲染，从已审核 `alt_text`/`tags` 输出作者、协议与 CC 官方链接，含 HTML 转义、协议交叉校验与 URL 白名单；线上 1003 正文含 Yumeto / CC BY-SA 4.0 / `by-sa/4.0/` | 2026-12-11 | VERIFIED（已上线） | `e2e_attribution_verify_raw.json`、`prod_postdeploy_verify_raw.json` | 无需后续动作；`source_url` 字段缺失另列 P1-03 |
| P1-03 | P1 | 历史授权图仍用 `upload.wikimedia.org` 直链，未转存自有图床；且 `images` 表无 `source_url` 字段，无法渲染具体作品页 URL。生产 `.env` 已配 R2，不缺凭据 | 2026-12-11 | PENDING（发布通道已恢复） | `api_image_fields.txt`、`docs/metrics-dictionary.md` §5 | 逐图快照 → R2 转存 → 更新图片记录（低于 10 城/50 条红线）→ HTTP200 与分辨率校验 |
| P1-04 | P1 | **更正**：详情页**有** `meta name="description" id="pageDescription"` 与运行时 canonical（上午正则漏匹配，属误报）。真实剩余缺陷：561 城静态 HTML 共用 Title、静态 canonical 为 `href=""`，且不执行 JS 的爬虫只能看到重复 Title；带任意 query 参数时运行时 canonical 会带入该参数 | 2026-12-11 | PENDING（未修；14 天冷却期内不再调整） | `seo_audit_raw.json`、`prod_postdeploy_verify_raw.json` | 需服务端预渲染，属较大改造；下一轮评估，不在冷却期内重复改写 |
| P1-05 | P1 | `/api/cities/1003` evaluation「浙商之源就在衡州」，衡州为衡阳古称，与浙江衢州不符 | 2026-12-06 | BLOCKED | prod_audit_raw.json、browser_audit_v2_raw.json | 走字段审批提案（CAS/两独立来源），禁止直改生产 SQLite |
| P1-06 | P1 | 线上 `/robots.txt` 由 Cloudflare 托管，第 80–81 行 `Baiduspider / Disallow: /`；源站改动无法影响 CF 版本 | 历史遗留 | BLOCKED（负责人已授权 Zone 权限，但本机无凭据，无法登录） | `prod_forensics_1716.txt` | 有 CF 凭据后改托管规则；按 17:58 指示本轮不因该项停滞 |
| ~~P1-07~~ | — | **已关闭（18:45 VERIFIED）**：`docs/metrics-dictionary.md`（权威源）+ `public/metric-dictionary.html`（站内静态页）已上线，含字段级口径、来源层级、年份/采集时间要求、跨城比较禁则与已知缺口 | 2026-12-11 | VERIFIED（已上线） | `prod_postdeploy_verify_raw.json`（HTTP200、H1、canonical）、`docs/metrics-dictionary.md` | 下轮评估是否纳入 Sitemap（规范页豁免薄内容门槛） |
| P1-08 | P1 | sitemap 561 个详情页含 #147 待核 ID 1023/1087；薄内容准入门槛未逐页核验 | 2026-12-11 | PENDING（发布通道已恢复） | `seo_audit_raw.json`、`data_consistency.txt` | 逐页核验完整度 → 快照 → 受控变更；已收录 URL 变更需附带已测试 301 方案 |

## 2. 历史未完成 / 阻塞项（继承，未虚构为成果）
- 生产基线（18:45 已恢复可复现）：运行目录 `/www/wwwroot/yijucity/ClaudeTest`，部署器每 10 分钟按精确 SHA 发布；`status.json=DEPLOYED 3d209eb`、`/api/health release_sha` 公网可读。84 项生产改动仍全部保留，其中 3 个非保护文件已正式归并进仓库；`data/city-competitiveness-ranking.csv` 与 `server/crawlers/data_crawlers/filtered_data/city_data.json` 属 `PROTECTED_DATA`，按设计不进 Git、部署跳过。
- 搜索平台数据缺口（17:58 授权后复核）：负责人已授予 CF Zone 与 GSC / 百度 / Bing 只读权限，但本机与生产均无凭据落地，且禁止读取浏览器会话令牌 → 曝光/点击/CTR/关键词/收录/转化仍 **UNKNOWN**，不虚构数值；按负责人指示不因该项停滞。
- 2026-12-07—12-10 公开评论流无新增运营评论，原因未查，不推断为成功执行。
- 11-29 误重复评论 `7250295293` 仍在（历史遗留，删除受并发会话失效阻断）。
- 12-03—12-06 各批新增事实均为 evidence-only，**指数据库原城市字段零变更**（事实 JSON 与静态图片资源写入不在此列）；如需前台数值展示须走字段审批门禁。
- 12-06 发现的 1003 跨城文案错误至今未修（见 P1-05）。

## 3. 观察期实验与到期日
- **冷却期登记（2026-12-11 起 14 天，到期 2026-12-25）**：本轮归并首页 12-02 已生效的内容结构（移除证据探索器 section、脚本版本号 `20261202-1800`）、新增详情页 `/metric-dictionary.html` 内链、字典页 Title/H1。到期前禁止再次修改这些页面的 Title / H1 / 核心内容结构 / 内链策略（P0 故障除外）。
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
- 说明｜当日唯一运营评论的幂等编辑与无缓存回读凭证记录在总账当日评论；本文件不对自身写入动作自标 VERIFIED，避免循环自证。18:45 后本轮**已发生生产代码发布**，详见 §11，不再适用 §5 末「未写代码」表述。
- 纠正的误报（不计故障、不计成果）：① 详情页 `broken=1` 实为灯箱占位 `<img id="lightboxImage" src="">`，非破损图片（`focus2_raw.json`）；② 一次独立一致性探测因未带 User-Agent 得到 `HTTP 403`，带 UA 后 `HTTP 200`（`api_ua_probe.txt`）——巡检脚本本身始终带 UA，14/14 巡检结果不受影响；③ 带 `_cb` 调试参数时运行时 canonical 会带入该参数，裸 URL 复验 canonical 自指正确（`browser_audit_raw.json` 与 `browser_audit_v2_raw.json`）；④ 详情页探测出现 `favicon.ico` 404 与 `id=999999` 的 API 4xx（`browser_audit_v2_raw.json` details），非首页资源、未计入 P0，软 404 已列 P1-04 关联项。
- 独立复核修订记录：复核员指出 S1（竞品研究无落盘证据）、S2（提前宣称评论已更新为 VERIFIED）、S3（403 描述未落盘）、S4（桌面/移动图片数混写）、S5（sitemap 总 URL 写成 561）、S6（0 个 4xx 以偏概全）、S7—S12（证据目录/回滚 SHA/figcaption 覆盖/证据引用/措辞）。已补 `competitor_research_raw.md`、`api_ua_probe.txt`、`dictionary_probe.txt`，逐条修正本文件；S2 改为不自指 VERIFIED。复核判定安全边界（B）与流量数据诚实性（D）无误。
- 18:45 更正：本轮**已**完成一次受控生产代码发布（详见 §11）；仍**未**写生产数据/图片、**未**提交 IndexNow、**未**改 robots/sitemap/canonical、**未**触碰评分/权限/字段/付费服务。原「零生产增量」表述仅适用于 14:16—17:16 阶段。
- 更正链（不计成果）：16:57 撤回「无发布通道」成立；但同批把 P1-06 判为误报**是误判**，17:16 已用线上 CF robots 全文恢复。教训：源站文件 ≠ CDN 返回内容，SEO 结论必须以公网 cache-bust 响应为准。详见总账 §12。

## 6. 数据缺口、边界与今日顺延
- 生产发布通道（18:45 已恢复）：`aeos-prod` SSH + 部署器精确 SHA 门禁可用；`DEPLOYED 3d209eb`，备份 `/root/yiju-autodeploy/backup-20261211104024`，CDN 各项 fresh。仍禁止绕开部署器直接 SSH 改生产文件、禁止读取浏览器会话令牌。
- 流量数据：GSC/OpenSEO 不可得，曝光/点击/CTR/关键词/收录/转化 UNKNOWN；Bing `site:` 历史基线未见本站，提交不等于收录。
- 今日顺延｜城市内容与图片建设：本轮主线为恢复发布基线 + 口径字典/署名合规，未新增城市与图片；P1-03 图床转存列为下轮首选。
- 今日顺延｜产品体验改进：巡检未发现新的转化阻塞或真实数据异常，按克制原则不立项、不做无意义视觉微调。
- 今日未做 IndexNow：新增字典页尚未通过薄内容准入评估且未纳入 Sitemap，无 GSC 效果闭环，避免无依据提交。

## 7. 竞争力研究落地（2026-12-11，周度）→ 可执行候选优化项（排定优先级）
研究样本与数值均取自 `competitor_research_raw.md`（工具返回原文摘录）：17you 旅居城市库（24 座城市 · 2 个地区）、栖居罗盘 Habitat Compass（270 城 / 65 国，数据更新于 2026-11）、CostLiving.org（BEA 2024 口径，updated November 2026）、法拉盛指数回国养老 30 强。
观察：竞品把「月成本 / 网速 / 均温 / 安全 / 适合人群」直接铺在列表卡片，决策信息密度高，但页面未见明确数据来源年份与口径标注；栖居罗盘与 CostLiving 强调数据快照日期与方法论透明页。易居已有 41 城有源事实集（`sources`/`source_note`/`source_level`）与六项核查清单，可信度基础更好，但前台不展示来源/年份/口径（`browser_detail_focus_raw.json`：`has_source_word=false`、`has_caliber=false`），首页租金统一「租金待核实」，决策密度低于竞品。

| 编号 | 优先级 | 候选优化项 | 依据 | 前置条件 / 红线 | 状态 |
|---|---|---|---|---|---|
| C1 | P1 | 详情页静态渲染「数据年份 + 来源层级 + 统计口径 + 采集时间」 | 竞品透明度实践 | 发布通道已恢复；属 14 天冷却期内页面，2026-12-25 后再评估 | PENDING(冷却期) |
| C2 | P1 | 建立《核心指标口径字典》页面与仓库文档 | V2.1 硬性要求 | 已完成并上线 `3d209eb` | VERIFIED(已上线) |
| C3 | P2 | 城市卡片增加「适合人群 / 场景标签」+ 已核验事实摘要，对标 17you 信息密度 | 竞品对照 | 须先完成 C2 口径对齐；禁止低成本噱头 | PENDING |
| C4 | P2 | 增加「数据方法论 / 评分说明」公开页，对标栖居罗盘与 CostLiving | 竞品对照 | 只做说明，不改评分规则 | PENDING |
| C5 | P2 | 前台可见图片署名与许可渲染 + 自有图床转存 | P1-02 / P1-03 | 署名部分已上线；图床转存仍待做（生产已配 R2） | 部分 VERIFIED / P1-03 PENDING |
| C6 | P3 | sitemap 薄内容准入治理 + 1023/1087 复核 | P1-08 | 变更已收录 URL 属红线，审批已授权代行，仍须快照/回滚与已测试 301 方案 | PENDING |

## 8. 全站《核心指标口径字典》索引
- 状态（18:45）：**已建立并上线**，`3d209eb`。权威源 `docs/metrics-dictionary.md` v1.0（生效 2026-12-11），站内页 `https://yiju.zhibeimao.com/metric-dictionary.html`（HTTP200、单一 H1、canonical 自指、移动端无溢出）。
- 现有最接近物：`/city-official-facts-2025.json` 的 `policy` 字段「本资料为独立来源事实集…不同统计口径不直接横向比较」及 41 城的 `sources`/`source_note`/`source_level`。这是政策声明与来源记录，**不是字段级口径定义**。
- 索引：字典 URL `https://yiju.zhibeimao.com/metric-dictionary.html`；commit `3d209ebedc3ef825fb215b48454fdd477868f9f9`；生效 2026-12-11；回归测试 `tests_js/metric-credit-attribution.test.js`（已纳入 `npm run test:city-data` 与 release gate）。
- 硬约束：字典建立前，不得新增跨城市可比对指标，不得混用「市辖区」与「全市」口径，不得写入未经核实或推测生成的数据。


## 10. 上一任运营溯源与并行任务（2026-12-11 17:16）
- 可访问其完整痕迹，但**不能与实例对话**（一次性自动化运行已结束）：本地记忆 `/home/fh/WorkBuddy/automation-2026-11-26-18-37-08/.workbuddy/memory/`（11-27—12-11 每日日志 + `automations/86d80f50-.../memory.md` 102 行）、历史会话、`#112` 的 63 条运营评论、服务器 `docs/operations/*.md`、`.bak-时间戳`、部署脚本与 crontab。
- 84 项改动归属：12-02 用户授权直连服务器后，上一任以「服务器独立维护 HTML」方式直改生产（12-02 删研发视角卡片、12-05 预算诚实标注、12-06 Hero 快捷筛选说明），每次留 `.bak-2026MMDD-HHMM` 与回滚命令；更早的 13 文件补丁由 `production-13-file-reconciliation.md` 归档。**全部有意保留，禁止清理或覆盖**。
- 并行定时任务（负责人 17:58 澄清）：12-11 的 11:30 收官审计为**手动触发**。但 `automation_update list` 显示 `86d80f50`「易居30天自闭环」仍 **ACTIVE 每天 11:30**，与本任务 09:49 并行，重复运营风险未消除；**未擅自修改自动化配置**，等待负责人一句话确认是否暂停。
- 部署器状态（18:45 更新）：`status.json` = `DEPLOYED`，sha `3d209eb…`，`previous=74979e1f…`，`sitemap_urls=568`，`publicAppHealth=true`；`cron.log` 出现 `RECONCILED_NO_LEGACY_PATCH 3d209eb…`。原 BLOCKED_SHA 记录保留作溯源。
## 9. 回滚与证据凭证
- 本文件初始化基准 SHA：`d2e353adb2fd30a120a9134296d0d3c54dc7401b`；初始化提交 `b72a7d656bf17e4469b612a3c8ca74c64ece7ad1`。
- 可执行回滚：`git revert b72a7d656bf17e4469b612a3c8ca74c64ece7ad1`（回退初始化）；或 `git rm ops/current_state.md && git commit` 删除状态文件；随后用 GitHub API 带随机参数 + no-cache 回读确认。复核修订提交与当天评论写入凭证记录在总账当日评论。
- **18:45 生产发布回滚凭证**：基准 `cd362a9edca1b73bfb8561a6397bb1d70a7bdc05` → 发布 `3d209ebedc3ef825fb215b48454fdd477868f9f9`；代码回滚 `git revert 3d209ebedc3ef825fb215b48454fdd477868f9f9`（回滚提交需同样通过 release gate 才生效）。数据/状态快照：`/root/yiju-autodeploy/deployed-manifest.json.bak-20261211-183702`、`status.json.bak-20261211-183702`、`reconciliation-state.json.bak-20261211-183702`（恢复命令 `cp -p <bak> <原名>`，须持 `flock /root/yiju-autodeploy/lock`）；部署器自身全量备份 `/root/yiju-autodeploy/backup-20261211104024`。未触发回滚。
- 本地原始证据目录：`artifacts/2026-12-11/`：`prod_audit_raw.json`、`browser_audit_raw.json`（v1，含 `_cb` canonical 原始记录）、`browser_audit_v2_raw.json`、`seo_audit_raw.json`、`browser_detail_focus_raw.json`、`focus2_raw.json`、`data_consistency.txt`、`api_ua_probe.txt`、`dictionary_probe.txt`、`competitor_research_raw.md`；线上原始结论同步于总账当日评论。
- 18:45 复核：无批量数据更新/删除；未改 schema/migrations/auth/scoring/robots.txt；未删除或变更已收录 URL；未读取会话令牌、未导出凭据值。修改 `deployed-manifest.json` 属部署器私有状态批准（人工审批已授权代行），已持排他锁+三重快照+独立只读复审，且 `VERIFY_LOCAL_DRIFT=PASS`。
- 17:16 溯源原始证据落盘 `artifacts/2026-12-11/prod_forensics_1716.txt`（237 行，本地留存）：线上/源站 robots 全文、部署器目录与 `status.json`/`cron.log` 尾部、五份 `database.sqlite` 清单与城市数、crontab、进程、近 30 小时变更数；结论摘要同步于总账 §12。16:57 只读核查（SSH 认证、进程 cwd、生产 HEAD/dirty=84、线上 robots.txt、`.env` 键名与 `IMAGE_UPLOAD_METHOD=r2`、响应头 `server: cloudflare`、GitHub 连接器 `get_me=Jihai123`）命令与回显见总账 §11，证据仍有效；两次核查均未写生产、未导出任何凭据值。


## 11. 18:45 受控发布与成果（VERIFIED）
- 主线（2 个）：① 恢复可复现的生产发布基线；② 建立《核心指标口径字典》并修复前台图片署名合规。城市内容与图片建设、产品体验改进今日顺延。
- 根因链：12-02 17:40 部署成功后，上一任 18:02 手工把 `if (!root) return;` 后移并调整首页，`deployed-manifest.json` 仍记旧指纹 → `verify_local_drift()` 每 10 分钟拒绝覆盖。全量扫描 276 条，**仅 2 条漂移**（`city-evidence-explorer.js`、`index.html`）；仓库与生产另有 5 个文件不同，其中 2 个为 `PROTECTED_DATA`（部署跳过、不进 Git），3 个非保护文件已逐字节归并回仓库。
- 交付：`docs/metrics-dictionary.md` + `public/metric-dictionary.html`；`public/city-detail.html` 新增可见 `.gallery-credits` 署名、HTML 转义、协议交叉校验、URL 白名单、灯箱改为 `data-full` 事件委托；新增 `tests_js/metric-credit-attribution.test.js` 并纳入 `test:city-data`；3 条过期首页回归断言对齐 12-02 已生效布局（仍保留换批/诚实标注/脚本可编译性检查）。
- 测试证据 `test_evidence_final.txt`、`ci_local_dryrun_final.txt`（18 步全 PASS）、`release_gate_poll.txt`（CI run 48765090865 success）、`e2e_attribution_verify_raw.json`、`prod_postdeploy_verify_raw.json`。首次 CI 因 3 条硬编码旧版本断言失败，定位后一次性修复并本地全量预跑，第 2 次 CI 通过，**未触发 2 次失败熔断**。
- 独立只读复核（18:20）挑出 14 项，其中 S1（city-detail 会成为新阻塞）经指纹复验为复核员误判（生产与仓库基准同为 `724768bd…`）；S2/S3/S5/S7/S8/S10 均为真问题，已逐条修复：补端到端浏览器验证、加固署名函数、恢复 rent-trust 保护性断言、修正字段归属与规范页豁免、同步本文件。
- 线上验收：`/api/health release_sha=3d209eb…`；12 个核心 URL 全 200；真实 Chrome 线上详情页 5 张图、1 个署名块、正文含 Yumeto 与 CC BY-SA 4.0、授权链接 `by-sa/4.0/`、灯箱 `shown=true`、控制台 0 错误；首页 `quick-tag-note`/`budget-note`/换批按钮/新版本号保持、0 破损图、0 错误；字典页移动端无横向溢出。
- 仍存缺口：P1-03 图床转存与 `source_url` 字段、P1-04 服务端静态 SEO、P1-06 CF 托管 robots、P1-08 sitemap 待核 ID、P1-05 1003 跨城文案、搜索平台只读数据（已授权但无凭据）。