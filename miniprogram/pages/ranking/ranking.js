// pages/ranking/ranking.js
const api = require('../../utils/api')
const util = require('../../utils/util')

Page({
  data: {
    activeTab: 'china',  // 默认显示养老定居榜
    subtitle: '侧重医疗配套、四季均衡与长住稳妥',
    cities: [],
    loading: false
  },

  onLoad(options) {
    if (wx.showShareMenu) {
      wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] })
    }
    if (options && ['china', 'layflat', 'world'].includes(options.tab)) {
      this.setData({ activeTab: options.tab })
    }
    this.updateNavTitle()
    this.loadRanking()
  },

  updateNavTitle() {
    const titles = {
      china: '养老定居榜 · 易居城市',
      layflat: '旅居度假榜 · 易居城市',
      world: '海外旅居榜 · 易居城市'
    }
    const subtitles = {
      china: '侧重医疗配套、四季均衡与长住稳妥',
      layflat: '侧重气候体感、山海风光与慢生活体验',
      world: '精选海外热门宜居与旅居目的地'
    }
    this.setData({ subtitle: subtitles[this.data.activeTab] || subtitles.china })
    wx.setNavigationBarTitle({ title: titles[this.data.activeTab] || '易居城市榜单' })
  },

  // 切换榜单类型
  onTabChange(e) {
    const tab = e.currentTarget.dataset.tab

    if (tab === this.data.activeTab) return

    this.setData({ activeTab: tab })
    this.updateNavTitle()
    this.loadRanking()
  },

  // 加载榜单数据
  async loadRanking() {
    this.setData({ loading: true })

    try {
      // 根据榜单类型构建参数
      const params = this.getRankingParams()

      // 调用API
      const result = await api.getCities(params)
      const cities = result.cities || []

      // 处理城市数据
      const processedCities = cities.map((city, index) =>
        this.processCityData(city, index)
      )

      this.setData({
        cities: processedCities,
        loading: false
      })

    } catch (error) {
      console.error('加载榜单失败:', error)
      util.showToast('加载失败，请重试')
      this.setData({ loading: false })
    }
  },

  // 获取榜单参数
  getRankingParams() {
    const { activeTab } = this.data

    // 基础参数 - 设置较大的limit以获取所有城市
    const params = {
      limit: 500
    }

    // 根据榜单类型设置筛选和排序
    switch (activeTab) {
      case 'world':
        // 世界城市排行榜
        params.list_type = 'world'
        params.sort = 'world_score'
        params.order = 'DESC'
        break

      case 'china':
        // 中国综合宜居城市排行榜
        params.list_type = 'china_general'
        params.sort = 'overall_score'
        params.order = 'DESC'
        break

      case 'layflat':
        // 旅居城市排行榜（躺平榜）
        params.list_type = 'china_layflat'
        params.sort = 'layflat_score'
        params.order = 'DESC'
        break
    }

    return params
  },

  // 处理城市数据
  processCityData(city, index) {
    const { activeTab } = this.data

    // 获取标签
    const topDimensions = util.getTopDimensions(city)
    const mainTag = topDimensions.length > 0 ? topDimensions[0].label : '宜居城市'
    const secondTag = topDimensions.length > 1 ? topDimensions[1].label : ''

    // 根据榜单类型确定显示的分数和标签
    let displayScore, scoreLabel

    switch (activeTab) {
      case 'world':
        displayScore = (city.world_score || 0).toFixed(1)
        scoreLabel = '旅居指数'
        break

      case 'china':
        displayScore = (city.overall_score || 0).toFixed(1)
        scoreLabel = '定居指数'
        break

      case 'layflat':
        displayScore = (city.layflat_score || 0).toFixed(1)
        scoreLabel = '旅居指数'
        // 旅居榜显示月租金作为第二标签
        if (city.avg_rent) {
          return {
            ...city,
            mainTag: `月租${city.avg_rent}元`,
            secondTag: mainTag,
            displayScore,
            scoreLabel
          }
        }
        break

      default:
        displayScore = (city.overall_score || 0).toFixed(1)
        scoreLabel = '综合评分'
    }

    return {
      ...city,
      mainTag,
      secondTag,
      displayScore,
      scoreLabel
    }
  },

  // 点击城市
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

  // 下拉刷新
  onPullDownRefresh() {
    this.loadRanking().then(() => {
      wx.stopPullDownRefresh()
    })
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
