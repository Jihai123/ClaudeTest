# 易居城市微信小程序「微信搜一搜」SEO 优化配置清单（可直接复制粘贴）

> **为什么现在必须做？**
> 12-28 实测 WeData 数据显示：小程序最近两天自然访问已起量（单日 13 位新访客、43 次页面浏览，且 **100% 来自微信搜一搜**）。趁 `v2.1.0` 过审发布，立刻把公众平台搜索优化配齐，可直接放大自然搜索免费流量！

---

## 一、小程序基础信息优化（设置 → 基本设置）

1. **小程序简介（建议直接替换，自然埋入高搜索词，≤120字）**
   > 找退休养老与旅居城市就查易居城市！覆盖全国550+城气候评分、Top 80热门退休旅居深度档案（12个月体感日历、淡旺季真实房租、看海指引、推荐小区、菜市场菜价、三甲医院与月花费省钱计算器），支持30秒测天选城与多城硬核对比。

2. **服务类目核对**
   - 保持当前审核通过的生活/工具/信息查询类目即可，无需额外增改以免触发二次类目审。

---

## 二、打开「页面收录」与「搜索优化」（推广 → 搜索优化）

进入微信公众平台左侧菜单：**推广 → 微信搜一搜 / 搜索优化**：

1. **开启「小程序页面内容接入（页面收录）」**
   - 把开关拨为 **开启**，让微信搜一搜爬虫自动索引小程序内的城市详情页、30秒选城页、城市对比页和榜单页。
   - **重要**：我们代码中 `pages/city-detail/city-detail.js` 与 `pages/index/index.js`、`pages/recommend/recommend.js` 均支持无登录直访，微信爬虫可直接抓取！

2. **配置搜索关键词（如果后台提供 5–10 个自定义搜索标签，按优先级填入）**
   - `退休养老城市`
   - `旅居城市推荐`
   - `看海养老城市`
   - `低房租宜居城市`
   - `暖冬避寒城市`
   - `清凉避暑城市`
   - `城市宜居排行`
   - `威海烟台大理北海养老`
   - `城市生活成本对比`
   - `30秒测宜居城市`

3. **配置「服务直达 / 热门页面路径」（如后台开放配置）**
   - 首页（Top 80 退休旅居档案）：`pages/index/index`
   - 30 秒测出你的天选宜居城：`pages/recommend/recommend`
   - 待选城市硬核对比：`pages/city-compare/city-compare`
   - 威海深度决策档案：`pages/city-detail/city-detail?id=9`
   - 北海深度决策档案：`pages/city-detail/city-detail?id=1106`
   - 大理深度决策档案：`pages/city-detail/city-detail?id=1021`
   - 攀枝花深度决策档案：`pages/city-detail/city-detail?id=1051`

---

## 三、确认服务器合法域名（开发管理 → 开发设置 → 服务器域名）

提交 `v2.1.0` 发布前顺手核对一次 `request合法域名` 是否包含：
- `https://yiju.zhibeimao.com`
（同时确认 `downloadFile合法域名` 如涉及海报底图也已放行 `https://yiju.zhibeimao.com` 与 `https://cityimg.zhibeimao.com`。）

---

## 四、微信官方页面主动推送（`wxaapi_submitpages`）

仓库已备好零依赖推送脚本 `scripts/ops/wechat_submit_pages.py`，新版小程序过审发布后直接跑一条命令即可主动通知微信搜一搜收录全部核心页面与城市详情页：

1. **先预览将要推送的页面清单（不联网、不需要 AppSecret）**：
   ```bash
   python3 scripts/ops/wechat_submit_pages.py --dry-run
   ```
2. **推送核心工具页 + Top 80 深度档案城市（90 页）**：
   ```bash
   WECHAT_APPID=wx6a6c578fd5452045 WECHAT_APPSECRET=你的AppSecret python3 scripts/ops/wechat_submit_pages.py
   ```
3. **一次性推送全站 554 城 + 10 核心页（564 页，微信单次上限 1000 页）**：
   ```bash
   WECHAT_APPID=wx6a6c578fd5452045 WECHAT_APPSECRET=你的AppSecret python3 scripts/ops/wechat_submit_pages.py --all-cities
   ```
> 注意：AppSecret 仅通过命令行环境变量传入，不写入任何仓库文件；如遇 `errcode=40164`，在微信公众平台「开发管理 → 开发设置 → IP白名单」添加本机或服务器公网 IP 后重试。

---

## 五、小程序过审上线当天的 3 个放大动作

1. **发微信朋友圈 + 家庭/退休群冷启动**：进入小程序 → 点「30秒测天选城」→ 生成专属海报发朋友圈，测试真机保存相册与好友转发卡片。
2. **公域内容同步带小程序搜一搜引导**：发布 [2026-12-launch-content-pack.md](file:///C:/Users/%E6%9D%8E%E5%AD%9D%E8%8A%B1/.gemini/antigravity/scratch/yiju-city/ops/content/2026-12-launch-content-pack.md) 里的 6 篇小红书/知乎/公众号文章，文末统一引导「微信搜一搜【易居城市】查淡旺季房租与菜市场菜价」。
3. **7 天后看 WeData 复盘**：对比优化前后的「搜一搜访问人数」「人均浏览页数」「添加到我的小程序人数」，据此决定下一轮重点扩充的搜索关键词。
