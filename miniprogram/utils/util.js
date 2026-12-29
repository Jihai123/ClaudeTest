// 工具函数

// 格式化数字
const formatNumber = (num) => {
  if (!num) return '0'
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

// 格式化日期
const formatDate = (dateString) => {
  const date = new Date(dateString)
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  return `${year}年${month}月${day}日`
}

// 格式化时间
const formatTime = (dateString) => {
  const date = new Date(dateString)
  const year = date.getFullYear()
  const month = (date.getMonth() + 1).toString().padStart(2, '0')
  const day = date.getDate().toString().padStart(2, '0')
  const hour = date.getHours().toString().padStart(2, '0')
  const minute = date.getMinutes().toString().padStart(2, '0')
  return `${year}-${month}-${day} ${hour}:${minute}`
}

// 创建星星评分
const createStars = (rating) => {
  const fullStars = Math.floor(rating)
  const hasHalf = rating % 1 >= 0.5
  let stars = ''

  for (let i = 0; i < fullStars; i++) {
    stars += '★'
  }
  if (hasHalf) {
    stars += '⯪'
  }
  const emptyStars = 5 - Math.ceil(rating)
  for (let i = 0; i < emptyStars; i++) {
    stars += '☆'
  }

  return stars
}

// 防抖函数
const debounce = (func, wait = 500) => {
  let timeout
  return function(...args) {
    clearTimeout(timeout)
    timeout = setTimeout(() => {
      func.apply(this, args)
    }, wait)
  }
}

// 节流函数
const throttle = (func, wait = 500) => {
  let previous = 0
  return function(...args) {
    const now = Date.now()
    if (now - previous > wait) {
      func.apply(this, args)
      previous = now
    }
  }
}

// 显示提示
const showToast = (title, icon = 'none', duration = 2000) => {
  wx.showToast({
    title,
    icon,
    duration
  })
}

// 显示加载中
const showLoading = (title = '加载中...') => {
  wx.showLoading({
    title,
    mask: true
  })
}

// 隐藏加载
const hideLoading = () => {
  wx.hideLoading()
}

// 确认对话框
const showConfirm = (content, title = '提示') => {
  return new Promise((resolve, reject) => {
    wx.showModal({
      title,
      content,
      success: (res) => {
        if (res.confirm) {
          resolve(true)
        } else {
          resolve(false)
        }
      },
      fail: reject
    })
  })
}

// 复制到剪贴板
const copyToClipboard = (data) => {
  return new Promise((resolve, reject) => {
    wx.setClipboardData({
      data,
      success: () => {
        showToast('已复制', 'success')
        resolve()
      },
      fail: reject
    })
  })
}

// 获取维度颜色
const getDimensionColor = (value) => {
  if (value >= 8) return '#10b981' // 绿色
  if (value >= 6) return '#f59e0b' // 橙色
  return '#ef4444' // 红色
}

// 获取情绪化评分信息（适配 10 分制主评分，同时兼容历史 100 分制数值）
const getEmotionalScore = (score) => {
  const num = Number(score) || 0
  const s = num > 10 ? num / 10 : num
  if (s >= 8.5) {
    return {
      level: '口碑标杆',
      gradient: 'linear-gradient(135deg, #FFB703 0%, #FFD166 100%)',
      color: '#FFB703',
      emoji: '🌟'
    }
  } else if (s >= 7.5) {
    return {
      level: '推荐宜居',
      gradient: 'linear-gradient(135deg, #8ECAE6 0%, #BEE7E8 100%)',
      color: '#8ECAE6',
      emoji: '✨'
    }
  } else if (s >= 6.5) {
    return {
      level: '综合尚可',
      gradient: 'linear-gradient(135deg, #ADB5BD 0%, #CED4DA 100%)',
      color: '#ADB5BD',
      emoji: '🌤'
    }
  } else {
    return {
      level: '建议考察',
      gradient: 'linear-gradient(135deg, #94A3B8 0%, #CBD5E1 100%)',
      color: '#94A3B8',
      emoji: '📍'
    }
  }
}

// 生成城市一句话描述（基于维度数据）
const getCityPersonality = (city) => {
  const descriptions = []

  // 判断生活成本（数据库口径：分数越高表示越亲民/越便宜）
  if (city.living_cost && city.living_cost >= 7.5) {
    descriptions.push('生活成本低')
  } else if (city.living_cost && city.living_cost <= 4.5) {
    descriptions.push('生活成本较高')
  }

  // 判断空气质量
  if (city.air_quality && city.air_quality >= 8) {
    descriptions.push('空气很好')
  }

  // 判断养老适合度
  if (city.elderly_care && city.elderly_care >= 8) {
    descriptions.push('适合养老')
  }

  // 判断就业机会
  if (city.employment && city.employment >= 7) {
    descriptions.push('就业机会多')
  } else if (city.employment && city.employment <= 4) {
    descriptions.push('节奏慢')
  }

  // 判断安全指数
  if (city.safety && city.safety >= 8) {
    descriptions.push('安全感强')
  }

  // 组合描述
  if (descriptions.length === 0) {
    return '适合生活的城市'
  }

  // 生成不同的句式
  if (descriptions.includes('节奏慢') && descriptions.includes('生活成本低')) {
    return '节奏慢，适合安心过日子'
  }

  if (descriptions.includes('空气很好') && descriptions.includes('适合养老')) {
    return '空气好，很适合养老'
  }

  if (descriptions.includes('生活成本低') && descriptions.includes('空气很好')) {
    return '收入不高，但生活不贵'
  }

  if (descriptions.includes('就业机会多') && descriptions.includes('生活成本较高')) {
    return '机会多，但成本不低'
  }

  // 默认组合前两个特点
  return descriptions.slice(0, 2).join('，')
}

// 获取维度标签
const getDimensionLabel = (key) => {
  const labels = {
    living_cost: '生活成本',
    air_quality: '空气质量',
    medical_facilities: '医疗设施',
    employment: '就业机会',
    safety: '安全指数',
    elderly_care: '适合养老',
    overall_score: '综合评分'
  }
  return labels[key] || key
}

// 保存图片
const saveImage = (url) => {
  return new Promise((resolve, reject) => {
    wx.downloadFile({
      url,
      success: (res) => {
        if (res.statusCode === 200) {
          wx.saveImageToPhotosAlbum({
            filePath: res.tempFilePath,
            success: () => {
              showToast('保存成功', 'success')
              resolve()
            },
            fail: (err) => {
              if (err.errMsg.includes('auth deny')) {
                showToast('请授权保存图片权限')
              }
              reject(err)
            }
          })
        } else {
          reject(new Error('下载失败'))
        }
      },
      fail: reject
    })
  })
}

// 动态指标展示逻辑（只显示>0且排名前3的；数据库口径全部为越高越友好）
const getTopDimensions = (city) => {
  const dimensions = [
    { key: 'air_quality', label: '空气质量', icon: '🌿', value: Number(city.air_quality || 0), color: '#4E8A5E' },
    { key: 'safety', label: '安全指数', icon: '🛡️', value: Number(city.safety || 0), color: '#3F7E93' },
    { key: 'elderly_care', label: '养老友好', icon: '🏥', value: Number(city.elderly_care || 0), color: '#A88A5A' },
    { key: 'living_cost', label: '性价比高', icon: '💰', value: Number(city.living_cost || 0), color: '#2E6B63' },
    { key: 'employment', label: '就业机会', icon: '💼', value: Number(city.employment || 0), color: '#C27A4E' },
    { key: 'medical_facilities', label: '医疗设施', icon: '⚕️', value: Number(city.medical_facilities || 0), color: '#2E6B63' }
  ]

  return dimensions
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3)
}

