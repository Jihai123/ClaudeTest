// pages/city-list/city-list.js
const api = require('../../utils/api')
const util = require('../../utils/util')
const app = getApp()

Page({
  data: {
    elderMode: false,
    // 页面信息
    pageTitle: '城市列表',
    isSearchMode: false,
    emptyText: '暂无城市数据',

    // 搜索和筛选
    searchQuery: '',
    filters: {},
    budgetTier: '',
    hasDossier: false,
    scope: 'china', // 'china' | 'world'
    isCoastal: false,
    listType: '',

    // 省份/国家/地区筛选
    provinceOptions: [{ name: '全部省份', value: '' }],
    selectedProvince: '',
    selectedProvinceIndex: 0,
    regionOptions: ['全部地区', '华东', '华南', '华北', '西南', '西北', '东北', '华中'],
    selectedRegion: '',
    selectedRegionIndex: 0,

    // 排序
    sortField: 'overall_score',
    sortOrder: 'DESC',

    // 数据
    cities: [],
    totalCount: 0,
    page: 1,
    pageSize: 20,
    hasMore: true,
    loading: false
  },

  onLoad(options) {
    if (wx.showShareMenu) {
      wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] })
    }
    this.rawOptions = options || {}
    this.setData({ elderMode: Boolean(app.globalData.elderMode) })
    // 解析页面参数
    this.parseOptions(options)

    const navTitle = this.data.searchQuery
      ? `${this.data.searchQuery}宜居城市`
      : `${this.data.pageTitle || '城市列表'} · 宜居城市`
    wx.setNavigationBarTitle({ title: navTitle })

    // 加载省份/国家列表
    this.loadProvinces()

    // 尝试本机缓存瞬时渲染，再刷新
    this.tryInstantBudgetCache()
    // 加载城市数据
    this.loadCities(true)
  },

  onShow() {
    this.setData({ elderMode: Boolean(app.globalData.elderMode) })
  },

  tryInstantBudgetCache() {
    if (!this.data.budgetTier) return
    try {
      const key = `yiju_budget_v2_${this.data.scope}_${this.data.budgetTier}`
      const cached = wx.getStorageSync(key)
      if (cached && Array.isArray(cached.cities) && cached.cities.length > 0) {
        this.setData({
          cities: cached.cities,
          totalCount: cached.total || cached.cities.length,
          hasMore: cached.cities.length < (cached.total || 0)
        })
      }
    } catch (e) {}
  },

  // 切换国内 / 海外范围
  onScopeChange(e) {
    const scope = e.currentTarget.dataset.scope === 'world' ? 'world' : 'china'
    if (scope === this.data.scope) return
    this.setData({
      scope,
      selectedProvince: '',
      selectedProvinceIndex: 0,
      selectedRegion: '',
      selectedRegionIndex: 0,
      cities: []
    })
    this.loadProvinces()
    this.tryInstantBudgetCache()
    this.loadCities(true)
  },

  // 加载省份或国家列表
  async loadProvinces() {
    try {
      const isWorld = this.data.scope === 'world' || this.data.listType === 'world'
      const result = await api.getProvinces({ list_type: isWorld ? 'world' : (this.data.listType || 'china_general') })
      if (result && result.items) {
        const provinceOptions = [{ name: isWorld ? '全部国家' : '全部省份', value: '' }]
        result.items.forEach(p => {
          provinceOptions.push({ name: p, value: p })
        })
        this.setData({ provinceOptions })
      }
    } catch (error) {
      console.error('加载地区选项失败:', error)
    }
  },

  // 解析页面参数
  parseOptions(options) {
    const updates = {}

    // 页面标题
    if (options.title) {
      updates.pageTitle = decodeURIComponent(options.title)
    }

    // 搜索模式
    if (options.search) {
      updates.isSearchMode = true
      updates.searchQuery = decodeURIComponent(options.search)
      updates.pageTitle = '搜索结果'
    }

    // 筛选条件
    if (options.filter) {
      try {
        updates.filters = JSON.parse(decodeURIComponent(options.filter))
      } catch (e) {
        console.error('解析筛选条件失败:', e)
      }
    }

    // 榜单类型
    if (options.list_type) {
      updates.listType = options.list_type
    }

    // 统一按月租档位
    if (options.budget_tier) {
      updates.budgetTier = decodeURIComponent(options.budget_tier)
    }

    if (options.scope === 'world' || options.scope === 'china') {
      updates.scope = options.scope
    }

    if (options.has_dossier === '1' || options.has_dossier === 'true') {
      updates.hasDossier = true
    }

    // 沿海城市
    if (options.coastal === 'true') {
      updates.isCoastal = true
    }

    // 排序
    if (options.sort) {
      updates.sortField = options.sort
    }
    if (options.order) {
      updates.sortOrder = options.order
    }

    // 自定义分页大小（用于显示更多城市）
    if (options.limit) {
      updates.pageSize = parseInt(options.limit) || 20
    }

    this.setData(updates)
  },

  // 加载城市数据
  async loadCities(reset = false) {
    if (this.data.loading) return

    this.setData({ loading: true })

    try {
      // 重置分页
      if (reset) {
        this.setData({
          cities: [],
          page: 1,
          hasMore: true
        })
      }

      let result
      if (this.data.budgetTier) {
        const isWorld = this.data.scope === 'world'
        result = await api.getCitiesByBudget({
          tier: this.data.budgetTier,
          scope: this.data.scope,
          page: this.data.page,
          limit: this.data.pageSize,
          province: !isWorld ? (this.data.selectedProvince || '') : '',
          country: isWorld ? (this.data.selectedProvince || '') : '',
          region: !isWorld ? (this.data.selectedRegion || '') : ''
        })
      } else {
        // 全部搜索/筛选统一走 V3 去重目录接口：支持中文、省份、国家、全拼与首字母，修正生活成本极性
        const v3Params = {
          page: this.data.page,
          limit: this.data.pageSize,
          order: this.data.sortOrder,
          lite: 1
        }
        const sortMap = {
          overall_score: 'score',
          layflat_score: 'score',
          world_score: 'score',
          living_cost: 'living_cost',
          air_quality: 'air_quality',
          medical_facilities: 'medical_facilities',
          elderly_care: 'elderly_care'
        }
        v3Params.sort = sortMap[this.data.sortField] || 'score'

        if (this.data.listType) v3Params.list_type = this.data.listType
        if (this.data.hasDossier) v3Params.has_dossier = 1
        if (this.data.selectedProvince) {
          if (this.data.scope === 'world' || this.data.listType === 'world') {
            v3Params.country = this.data.selectedProvince
          } else {
            v3Params.province = this.data.selectedProvince
          }
        }
        if (this.data.selectedRegion) v3Params.region = this.data.selectedRegion

        // 处理快捷标签传入的筛选
        const baseFilters = this.data.filters || {}
        if (baseFilters.elderly_care_min || baseFilters.medical_facilities_min) v3Params.elderly = 1
        if (baseFilters.air_quality_min) v3Params.high_air = 1
        if (baseFilters.living_cost_min || baseFilters.living_cost_max) v3Params.low_cost = 1

        let queryCoastal = Boolean(this.data.isCoastal)
        if (this.data.searchQuery) {
          const parsed = this.parseSearchKeywords(this.data.searchQuery)
          if (parsed.coastal) queryCoastal = true
          if (parsed.low_cost) v3Params.low_cost = 1
          if (parsed.high_air) v3Params.high_air = 1
          if (parsed.elderly) v3Params.elderly = 1
          if (parsed.keywords && parsed.keywords.length > 0) {
            v3Params.search = parsed.keywords.join(' ')
            // 搜具体地名时不强限国内，支持搜「清迈」「东京」等海外城
            v3Params.scope = 'all'
          }
        }
        if (queryCoastal) v3Params.coastal = 1

        result = await api.getV3Catalog(v3Params)
      }
      const cities = result.cities || []

      // 处理城市数据
      const processedCities = cities.map(city => this.processCityData(city))

      // 更新数据
      const allCities = reset ? processedCities : [...this.data.cities, ...processedCities]
      const realTotal = (result.pagination && result.pagination.total) || result.total || allCities.length

      this.setData({
        cities: allCities,
        totalCount: realTotal,
        hasMore: allCities.length < realTotal && cities.length >= this.data.pageSize,
        loading: false,
        emptyText: this.data.searchQuery ? `未找到"${this.data.searchQuery}"相关城市` : '暂无符合条件的城市'
      })

      // 首页无筛选第一页写入本地缓存，下次秒开
      if (reset && this.data.budgetTier && !this.data.selectedProvince && !this.data.selectedRegion && allCities.length > 0) {
        try {
          wx.setStorageSync(`yiju_budget_v2_${this.data.scope}_${this.data.budgetTier}`, {
            total: realTotal,
            cities: allCities
          })
        } catch (e) {}
      }

    } catch (error) {
      console.error('加载城市列表失败:', error)
      util.showToast('加载失败，请重试')
      this.setData({ loading: false })
    }
  },

  // 解析搜索关键词（修正生活成本极性：低成本/便宜走 low_cost=1，避免反向搜出北上广）
  parseSearchKeywords(query) {
    const result = {
      keywords: [],
      coastal: false,
      low_cost: false,
      high_air: false,
      elderly: false
    }

    const q = String(query || '').trim()
    if (/^(看海|海边|沿海|海滨)$/.test(q)) {
      result.coastal = true
      return result
    }
    if (/^(养老|退休|医疗|看病)$/.test(q)) {
      result.elderly = true
      return result
    }
    if (/^(性价比|便宜|低成本|轻成本|省钱)$/.test(q)) {
      result.low_cost = true
      return result
    }
    if (/^(空气好|空气|洗肺)$/.test(q)) {
      result.high_air = true
      return result
    }

    result.keywords = [q]
    return result
  },

  // 处理城市数据
  processCityData(city) {
    const score = util.calibrateScore(city, this.data.listType || city.list_type)
    let scoreLabel = '综合评分'
    if (this.data.listType === 'world' || city.list_type === 'world') {
      scoreLabel = '旅居指数'
    } else if (this.data.listType === 'china_layflat' || city.list_type === 'china_layflat') {
      scoreLabel = '旅居指数'
    }

    const emotional = util.getEmotionalScore(score)
    const topDimensions = util.getTopDimensions(city)
    let mainTag = topDimensions.length > 0 ? topDimensions[0].label : '宜居城市'
    const secondTag = topDimensions.length > 1 ? topDimensions[1].label : ''
    const rentLabel = util.formatRentLabel(city)
    if (rentLabel) {
      mainTag = rentLabel
    }

    return {
      ...city,
      name: city.display_name || city.name,
      display_score: Number(score).toFixed(1),
      overall_score: Number(score).toFixed(1),
      scoreLabel,
      emoji: emotional.emoji,
      mainTag,
      secondTag: city.has_dossier ? '深度实查' : secondTag,
      location: city.province || city.country || ''
    }
  },

  // ================================
  // 搜索功能
  // ================================

  onSearchInput(e) {
    this.setData({
      searchQuery: e.detail.value
    })
  },

  onSearchConfirm() {
    this.loadCities(true)
  },

  onClearSearch() {
    this.setData({
      searchQuery: '',
      isCoastal: false
    })
    this.loadCities(true)
  },

  // ================================
  // 排序功能
  // ================================

  onSortChange(e) {
    const field = e.currentTarget.dataset.field
    let order = 'DESC'

    // 如果点击的是当前排序字段，切换排序方向
    if (this.data.sortField === field) {
      order = this.data.sortOrder === 'DESC' ? 'ASC' : 'DESC'
    }

    this.setData({
      sortField: field,
      sortOrder: order
    })

    this.loadCities(true)
  },

  // ================================
  // 点击事件
  // ================================

  onCityTap(e) {
    const cityId = e.currentTarget.dataset.id

    // 保存到最近访问
    this.saveRecentVisit(cityId)

    // 跳转到详情页
    wx.navigateTo({
      url: `/pages/city-detail/city-detail?id=${cityId}`
    })
  },

  // 保存最近访问
  saveRecentVisit(cityId) {
    try {
      let recentIds = wx.getStorageSync('recentVisits') || []
      recentIds = recentIds.filter(id => id !== cityId)
      recentIds.unshift(cityId)
      if (recentIds.length > 10) {
        recentIds = recentIds.slice(0, 10)
      }
      wx.setStorageSync('recentVisits', recentIds)
    } catch (e) {
      console.error('保存最近访问失败:', e)
    }
  },

  // 加载更多
  onLoadMore() {
    if (!this.data.hasMore || this.data.loading) return

    this.setData({
      page: this.data.page + 1
    })

    this.loadCities(false)
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.loadCities(true).then(() => {
      wx.stopPullDownRefresh()
    })
  },

  // ================================
  // 省份/地区筛选
  // ================================

  // 省份选择变化
  onProvinceChange(e) {
    const index = parseInt(e.detail.value)
    const province = this.data.provinceOptions[index]
    this.setData({
      selectedProvinceIndex: index,
      selectedProvince: province ? province.value : ''
    })
    this.loadCities(true)
  },

  // 地区选择变化
  onRegionChange(e) {
    const index = parseInt(e.detail.value)
    const region = index === 0 ? '' : this.data.regionOptions[index]
    this.setData({
      selectedRegionIndex: index,
      selectedRegion: region
    })
    this.loadCities(true)
  },

  // 清除筛选
  onClearFilters() {
    this.setData({
      selectedProvince: '',
      selectedProvinceIndex: 0,
      selectedRegion: '',
      selectedRegionIndex: 0
    })
    this.loadCities(true)
  },

  buildShareQuery() {
    const pairs = []
    if (this.data.pageTitle && this.data.pageTitle !== '城市列表') {
      pairs.push(`title=${encodeURIComponent(this.data.pageTitle)}`)
    }
    if (this.data.searchQuery) {
      pairs.push(`search=${encodeURIComponent(this.data.searchQuery)}`)
    }
    if (this.data.budgetTier) {
      pairs.push(`budget_tier=${encodeURIComponent(this.data.budgetTier)}`)
      pairs.push(`scope=${encodeURIComponent(this.data.scope || 'china')}`)
    }
    if (this.data.hasDossier) {
      pairs.push('has_dossier=1')
    }
    if (this.data.listType) {
      pairs.push(`list_type=${encodeURIComponent(this.data.listType)}`)
    }
    if (this.data.isCoastal) {
      pairs.push('coastal=true')
    }
    if (this.data.sortField && this.data.sortField !== 'overall_score') {
      pairs.push(`sort=${encodeURIComponent(this.data.sortField)}`)
      pairs.push(`order=${encodeURIComponent(this.data.sortOrder)}`)
    }
    if (this.data.filters && Object.keys(this.data.filters).length > 0) {
      pairs.push(`filter=${encodeURIComponent(JSON.stringify(this.data.filters))}`)
    }
    return pairs.join('&')
  },

  onShareAppMessage() {
    const label = this.data.searchQuery ? `「${this.data.searchQuery}」相关` : (this.data.pageTitle || '精选宜居')
    const query = this.buildShareQuery()
    return {
      title: `${label}城市清单｜查淡旺季房租、气候供暖与三甲医院 · 宜居城市`,
      path: query ? `/pages/city-list/city-list?${query}` : '/pages/city-list/city-list'
    }
  },

  onShareTimeline() {
    const label = this.data.searchQuery ? `${this.data.searchQuery}宜居城市` : (this.data.pageTitle || '精选宜居城市')
    return {
      title: `${label}清单 · 宜居城市实查`,
      query: this.buildShareQuery()
    }
  }
})
