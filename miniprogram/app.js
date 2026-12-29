// app.js
App({
  globalData: {
    userInfo: null,
    token: null,
    elderMode: false,
    // 生产环境: https://yiju.zhibeimao.com/api
    apiBaseUrl: 'https://yiju.zhibeimao.com/api'
  },

  onLaunch() {
    this.checkLoginStatus()
    this.loadElderMode()
    this.getSystemInfo()
  },

  loadElderMode() {
    try {
      this.globalData.elderMode = Boolean(wx.getStorageSync('yiju_elder_mode'))
    } catch (e) {
      this.globalData.elderMode = false
    }
  },

  setElderMode(enabled) {
    this.globalData.elderMode = Boolean(enabled)
    try {
      wx.setStorageSync('yiju_elder_mode', Boolean(enabled))
    } catch (e) {}
  },

  onShow() {
    // 小程序显示时执行
    console.log('小程序显示')
  },

  onHide() {
    // 小程序隐藏时执行
    console.log('小程序隐藏')
  },

  // 检查登录状态
  checkLoginStatus() {
    const token = wx.getStorageSync('token')
    const userInfo = wx.getStorageSync('userInfo')

    if (token && userInfo) {
      this.globalData.token = token
      this.globalData.userInfo = userInfo
    }
  },

  // 获取系统信息（兼容新旧版本微信）
  getSystemInfo() {
    try {
      // 优先使用新 API（微信基础库 2.20.1+）
      if (wx.getDeviceInfo && wx.getWindowInfo && wx.getAppBaseInfo) {
        const deviceInfo = wx.getDeviceInfo()
        const windowInfo = wx.getWindowInfo()
        const appBaseInfo = wx.getAppBaseInfo()

        this.globalData.systemInfo = {
          ...deviceInfo,
          ...windowInfo,
          ...appBaseInfo
        }
      } else {
        // 降级使用旧 API（兼容旧版本微信）
        wx.getSystemInfo({
          success: (res) => {
            this.globalData.systemInfo = res
            console.log('系统信息(旧API):', res)
          },
          fail: (err) => {
            console.error('获取系统信息失败:', err)
          }
        })
        return
      }

      console.log('系统信息:', this.globalData.systemInfo)
    } catch (e) {
      console.error('获取系统信息失败:', e)
      // 最后的降级方案
      this.globalData.systemInfo = {}
    }
  },

  // 设置用户信息
  setUserInfo(userInfo, token) {
    this.globalData.userInfo = userInfo
    this.globalData.token = token

    // 保存到本地存储
    wx.setStorageSync('userInfo', userInfo)
    wx.setStorageSync('token', token)
  },

  // 清除用户信息
  clearUserInfo() {
    this.globalData.userInfo = null
    this.globalData.token = null

    // 清除本地存储
    wx.removeStorageSync('userInfo')
    wx.removeStorageSync('token')
  }
})
