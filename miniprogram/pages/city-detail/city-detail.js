// pages/city-detail/city-detail.js
const dossiers = require('../../utils/dossiers')
const api = require('../../utils/api')
const util = require('../../utils/util')
const app = getApp()

Page({
  data: {
    cityId: null,
    city: {},
    cityTags: [],        // 城市标签
    dimensions: [],
    loading: true,
    isFavorite: false,
    cityImages: [],      // 城市风貌图片列表
    cityImageUrls: [],   // 城市图片URL数组（用于预览）
    officialFacts: [],   // 2025官方核验事实
    officialSourceNote: '',
    dossier: null,       // 退休与旅居深度决策档案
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
      cityId: options.id
    })
    this.syncFavoriteState(options.id)
    this.loadChecklist(options.id)
    this.loadCityDetail()
  },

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
        const score = Number(city.display_score || city.overall_score || 0).toFixed(1)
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
      }
      wx.setStorageSync('favoriteCities', next)
      this.setData({ isFavorite: !exists })
    } catch (e) {
      util.showToast('操作失败')
    }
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
  },

  onCopyPendingChecklist() {
    const pending = this.data.checklistItems.filter(i => !i.done)
    const cityName = this.data.city.name || '目标城市'
    const text = pending.length === 0
      ? `【${cityName}】6项实地核查清单已全部完成！`
      : `【${cityName}实地核查待办】\n` + pending.map((i, idx) => `${idx + 1}. [ ] ${i.label}`).join('\n')
    wx.setClipboardData({
      data: text,
      success: () => util.showToast('已复制待办清单', 'success')
    })
  },

  // 加载城市详情
  async loadCityDetail() {
    this.setData({ loading: true })

    try {
      const city = await api.getCity(this.data.cityId)

      // 根据榜单类型选择显示的评分
      let displayScore = city.overall_score || 0
      if (city.list_type === 'china_layflat') {
        displayScore = city.layflat_score || city.overall_score || 0
      } else if (city.list_type === 'world') {
        displayScore = city.world_score || city.overall_score || 0
      }

      // 处理数据
      const processedCity = {
        ...city,
        display_score: displayScore,
        population_text: city.population ? util.formatNumber(city.population) : '未知',
        gdp_text: city.gdp ? `${util.formatNumber(city.gdp)}亿元` : '未知',
        area_text: city.area ? `${util.formatNumber(city.area)} km²` : '未知',
        house_price_text: city.house_price ? util.formatNumber(city.house_price) : null
      }

      // 维度数据
      const dimensions = [
        {
          key: 'living_cost',
          label: '生活成本',
          value: city.living_cost || 0,
          color: util.getDimensionColor(city.living_cost || 0)
        },
        {
          key: 'air_quality',
          label: '空气质量',
          value: city.air_quality || 0,
          color: util.getDimensionColor(city.air_quality || 0)
        },
        {
          key: 'medical_facilities',
          label: '医疗设施',
          value: city.medical_facilities || 0,
          color: util.getDimensionColor(city.medical_facilities || 0)
        },
        {
          key: 'employment',
          label: '就业机会',
          value: city.employment || 0,
          color: util.getDimensionColor(city.employment || 0)
        },
        {
          key: 'safety',
          label: '安全指数',
          value: city.safety || 0,
          color: util.getDimensionColor(city.safety || 0)
        },
        {
          key: 'elderly_care',
          label: '适合养老',
          value: city.elderly_care || 0,
          color: util.getDimensionColor(city.elderly_care || 0)
        }
      ].map(item => ({
        ...item,
        barStyle: `width: ${item.value * 10}%; background-color: ${item.color}`
      }))

      // 处理城市印象图片
      const cityImages = city.images || []
      const cityImageUrls = cityImages.map(img => img.image_url)

      // 处理城市标签
      const cityTags = city.tags || []

      // 处理2025官方核验事实
      const rawFacts = (city.official_facts && Array.isArray(city.official_facts.facts))
        ? city.official_facts.facts
        : []
      const officialFacts = rawFacts.map(f => ({
        key: f.key || f.label,
        label: f.label || f.key,
        valueText: f.value != null ? `${f.value}${f.unit || ''}` : '待核实',
        year: f.year || '2025'
      }))
      const officialSourceNote = (city.official_facts && city.official_facts.source_note) || ''

      this.setData({
        city: processedCity,
        cityTags,
        dimensions,
        cityImages,
        cityImageUrls,
        officialFacts,
        officialSourceNote,
        loading: false
      })

      if (city.name) {
        wx.setNavigationBarTitle({
          title: `${city.name}养老旅居实查 · 易居城市`
        })
      }

      // 加载深度决策档案
      this.loadDecisionDossier(this.data.cityId)
    } catch (error) {
      console.error('加载城市详情失败:', error)
      util.showToast('加载失败，请重试')
      this.setData({ loading: false })
    }
  },

  // 加载退休与旅居深度决策档案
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
    }).catch(() => { /* Dossiers are optional offline. */ })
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

  onCopyCompoundQuery(e) {
    let name = String(e.currentTarget.dataset.name || '').trim()
    const ex = name.match(/[（(]如([^）)\/、，,]+)/)
    if (ex && ex[1]) {
      name = ex[1].trim()
    } else {
      name = name.replace(/[（(][^）)]*[）)]/g, '').split('/')[0].trim()
    }
    name = name.replace(/(周边)?(次新)?(成熟)?(海景|江景|湖景|地铁|温泉|康养|老城|滨海|高端|大型)?(电梯|步梯)?(住宅|社区|小区|大盘|组团|公寓|民居|盘|片区|带|沿线)+$/g, '').replace(/周边$/g, '').trim()
    const cityName = (this.data.dossier && this.data.dossier.name) || (this.data.city && this.data.city.name) || ''
    const query = `${cityName} ${name}`.trim()
    wx.setClipboardData({
      data: query,
      success: () => util.showToast('已复制，打开贝壳/安居客粘贴查在租', 'none')
    })
  },

  // 预览城市风貌图片
  onPreviewCityImage(e) {
    const url = e.currentTarget.dataset.url
    const urls = this.data.cityImageUrls
    wx.previewImage({
      current: url,
      urls: urls
    })
  },

  // 分享
  onShareAppMessage() {
    const cityName = (this.data.dossier && this.data.dossier.name) || this.data.city.name || '宜居城市'
    const d = this.data.dossier
    if (d) {
      const offRent = d.rent_seasons && d.rent_seasons.off_season && d.rent_seasons.off_season.rent_1br
        ? d.rent_seasons.off_season.rent_1br.split('（')[0]
        : ''
      const seaTag = d.sea_access && d.sea_access.can_see_sea ? '可看海' : '山水慢城'
      const rentSnippet = offRent ? `淡季1居${offRent}·` : ''
      return {
        title: `${cityName}退休旅居实查｜${rentSnippet}${seaTag}，查推荐小区菜价与三甲`,
        path: `/pages/city-detail/city-detail?id=${this.data.cityId}`
      }
    }
    const score = this.data.city.display_score || this.data.city.overall_score || 0
    return {
      title: `${cityName}宜居实查｜评分${score}，查看气候房租、医疗与生活参考`,
      path: `/pages/city-detail/city-detail?id=${this.data.cityId}`
    }
  },

  onShareTimeline() {
    const cityName = (this.data.dossier && this.data.dossier.name) || this.data.city.name || '宜居城市'
    const d = this.data.dossier
    if (d) {
      const offRent = d.rent_seasons && d.rent_seasons.off_season && d.rent_seasons.off_season.rent_1br
        ? d.rent_seasons.off_season.rent_1br.split('（')[0]
        : ''
      return {
        title: `${cityName}退休旅居深度档案｜${offRent ? offRent + ' · ' : ''}12月体感与实住口碑 · 易居城市`,
        query: `id=${this.data.cityId}`
      }
    }
    const score = this.data.city.display_score || this.data.city.overall_score || 0
    return {
      title: `${cityName}宜居实查 · 评分${score} · 易居城市`,
      query: `id=${this.data.cityId}`
    }
  }
})