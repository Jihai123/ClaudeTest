// pages/mine/mine.js
const api = require('../../utils/api')
const util = require('../../utils/util')
const app = getApp()

Page({
  data: {
    userInfo: null,
    avatarLetter: '易',
    favoriteCities: [],
    recentCities: [],
    loadingRecent: false
  },

  onLoad() {
    this.refreshAll()
  },

  onShow() {
    this.refreshAll()
  },

  onPullDownRefresh() {
    this.refreshAll().finally(() => {
      wx.stopPullDownRefresh()
    })
  },

  async refreshAll() {
    const userInfo = app.globalData.userInfo || null
    const rawName = (userInfo && (userInfo.nickname || userInfo.username)) || '易'
    this.setData({
      userInfo,
      avatarLetter: String(rawName).charAt(0) || '易'
    })
    this.loadFavoriteCities()
    await this.loadRecentCities()
  },

  loadFavoriteCities() {
    try {
      const list = wx.getStorageSync('favoriteCities') || []
      this.setData({
        favoriteCities: Array.isArray(list) ? list : []
      })
    } catch (e) {
      this.setData({ favoriteCities: [] })
    }
  },

  async loadRecentCities() {
    try {
      const recentIds = wx.getStorageSync('recentVisits') || []
      if (!Array.isArray(recentIds) || recentIds.length === 0) {
        this.setData({ recentCities: [], loadingRecent: false })
        return
      }
      this.setData({ loadingRecent: true })
      const limitedIds = recentIds.slice(0, 6)
      const cities = await Promise.all(
        limitedIds.map(async (id) => {
          try {
            const city = await api.getCity(id)
            if (!city || !city.id) return null
            const score = city.list_type === 'china_layflat'
              ? (city.layflat_score || city.overall_score || 0)
              : (city.list_type === 'world' ? (city.world_score || city.overall_score || 0) : (city.overall_score || 0))
            return {
              id: city.id,
              name: city.name,
              province: city.province || city.country || '',
              score: Number(score).toFixed(1)
            }
          } catch (err) {
            return null
          }
        })
      )
      this.setData({
        recentCities: cities.filter(Boolean),
        loadingRecent: false
      })
    } catch (e) {
      this.setData({ recentCities: [], loadingRecent: false })
    }
  },

  onCityTap(e) {
    const cityId = e.currentTarget.dataset.id
    if (!cityId) return
    wx.navigateTo({
      url: `/pages/city-detail/city-detail?id=${cityId}`
    })
  },

  onRemoveFavorite(e) {
    const cityId = Number(e.currentTarget.dataset.id)
    const next = this.data.favoriteCities.filter(item => Number(item.id) !== cityId)
    try {
      wx.setStorageSync('favoriteCities', next)
    } catch (err) {}
    this.setData({ favoriteCities: next })
    util.showToast('已取消收藏')
  },

  onClearRecent() {
    wx.showModal({
      title: '清空浏览记录',
      content: '确定要清空本机的最近浏览记录吗？',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('recentVisits')
          this.setData({ recentCities: [] })
          util.showToast('已清空', 'success')
        }
      }
    })
  },

  onLogin() {
    wx.navigateTo({
      url: '/pages/login/login'
    })
  },

  async onLogout() {
    const confirmed = await util.showConfirm('确定要退出登录吗？')
    if (!confirmed) return
    app.clearUserInfo()
    this.setData({ userInfo: null })
    util.showToast('已退出登录', 'success')
  },

  onGoHome() {
    wx.switchTab({
      url: '/pages/index/index'
    })
  },

  onGoCompare() {
    wx.switchTab({
      url: '/pages/city-compare/city-compare'
    })
  },

  onOpenAgreement(e) {
    const type = e.currentTarget.dataset.type || 'privacy'
    wx.navigateTo({
      url: `/pages/legal/legal?type=${type}`
    })
  },

  onAboutTap() {
    wx.showModal({
      title: '关于易居城市',
      content: '易居城市致力于提供客观、实用的退休与旅居选城参考，涵盖全国及海外城市气候、租金、医疗与多城横向对比。网页版：yiju.zhibeimao.com',
      showCancel: false,
      confirmText: '知道了'
    })
  }
})
