const navy = '#1D4943'
const blue = '#2E6B63'
const mint = '#D7EFE8'

function draw(canvas, cities, compare) {
  canvas.width = 750
  canvas.height = 1200
  const ctx = canvas.getContext('2d')
  function panel(x, y, w, h, color, radius = 26) {
    const r = Math.min(radius, w/2, h/2)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x+r, y)
    ctx.arcTo(x+w,y,x+w,y+h,r)
    ctx.arcTo(x+w,y+h,x,y+h,r)
    ctx.arcTo(x,y+h,x,y,r)
    ctx.arcTo(x,y,x+w,y,r)
    ctx.fill()
  }
  function text(value, x, y, size, color, width, align = 'left') {
    ctx.font = 'bold ' + size + 'px sans-serif'
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    let label = String(value)
    if (ctx.measureText(label).width > width) {
      while (label && ctx.measureText(label + '…').width > width) label = label.slice(0, -1)
      label += '…'
    }
    ctx.fillText(label, x, y)
  }
  const gradient = ctx.createLinearGradient(0, 0, 750, 1200)
  gradient.addColorStop(0, '#1D4943')
  gradient.addColorStop(0.55, '#2E6B63')
  gradient.addColorStop(1, '#1A3E39')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 750, 1200)
  text(compare ? '宜居城市 · 多维对比报告' : '宜居城市 · 30秒选城报告', 46, 66, 28, mint, 660)
  text(compare ? '2026 宜居城市硬核 PK' : '我的天选宜居城市', 44, 151, 60, 'white', 666)

  function rating(c) {
    const value = Number(c.calibrated_score || c.display_score || c.match_score || c.overall_score || c.layflat_score || c.world_score)
    if (!(value > 0 && isFinite(value))) return '—'
    return (value > 10 ? value / 10 : value).toFixed(1)
  }
  function stats(c) {
    const rent = (c.rent_range_label && !/待实查/.test(c.rent_range_label))
      ? c.rent_range_label
      : (c.avg_rent >= 500 ? '参考 ¥' + c.avg_rent + '/月' : '实租详见档案')
    const climate = c.winter_heating || (c.avg_temp != null && c.avg_temp !== '' ? '年均 ' + c.avg_temp + '℃' : (c.climate || ''))
    return climate ? `${rent}  ·  ${climate}` : rent
  }
  function row(c, i, y, height) {
    panel(36, y, 678, height, 'white')
    const roomy = height > 320
    const cityLabel = c.display_name || c.name || ''
    const name = compare ? cityLabel : '0' + (i+1) + '   ' + cityLabel
    text(name, 68, y+(roomy ? 68 : 43), roomy ? 50 : 34, navy, 404)
    text('评分 ' + rating(c), 680, y+(roomy ? 68 : 43), roomy ? 34 : 28, blue, 185, 'right')
    text(stats(c), 68, y+(roomy ? 150 : 91), roomy ? 29 : 24, '#506182', 615)
    const barY = y + (roomy ? 210 : 120)
    panel(68, barY, 612, 9, '#e3eafa')
    if (rating(c) > 0) panel(68, barY, 612*Math.min(10, rating(c))/10, 9, blue)
    if (height >= 225) {
      const dims = [['生活成本', c.living_cost], ['医疗设施', c.medical_facilities], ['养老友好', c.elderly_care]]
      const labelY = barY + (roomy ? 80 : 55)
      dims.forEach(([name, value], j) => {
        const x = 68+j*210
        text(name, x, labelY, 22, navy, 100)
        text(value == null ? '—' : value, x+182, labelY, 22, '#00766b', 70, 'right')
        panel(x, labelY+26, 182, 9, '#ddf3ed')
        if (value > 0) panel(x, labelY+26, 182*Math.min(10, value)/10, 9, '#009c88')
      })
    }
  }
  if (compare) {
    const slot = Math.floor(825/cities.length)
    cities.forEach((c, i) => row(c, i, 218+i*slot, slot-12))
  } else {
    const hero = cities[0]
    panel(36, 218, 678, 452, 'white')
    panel(70, 254, 142, 52, '#ffde89')
    text('TOP 01', 141, 280, 26, navy, 125, 'center')
    text('评分 ' + rating(hero) + ' / 10', 676, 280, 29, blue, 300, 'right')
    text(hero.display_name || hero.name, 68, 375, 74, navy, 412)
    text(hero.province || '', 678, 386, 28, '#506182', 185, 'right')
    text(stats(hero), 70, 460, 27, blue, 610)
    const reasons = Array.isArray(hero.match_reasons) ? hero.match_reasons : []
    reasons.slice(0,3).forEach((reason, i) => {
      panel(70, 500+i*51, 610, 43, '#e5f9f4')
      text(reason, 375, 522+i*51, 22, '#006960', 568, 'center')
    })
    if (cities.length === 1) {
      text('实地看城小贴士', 68, 790, 35, mint, 610)
      text('试住几天，走一遍从家到菜场、医院的路。', 68, 865, 29, 'white', 615)
    }
    cities.slice(1,3).forEach((c,i) => row(c, i+1, 689+i*177, 160))
  }
  text('30秒测测你的天选宜居城市', 375, 1082, 34, 'white', 660, 'center')
  panel(130, 1120, 490, 58, '#0b163b')
  text('微信搜一搜小程序：宜居城市', 375, 1149, 27, mint, 470, 'center')
}

function generate(cities, compare) {
  if (this.posterBusy || cities.length < (compare ? 2 : 1)) return
  this.posterBusy = true
  wx.showLoading({ title: '生成海报中', mask: true })
  const finish = path => {
    this.posterBusy = false
    wx.hideLoading()
    if (path) this.setData({ posterImagePath: path })
    else wx.showToast({ title: '海报生成失败，请重试', icon: 'none' })
  }
  wx.createSelectorQuery().select('#posterCanvas').fields({ node: true, size: true }).exec(result => {
    try {
      const canvas = result[0].node
      draw(canvas, cities, compare)
      wx.canvasToTempFilePath({
        canvas, width: 750, height: 1200, destWidth: 750, destHeight: 1200, fileType: 'png',
        success: res => finish(res.tempFilePath),
        fail: () => finish()
      }, this)
    } catch (err) {
      finish()
    }
  })
}

function savePoster() {
  const filePath = this.data.posterImagePath
  if (!filePath) return
  const failed = () => wx.showToast({ title: '未能保存，请重试', icon: 'none' })
  function save(retry) {
    wx.saveImageToPhotosAlbum({
      filePath,
      success: () => wx.showToast({ title: '已保存到相册' }),
      fail: err => {
        if (retry || !/auth|deny|denied|permission/i.test(err.errMsg)) return failed()
        wx.showModal({
          title: '允许保存到相册',
          content: '请在设置里开启保存到相册权限，开启后将自动重试。',
          confirmText: '去设置',
          success: choice => {
            if (choice.confirm) wx.openSetting({
              success: res => {
                if (res.authSetting['scope.writePhotosAlbum']) save(true)
                else failed()
              },
              fail: failed
            })
          }
        })
      }
    })
  }
  save(false)
}

module.exports = { generate, savePoster }
