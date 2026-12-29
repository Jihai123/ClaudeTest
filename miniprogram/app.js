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
    if (this.globalData.token) {
      this.syncCloudUserData('merge')
    }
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
    if (this.globalData.token) {
      this.syncCloudUserData('replace')
    }
  },

  // 收集本机所有核查清单记录（兼容对象 {key: true} 和数组两种格式）
  collectLocalChecklists() {
    const map = {}
    try {
      const info = wx.getStorageInfoSync()
      const keys = (info && Array.isArray(info.keys)) ? info.keys : []
      keys.forEach((k) => {
        const m = /^yiju_checklist_(\d+)$/.exec(k)
        if (m) {
          const val = wx.getStorageSync(k)
          if (val && typeof val === 'object' && Object.keys(val).length > 0) {
            map[m[1]] = val
          }
        }
      })
    } catch (e) {}
    return map
  },

  // 登录用户云端双向同步：收藏城市 + 6项实地核查清单 + 待对比列表 + 长辈模式
  syncCloudUserData(mode = 'merge') {
    const token = this.globalData.token
    if (!token) return Promise.resolve(null)

    let favItems = []
    let compareIds = []
    try {
      favItems = wx.getStorageSync('favoriteCities') || []
      compareIds = wx.getStorageSync('compareCityIds') || []
    } catch (e) {}

    const favIds = (Array.isArray(favItems) ? favItems : [])
      .map(x => Number(x && x.id))
      .filter(n => Number.isInteger(n) && n > 0)
    const checklists = this.collectLocalChecklists()

    return new Promise((resolve) => {
      wx.request({
        url: `${this.globalData.apiBaseUrl}/cities/user-sync`,
        method: 'PUT',
        header: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        data: {
          mode,
          favorites: favIds,
          checklists,
          compare_ids: Array.isArray(compareIds) ? compareIds : [],
          elder_mode: Boolean(this.globalData.elderMode)
        },
        success: (res) => {
          if (res.statusCode >= 200 && res.statusCode < 300 && res.data && res.data.synced) {
            const cloud = res.data
            // 回写云端核查清单到本地
            if (cloud.checklists && typeof cloud.checklists === 'object') {
              Object.keys(cloud.checklists).forEach((cid) => {
                try {
                  wx.setStorageSync(`yiju_checklist_${cid}`, cloud.checklists[cid])
                } catch (e) {}
              })
            }
            if (Array.isArray(cloud.compare_ids) && cloud.compare_ids.length > 0) {
              try {
                wx.setStorageSync('compareCityIds', cloud.compare_ids)
              } catch (e) {}
            }
            // 若云端包含本机尚无完整信息的收藏 ID，占位保留并异步补齐名称
            if (Array.isArray(cloud.favorites) && cloud.favorites.length > 0) {
              const existingMap = new Map((Array.isArray(favItems) ? favItems : []).map(x => [Number(x.id), x]))
              const mergedItems = cloud.favorites.map(id => existingMap.get(Number(id)) || { id: Number(id), name: `城市 #${id}`, province: '', score: '' })
              try {
                wx.setStorageSync('favoriteCities', mergedItems)
                wx.setStorageSync('yiju_last_cloud_sync', cloud.updated_at || new Date().toISOString())
              } catch (e) {}
              // 补齐云端拉回但本机缺名称的收藏城市
              const missingIds = mergedItems.filter(x => /^城市 #/.test(x.name)).map(x => x.id)
              if (missingIds.length > 0) {
                wx.request({
                  url: `${this.globalData.apiBaseUrl}/cities/v3/compare?ids=${missingIds.slice(0, 4).join(',')}`,
                  method: 'GET',
                  success: (cr) => {
                    if (cr.statusCode === 200 && cr.data && Array.isArray(cr.data.cities)) {
                      const fillMap = new Map(cr.data.cities.map(c => [Number(c.id), c]))
                      const cur = wx.getStorageSync('favoriteCities') || []
                      const updated = cur.map(item => {
                        const hit = fillMap.get(Number(item.id))
                        if (!hit) return item
                        return {
                          id: hit.id,
                          name: hit.display_name || hit.name,
                          province: hit.province || hit.country || '',
                          score: hit.calibrated_score ? Number(hit.calibrated_score).toFixed(1) : item.score
                        }
                      })
                      wx.setStorageSync('favoriteCities', updated)
                    }
                  }
                })
              }
            } else {
              try {
                wx.setStorageSync('yiju_last_cloud_sync', cloud.updated_at || new Date().toISOString())
              } catch (e) {}
            }
            resolve(cloud)
          } else {
            resolve(null)
          }
        },
        fail: () => resolve(null)
      })
    })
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
