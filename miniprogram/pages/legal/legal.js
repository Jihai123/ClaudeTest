// pages/legal/legal.js
Page({
  data: {
    activeTab: 'privacy',
    updatedDate: '2026年12月29日',
    canOpenWechatPrivacy: false
  },

  onLoad(options) {
    const type = options && options.type === 'user' ? 'user' : 'privacy'
    this.setData({
      activeTab: type,
      canOpenWechatPrivacy: typeof wx.openPrivacyContract === 'function'
    })
    this.updateTitle(type)
  },

  updateTitle(type) {
    wx.setNavigationBarTitle({
      title: type === 'user' ? '用户服务协议' : '隐私政策'
    })
  },

  onSwitchTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (!tab || tab === this.data.activeTab) return
    this.setData({ activeTab: tab })
    this.updateTitle(tab)
  },

  onOpenWechatPrivacy() {
    if (typeof wx.openPrivacyContract === 'function') {
      wx.openPrivacyContract({
        fail: () => {
          wx.showToast({
            title: '请直接在当前页面查阅完整隐私政策',
            icon: 'none'
          })
        }
      })
    } else {
      wx.showToast({
        title: '当前版本可直接阅读本页完整隐私政策',
        icon: 'none'
      })
    }
  }
})
