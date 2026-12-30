// pages/city-detail/city-detail.js - Claude V3 Detail + Score Transparency Drawer + Elder Mode
const dossiers = require('../../utils/dossiers')
const api = require('../../utils/api')
const util = require('../../utils/util')
const app = getApp()

const DEFAULT_RANKING_WEIGHTS = [
  { key: 'climate', label: '气候', pct: 30 },
  { key: 'environment', label: '环境', pct: 25 },
  { key: 'cost', label: '成本', pct: 20 },
  { key: 'amenities', label: '配套', pct: 15 },
  { key: 'medical', label: '医疗', pct: 10 }
]

Page({
  data: {
    elderMode: false,
    cityId: null,
    city: {},
    heroImageUrl: '',
    cityTags: [],
    loading: true,
    isFavorite: false,
    showScoreDrawer: false,
    scoreRingStyle: 'background: conic-gradient(#2E6B63 0 80%, #E3EEEA 80% 100%)',
    v3Display: {
      combined: '0.0',
      objective: '0.0',
      reputation: '待积累',
      sampleLine: '基于客观五维数据综合计算',
      listLine: '养老定居与旅居度假透明评分',
      dims: [],
      rankingWeights: DEFAULT_RANKING_WEIGHTS
    },
    cityImages: [],
    cityImageUrls: [],
    officialFacts: [],
    dossier: null,
    activeMonthIdx: 0,
    activeMonthInfo: null,
    checklistItems: [
      { key: 'rent', label: '实地看房与整租价格口径核验（含采暖/物业）', done: false },
      { key: 'medical', label: '三甲医院距离与医保异地就医备案核查', done: false },
      { key: 'transport', label: '高铁站/机场与市内公交通勤实测', done: false },
      { key: 'climate', label: '冬季取暖或夏季湿热体感实地评估', done: false },
      { key: 'living', label: '社区周边商超菜场与快递外卖便利度', done: false },
      { key: 'policy', label: '常住地居住证、医保与租房保障政策核对', done: false }
    ],
    checklistDoneCount: 0
  },

  onLoad(options) {
    if (wx.showShareMenu) {
      wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] })
    }
    this.setData({
      cityId: options.id,
      elderMode: Boolean(app.globalData.elderMode)
    })
    this.syncFavoriteState(options.id)
    this.loadChecklist(options.id)
    this.loadCityDetail()
    if (options && Number(options.id) > 0 && api.trackEvent) {
      api.trackEvent('detail_view', Number(options.id))
    }
  },

  onShow() {
    this.setData({ elderMode: Boolean(app.globalData.elderMode) })
  },

  onOpenScoreDrawer() {
    this.setData({ showScoreDrawer: true })
  },

  onCloseScoreDrawer() {
    this.setData({ showScoreDrawer: false })
  },

  stopPropagation() {},

  syncFavoriteState(cityId) {
    try {
      const list = wx.getStorageSync('favoriteCities') || []
      const exists = Array.isArray(list) && list.some(item => Number(item.id) === Number(cityId))
      this.setData({ isFavorite: exists })
    } catch (e) {}
  },

  onToggleFavorite() {
    const city = this.data.city || {}
    const cityId = Number(this.data.cityId || city.id)
    if (!cityId) return
    try {
      const list = wx.getStorageSync('favoriteCities') || []
      const arr = Array.isArray(list) ? list : []
      const exists = arr.some(item => Number(item.id) === cityId)
      let next
      if (exists) {
        next = arr.filter(item => Number(item.id) !== cityId)
        util.showToast('已取消收藏')
      } else {
        const score = this.data.v3Display.combined || Number(city.display_score || city.overall_score || 0).toFixed(1)
        next = [
          {
            id: cityId,
            name: city.name || '城市',
            province: city.province || city.country || '',
            score
          },
          ...arr.filter(item => Number(item.id) !== cityId)
        ].slice(0, 50)
        util.showToast('已收藏到「我的」', 'success')
        if (api.trackEvent) api.trackEvent('favorite_add', cityId)
      }
      wx.setStorageSync('favoriteCities', next)
      this.setData({ isFavorite: !exists })
      if (app.globalData.token && app.syncCloudUserData) {
        app.syncCloudUserData('replace')
      }
    } catch (e) {
      util.showToast('操作失败')
    }
  },

  onAddToCompare() {
    const cityId = Number(this.data.cityId || (this.data.city && this.data.city.id))
    if (!cityId) return
    let ids = []
    try {
      ids = wx.getStorageSync('compareCityIds') || []
    } catch (e) {}
    if (!Array.isArray(ids)) ids = []
    ids = ids.map(Number).filter(n => Number.isInteger(n) && n > 0)
    if (!ids.includes(cityId)) {
      ids.push(cityId)
      if (ids.length > 4) ids = ids.slice(-4)
    }
    try {
      wx.setStorageSync('pendingCompareIds', ids)
    } catch (e) {}
    if (api.trackEvent) api.trackEvent('compare_add', cityId)
    wx.switchTab({ url: '/pages/city-compare/city-compare' })
  },

  saveRecentVisitItem(city, scoreText) {
    try {
      const cityId = Number(city.id)
      if (!cityId) return
      let items = wx.getStorageSync('recentVisitItems') || []
      items = (Array.isArray(items) ? items : []).filter(i => Number(i.id) !== cityId)
      items.unshift({
        id: cityId,
        name: city.name,
        province: city.province || city.country || '',
        score: scoreText
      })
      wx.setStorageSync('recentVisitItems', items.slice(0, 12))
    } catch (e) {}
  },

  loadChecklist(cityId) {
    try {
      const saved = wx.getStorageSync(`yiju_checklist_${cityId}`) || {}
      const checklistItems = this.data.checklistItems.map(item => ({
        ...item,
        done: Boolean(saved[item.key])
      }))
      const checklistDoneCount = checklistItems.filter(i => i.done).length
      this.setData({ checklistItems, checklistDoneCount })
    } catch (e) {}
  },

  onToggleChecklist(e) {
    const key = e.currentTarget.dataset.key
    const checklistItems = this.data.checklistItems.map(item =>
      item.key === key ? { ...item, done: !item.done } : item
    )
    const checklistDoneCount = checklistItems.filter(i => i.done).length
    const saved = {}
    checklistItems.forEach(i => { saved[i.key] = i.done })
    try {
      wx.setStorageSync(`yiju_checklist_${this.data.cityId}`, saved)
    } catch (err) {}
    this.setData({ checklistItems, checklistDoneCount })
    if (app.globalData.token && app.syncCloudUserData) {
      app.syncCloudUserData('replace')
    }
  },

  onCopyPendingChecklist() {
    const pending = this.data.checklistItems.filter(i => !i.done)
    const cityName = this.data.city.name || '目标城市'
    const text = pending.length === 0
      ? `【${cityName}】6项实地核查清单已全部完成`
      : `【${cityName}实地核查待办】\n` + pending.map((i, idx) => `${idx + 1}. [ ] ${i.label}`).join('\n')
    wx.setClipboardData({
      data: text,
      success: () => util.showToast('已复制待办清单', 'success')
    })
  },

  buildV3Display(city) {
    const v3 = city.v3_score
    const fallbackScore = util.calibrateScore(city)

    const combinedNum = v3 && v3.combined_score != null ? Number(v3.combined_score) : fallbackScore
    const objNum = v3 && v3.objective_score != null ? Number(v3.objective_score) : fallbackScore
    const repText = (v3 && v3.reputation_score != null && v3.rated_count >= 5)
      ? Number(v3.reputation_score).toFixed(1)
      : '积累中'

    const dimsObj = (v3 && v3.dimensions) || {
      climate: Number(city.climate_score || fallbackScore).toFixed(1),
      medical: Number(city.medical_facilities || fallbackScore).toFixed(1),
      cost: Number(city.living_cost || fallbackScore).toFixed(1),
      environment: Number(city.air_quality || fallbackScore).toFixed(1),
      amenities: Number(city.safety || fallbackScore).toFixed(1)
    }

    const dims = [
      { key: 'climate', label: '气候', val: Number(dimsObj.climate || fallbackScore).toFixed(1) },
      { key: 'medical', label: '医疗', val: Number(dimsObj.medical || fallbackScore).toFixed(1) },
      { key: 'cost', label: '成本', val: Number(dimsObj.cost || fallbackScore).toFixed(1) },
      { key: 'environment', label: '环境', val: Number(dimsObj.environment || fallbackScore).toFixed(1) },
      { key: 'amenities', label: '配套', val: Number(dimsObj.amenities || fallbackScore).toFixed(1) }
    ]

    const sampleLine = v3 && v3.rated_count >= 5
      ? `综合客观五维与 ${v3.rated_count} 份实住打分计算`
      : '基于公开气候、医疗与生活成本五维基准评估'

    const listNames = {
      china_general: '入选 养老定居榜 · 侧重医疗与长住稳妥',
      china_layflat: '入选 旅居度假榜 · 侧重气候与慢生活体验',
      world: '入选 海外旅居榜 · 全球旅居目的地'
    }

    const pct = Math.max(10, Math.min(100, Math.round(combinedNum * 10)))
    return {
      ringStyle: `background: conic-gradient(#2E6B63 0 ${pct}%, #E3EEEA ${pct}% 100%)`,
      v3Display: {
        combined: combinedNum.toFixed(1),
        objective: objNum.toFixed(1),
        reputation: repText,
        sampleLine,
        listLine: listNames[city.list_type] || listNames.china_general,
        dims,
        rankingWeights: (v3 && v3.ranking_weights) || DEFAULT_RANKING_WEIGHTS
      }
    }
  },

  async loadCityDetail() {
    this.setData({ loading: true })

    try {
      const [city, v3Res] = await Promise.all([
        api.getCity(this.data.cityId),
        api.getCityV3Ratings(this.data.cityId).catch(() => null)
      ])
      if (v3Res && v3Res.v3_score) {
        city.v3_score = v3Res.v3_score
      }
      const { ringStyle, v3Display } = this.buildV3Display(city)

      const processedCity = {
        ...city,
        display_score: v3Display.combined,
        rentBadge: util.formatRentLabel(city),
        population_text: city.population ? util.formatNumber(city.population) : '未知'
      }

      const cityImages = city.images || []
      const cityImageUrls = cityImages.map(img => {
        const u = img.image_url || ''
        return u.startsWith('/') ? `https://yiju.zhibeimao.com${u}` : u
      })
      let heroImageUrl = ''
      if (city.cover_image && (city.cover_image.image_url || city.cover_image.thumbnail_url)) {
        heroImageUrl = city.cover_image.image_url || city.cover_image.thumbnail_url
      } else if (cityImageUrls.length > 0) {
        heroImageUrl = cityImageUrls[0]
      }
      if (heroImageUrl && heroImageUrl.startsWith('/')) {
        heroImageUrl = `https://yiju.zhibeimao.com${heroImageUrl}`
      }

      const rawFacts = (city.official_facts && Array.isArray(city.official_facts.facts))
        ? city.official_facts.facts
        : []
      const officialFacts = rawFacts.map(f => ({
        key: f.key || f.label,
        label: f.label || f.key,
        valueText: f.value != null ? `${f.value}${f.unit || ''}` : '暂无',
        year: f.year || '2025'
      }))

      this.setData({
        city: processedCity,
        heroImageUrl,
        scoreRingStyle: ringStyle,
        v3Display,
        cityTags: city.tags || [],
        cityImages: cityImages.map((img, i) => ({
          ...img,
          image_url: cityImageUrls[i],
          thumbnail_url: img.thumbnail_url && img.thumbnail_url.startsWith('/')
            ? `https://yiju.zhibeimao.com${img.thumbnail_url}`
            : (img.thumbnail_url || cityImageUrls[i])
        })),
        cityImageUrls,
        officialFacts,
        loading: false
      })

      this.saveRecentVisitItem(processedCity, v3Display.combined)

      if (city.name) {
        wx.setNavigationBarTitle({
          title: `${city.display_name || city.name}养老旅居实查 · 宜居城市`
        })
      }

      this.loadDecisionDossier(this.data.cityId)
    } catch (error) {
      console.error('加载城市详情失败:', error)
      util.showToast('加载失败，请重试')
      this.setData({ loading: false })
    }
  },

  loadDecisionDossier(cityId) {
    const numId = Number(cityId)
    if (!numId) return
    dossiers.loadCity(numId).then(found => {
      if (!found) return
      const levelLabels = { best: '极佳', good: '舒适', fair: '一般', avoid: '慎选' }
      const calendar = (found.monthly_calendar || []).map(m => ({
        ...m,
        level_text: levelLabels[m.level] || '参考'
      }))
      const curIdx = Math.max(0, Math.min(calendar.length - 1, new Date().getMonth()))
      this.setData({
        dossier: { ...found, monthly_calendar: calendar },
        activeMonthIdx: curIdx,
        activeMonthInfo: calendar[curIdx] || null
      })
      if (found.name) {
        const seaTag = found.sea_access && found.sea_access.can_see_sea ? '看海养老' : '退休旅居'
        wx.setNavigationBarTitle({
          title: `${found.name}${seaTag}深度档案`
        })
      }
    }).catch(() => {})
  },

  onSelectDossierMonth(e) {
    const idx = Number(e.currentTarget.dataset.idx)
    const cal = (this.data.dossier && this.data.dossier.monthly_calendar) || []
    if (!cal[idx]) return
    this.setData({
      activeMonthIdx: idx,
      activeMonthInfo: cal[idx]
    })
  },

  onTapAltCity(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({ url: `/pages/city-detail/city-detail?id=${id}` })
  },

  // 一键复制「城市 + 片区 + 小区名」并清晰提示下一步去贝壳或安居客查在租
  onCopyCompoundQuery(e) {
    let name = String(e.currentTarget.dataset.name || '').trim()
    const district = String(e.currentTarget.dataset.district || '').trim()
    const ex = name.match(/[（(]如([^）)\/、，,]+)/)
    if (ex && ex[1]) {
      name = ex[1].trim()
    } else {
      name = name.replace(/[（(][^）)]*[）)]/g, '').split('/')[0].trim()
    }
    name = name.replace(/(周边)?(次新)?(成熟)?(海景|江景|湖景|地铁|温泉|康养|老城|滨海|高端|大型)?(电梯|步梯)?(住宅|社区|小区|大盘|组团|公寓|民居|盘|片区|带|沿线)+$/g, '').replace(/周边$/g, '').trim()
    const cityName = (this.data.dossier && this.data.dossier.name) || (this.data.city && this.data.city.name) || ''
    const query = [cityName, district, name].filter(Boolean).join(' ')
    wx.setClipboardData({
      data: query,
      success: () => {
        wx.showModal({
          title: '已复制小区关键词',
          content: `已复制「${query}」\n下一步：打开贝壳或安居客，直接粘贴搜索即可查看最新在租房源与真实挂牌价。`,
          showCancel: false,
          confirmText: '知道了'
        })
      }
    })
  },

  onPreviewCityImage(e) {
    const url = e.currentTarget.dataset.url
    wx.previewImage({
      current: url,
      urls: this.data.cityImageUrls
    })
  },

  // 原生转发直接带上「综合分 + 双人月花销/淡季月租」
  onShareAppMessage() {
    const cityName = (this.data.dossier && this.data.dossier.name) || this.data.city.display_name || this.data.city.name || '宜居城市'
    const score = this.data.v3Display.combined || this.data.city.display_score || '8.0'
    const d = this.data.dossier
    if (d) {
      const couple = d.living_cost && d.living_cost.monthly_budget_couple
        ? d.living_cost.monthly_budget_couple.split('（')[0].split('，')[0]
        : ''
      const offRent = d.rent_seasons && d.rent_seasons.off_season && d.rent_seasons.off_season.rent_1br
        ? d.rent_seasons.off_season.rent_1br.split('（')[0]
        : ''
      const money = couple ? `双人月花销${couple}` : (offRent ? `淡季一居${offRent}` : '气候医疗实查')
      return {
        title: `${cityName}综合分${score}｜${money}，查12月体感、小区与三甲`,
        path: `/pages/city-detail/city-detail?id=${this.data.cityId}`
      }
    }
    return {
      title: `${cityName}综合分${score}｜查看气候房租、医疗与退休旅居参考`,
      path: `/pages/city-detail/city-detail?id=${this.data.cityId}`
    }
  },

  onShareTimeline() {
    const cityName = (this.data.dossier && this.data.dossier.name) || this.data.city.display_name || this.data.city.name || '宜居城市'
    const score = this.data.v3Display.combined || this.data.city.display_score || '8.0'
    return {
      title: `${cityName}综合分${score} · 退休旅居深度档案 · 宜居城市`,
      query: `id=${this.data.cityId}`
    }
  }
})
