let catalog

function read(path) {
  const origin = (getApp().globalData.apiBaseUrl || 'https://yiju.zhibeimao.com/api').replace(/\/api\/?$/, '')
  return new Promise((resolve, reject) => {
    wx.request({
      url: origin + path,
      success: ({ statusCode, data }) => {
        if (statusCode === 200 && data) resolve(data)
        else reject(new Error('Dossier request failed ' + statusCode))
      },
      fail: reject
    })
  })
}

function legacy() {
  return read('/data/city-decision-dossiers.json?v=20261228-top30')
}

function loadIndex() {
  if (!catalog) {
    catalog = read('/data/dossiers-index.json?v=20261229-top90').then(index => {
      if (!Array.isArray(index.cities) || !index.cities.length) throw new Error('Invalid dossier index')
      return index
    }).catch(() => {
      catalog = null
      return legacy()
    })
  }
  return catalog
}

function findLegacy(data, id) {
  return data.cities.find(c => c.city_id === id || (c.alias_ids || []).includes(id))
}

function loadCity(id) {
  return loadIndex().then(index => {
    if (!index.alias_map) return findLegacy(index, id)
    const canonicalId = index.alias_map[String(id)] || id
    if (!index.cities.some(c => c.city_id === canonicalId)) return null
    return read(`/data/dossiers/${canonicalId}.json?v=20261229-top90`).then(city => {
      if (city.city_id !== canonicalId) throw new Error('Invalid dossier')
      return city
    }).catch(() => legacy().then(data => findLegacy(data, id)))
  })
}

module.exports = { loadIndex, loadCity }
