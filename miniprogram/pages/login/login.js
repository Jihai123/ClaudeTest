// pages/login/login.js
const app = getApp()
const api = require('../../utils/api')

Page({
  data: {
    elderMode: false,
    loading: false,
    // 登录方式: 'wechat' | 'password'
    loginType: 'wechat',
    // 表单数据
    username: '',
    password: '',
    showPassword: false,
    // 微信登录时的用户信息
    wxNickname: '',
    wxAvatarUrl: '',
    // 用户协议与隐私政策（默认不勾选，必须由用户主动勾选同意）
    agreedToTerms: false
  },

  onLoad() {
    this.setData({ elderMode: Boolean(app.globalData.elderMode) })
  },

  onShow() {
    this.setData({ elderMode: Boolean(app.globalData.elderMode) })
  },

  // 切换登录方式
  switchLoginType(e) {
    const type = e.currentTarget.dataset.type
    this.setData({ loginType: type })
  },

  // 输入用户名
  onUsernameInput(e) {
    this.setData({ username: e.detail.value })
  },

  // 输入密码
  onPasswordInput(e) {
    this.setData({ password: e.detail.value })
  },

  // 切换密码显示
  togglePassword() {
    this.setData({ showPassword: !this.data.showPassword })
  },

  // 选择头像（微信新API）
  onChooseAvatar(e) {
    const avatarUrl = e.detail.avatarUrl
    this.setData({ wxAvatarUrl: avatarUrl })
  },

  // 输入昵称
  onNicknameInput(e) {
    this.setData({ wxNickname: e.detail.value })
  },

  // 切换同意协议勾选状态
  onToggleAgree() {
    this.setData({ agreedToTerms: !this.data.agreedToTerms })
  },

  // 打开用户服务协议
  onOpenUserAgreement() {
    wx.navigateTo({
      url: '/pages/legal/legal?type=user'
    })
  },

  // 打开隐私政策
  onOpenPrivacyPolicy() {
    wx.navigateTo({
      url: '/pages/legal/legal?type=privacy'
    })
  },

  // 忘记密码提示
  onForgotPassword() {
    wx.showModal({
      title: '找回密码说明',
      content: '建议直接使用「微信一键登录」。如需找回网站账号密码，请访问 yiju.zhibeimao.com 处理。',
      showCancel: false,
      confirmText: '知道了'
    })
  },

  // 校验是否已主动勾选协议
  ensureAgreedToTerms() {
    if (this.data.agreedToTerms) return true
    wx.showModal({
      title: '请先阅读并同意协议',
      content: '登录前请先阅读《用户服务协议》和《隐私政策》，确认后请手动勾选页面下方的同意选项。',
      cancelText: '阅读隐私政策',
      confirmText: '我知道了',
      success: (res) => {
        if (res.cancel) {
          this.onOpenPrivacyPolicy()
        }
      }
    })
    return false
  },

  // 用户名密码登录
  async onPasswordLogin() {
    if (!this.ensureAgreedToTerms()) return
    const { username, password } = this.data

    if (!username.trim()) {
      wx.showToast({ title: '请输入用户名', icon: 'none' })
      return
    }
    if (!password) {
      wx.showToast({ title: '请输入密码', icon: 'none' })
      return
    }

    if (this.data.loading) return
    this.setData({ loading: true })

    try {
      const result = await api.login(username, password)

      // 保存登录状态并立即合并云端收藏与核查清单
      app.setUserInfo(result.user, result.token)
      if (app.syncCloudUserData) {
        await app.syncCloudUserData('merge')
      }

      wx.showToast({
        title: '登录成功',
        icon: 'success',
        duration: 1500
      })

      setTimeout(() => {
        wx.navigateBack()
      }, 1500)

    } catch (error) {
      console.error('登录失败:', error)
      wx.showToast({
        title: error.message || '用户名或密码错误',
        icon: 'none'
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  // 微信一键登录
  async onWechatLogin() {
    if (!this.ensureAgreedToTerms()) return
    if (this.data.loading) return

    this.setData({ loading: true })

    try {
      // 1. 调用 wx.login 获取 code
      const loginRes = await new Promise((resolve, reject) => {
        wx.login({
          success: resolve,
          fail: reject
        })
      })

      if (!loginRes.code) {
        throw new Error('获取登录凭证失败')
      }

      // 2. 构造用户信息（使用用户填写的昵称和头像）
      const { wxNickname, wxAvatarUrl } = this.data
      const userInfo = {
        nickName: wxNickname || '',
        avatarUrl: wxAvatarUrl || ''
      }

      // 3. 调用服务器登录接口
      const result = await api.wechatLogin(loginRes.code, userInfo)

      // 4. 保存登录状态并立即合并云端收藏与核查清单
      app.setUserInfo(result.user, result.token)
      if (app.syncCloudUserData) {
        await app.syncCloudUserData('merge')
      }

      wx.showToast({
        title: '登录成功',
        icon: 'success',
        duration: 1500
      })

      // 5. 返回上一页
      setTimeout(() => {
        wx.navigateBack()
      }, 1500)

    } catch (error) {
      console.error('登录失败:', error)
      wx.showToast({
        title: error.message || '登录失败',
        icon: 'none'
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  // 返回上一页
  onBack() {
    wx.navigateBack()
  }
})
