// pages/index/index.js - V3 Single-Request Instant Load + Stale-While-Revalidate
const dossiers = require('../../utils/dossiers')
const api = require('../../utils/api')
const util = require('../../utils/util')
const app = getApp()

const HOME_CACHE_KEY = 'yiju_home_bundle_v4'

const CITY_IMAGES = {
  '北京': 'https://images.unsplash.com/photo-1508804185872-d7badad00f7d?w=800&h=600&fit=crop',
  '上海': 'https://images.unsplash.com/photo-1538428494232-9c0d8a3ab403?w=800&h=600&fit=crop',
  '广州': 'https://images.unsplash.com/photo-1583001809873-a128495da655?w=800&h=600&fit=crop',
  '深圳': 'https://images.unsplash.com/photo-1598711796884-f221383f7a7b?w=800&h=600&fit=crop',
  '成都': 'https://images.unsplash.com/photo-1590650046871-92c887180603?w=800&h=600&fit=crop',
  '杭州': 'https://images.unsplash.com/photo-1600054800747-be294a6a0d26?w=800&h=600&fit=crop',
  '苏州': 'https://images.unsplash.com/photo-1567706054965-4d25339ce9a5?w=800&h=600&fit=crop',
  '南京': 'https://images.unsplash.com/photo-1599571234909-29ed5d1321d6?w=800&h=600&fit=crop',
  '厦门': 'https://images.unsplash.com/photo-1569949381669-ecf31ae8e613?w=800&h=600&fit=crop',
  '青岛': 'https://images.unsplash.com/photo-1548991422-02ba3a9fe29a?w=800&h=600&fit=crop',
  '三亚': 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&h=600&fit=crop',
  '珠海': 'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=800&h=600&fit=crop',
  '大连': 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&h=600&fit=crop',
  '威海': 'https://images.unsplash.com/photo-1505118380757-91f5f5632de0?w=800&h=600&fit=crop',
  '大理': 'https://images.unsplash.com/photo-1537531383496-f4749c6e5d74?w=800&h=600&fit=crop',
  '丽江': 'https://images.unsplash.com/photo-1591122947157-26bad3a117d2?w=800&h=600&fit=crop',
  '昆明': 'https://images.unsplash.com/photo-1590650516494-0c8e4a4dd67e?w=800&h=600&fit=crop',
  '桂林': 'https://images.unsplash.com/photo-1528164344705-47542687000d?w=800&h=600&fit=crop'
}

const getGradientIndex = (cityName) => {
  const s = String(cityName || '')
  let hash = 0
  for (let i = 0; i < s.length; i++) {
    hash = s.charCodeAt(i) + ((hash << 5) - hash)
  }
  return Math.abs(hash) % 5
}

