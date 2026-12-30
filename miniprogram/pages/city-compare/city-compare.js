// pages/city-compare/city-compare.js - V3 Smart Multi-City Comparison
const api = require('../../utils/api')
const util = require('../../utils/util')
const poster = require('../../utils/poster')
const app = getApp()

const DEFAULT_PRESETS = [
  { label: '🌊 威海 vs 烟台', ids: '9,1243' },
  { label: '☀️ 攀枝花 vs 北海', ids: '1051,1106' },
  { label: '🧭 威海 vs 大理 vs 北海', ids: '9,1021,1106' },
  { label: '🏔️ 大理 vs 攀枝花', ids: '1021,1051' },
  { label: '🌴 琼海 vs 北海', ids: '1118,1106' }
]

Page({
  data: {
    elderMode: false,
    presets: DEFAULT_PRESETS,
    favoriteCount: 0,
    selectedIds: [],
    selectedCities: [],
    searchQuery: '',
    searchResults: [],
    compareCities: [],
    compareRows: [],
    verdict: null,
    hasAnyCompounds: false,
    loading: false,
    posterImagePath: ''
  },

  onLoad(options) {
    if (wx.showShareMenu) {
      wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] })
    }
    this.syncElderMode()
    let initIds = []
    if (options && options.ids) {
      initIds = String(options.ids).split(',').map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, 4)
    }
    if (initIds.length === 0) {
      initIds = this.readSavedCompareIds()
    }
    if (initIds.length === 0) {
      // 默认展示最受关注的「威海 vs 北海」让页面进来即有干货
      initIds = [9, 1106]
    }
    this.setCompareIds(initIds, false)
    this.loadPopularCandidates()
    if (api.trackEvent) api.trackEvent('compare_view', initIds[0] || 0)
  },

  onShow() {
    this.syncElderMode()
    this.refreshFavoriteCount()
    // 接收从详情页「加入对比」或「我的收藏」一键带入的城市 ID
    try {
      const pending = wx.getStorageSync('pendingCompareIds')
      if (Array.isArray(pending) && pending.length > 0) {
        wx.removeStorageSync('pendingCompareIds')
        const clean = pending.map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, 4)
        if (clean.length > 0) {
          this.setCompareIds(clean, true)
        }
      }
    } catch (e) {}
  },

  syncElderMode() {
    this.setData({ elderMode: Boolean(app.globalData.elderMode) })
  },

  refreshFavoriteCount() {
    try {
      const favs = wx.getStorageSync('favoriteCities') || []
      this.setData({ favoriteCount: Array.isArray(favs) ? favs.length : 0 })
    } catch (e) {
      this.setData({ favoriteCount: 0 })
    }
  },

  readSavedCompareIds() {
    try {
      const saved = wx.getStorageSync('compareCityIds') || []
      return Array.isArray(saved) ? saved.map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, 4) : []
    } catch (e) {
      return []
    }
  },

  saveCompareIds(ids) {
    try {
      wx.setStorageSync('compareCityIds', ids)
    } catch (e) {}
    if (app.globalData.token && app.syncCloudUserData) {
      app.syncCloudUserData('replace')
    }
  },

  setCompareIds(ids, persist = true) {
    const clean = [...new Set(ids.map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 4)
    this.setData({ selectedIds: clean })
    if (persist) this.saveCompareIds(clean)
    this.markPickedInSearch()
    if (clean.length > 0) {
      this.fetchComparison(clean)
    } else {
      this.setData({
        selectedCities: [],
        compareCities: [],
        compareRows: [],
        verdict: null,
        hasAnyCompounds: false
      })
    }
  },

  async loadPopularCandidates() {
    try {
      const res = await api.getV3Catalog({ has_dossier: 1, limit: 12, lite: 1 })
      const pickedSet = new Set(this.data.selectedIds)
      const list = (res.cities || []).map(c => ({
        ...c,
        scoreText: Number(c.calibrated_score || 0).toFixed(1),
        picked: pickedSet.has(Number(c.id))
      }))
      this.setData({ searchResults: list })
    } catch (e) {}
  },

  markPickedInSearch() {
    const pickedSet = new Set(this.data.selectedIds)
    const next = (this.data.searchResults || []).map(c => ({
      ...c,
      picked: pickedSet.has(Number(c.id))
    }))
    this.setData({ searchResults: next })
  },

  onTapPreset(e) {
    const raw = String(e.currentTarget.dataset.ids || '')
    const ids = raw.split(',').map(Number).filter(n => Number.isInteger(n) && n > 0)
    if (ids.length >= 2) {
      this.setCompareIds(ids, true)
    }
  },

  onImportFavorites() {
    try {
      const favs = wx.getStorageSync('favoriteCities') || []
      const ids = (Array.isArray(favs) ? favs : [])
        .map(item => Number(item.id))
        .filter(n => Number.isInteger(n) && n > 0)
        .slice(0, 4)
      if (ids.length === 0) {
        util.showToast('暂无收藏城市')
        return
      }
      this.setCompareIds(ids, true)
      util.showToast(`已导入 ${ids.length} 座收藏城市`, 'success')
    } catch (e) {}
  },

  onSearchInput(e) {
    const val = e.detail.value
    this.setData({ searchQuery: val })
    clearTimeout(this._searchTimer)
    this._searchTimer = setTimeout(() => {
      this.runSearch(val)
    }, 260)
  },

  onSearchConfirm() {
    this.runSearch(this.data.searchQuery)
  },

  onClearSearch() {
    this.setData({ searchQuery: '' })
    this.loadPopularCandidates()
  },

  async runSearch(keyword) {
    const q = String(keyword || '').trim()
    if (!q) {
      this.loadPopularCandidates()
      return
    }
    try {
      const res = await api.getV3Catalog({ search: q, limit: 12, lite: 1 })
      const pickedSet = new Set(this.data.selectedIds)
      const list = (res.cities || []).map(c => ({
        ...c,
        scoreText: Number(c.calibrated_score || 0).toFixed(1),
        picked: pickedSet.has(Number(c.id))
      }))
      this.setData({ searchResults: list })
    } catch (e) {}
  },

  onToggleCandidate(e) {
    const id = Number(e.currentTarget.dataset.id)
    if (!id) return
    const cur = this.data.selectedIds.slice()
    const idx = cur.indexOf(id)
    if (idx >= 0) {
      cur.splice(idx, 1)
    } else {
      if (cur.length >= 4) {
        util.showToast('最多同时对比 4 座城市')
        return
      }
      cur.push(id)
    }
    this.setCompareIds(cur, true)
  },

  onRemoveCity(e) {
    const id = Number(e.currentTarget.dataset.id)
    const next = this.data.selectedIds.filter(x => x !== id)
    this.setCompareIds(next, true)
  },

  onClearAll() {
    this.setCompareIds([], true)
  },

  async fetchComparison(ids) {
    this.setData({ loading: true })
    try {
      const data = await api.getV3Compare(ids)
      const cities = (data.cities || []).map(c => ({
        ...c,
        scoreText: Number(c.calibrated_score || 0).toFixed(1)
      }))

      const rows = this.buildCompareRows(cities)
      const hasAnyCompounds = cities.some(c => Array.isArray(c.compounds) && c.compounds.length > 0)

      this.setData({
        selectedCities: cities,
        compareCities: cities,
        compareRows: rows,
        verdict: data.verdict || null,
        hasAnyCompounds,
        loading: false
      })
    } catch (e) {
      console.error('获取对比数据失败:', e)
      util.showToast('加载对比数据失败，请重试')
      this.setData({ loading: false })
    }
  },

  buildCompareRows(cities) {
    if (!cities.length) return []
    const bestScore = Math.max(...cities.map(c => Number(c.calibrated_score || 0)))
    const priced = cities.map(c => Number(c.effective_rent || 0)).filter(n => n > 0)
    const minRent = priced.length ? Math.min(...priced) : 0

    const row = (label, fn) => ({
      label,
      values: cities.map(c => {
        const res = fn(c)
        return typeof res === 'string'
          ? { cityId: c.id, text: res || '—', highlight: false }
          : { cityId: c.id, text: res.text || '—', highlight: Boolean(res.highlight) }
      })
    })

    return [
      row('综合校准分', c => ({
        text: `${c.scoreText} 分`,
        highlight: Number(c.calibrated_score || 0) === bestScore && bestScore > 0
      })),
      row('淡季房租', c => ({
        text: c.off_rent || c.rent_range_label || '实租详见档案',
        highlight: minRent > 0 && Number(c.effective_rent || 0) === minRent
      })),
      row('旺季短租', c => c.peak_rent || '—'),
      row('双人月花销', c => c.couple_budget || '—'),
      row('冬季与供暖', c => c.winter_heating || (c.is_warm_winter ? '偏暖冬气候' : '—')),
      row('夏季体感', c => c.summer_temp || '—'),
      row('能否看海', c => c.sea_info || '—'),
      row('三甲医院', c => c.hospitals || (c.dimensions && c.dimensions.medical > 0 ? `医疗分 ${c.dimensions.medical.toFixed(1)}` : '—')),
      row('代表菜市场', c => c.markets || '—'),
      row('劝退硬伤', c => (Array.isArray(c.pitfalls) && c.pitfalls.length ? c.pitfalls.join('；') : '暂无实查记录'))
    ]
  },

  onGoDetail(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({ url: `/pages/city-detail/city-detail?id=${id}` })
  },

  onCopyCompound(e) {
    const { city, district, name } = e.currentTarget.dataset
    const kw = [city, district, name].filter(Boolean).join(' ')
    wx.setClipboardData({
      data: kw,
      success: () => {
        wx.showModal({
          title: '已复制小区关键词',
          content: `已复制「${kw}」。下一步打开贝壳找房或安居客，直接粘贴搜索即可查看该小区实时在租套数与报价。`,
          showCancel: false,
          confirmText: '知道了'
        })
      }
    })
  },

  generatePoster() {
    poster.generate.call(this, this.data.compareCities, true)
  },

  savePoster: poster.savePoster,

  closePoster() {
    this.setData({ posterImagePath: '' })
  },

  stopPropagation() {},

  onShareAppMessage() {
    const names = this.data.compareCities.map(c => c.display_name || c.name).slice(0, 3).join(' vs ')
    const ids = this.data.selectedIds.join(',')
    return {
      title: names
        ? `${names} 怎么选？淡旺季房租、供暖、看海与三甲一表看清 · 宜居城市`
        : '宜居城市对比｜淡旺季房租、看海、气候与三甲一表看清',
      ...(this.data.posterImagePath ? { imageUrl: this.data.posterImagePath } : {}),
      path: ids ? `/pages/city-compare/city-compare?ids=${ids}` : '/pages/city-compare/city-compare'
    }
  },

  onShareTimeline() {
    const names = this.data.compareCities.map(c => c.display_name || c.name).slice(0, 3).join(' vs ')
    const ids = this.data.selectedIds.join(',')
    return {
      title: names ? `${names} 横排对比 · 宜居城市实查` : '宜居城市多维横排对比',
      query: ids ? `ids=${ids}` : ''
    }
  }
})
