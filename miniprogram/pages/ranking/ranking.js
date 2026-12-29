// pages/ranking/ranking.js - V3 TabBar Ranking with Instant Local Cache & Filter Chips
const api = require('../../utils/api')
const util = require('../../utils/util')
const app = getApp()

Page({
  data: {
    elderMode: false,
    activeTab: 'china',
    subtitle: '侧重医疗配套、四季均衡与长住稳妥，适合打算长住的家庭',
    filterOptions: [
      { key: 'all', label: '全部城市' },
      { key: 'sea', label: '能看海' },
      { key: 'air', label: '空气优良' },
      { key: 'med', label: '医疗配套好' },
      { key: 'lowrent', label: '千元内月租' }
    ],
    activeFilter: 'all',
    allCities: [],
    displayCities: [],
    loading: false
  },

  onLoad(options) {
    if (wx.showShareMenu) {
      wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] })
    }
    if (options && ['china', 'layflat', 'world'].includes(options.tab)) {
      this.setData({ activeTab: options.tab })
    }
    this.syncElderMode()
    this.updateNavTitle()
    this.loadRanking()
  },

  onShow() {
    this.syncElderMode()
  },

  syncElderMode() {
    this.setData({ elderMode: Boolean(app.globalData.elderMode) })
  },

  updateNavTitle() {
    const titles = {
      china: '养老定居榜 · 易居城市',
      layflat: '旅居度假榜 · 易居城市',
      world: '海外旅居榜 · 易居城市'
    }
    const subtitles = {
      china: '侧重医疗配套、四季均衡与长住稳妥，适合打算长住的家庭',
      layflat: '侧重气候体感、山海风光与慢生活享受，住一季换一城',
      world: '精选签证友好、生活舒心的海外热门宜居目的地'
    }
    this.setData({ subtitle: subtitles[this.data.activeTab] || subtitles.china })
    wx.setNavigationBarTitle({ title: titles[this.data.activeTab] || '易居城市榜单' })
  },

  onTabChange(e) {
    const tab = e.currentTarget.dataset.tab
    if (!tab || tab === this.data.activeTab) return
    this.setData({ activeTab: tab, activeFilter: 'all' })
    this.updateNavTitle()
    this.loadRanking()
  },

  onFilterChange(e) {
    const key = e.currentTarget.dataset.key || 'all'
    this.setData({ activeFilter: key })
    this.applyFilter()
  },

  applyFilter() {
    const { allCities, activeFilter } = this.data
    let list = allCities
    if (activeFilter === 'sea') {
      list = allCities.filter(c =>
        (c.distance_to_sea != null && Number(c.distance_to_sea) <= 50) ||
        (Array.isArray(c.tags) && c.tags.some(t => /海|coastal/i.test(`${t.tag_key || ''}${t.tag_name || ''}`)))
      )
    } else if (activeFilter === 'air') {
      list = allCities.filter(c => Number(c.air_quality || 0) >= 8)
    } else if (activeFilter === 'med') {
      list = allCities.filter(c => Number(c.medical_facilities || 0) >= 7 || Number(c.elderly_care || 0) >= 7)
    } else if (activeFilter === 'lowrent') {
      list = allCities.filter(c => Number(c.avg_rent || 0) > 0 && Number(c.avg_rent) <= 1000)
    }
    this.setData({ displayCities: list })
  },

  async loadRanking() {
    const cacheKey = `yiju_ranking_${this.data.activeTab}`
    try {
      const cached = wx.getStorageSync(cacheKey)
      if (Array.isArray(cached) && cached.length > 0) {
        this.setData({ allCities: cached })
        this.applyFilter()
      }
    } catch (e) {}

    if (this.data.allCities.length === 0) this.setData({ loading: true })

    try {
      const params = this.getRankingParams()
      const result = await api.getCities(params)
      const processedCities = (result.cities || []).map((city, index) => this.processCityData(city, index))
      this.setData({ allCities: processedCities, loading: false })
      this.applyFilter()
      try {
        wx.setStorageSync(cacheKey, processedCities.slice(0, 120))
      } catch (e) {}
    } catch (error) {
      console.error('加载榜单失败:', error)
      if (this.data.allCities.length === 0) util.showToast('加载失败，请重试')
      this.setData({ loading: false })
    }
  },

  getRankingParams() {
    const { activeTab } = this.data
    const params = { limit: 200 }
    if (activeTab === 'world') {
      params.list_type = 'world'
      params.sort = 'world_score'
      params.order = 'DESC'
    } else if (activeTab === 'layflat') {
      params.list_type = 'china_layflat'
      params.sort = 'layflat_score'
      params.order = 'DESC'
    } else {
      params.list_type = 'china_general'
      params.sort = 'overall_score'
      params.order = 'DESC'
    }
    return params
  },

  processCityData(city) {
    const { activeTab } = this.data
    const topDimensions = util.getTopDimensions(city)
    const mainTag = (city.tags && city.tags[0] && city.tags[0].tag_name) || (topDimensions[0] && topDimensions[0].label) || '宜居城市'
    const secondTag = topDimensions.length > 1 ? topDimensions[1].label : ''

    let displayScore = Number(city.overall_score || 0).toFixed(1)
    let scoreLabel = '定居指数'
    if (activeTab === 'world') {
      displayScore = Number(city.world_score || city.overall_score || 0).toFixed(1)
      scoreLabel = '旅居指数'
    } else if (activeTab === 'layflat') {
      displayScore = Number(city.layflat_score || city.overall_score || 0).toFixed(1)
      scoreLabel = '旅居指数'
    }

    return {
      ...city,
      mainTag,
      secondTag,
      displayScore,
      scoreLabel
    }
  },

  onCityTap(e) {
    const cityId = e.currentTarget.dataset.id
    if (!cityId) return
    wx.navigateTo({ url: `/pages/city-detail/city-detail?id=${cityId}` })
  },

  onPullDownRefresh() {
    this.loadRanking().then(() => wx.stopPullDownRefresh())
  },

  onShareAppMessage() {
    const map = {
      china: '养老定居榜｜气候、医疗与长住配套综合排行 · 易居城市',
      layflat: '旅居度假榜｜山海风光、好气候与慢生活城市推荐 · 易居城市',
      world: '海外旅居榜｜全球热门宜居与旅居目的地对比 · 易居城市'
    }
    return {
      title: map[this.data.activeTab] || map.china,
      path: `/pages/ranking/ranking?tab=${this.data.activeTab}`
    }
  },

  onShareTimeline() {
    const map = {
      china: '养老定居榜 · 易居城市',
      layflat: '旅居度假榜 · 易居城市',
      world: '海外旅居榜 · 易居城市'
    }
    return {
      title: map[this.data.activeTab] || map.china,
      query: `tab=${this.data.activeTab}`
    }
  }
})