// 语义化标签生成
const getSemanticTags = (city) => {
  const tags = []

  if ((city.safety || 0) >= 8.5) {
    tags.push({ text: '安全感强', color: '#4E8A5E' })
  }

  if ((city.air_quality || 0) >= 8.5) {
    tags.push({ text: '空气优良', color: '#3F7E93' })
  }

  if ((city.elderly_care || 0) >= 7.5) {
    tags.push({ text: '康养友好', color: '#A88A5A' })
  }

  if ((city.employment || 0) >= 8) {
    tags.push({ text: '就业活跃', color: '#C27A4E' })
  }

  const score10 = calibrateScore(city)
  if ((city.living_cost || 0) >= 8 && score10 >= 7.5) {
    tags.push({ text: '性价比突出', color: '#2E6B63' })
  }

  if ((city.medical_facilities || 0) >= 7.5) {
    tags.push({ text: '医疗完善', color: '#2E6B63' })
  }

  return tags.slice(0, 2) // 最多显示2个
}

// 停用国内易裂图的 Unsplash 外链，由卡片渲染品牌渐变占位
const getCityImage = () => ''

// 统一 10 分制校准评分（与后端 V3 评分口径一致：消除 0 分、消除海外 100 分制混用、消除躺平榜虚高 overall_score）
const calibrateScore = (city, preferredListType = '') => {
  if (!city) return 7.2
  if (city.calibrated_score != null && Number(city.calibrated_score) > 0) {
    return Math.round(Number(city.calibrated_score) * 10) / 10
  }
  if (city.v3_score && city.v3_score.combined_score != null) {
    return Math.round(Number(city.v3_score.combined_score) * 10) / 10
  }
  const listType = preferredListType || city.list_type || 'china_general'
  if (listType === 'world') {
    const w = Number(city.world_score || city.overall_score || 0)
    if (w > 10) return Math.round(Math.max(5.0, Math.min(9.8, w / 10)) * 10) / 10
    if (w > 0 && w < 5.0) return Math.round((5.2 + (w / 5.0) * 1.8) * 10) / 10
    return Math.round(Math.max(5.0, Math.min(9.8, w > 0 ? w : 7.2)) * 10) / 10
  }
  if (listType === 'china_layflat') {
    const lf = Number(city.layflat_score || 0)
    if (lf > 0) return Math.round(Math.max(5.0, Math.min(9.5, lf)) * 10) / 10
    const ov = Number(city.overall_score || 7.2)
    return Math.round(Math.max(5.0, Math.min(9.5, ov)) * 10) / 10
  }
  const raw = Number(city.overall_score || 0)
  if (raw >= 6.0) return Math.round(Math.max(6.0, Math.min(9.6, raw)) * 10) / 10
  if (raw > 0) return Math.round((5.2 + (raw / 6.0) * 2.2) * 10) / 10
  return 7.2
}

// 统一可信月租区间标签（严禁直接展示 <500 的历史单点脏数如 ¥200）
const formatRentLabel = (city) => {
  if (!city) return ''
  if (city.rent_range_label) return city.rent_range_label
  const dbRent = Number(city.avg_rent || 0)
  if (dbRent >= 500) {
    const lo = Math.max(500, Math.floor((dbRent * 0.85) / 100) * 100)
    const hi = Math.max(lo + 200, Math.ceil((dbRent * 1.15) / 100) * 100)
    return `参考 ¥${lo}-${hi}/月`
  }
  if (dbRent > 0) return '低成本小城 · 实租待实查'
  return ''
}

module.exports = {
  formatNumber,
  formatDate,
  formatTime,
  createStars,
  debounce,
  throttle,
  showToast,
  showLoading,
  hideLoading,
  showConfirm,
  copyToClipboard,
  getDimensionColor,
  getDimensionLabel,
  getEmotionalScore,
  getCityPersonality,
  saveImage,
  getTopDimensions,
  getSemanticTags,
  getCityImage,
  calibrateScore,
  formatRentLabel
}