Page({
  data: {
    elderMode: false,
    dossierTabs: ['全部', '看海', '暖冬', '避暑', '供暖'],
    dossierTab: '全部',
    dossierCards: [],
    dossierCount: 80,
    dossierReady: false,

    searchQuery: '',
    totalCities: 554,

    featuredCities: [],
    budgetRanges: [
      { range: '1', tier: '轻居 · 已实查', label: '1000元内', desc: '淡季实查宝藏小城', count: 37 },
      { range: '2', tier: '舒居 · 已实查', label: '1000-2000元', desc: '热门旅居性价比', count: 38 },
      { range: '3', tier: '品质 · 已实查', label: '2000元以上', desc: '成熟配套品质城', count: 5 },
      { range: 'all', tier: '不设限', label: '国内全部', desc: '含海外切换全库查', count: 363 }
    ],

    rankingTabs: [
      { type: 'china_general', icon: '🏥', label: '养老定居', shortDesc: '重医疗长住稳', desc: '侧重医疗配套、四季均衡与长住稳妥' },
      { type: 'china_layflat', icon: '🌿', label: '旅居度假', shortDesc: '重气候慢生活', desc: '侧重气候体感、山海风光与慢生活体验' },
      { type: 'world', icon: '🌍', label: '海外旅居', shortDesc: '全球旅居精选', desc: '精选海外热门宜居与旅居目的地' }
    ],
    currentRankingTab: 'china_general',
    currentRankingDesc: '侧重医疗配套、四季均衡与长住稳妥',
    rankingData: {
      china_general: [],
      china_layflat: [],
      world: []
    },
    currentRankingCities: [],
    hotCities: [],
    recentCities: [],
    loading: false
  },

  onLoad() {
    if (wx.showShareMenu) {
      wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] })
    }
    this.syncElderMode()
    this.loadFromCacheInstant()
    this.refreshHomeBundle()
  },

  onShow() {
    this.syncElderMode()
    this.loadRecentCitiesLocal()
  },

  syncElderMode() {
    this.setData({ elderMode: Boolean(app.globalData.elderMode) })
  },

  // 0ms 瞬开：先用本机缓存立即渲染，告别首屏 10 秒白屏/转圈
  loadFromCacheInstant() {
    try {
      const cached = wx.getStorageSync(HOME_CACHE_KEY)
      if (cached && cached.featured && cached.featured.length > 0) {
        this.applyBundle(cached)
      }
    } catch (e) {}
    this.loadRecentCitiesLocal()
  },

  // 仅发 1 次聚合请求完成全首页刷新
  async refreshHomeBundle() {
    const hasCache = this.data.featuredCities.length > 0
    if (!hasCache) this.setData({ loading: true })

    try {
      const bundle = await api.getHomeBundle()
      if (bundle && bundle.featured) {
        this.applyBundle(bundle)
        try {
          wx.setStorageSync(HOME_CACHE_KEY, bundle)
        } catch (e) {}
      }
    } catch (err) {
      console.warn('home-bundle 拉取失败，启用降级加载:', err)
      await this.fallbackLoad()
    } finally {
      this.setData({ loading: false })
    }
  },

  async fallbackLoad() {
    try {
      const [generalRes, layflatRes, worldRes] = await Promise.all([
        api.getCities({ list_type: 'china_general', sort: 'overall_score', order: 'DESC', limit: 12 }),
        api.getCities({ list_type: 'china_layflat', sort: 'layflat_score', order: 'DESC', limit: 8 }),
        api.getCities({ list_type: 'world', sort: 'world_score', order: 'DESC', limit: 8 })
      ])
      const allGen = generalRes.cities || []
      this.applyBundle({
        totalCities: (generalRes.pagination && generalRes.pagination.total) || 554,
        featured: allGen.slice(0, 6),
        hot: allGen.slice(6, 12),
        rankings: {
          china_general: allGen.slice(0, 6),
          china_layflat: (layflatRes.cities || []).slice(0, 6),
          world: (worldRes.cities || []).slice(0, 6)
        }
      })
      dossiers.loadIndex().then(d => this.initDossiers(d && d.cities)).catch(() => {})
    } catch (e) {
      if (this.data.featuredCities.length === 0) {
        util.showToast('网络较慢，请下拉刷新')
      }
    }
  },

  applyBundle(bundle) {
    const bc = bundle.budgetCounts || {}
    const budgetRanges = [
      { range: '1', tier: '轻居 · 已实查', label: '1000元内', desc: '淡季实查宝藏小城', count: bc['1'] ?? 37 },
      { range: '2', tier: '舒居 · 已实查', label: '1000-2000元', desc: '热门旅居性价比', count: bc['2'] ?? 38 },
      { range: '3', tier: '品质 · 已实查', label: '2000元以上', desc: '成熟配套品质城', count: bc['3'] ?? 5 },
      { range: 'all', tier: '不设限', label: '国内全部', desc: '含海外切换全库查', count: bc.china ?? bc.all ?? 363 }
    ]

    const featuredCities = (bundle.featured || []).slice(0, 5).map(c => this.processCity(c, true, 'overall_score'))
    const hotCities = (bundle.hot || []).slice(0, 6).map(c => this.processCity(c, false, 'overall_score'))
    const rankings = bundle.rankings || {}
    const rankingData = {
      china_general: (rankings.china_general || []).slice(0, 5).map(c => this.processCity(c, false, 'overall_score')),
      china_layflat: (rankings.china_layflat || []).slice(0, 5).map(c => this.processCity(c, false, 'layflat_score')),
      world: (rankings.world || []).slice(0, 5).map(c => this.processCity(c, false, 'world_score'))
    }

    // 记录轻量城市索引，用于本地最近浏览零请求渲染
    this._cityLookup = {}
    for (const c of [...featuredCities, ...hotCities, ...rankingData.china_general, ...rankingData.china_layflat, ...rankingData.world]) {
      this._cityLookup[c.id] = { id: c.id, name: c.name, score: c.displayScore }
    }

    this.setData({
      totalCities: bundle.totalCities || 554,
      budgetRanges,
      featuredCities,
      hotCities,
      rankingData,
      currentRankingCities: rankingData[this.data.currentRankingTab] || []
    })

    if (Array.isArray(bundle.dossierCities) && bundle.dossierCities.length > 0) {
      this.initDossiers(bundle.dossierCities)
    } else if (!this.homeDossiers) {
      dossiers.loadIndex().then(d => this.initDossiers(d && d.cities)).catch(() => {})
    }
    this.loadRecentCitiesLocal()
  },

  initDossiers(cities) {
    if (!Array.isArray(cities) || cities.length === 0) return
    this.homeDossiers = cities.map(city => {
      const climate = city.climate || city
      const temperature = value => parseFloat((String(value).match(/-?\d+(?:\.\d+)?/) || [])[0])
      const annual = temperature(climate.annual_avg)
      const off = city.rent_seasons && city.rent_seasons.off_season
      const rent = city.off_rent_1br || (off && off.rent_1br)
      return {
        id: city.city_id,
        name: city.name,
        rent: rent ? rent.split(' / ')[0] : '暂无报价',
        highlight: city.archetype || city.one_liner || '',
        看海: city.can_see_sea === true || (!!city.sea_access && city.sea_access.can_see_sea === true),
        暖冬: temperature(climate.jan_avg) >= 10 || annual >= 18,
        避暑: temperature(climate.jul_avg) <= 26 || annual <= 16.5,
        供暖: (climate.heating || '').includes('有集中供暖')
      }
    })
    this.setData({ dossierCount: this.homeDossiers.length })
    this.showDossiers(this.data.dossierTab)
  },

  onDossierTab(e) {
    this.showDossiers(e.currentTarget.dataset.tab)
  },

  showDossiers(tab) {
    if (!this.homeDossiers) return
    this.setData({
      dossierReady: true,
      dossierTab: tab,
      dossierCards: this.homeDossiers.filter(city => tab === '全部' || city[tab]).slice(0, 16)
    })
  },

  processCity(city, isFeatured = false, scoreField = 'overall_score') {
    const v3 = city.v3_score
    const listHint = scoreField === 'world_score' ? 'world' : (scoreField === 'layflat_score' ? 'china_layflat' : (city.list_type || 'china_general'))
    const calibrated = util.calibrateScore(city, listHint)
    const displayScore = Number(calibrated).toFixed(1)

    let scoreSummary = '客观五维综合评估'
    if (v3 && v3.reputation_score != null && v3.rated_count >= 5) {
      scoreSummary = `客观 ${Number(v3.objective_score).toFixed(1)} · 口碑 ${Number(v3.reputation_score).toFixed(1)}`
    } else if (v3 && v3.objective_score != null) {
      scoreSummary = `客观五维 ${Number(v3.objective_score).toFixed(1)} · 综合评估`
    }

    const topDims = util.getTopDimensions(city)
    const mainTag = (city.tags && city.tags[0] && city.tags[0].tag_name) || (topDims[0] && topDims[0].label) || '宜居城市'
    const displayTags = []
    if (city.tags && city.tags.length > 0) {
      city.tags.slice(0, 3).forEach(t => { if (t.tag_name) displayTags.push(t.tag_name) })
    }
    if (displayTags.length === 0) {
      topDims.slice(0, 3).forEach(d => displayTags.push(d.label))
    }

    let imageUrl = ''
    if (city.cover_image && (city.cover_image.thumbnail_url || city.cover_image.image_url)) {
      imageUrl = city.cover_image.thumbnail_url || city.cover_image.image_url
    } else if (CITY_IMAGES[city.name]) {
      imageUrl = CITY_IMAGES[city.name]
    }
    if (imageUrl && imageUrl.startsWith('/')) {
      imageUrl = `https://yiju.zhibeimao.com${imageUrl}`
    }

    return {
      ...city,
      displayScore,
      scoreSummary,
      rentBadge: util.formatRentLabel(city),
      mainTag,
      displayTags,
      gradientIndex: getGradientIndex(city.name),
      imageUrl,
      hasImage: Boolean(imageUrl)
    }
  },

  onRankingTabChange(e) {
    const type = e.currentTarget.dataset.type
    const matched = this.data.rankingTabs.find(t => t.type === type)
    this.setData({
      currentRankingTab: type,
      currentRankingDesc: matched ? matched.desc : '',
      currentRankingCities: this.data.rankingData[type] || []
    })
  },

  onGoRankingTab() {
    wx.switchTab({ url: '/pages/ranking/ranking' })
  },

  // 纯本地读取最近浏览，0 次额外网络请求
  loadRecentCitiesLocal() {
    try {
      const savedObjs = wx.getStorageSync('recentVisitItems') || []
      if (Array.isArray(savedObjs) && savedObjs.length > 0) {
        this.setData({ recentCities: savedObjs.slice(0, 8) })
        return
      }
      const ids = wx.getStorageSync('recentVisits') || []
      if (Array.isArray(ids) && ids.length > 0 && this._cityLookup) {
        const list = ids.map(id => this._cityLookup[id]).filter(Boolean).slice(0, 6)
        this.setData({ recentCities: list })
      }
    } catch (e) {}
  },

  onClearRecent() {
    wx.showModal({
      title: '清空浏览记录',
      content: '确定清空最近浏览的城市记录吗？',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('recentVisits')
          wx.removeStorageSync('recentVisitItems')
          this.setData({ recentCities: [] })
          util.showToast('已清空', 'success')
        }
      }
    })
  },

  onSearchInput(e) {
    this.setData({ searchQuery: e.detail.value })
  },

  onClearSearch() {
    this.setData({ searchQuery: '' })
  },

  onSearchConfirm() {
    const query = this.data.searchQuery.trim()
    if (!query) {
      util.showToast('请输入城市名称')
      return
    }
    wx.navigateTo({
      url: `/pages/city-list/city-list?search=${encodeURIComponent(query)}&title=${encodeURIComponent('搜索：' + query)}`
    })
  },

  onQuickTagTap(e) {
    const type = e.currentTarget.dataset.type
    let url = '/pages/city-list/city-list?'
    switch (type) {
      case 'lowCost':
        url += 'title=轻成本宜居城市&sort=living_cost&order=DESC'
        break
      case 'elderly':
        url += 'title=养老医疗优选城市&sort=elderly_care&order=DESC'
        break
      case 'airQuality':
        url += 'title=空气优良城市&sort=air_quality&order=DESC'
        break
      case 'coastal':
        url += 'title=看海旅居城市&coastal=true'
        break
      default:
        url += 'title=全部宜居城市&sort=overall_score&order=DESC'
    }
    wx.navigateTo({ url })
  },

  onBudgetTap(e) {
    const tier = e.currentTarget.dataset.range
    const label = e.currentTarget.dataset.label || '按月租找城市'
    const title = tier === 'all' ? '全部宜居城市' : `月租 ${label} 城市`
    wx.navigateTo({
      url: `/pages/city-list/city-list?budget_tier=${encodeURIComponent(tier)}&title=${encodeURIComponent(title)}`
    })
  },

  onCityTap(e) {
    const cityId = e.currentTarget.dataset.id
    if (!cityId) return
    this.saveRecentVisit(cityId)
    wx.navigateTo({ url: `/pages/city-detail/city-detail?id=${cityId}` })
  },

  saveRecentVisit(cityId) {
    try {
      let recentIds = wx.getStorageSync('recentVisits') || []
      recentIds = recentIds.filter(id => Number(id) !== Number(cityId))
      recentIds.unshift(Number(cityId))
      wx.setStorageSync('recentVisits', recentIds.slice(0, 10))
    } catch (e) {}
  },

  onImageError(e) {
    const { index } = e.currentTarget.dataset
    if (index !== undefined) {
      this.setData({ [`featuredCities[${index}].hasImage`]: false })
    }
  },

  onViewMore(e) {
    const type = e.currentTarget.dataset.type
    const title = type === 'featured' ? '精选宜居城市' : '全部高分城市'
    wx.navigateTo({
      url: `/pages/city-list/city-list?budget_tier=all&title=${encodeURIComponent(title)}`
    })
  },

  onPullDownRefresh() {
    this.refreshHomeBundle().finally(() => {
      wx.stopPullDownRefresh()
    })
  },

  onShareAppMessage() {
    return {
      title: '易居城市｜550+城气候、房租、医疗实查，退休与旅居选城一次想清楚',
      path: '/pages/index/index'
    }
  },

  onShareTimeline() {
    return {
      title: '易居城市 · 全国退休与旅居深度档案与多城对比',
      query: ''
    }
  }
})
