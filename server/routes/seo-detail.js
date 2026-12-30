const express = require('express');
const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const db = require('../models/database');
const { getSummary } = require('../utils/officialCityFacts');
const { sanitizePublicCityClaims } = require('../utils/publicCityTrust');

const router = express.Router();
const template = path.join(__dirname, '../../public/city-detail.html');
const redirects = new Map([
  [1026, '/city-detail.html?id=1600'],
  [1030, '/?search=%E6%98%86%E6%98%8E']
]);

let cachedDossierLookup = null;
function findDossierSummary(cityId) {
  if (!cachedDossierLookup) {
    cachedDossierLookup = { byId: new Map(), aliasMap: {} };
    try {
      const idxPath = path.join(__dirname, '../../public/data/dossiers-index.json');
      if (fsSync.existsSync(idxPath)) {
        const parsed = JSON.parse(fsSync.readFileSync(idxPath, 'utf8'));
        cachedDossierLookup.aliasMap = parsed.alias_map || {};
        for (const item of (parsed.cities || [])) {
          cachedDossierLookup.byId.set(Number(item.city_id), item);
        }
      }
    } catch (_) {}
  }
  const numId = Number(cityId);
  if (!numId) return null;
  const canonicalId = Number(cachedDossierLookup.aliasMap[String(numId)] || numId);
  return cachedDossierLookup.byId.get(canonicalId) || null;
}

function notFound(res) {
  return res.status(404).type('html').send(`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="robots" content="noindex"><title>城市未找到｜宜居城市</title></head>
<body><main><h1>找不到这个城市</h1><a href="/">返回首页</a></main></body></html>`);
}

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, char => entities[char]);
}

function describe(city) {
  const parts = [`${city.province || ''}${city.name}宜居参考`];
  const dossier = findDossierSummary(city.id);
  const rawSlogan = String(city.slogan || '').trim();
  const isPlaceholderSlogan = !rawSlogan || /，未来可期$/.test(rawSlogan);
  const intro = (!isPlaceholderSlogan ? rawSlogan : (dossier?.archetype || '')) || city.climate_desc || city.climate;
  if (intro) parts.push(String(intro).slice(0, 60));
  const avgRent = Number(city.avg_rent);
  if (Number.isFinite(avgRent) && avgRent >= 500) {
    parts.push(`历史参考月租 ¥${avgRent}/月`);
  } else if (dossier?.off_rent_1br) {
    parts.push(`实查淡季一居 ${dossier.off_rent_1br}`);
  }
  if (city.overall_score > 0) parts.push(`综合评分 ${city.overall_score}`);
  if (city.layflat_score > 0) parts.push(`躺平评分 ${city.layflat_score}`);
  const summary = getSummary(city.id);
  if (summary?.count) parts.push(`${summary.count} 项官方统计数据`);
  return parts.join('，') + '。';
}

function render(html, city) {
  const title = `${city.name}宜居吗？${city.province || ''}房租、气候、医疗与真实数据｜宜居城市`;
  const description = describe(city);
  const url = `https://yiju.zhibeimao.com/city-detail.html?id=${city.id}`;
  const schema = {
    '@context': 'https://schema.org', '@type': 'City', name: city.name, url, description
  };
  if (city.province) schema.containedInPlace = { '@type': 'AdministrativeArea', name: city.province };
  const json = JSON.stringify(schema).replace(/</g, '\\u003c');
  const fields = { pageDescription: description, ogTitle: title, ogDescription: description, ogUrl: url, canonicalUrl: url };

  // Preserve the template's DOM IDs. Skip the legacy client rewrite (including its placeholder rating).
  return html
    .replace(/^[ \t]*updateSEOTags\(\);/m, '')
    .replace(/<title id="pageTitle">[^<]*<\/title>/, () => `<title id="pageTitle">${escapeHtml(title)}</title>`)
    .replace(/(id="(pageDescription|ogTitle|ogDescription|ogUrl|canonicalUrl)" (?:content|href)=")[^"]*"/g,
      (_, prefix, key) => prefix + escapeHtml(fields[key]) + '"')
    .replace('</head>', () => `<script type="application/ld+json" id="structuredData">${json}</script>\n</head>`);
}

router.get('/city-detail.html', async (req, res, next) => {
  try {
    const { id } = req.query;
    if (id === undefined) return res.sendFile(template);
    if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
      return notFound(res);
    }
    const city = await db.get('SELECT * FROM cities WHERE id = ?', [Number(id)]);
    if (!city) return notFound(res);
    if (city.status !== 'approved') {
      const target = redirects.get(city.id);
      return target ? res.redirect(301, target) : notFound(res);
    }
    const html = await fs.readFile(template, 'utf8');
    return res.type('html').send(render(html, sanitizePublicCityClaims(city)));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
