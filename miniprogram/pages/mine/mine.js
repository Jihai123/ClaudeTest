// pages/mine/mine.js - V3 Personal Center + Elder Mode + Zero-Request Local Recent Visits
const util = require('../../utils/util')
const app = getApp()

Page({
  data: {
    elderMode: false,
    userInfo: null,
    avatarLetter: '宜',
    favoriteCities: [],
    recentCities: []
  },

  onLoad() {
    this.refreshAll()
  },

  onShow() {
    this.refreshAll()
  },

  onPullDownRefresh() {
    this.refreshAll()
    wx.stopPullDownRefresh()
  },

  refreshAll() {
    const userInfo = app.globalData.userInfo || null
    const rawName = (userInfo && (userInfo.nickname || userInfo.username)) || '宜'
    this.setData({
      elderMode: Boolean(app.globalData.elderMode),
      userInfo,
      avatarLetter: String(rawName).charAt(0) || '宜'
    })
    this.loadFavoriteCities()
    this.loadRecentCitiesLocal()
    if (app.globalData.token && app.syncCloudUserData) {
      app.syncCloudUserData('merge').then(() => {
        this.loadFavoriteCities()
      })
    }
  },

  onToggleElderMode(e) {
    const enabled = Boolean(e.detail && e.detail.value)
    app.setElderMode(enabled)
    this.setData({ elderMode: enabled })
    util.showToast(enabled ? '已开启长辈大字模式' : '已恢复标准字号', 'success')
  },

  loadFavoriteCities() {
    try {
      const list = wx.getStorageSync('favoriteCities') || []
      this.setData({ favoriteCities: Array.isArray(list) ? list : [] })
    } catch (e) {
      this.setData({ favoriteCities: [] })
    }
  },

  loadRecentCitiesLocal() {
    try {
      const saved = wx.getStorageSync('recentVisitItems') || []
      this.setData({ recentCities: Array.isArray(saved) ? saved.slice(0, 10) : [] })
    } catch (e) {
      this.setData({ recentCities: [] })
    }
  },

  onCityTap(e) {
    const cityId = e.currentTarget.dataset.id
    if (!cityId) return
    wx.navigateTo({ url: `/pages/city-detail/city-detail?id=${cityId}` })
  },

  onRemoveFavorite(e) {
    const cityId = Number(e.currentTarget.dataset.id)
    const next = this.data.favoriteCities.filter(item => Number(item.id) !== cityId)
    try {
      wx.setStorageSync('favoriteCities', next)
    } catch (err) {}
    this.setData({ favoriteCities: next })
    if (app.globalData.token && app.syncCloudUserData) {
      app.syncCloudUserData('replace')
    }
    util.showToast('已取消收藏')
  },

  onCompareFavorites() {
    const ids = this.data.favoriteCities.map(c => Number(c.id)).filter(Boolean).slice(0, 4)
    if (ids.length < 2) {
      util.showToast('请至少收藏 2 座城市再对比')
      return
    }
    try {
      wx.setStorageSync('pendingCompareIds', ids)
    } catch (e) {}
    wx.switchTab({ url: '/pages/city-compare/city-compare' })
  },

  onClearRecent() {
    wx.showModal({
      title: '清空浏览记录',
      content: '确定要清空本机的最近浏览记录吗？',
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

  onLogin() {
    wx.navigateTo({ url: '/pages/login/login' })
  },

  async onLogout() {
    const confirmed = await util.showConfirm('确定要退出登录吗？')
    if (!confirmed) return
    app.clearUserInfo()
    this.setData({ userInfo: null, avatarLetter: '宜' })
    util.showToast('已退出登录', 'success')
  },

  onGoHome() {
    wx.switchTab({ url: '/pages/index/index' })
  },

  onGoCompare() {
    wx.switchTab({ url: '/pages/city-compare/city-compare' })
  },

  onOpenAgreement(e) {
    const type = e.currentTarget.dataset.type || 'privacy'
    wx.navigateTo({ url: `/pages/legal/legal?type=${type}` })
  },

  onAboutTap() {
    wx.showModal({
      title: '关于宜居城市',
      content: '宜居城市致力于提供客观、实用的退休与旅居选城参考，涵盖全国及海外城市气候、租金、医疗与多城横向对比。官方网站：yiju.zhibeimao.com',
      showCancel: false,
      confirmText: '知道了'
    })
  }
})
