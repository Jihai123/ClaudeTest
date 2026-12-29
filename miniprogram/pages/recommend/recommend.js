// pages/recommend/recommend.js - V3 Smart 30s Matcher + Honest Empty Relax + Elder Mode
const api = require('../../utils/api')
const util = require('../../utils/util')
const poster = require('../../utils/poster')
const app = getApp()

Page({
  data: {
    elderMode: false,
    posterImagePath: '',
    budgetOptions: [
      { value: 'low', label: '轻成本 (实查≤¥1000)', icon: '💰' },
      { value: 'mid', label: '性价比平衡 (≤¥2000)', icon: '💵' },
      { value: 'high', label: '预算宽松不限', icon: '💎' }
    ],
    climateOptions: [
      { value: 'warm', label: '偏爱暖冬不冷', icon: '☀️' },
      { value: 'mild', label: '四季温和适中', icon: '🌿' },
      { value: 'cool', label: '偏爱凉爽避暑', icon: '❄️' },
      { value: 'any', label: '气候不限', icon: '🌍' }
    ],
    preferenceOptions: [
      { value: 'layflat', label: '旅居慢生活', icon: '🏡' },
      { value: 'balanced', label: '养老定居均衡', icon: '🏙️' },
      { value: 'coastal', label: '海滨看海生活', icon: '🌊' },
      { value: 'medical', label: '医疗养老优先', icon: '🏥' }
    ],
    answers: {
      budget: 'mid',
      climate: 'warm',
      preference: 'coastal'
    },
    loading: false,
    matchedCities: [],
    relaxSuggestions: [],
    hasMatched: false,
    totalCandidates: 0
  },

  onLoad() {
    this.syncElderMode()
  },

  onShow() {
    this.syncElderMode()
  },

  syncElderMode() {
    this.setData({ elderMode: Boolean(app.globalData.elderMode) })
  },

  onSelectOption(e) {
    const { question, value } = e.currentTarget.dataset
    const answers = { ...this.data.answers, [question]: value }
    this.setData({ answers })
  },

  onRelaxCondition(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return
    const nextVal = field === 'budget' ? 'high' : 'any'
    const answers = { ...this.data.answers, [field]: nextVal }
    this.setData({ answers })
    this.onGenerateRecommendation()
  },

  async onGenerateRecommendation() {
    const { answers } = this.data
    this.setData({ loading: true })

    try {
      const res = await api.matchCities({
        budget: answers.budget,
        climate: answers.climate,
        preference: answers.preference,
        limit: 6
      })

      const cities = (res.cities || []).map(city => {
        const score = util.calibrateScore(city, city.list_type)
        const rentLabel = util.formatRentLabel(city)
        return {
          ...city,
          display_score: Number(score).toFixed(1),
          rent_text: rentLabel || '实租详见深度档案',
          temp_text: city.avg_temp != null ? `年均 ${city.avg_temp}℃` : (city.climate || ''),
          cover_url: (city.cover_image && (city.cover_image.thumbnail_url || city.cover_image.image_url)) || '',
          match_reasons: Array.isArray(city.match_reasons) ? city.match_reasons.slice(0, 3) : []
        }
      })

      this.setData({
        matchedCities: cities,
        relaxSuggestions: Array.isArray(res.relax_suggestions) ? res.relax_suggestions : [],
        totalCandidates: res.total_candidates || cities.length,
        hasMatched: true,
        loading: false
      })
    } catch (err) {
      console.error('匹配城市失败:', err)
      util.showToast('匹配失败，请稍后重试')
      this.setData({ loading: false })
    }
  },

  onTapCity(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({ url: `/pages/city-detail/city-detail?id=${id}` })
  },

  onAddCompare(e) {
    const id = Number(e.currentTarget.dataset.id)
    if (!id) return
    let cur = []
    try {
      cur = wx.getStorageSync('compareCityIds') || []
    } catch (err) {}
    if (!Array.isArray(cur)) cur = []
    if (!cur.includes(id)) {
      cur.push(id)
      if (cur.length > 4) cur = cur.slice(-4)
    }
    try {
      wx.setStorageSync('pendingCompareIds', cur)
    } catch (err) {}
    wx.switchTab({ url: '/pages/city-compare/city-compare' })
  },

  onCompareTopTwo() {
    const ids = this.data.matchedCities.slice(0, 2).map(c => Number(c.id)).filter(Boolean)
    if (ids.length < 2) return
    try {
      wx.setStorageSync('pendingCompareIds', ids)
    } catch (err) {}
    wx.switchTab({ url: '/pages/city-compare/city-compare' })
  },

  generatePoster() {
    poster.generate.call(this, this.data.matchedCities, false)
  },

  savePoster: poster.savePoster,

  closePoster() {
    this.setData({ posterImagePath: '' })
  },

  onShareAppMessage() {
    const top = this.data.matchedCities[0]
    const name = top ? (top.display_name || top.name) : ''
    const title = top
      ? `我测出的天选退休旅居城是「${name}」· 评分${top.display_score}，30秒测测你的！`
      : '30秒测出你的天选退休与旅居宜居城｜查房租气候与三甲'
    return {
      title,
      ...(this.data.posterImagePath ? { imageUrl: this.data.posterImagePath } : {}),
      path: '/pages/recommend/recommend'
    }
  },

  onShareTimeline() {
    const top = this.data.matchedCities[0]
    const name = top ? (top.display_name || top.name) : ''
    return {
      title: top ? `我的天选退休旅居城：${name} · 宜居城市实查` : '30秒测出你的天选退休旅居城 · 宜居城市'
    }
  }
})
