const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const db = require('../models/database');
const { verifyToken, verifyAdmin, optionalAuth } = require('../middleware/auth');
const { validateId } = require('../middleware/validator');
const { sanitizeObject } = require('../utils/sanitize');
const { getSummary, getLicensedPhoto } = require('../utils/officialCityFacts');
const {
  UNVERIFIED_COASTAL_CITY_IDS,
  isEditoriallyHeld,
  formatCityDisplayName,
  sanitizePublicTags,
  sanitizePublicCityClaims
} = require('../utils/publicCityTrust');
const { buildCitySearchIndex, scoreSearchMatch } = require('../utils/pinyinSearch');
const {
  calibrateRawScore,
  ensureV3Schema,
  classifyRatingTier,
  makeGuestHash,
  getCityV3Score,
  getCitiesV3ScoresBatch
} = require('../utils/v3Scoring');

const HOME_BUNDLE_TTL_MS = 5 * 60 * 1000;
let homeBundleCache = { expiresAt: 0, payload: null };
let masterCatalogCache = { expiresAt: 0, catalog: null };
const dossierCityCache = new Map();

function invalidateHomeBundleCache() {
  homeBundleCache = { expiresAt: 0, payload: null };
  masterCatalogCache = { expiresAt: 0, catalog: null };
}

let cachedDossierIndex = null;
function loadDossierIndexSafe() {
  if (cachedDossierIndex) return cachedDossierIndex;
  try {
    const p = path.join(__dirname, '../../public/data/dossiers-index.json');
    if (fs.existsSync(p)) {
      cachedDossierIndex = JSON.parse(fs.readFileSync(p, 'utf8'));
      return cachedDossierIndex;
    }
  } catch (e) {
    console.warn('读取 dossiers-index.json 失败:', e.message);
  }
  return { cities: [], alias_map: {} };
}

function loadDossierByIdSafe(cityId) {
  const idx = loadDossierIndexSafe();
  const aliasMap = idx.alias_map || {};
  const canonicalId = Number(aliasMap[String(cityId)] || cityId);
  if (!canonicalId) return null;
  if (dossierCityCache.has(canonicalId)) return dossierCityCache.get(canonicalId);
  try {
    const p = path.join(__dirname, '../../public/data/dossiers', `${canonicalId}.json`);
    if (fs.existsSync(p)) {
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      dossierCityCache.set(canonicalId, data);
      return data;
    }
  } catch (e) {
    console.warn(`读取 dossier ${canonicalId} 失败:`, e.message);
  }
  dossierCityCache.set(canonicalId, null);
  return null;
}

function parseDossierRentRange(offRentStr) {
  const cleaned = String(offRentStr || '').replace(/[,，]/g, '');
  const nums = cleaned.match(/\d{3,5}/g);
  if (!nums || nums.length === 0) return null;
  const a = Number(nums[0]);
  const b = nums[1] ? Number(nums[1]) : a;
  if (!Number.isFinite(a) || a <= 0) return null;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const mid = Math.round((lo + hi) / 2);
  const label = lo === hi ? `实查淡季 ¥${lo}/月` : `实查淡季 ¥${lo}-${hi}/月`;
  return { lo, hi, mid, label };
}

function buildDossierRentMap() {
  const idx = loadDossierIndexSafe();
  const map = new Map();
  for (const d of (idx.cities || [])) {
    const parsed = parseDossierRentRange(d.off_rent_1br);
    if (parsed) {
      const info = {
        ...parsed,
        city_id: Number(d.city_id),
        off_rent_1br: d.off_rent_1br,
        couple_budget: d.monthly_budget_couple || '',
        sea_view: d.can_see_sea === true || d.sea_view === true,
        best_months: d.best_months || '',
        tagline: d.tagline || ''
      };
      map.set(Number(d.city_id), info);
      if (d.name) map.set(String(d.name).replace(/市$/, ''), info);
    }
  }
  return map;
}

function buildHonestRentMeta(city, dossierRentMap) {
  const byId = dossierRentMap.get(Number(city.id));
  const cleanName = String(city.name || '').replace(/市$/, '');
  const dInfo = byId || dossierRentMap.get(cleanName) || null;
  if (dInfo) {
    const tier = dInfo.mid <= 1000 ? '1' : (dInfo.mid <= 2000 ? '2' : '3');
    return {
      rent_verified: true,
      effective_rent: dInfo.mid,
      rent_lo: dInfo.lo,
      rent_hi: dInfo.hi,
      rent_range_label: dInfo.label,
      budget_tier: tier,
      couple_budget: dInfo.couple_budget || '',
      dossier_sea_view: Boolean(dInfo.sea_view),
      dossier_best_months: dInfo.best_months || ''
    };
  }
  const dbRent = Number(city.avg_rent || 0);
  if (dbRent >= 500) {
    const lo = Math.max(500, Math.floor((dbRent * 0.85) / 100) * 100);
    const hi = Math.max(lo + 200, Math.ceil((dbRent * 1.15) / 100) * 100);
    return {
      rent_verified: false,
      effective_rent: Math.round(dbRent),
      rent_lo: lo,
      rent_hi: hi,
      rent_range_label: `参考 ¥${lo}-${hi}/月`,
      budget_tier: null,
      couple_budget: '',
      dossier_sea_view: false,
      dossier_best_months: ''
    };
  }
  if (dbRent > 0) {
    return {
      rent_verified: false,
      effective_rent: null,
      rent_lo: null,
      rent_hi: null,
      rent_range_label: '低成本小城 · 实租待实查',
      budget_tier: null,
      couple_budget: '',
      dossier_sea_view: false,
      dossier_best_months: ''
    };
  }
  return {
    rent_verified: false,
    effective_rent: null,
    rent_lo: null,
    rent_hi: null,
    rent_range_label: '',
    budget_tier: null,
    couple_budget: '',
    dossier_sea_view: false,
    dossier_best_months: ''
  };
}

const REGION_PROVINCES = {
  '华东': ['上海', '江苏', '浙江', '安徽', '福建', '江西', '山东'],
  '华南': ['广东', '广西', '海南'],
  '华北': ['北京', '天津', '河北', '山西', '内蒙古'],
  '西南': ['重庆', '四川', '贵州', '云南', '西藏'],
  '西北': ['陕西', '甘肃', '青海', '宁夏', '新疆'],
  '东北': ['辽宁', '吉林', '黑龙江'],
  '华中': ['河南', '湖北', '湖南']
};

const WARM_WINTER_PROVINCES = new Set(['海南', '海南省', '广西', '广西壮族自治区', '广东', '广东省', '云南', '云南省', '福建', '福建省']);
const WARM_WINTER_CITIES = new Set(['攀枝花', '西昌', '三亚', '海口', '琼海', '万宁', '陵水', '文昌', '儋州', '乐东', '北海', '防城港', '钦州', '南宁', '湛江', '珠海', '中山', '惠州', '汕头', '厦门', '漳州', '泉州', '景洪', '西双版纳', '弥勒', '建水', '腾冲', '芒市', '元江', '保山', '个旧', '开远', '红塔区']);
const UNVERIFIED_COASTAL_SET = new Set(UNVERIFIED_COASTAL_CITY_IDS);
const VERIFIED_COASTAL_NAMES = new Set([
  '威海', '烟台', '青岛', '日照', '乳山', '荣成', '蓬莱', '文登区', '即墨区', '黄岛区',
  '大连', '秦皇岛', '营口', '葫芦岛', '丹东', '锦州', '盘锦', '唐山', '沧州', '天津',
  '连云港', '南通', '盐城', '启东', '崇川区', '上海', '舟山', '宁波', '温州', '台州', '嘉兴',
  '厦门', '福州', '泉州', '漳州', '莆田', '宁德', '平潭',
  '珠海', '深圳', '惠州', '汕头', '湛江', '阳江', '茂名', '汕尾', '中山', '江门', '东莞',
  '北海', '防城港', '钦州',
  '三亚', '海口', '琼海', '万宁', '陵水', '文昌', '儋州', '东方', '乐东', '澄迈', '临高'
]);

function normalizeProvinceShort(prov) {
  return String(prov || '').replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/, '');
}

function inferWarmWinter(city, rentMeta) {
  const clean = String(city.name || '').replace(/市$/, '');
  const cli = String(city.climate || '');
  if (WARM_WINTER_CITIES.has(clean)) return true;
  if (/热带|暖冬/i.test(cli)) return true;
  const provShort = normalizeProvinceShort(city.province);
  if (provShort === '海南' || provShort === '广东' || provShort === '广西') return true;
  if (provShort === '云南' && (Number(city.avg_temp || 0) >= 15 || /温|暖|春/.test(cli))) return true;
  if (provShort === '福建' && Number(city.avg_temp || 0) >= 19) return true;
  if (rentMeta.dossier_best_months && /11月|12月|1月|2月|冬/.test(rentMeta.dossier_best_months)) return true;
  return false;
}

function inferSummerCool(city) {
  const cli = String(city.climate || '');
  if (/避暑|凉爽/i.test(cli)) return true;
  const provShort = normalizeProvinceShort(city.province);
  if (['黑龙江', '吉林', '辽宁', '内蒙古', '青海', '贵州', '云南'].includes(provShort) && Number(city.avg_temp || 99) <= 17) return true;
  if (city.avg_temp != null && Number(city.avg_temp) <= 15) return true;
  return false;
}

function inferCoastal(city, coastalTagSet, rentMeta) {
  if (UNVERIFIED_COASTAL_SET.has(Number(city.id))) return false;
  // When a city has a verified dossier, trust its verified can_see_sea field directly
  if (rentMeta.rent_verified) return Boolean(rentMeta.dossier_sea_view);
  const clean = String(city.name || '').replace(/市$/, '');
  if (VERIFIED_COASTAL_NAMES.has(clean)) return true;
  if (coastalTagSet.has(Number(city.id))) return true;
  return false;
}

async function getMasterCatalog() {
  const now = Date.now();
  if (masterCatalogCache.catalog && now < masterCatalogCache.expiresAt) {
    return masterCatalogCache.catalog;
  }
  const [rows, coastalTagRows] = await Promise.all([
    db.query(`
      SELECT c.id, c.name, c.name_en, c.province, c.country, c.list_type, c.slogan, c.climate,
             c.avg_rent, c.avg_temp, c.distance_to_sea, c.population, c.evaluation, c.notes,
             c.overall_score, c.layflat_score, c.world_score,
             cd.living_cost, cd.air_quality, cd.medical_facilities,
             cd.employment, cd.safety, cd.elderly_care, cd.climate as climate_score,
             cd.rent_cost, cd.nature, cd.slow_pace
      FROM cities c
      LEFT JOIN city_dimensions cd ON cd.city_id = c.id
      WHERE c.status = 'approved'
    `),
    db.query(`
      SELECT DISTINCT city_id FROM city_tags
      WHERE tag_key IN ('coastal', '海滨') OR tag_name LIKE '%海滨%' OR tag_name LIKE '%沿海%'
    `)
  ]);

  const coastalTagSet = new Set(coastalTagRows.map(r => Number(r.city_id)));
  const dossierRentMap = buildDossierRentMap();
  const chinaMap = new Map();
  const worldMap = new Map();
  const chinaGeneralMap = new Map();
  const chinaLayflatMap = new Map();

  const pickBetter = (prev, next) => {
    if (!prev) return next;
    if (next.has_dossier && !prev.has_dossier) return next;
    if (next.has_dossier === prev.has_dossier && next.calibrated_score > prev.calibrated_score) return next;
    return prev;
  };

  for (const r of rows) {
    if (isEditoriallyHeld(r)) continue;
    const isWorld = r.list_type === 'world' || (r.country && r.country !== '中国');
    const rentMeta = buildHonestRentMeta(r, dossierRentMap);
    const calibrated = calibrateRawScore(r);
    const clean = sanitizePublicCityClaims(r);
    const cleanName = String(r.name || '').replace(/市$/, '');
    const candidate = {
      ...clean,
      ...rentMeta,
      display_name: formatCityDisplayName(r),
      calibrated_score: calibrated,
      has_dossier: rentMeta.rent_verified,
      is_coastal: inferCoastal(r, coastalTagSet, rentMeta),
      is_warm_winter: inferWarmWinter(r, rentMeta),
      is_summer_cool: inferSummerCool(r)
    };
    candidate._search = buildCitySearchIndex(candidate);

    if (isWorld) {
      worldMap.set(cleanName, pickBetter(worldMap.get(cleanName), candidate));
    } else {
      chinaMap.set(cleanName, pickBetter(chinaMap.get(cleanName), candidate));
      if (r.list_type === 'china_general') {
        chinaGeneralMap.set(cleanName, pickBetter(chinaGeneralMap.get(cleanName), candidate));
      } else if (r.list_type === 'china_layflat') {
        chinaLayflatMap.set(cleanName, pickBetter(chinaLayflatMap.get(cleanName), candidate));
      }
    }
  }

  const sortFn = (a, b) => {
    if (b.calibrated_score !== a.calibrated_score) return b.calibrated_score - a.calibrated_score;
    return (a.effective_rent || 99999) - (b.effective_rent || 99999) || a.id - b.id;
  };

  const china = [...chinaMap.values()].sort(sortFn);
  const world = [...worldMap.values()].sort(sortFn);
  const chinaGeneral = [...chinaGeneralMap.values()].sort(sortFn);
  const chinaLayflat = [...chinaLayflatMap.values()].sort(sortFn);
  const all = [...china, ...world].sort(sortFn);

  const tierCounts = { '1': 0, '2': 0, '3': 0, china: china.length, world: world.length, all: china.length };
  for (const c of china) {
    if (c.rent_verified && c.budget_tier) {
      tierCounts[c.budget_tier] += 1;
    }
  }

  const catalog = { china, world, chinaGeneral, chinaLayflat, all, tierCounts };
  masterCatalogCache = { expiresAt: now + HOME_BUNDLE_TTL_MS, catalog };
  return catalog;
}

function stripInternalFields(city) {
  if (!city) return city;
  const { _search, ...pub } = city;
  return pub;
}

async function attachCityCardData(city) {
  const tags = await db.query(
    'SELECT * FROM city_tags WHERE city_id = ? AND is_primary = 1',
    [city.id]
  );
  city.tags = sanitizePublicTags(tags, city.id);
  const photo = await db.get(
    `SELECT id, image_url, thumbnail_url, alt_text, is_cover
     FROM city_images WHERE city_id = ? AND status = 'approved'
     ORDER BY is_cover DESC, weight DESC, likes_count DESC, created_at DESC
     LIMIT 1`,
    [city.id]
  );
  city.cover_image = photo || null;
  city.official_facts_summary = getSummary(city.id);
  city.licensed_photo = photo ? null : getLicensedPhoto(city.id);
}

// 【V2.3 性能优化 + 统一校准去重】小程序/Web 首页单请求聚合包（服务端内存缓存 5 分钟）
router.get('/home-bundle', async (req, res) => {
  try {
    const now = Date.now();
    if (homeBundleCache.payload && now < homeBundleCache.expiresAt) {
      res.set('Cache-Control', 'public, max-age=180');
      return res.json(homeBundleCache.payload);
    }

    const catalog = await getMasterCatalog();
    const generalRows = catalog.chinaGeneral.slice(0, 16).map(stripInternalFields);
    const layflatRows = catalog.chinaLayflat.slice(0, 10).map(stripInternalFields);
    const worldRows = catalog.world.slice(0, 10).map(stripInternalFields);

    const featuredRaw = generalRows.slice(0, 6);
    const hotRaw = generalRows.length > 6 ? generalRows.slice(6, 12) : generalRows.slice(0, 6);

    const uniqueById = new Map();
    for (const c of [...featuredRaw, ...hotRaw, ...generalRows.slice(0, 8), ...layflatRows.slice(0, 8), ...worldRows.slice(0, 8)]) {
      if (!uniqueById.has(c.id)) uniqueById.set(c.id, { ...c });
    }
    const uniqueCities = [...uniqueById.values()];
    const [v3Map] = await Promise.all([
      getCitiesV3ScoresBatch(db, uniqueCities),
      Promise.all(uniqueCities.map(attachCityCardData))
    ]);

    const enrichedById = new Map();
    for (const c of uniqueCities) {
      c.v3_score = v3Map.get(c.id) || null;
      enrichedById.set(c.id, c);
    }
    const pick = (list) => list.map(c => enrichedById.get(c.id)).filter(Boolean);

    const dossierIdx = loadDossierIndexSafe();
    const payload = {
      generated_at: new Date().toISOString(),
      totalCities: catalog.china.length + catalog.world.length,
      budgetCounts: catalog.tierCounts,
      featured: pick(featuredRaw),
      hot: pick(hotRaw),
      rankings: {
        china_general: pick(generalRows.slice(0, 8)),
        china_layflat: pick(layflatRows.slice(0, 8)),
        world: pick(worldRows.slice(0, 8))
      },
      dossierCities: Array.isArray(dossierIdx.cities) ? dossierIdx.cities : []
    };

    homeBundleCache = { expiresAt: now + HOME_BUNDLE_TTL_MS, payload };
    res.set('Cache-Control', 'public, max-age=180');
    res.json(payload);
  } catch (error) {
    console.error('获取首页聚合包失败:', error);
    res.status(500).json({ error: '获取首页数据失败' });
  }
});

// 【V2.3 统一去重搜索/筛选/榜单接口】支持中文、省份、国家、全拼与首字母、正确 living_cost 极性、真实月租档位
router.get('/v3/catalog', async (req, res) => {
  try {
    const listType = String(req.query.list_type || '').trim();
    const queryText = String(req.query.search || req.query.keywords || req.query.q || '').trim();
    const rawScope = String(req.query.scope || '').trim();
    const province = String(req.query.province || '').trim();
    const country = String(req.query.country || '').trim();
    const region = String(req.query.region || '').trim();
    const budgetTier = String(req.query.budget_tier || '').trim();
    const coastal = req.query.coastal === '1' || req.query.coastal === 'true';
    const lowCost = req.query.low_cost === '1' || req.query.low_cost === 'true';
    const highAir = req.query.high_air === '1' || req.query.high_air === 'true';
    const elderly = req.query.elderly === '1' || req.query.elderly === 'true';
    const hasDossier = req.query.has_dossier === '1' || req.query.has_dossier === 'true';
    const sort = String(req.query.sort || 'score').trim();
    const order = String(req.query.order || 'DESC').toUpperCase() === 'ASC' ? 1 : -1;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 20));
    const lite = req.query.lite === '1';

    const catalog = await getMasterCatalog();
    let list;
    if (listType === 'china_general') {
      list = catalog.chinaGeneral;
    } else if (listType === 'china_layflat') {
      list = catalog.chinaLayflat;
    } else if (listType === 'world' || rawScope === 'world') {
      list = catalog.world;
    } else if (rawScope === 'china') {
      list = catalog.china;
    } else if (queryText || rawScope === 'all') {
      // Searching without explicit scope searches both China & Overseas
      list = catalog.all;
    } else {
      list = catalog.china;
    }

    let matchScores = null;
    if (queryText) {
      matchScores = new Map();
      list = list.filter(c => {
        const s = scoreSearchMatch(c._search, queryText);
        if (s > 0) {
          matchScores.set(c.id, s);
          return true;
        }
        return false;
      });
    }
    if (province) {
      const pShort = normalizeProvinceShort(province);
      list = list.filter(c => normalizeProvinceShort(c.province) === pShort);
    }
    if (country) {
      list = list.filter(c => c.country === country);
    }
    if (region && REGION_PROVINCES[region]) {
      const set = new Set(REGION_PROVINCES[region]);
      list = list.filter(c => set.has(normalizeProvinceShort(c.province)));
    }
    if (budgetTier && ['1', '2', '3'].includes(budgetTier)) {
      list = list.filter(c => c.rent_verified && c.budget_tier === budgetTier);
    }
    if (hasDossier) {
      list = list.filter(c => c.has_dossier);
    }
    if (coastal) {
      list = list.filter(c => c.is_coastal);
    }
    if (lowCost) {
      // DB living_cost: higher = cheaper/more affordable (e.g. 8-10 cheap, 3.5 Beijing expensive)
      list = list.filter(c => (c.rent_verified && c.budget_tier === '1') || Number(c.living_cost || 0) >= 8.0);
    }
    if (highAir) {
      list = list.filter(c => Number(c.air_quality || 0) >= 8.0);
    }
    if (elderly) {
      list = list.filter(c => Number(c.elderly_care || 0) >= 6.5 || Number(c.medical_facilities || 0) >= 6.5);
    }

    const sorted = list.slice().sort((a, b) => {
      if (matchScores && sort === 'score') {
        const ma = matchScores.get(a.id) || 0;
        const mb = matchScores.get(b.id) || 0;
        if (mb !== ma) return mb - ma;
      }
      let va = 0;
      let vb = 0;
      switch (sort) {
        case 'living_cost':
          va = Number(a.living_cost || 0);
          vb = Number(b.living_cost || 0);
          break;
        case 'air_quality':
          va = Number(a.air_quality || 0);
          vb = Number(b.air_quality || 0);
          break;
        case 'medical_facilities':
          va = Number(a.medical_facilities || 0);
          vb = Number(b.medical_facilities || 0);
          break;
        case 'elderly_care':
          va = Number(a.elderly_care || 0);
          vb = Number(b.elderly_care || 0);
          break;
        case 'rent':
          va = a.effective_rent || 99999;
          vb = b.effective_rent || 99999;
          break;
        default:
          va = a.calibrated_score;
          vb = b.calibrated_score;
          break;
      }
      if (va !== vb) return (va - vb) * order;
      if (b.calibrated_score !== a.calibrated_score) return b.calibrated_score - a.calibrated_score;
      return a.id - b.id;
    });

    const total = sorted.length;
    const start = (page - 1) * limit;
    const slice = sorted.slice(start, start + limit).map(stripInternalFields);

    if (!lite && slice.length > 0) {
      await Promise.all(slice.map(attachCityCardData));
    }

    res.set('Cache-Control', 'public, max-age=120');
    res.json({
      total,
      counts: catalog.tierCounts,
      cities: slice,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('V3 目录查询失败:', error);
    res.status(500).json({ error: '城市目录查询失败' });
  }
});

// 【V2.2.2 方案A】按月租档位查询（复用 MasterCatalog 内存缓存）
router.get('/by-budget', async (req, res) => {
  try {
    const tier = String(req.query.tier || 'all');
    const scope = String(req.query.scope || 'china') === 'world' ? 'world' : 'china';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(50, parseInt(req.query.limit, 10) || 20));
    const province = String(req.query.province || '').trim();
    const country = String(req.query.country || '').trim();
    const region = String(req.query.region || '').trim();

    const catalog = await getMasterCatalog();
    let list = scope === 'world' ? catalog.world : catalog.china;

    if (tier !== 'all') {
      list = list.filter(c => c.rent_verified && c.budget_tier === tier);
    }
    if (scope === 'china') {
      if (province) {
        const pShort = normalizeProvinceShort(province);
        list = list.filter(c => normalizeProvinceShort(c.province) === pShort);
      }
      if (region && REGION_PROVINCES[region]) {
        const set = new Set(REGION_PROVINCES[region]);
        list = list.filter(c => set.has(normalizeProvinceShort(c.province)));
      }
    } else if (country) {
      list = list.filter(c => c.country === country);
    }

    const total = list.length;
    const start = (page - 1) * limit;
    const slice = list.slice(start, start + limit).map(stripInternalFields);

    res.set('Cache-Control', 'public, max-age=180');
    res.json({
      tier,
      scope,
      total,
      counts: catalog.tierCounts,
      cities: slice,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('按月租档位查询失败:', error);
    res.status(500).json({ error: '按月租档位查询失败' });
  }
});

// 【V2.3 30秒选城升级】国内校准分 + 实查淡季区间 + 真实暖冬/避暑气候 + 无结果诚实提示放宽
router.get('/match', async (req, res) => {
  try {
    const choice = (value, options) => options.includes(value) ? value : 'any';
    const rawLimit = Number(req.query.limit);
    const criteria = {
      budget: choice(req.query.budget, ['low', 'mid', 'high']),
      climate: choice(req.query.climate, ['warm', 'mild', 'cool']),
      preference: choice(req.query.preference, ['layflat', 'balanced', 'coastal', 'medical']),
      limit: Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 12) : 6
    };

    const catalog = await getMasterCatalog();
    // Default domestic only so 100-scale overseas cities never crush 10-scale Chinese cities
    let pool = catalog.china.slice();

    const applyFilters = (list, c) => list.filter((city) => {
      if (c.budget === 'low') {
        if (!city.rent_verified || city.budget_tier !== '1') return false;
      } else if (c.budget === 'mid') {
        if (city.rent_verified) {
          if (city.budget_tier === '3') return false;
        } else if (!city.effective_rent || city.effective_rent > 2000) {
          return false;
        }
      }

      if (c.climate === 'warm' && !city.is_warm_winter) return false;
      if (c.climate === 'cool' && !city.is_summer_cool) return false;
      if (c.climate === 'mild') {
        const cli = String(city.climate || '');
        const t = city.avg_temp != null ? Number(city.avg_temp) : null;
        if (!(/四季如春|温和/.test(cli) || (t != null && t >= 12 && t <= 20))) return false;
      }

      if (c.preference === 'layflat' && city.list_type !== 'china_layflat') return false;
      if (c.preference === 'balanced' && city.list_type !== 'china_general') return false;
      if (c.preference === 'coastal' && !city.is_coastal) return false;
      if (c.preference === 'medical' && !(Number(city.medical_facilities || 0) >= 6 || Number(city.elderly_care || 0) >= 6)) {
        return false;
      }
      return true;
    });

    const matched = applyFilters(pool, criteria)
      .sort((a, b) => {
        if (criteria.preference === 'medical') {
          const ma = Number(a.medical_facilities || 0) + Number(a.elderly_care || 0);
          const mb = Number(b.medical_facilities || 0) + Number(b.elderly_care || 0);
          if (mb !== ma) return mb - ma;
        }
        if (b.calibrated_score !== a.calibrated_score) return b.calibrated_score - a.calibrated_score;
        return (a.effective_rent || 99999) - (b.effective_rent || 99999);
      });

    const buildReasons = (city) => {
      const reasons = [];
      if (city.rent_range_label && !/待实查/.test(city.rent_range_label)) {
        const note = { low: '，符合低预算', mid: '，符合中等预算' }[criteria.budget] || '';
        reasons.push(`${city.rent_range_label}${note}`);
      }
      if (criteria.climate === 'warm') reasons.push('适合冬季避寒过冬');
      else if (criteria.climate === 'cool') reasons.push('适合夏季避暑纳凉');
      else if (criteria.climate === 'mild') reasons.push('四季气候温和');
      if (criteria.preference === 'coastal') reasons.push('实查可看海/滨海城市');
      else if (criteria.preference === 'medical') reasons.push(`医疗配套 ${Number(city.medical_facilities || 0).toFixed(1)} 分`);
      else if (criteria.preference === 'layflat') reasons.push('入选旅居度假榜');
      else if (criteria.preference === 'balanced') reasons.push('入选养老定居榜');
      reasons.push(`综合校准分 ${city.calibrated_score.toFixed(1)}`);
      return reasons;
    };

    const relaxSuggestions = [];
    if (matched.length === 0) {
      if (criteria.budget !== 'any') {
        const relaxed = applyFilters(pool, { ...criteria, budget: 'any' });
        if (relaxed.length > 0) relaxSuggestions.push({ field: 'budget', label: `放宽预算限制（可找到 ${relaxed.length} 座城）` });
      }
      if (criteria.climate !== 'any') {
        const relaxed = applyFilters(pool, { ...criteria, climate: 'any' });
        if (relaxed.length > 0) relaxSuggestions.push({ field: 'climate', label: `放宽气候条件（可找到 ${relaxed.length} 座城）` });
      }
      if (criteria.preference !== 'any') {
        const relaxed = applyFilters(pool, { ...criteria, preference: 'any' });
        if (relaxed.length > 0) relaxSuggestions.push({ field: 'preference', label: `放宽核心偏好（可找到 ${relaxed.length} 座城）` });
      }
    }

    const slice = matched.slice(0, criteria.limit).map(c => ({
      ...stripInternalFields(c),
      match_score: c.calibrated_score,
      match_reasons: buildReasons(c)
    }));

    if (slice.length > 0) {
      await Promise.all(slice.map(attachCityCardData));
    }

    res.json({
      exact_match: slice.length > 0,
      total_candidates: matched.length,
      criteria,
      relax_suggestions: relaxSuggestions,
      cities: slice
    });
  } catch (error) {
    console.error('V3 智能匹配失败:', error);
    res.status(500).json({ error: '智能匹配失败' });
  }
});

// 【V2.3 深度多城对比聚合接口】供小程序与网站对比页一键获取实查 9 维 + 一句话帮你选结论
router.get('/v3/compare', async (req, res) => {
  try {
    const rawIds = String(req.query.ids || '')
      .split(',')
      .map(s => Number(s.trim()))
      .filter(n => Number.isInteger(n) && n > 0)
      .slice(0, 4);

    if (rawIds.length === 0) {
      return res.json({ cities: [], verdict: null });
    }

    const placeholders = rawIds.map(() => '?').join(',');
    const rows = await db.query(
      `SELECT c.*, cd.living_cost, cd.air_quality, cd.medical_facilities,
              cd.employment, cd.safety, cd.elderly_care, cd.climate as climate_score,
              cd.rent_cost, cd.nature, cd.slow_pace
       FROM cities c
       LEFT JOIN city_dimensions cd ON cd.city_id = c.id
       WHERE c.id IN (${placeholders})`,
      rawIds
    );

    const byId = new Map(rows.map(r => [Number(r.id), r]));
    const ordered = rawIds.map(id => byId.get(id)).filter(Boolean);
    const dossierRentMap = buildDossierRentMap();
    const v3Map = await getCitiesV3ScoresBatch(db, ordered);

    const items = ordered.map((r) => {
      const clean = sanitizePublicCityClaims(r);
      const rentMeta = buildHonestRentMeta(r, dossierRentMap);
      const dossier = loadDossierByIdSafe(r.id);
      const v3 = v3Map.get(r.id) || null;
      const calibrated = v3 ? v3.combined_score : calibrateRawScore(r);

      const offSeason = dossier && dossier.rent_seasons && dossier.rent_seasons.off_season ? dossier.rent_seasons.off_season : null;
      const peakSeason = dossier && dossier.rent_seasons && dossier.rent_seasons.peak_season ? dossier.rent_seasons.peak_season : null;
      const cliObj = dossier && dossier.climate ? dossier.climate : null;
      const medObj = dossier && dossier.medical ? dossier.medical : null;
      const livingObj = dossier && dossier.living_cost ? dossier.living_cost : null;
      const seaObj = dossier && dossier.sea_access ? dossier.sea_access : null;
      const marketObj = dossier && dossier.wet_markets ? dossier.wet_markets : null;

      const winterInfo = cliObj
        ? [cliObj.jan_avg ? `1月 ${String(cliObj.jan_avg).split('（')[0]}` : '', cliObj.heating ? String(cliObj.heating).split('｜')[0] : ''].filter(Boolean).join(' · ')
        : '';
      const summerInfo = cliObj && cliObj.jul_avg ? `7月 ${String(cliObj.jul_avg).split('（')[0]}` : '';
      const hospitals = medObj && Array.isArray(medObj.tier3_hospitals)
        ? medObj.tier3_hospitals.slice(0, 3).map(h => String(h.name || '').split('（')[0]).filter(Boolean).join('、')
        : '';
      const seaInfo = seaObj && seaObj.label
        ? seaObj.label
        : (VERIFIED_COASTAL_NAMES.has(String(r.name || '').replace(/市$/, '')) ? '滨海城市' : '内陆无海');
      const pitfalls = dossier && Array.isArray(dossier.honest_cons)
        ? dossier.honest_cons.slice(0, 2).map(p => String(p || '')).filter(Boolean)
        : [];
      const markets = marketObj && Array.isArray(marketObj.markets)
        ? marketObj.markets.slice(0, 2).map(m => m.name).filter(Boolean).join('、')
        : '';
      const compounds = dossier && Array.isArray(dossier.recommended_compounds)
        ? dossier.recommended_compounds.slice(0, 3).map(c => ({
            name: c.name || '',
            district: c.district || '',
            rent: c.rent_off || c.rent_range || '',
            highlight: c.sea_distance || c.highlight || ''
          }))
        : [];

      return {
        id: clean.id,
        name: clean.name,
        display_name: clean.display_name,
        province: clean.province || '',
        country: clean.country || '中国',
        list_type: clean.list_type,
        calibrated_score: calibrated,
        v3_score: v3,
        has_dossier: Boolean(dossier),
        rent_range_label: rentMeta.rent_range_label,
        effective_rent: rentMeta.effective_rent,
        off_rent: offSeason ? `${offSeason.rent_1br || ''}（${offSeason.months || '淡季'}）` : '',
        peak_rent: peakSeason ? `${peakSeason.rent_1br || ''}（${peakSeason.months || '旺季'}）` : '',
        couple_budget: livingObj && livingObj.monthly_budget_couple
          ? String(livingObj.monthly_budget_couple).split('（')[0]
          : (rentMeta.couple_budget || ''),
        single_budget: livingObj && livingObj.monthly_budget_single
          ? String(livingObj.monthly_budget_single).split('（')[0]
          : '',
        best_months: rentMeta.dossier_best_months || '',
        winter_heating: winterInfo,
        summer_temp: summerInfo,
        sea_info: seaInfo,
        hospitals: hospitals,
        markets: markets,
        pitfalls,
        compounds,
        is_warm_winter: inferWarmWinter(r, rentMeta),
        dimensions: {
          climate: Number(r.climate_score || 0),
          medical: Number(r.medical_facilities || 0),
          cost: Number(r.living_cost || 0),
          air: Number(r.air_quality || 0),
          elderly: Number(r.elderly_care || 0),
          safety: Number(r.safety || 0)
        }
      };
    });

    // Generate concise "一句话帮你选" verdict when >= 2 cities
    let verdict = null;
    if (items.length >= 2) {
      const topScore = items.slice().sort((a, b) => b.calibrated_score - a.calibrated_score)[0];
      const priced = items.filter(c => c.effective_rent > 0).sort((a, b) => a.effective_rent - b.effective_rent);
      const cheapest = priced[0] || null;
      const bestMed = items.slice().sort((a, b) => (b.dimensions.medical + b.dimensions.elderly) - (a.dimensions.medical + a.dimensions.elderly))[0];
      const warmOnes = items.filter(c => c.is_warm_winter).map(c => c.display_name);

      const parts = [];
      if (cheapest) parts.push(`看重低房租优先「${cheapest.display_name}」(${cheapest.rent_range_label})`);
      if (bestMed) parts.push(`看重三甲医疗优先「${bestMed.display_name}」`);
      if (warmOnes.length > 0 && warmOnes.length < items.length) {
        parts.push(`冬天怕冷选「${warmOnes.join(' / ')}」`);
      }
      if (!parts.length && topScore) parts.push(`综合表现最稳的是「${topScore.display_name}」(${topScore.calibrated_score}分)`);

      verdict = {
        summary: parts.join('；') + '。',
        top_score_city: topScore ? topScore.display_name : '',
        cheapest_city: cheapest ? cheapest.display_name : '',
        best_medical_city: bestMed ? bestMed.display_name : '',
        warm_winter_cities: warmOnes
      };
    }

    res.json({ cities: items, verdict });
  } catch (error) {
    console.error('V3 多城对比失败:', error);
    res.status(500).json({ error: '获取对比数据失败' });
  }
});

// 【V2.3 登录用户云端同步】收藏城市 + 6项实地核查清单 + 待对比列表 + 长辈模式偏好
router.get('/user-sync', verifyToken, async (req, res) => {
  try {
    await ensureV3Schema(db);
    const row = await db.get(
      `SELECT favorites_json, checklists_json, compare_ids_json, elder_mode, updated_at
       FROM user_city_sync WHERE user_id = ?`,
      [req.user.id]
    );
    if (!row) {
      return res.json({
        synced: true,
        favorites: [],
        checklists: {},
        compare_ids: [],
        elder_mode: false,
        updated_at: null
      });
    }
    res.json({
      synced: true,
      favorites: JSON.parse(row.favorites_json || '[]'),
      checklists: JSON.parse(row.checklists_json || '{}'),
      compare_ids: JSON.parse(row.compare_ids_json || '[]'),
      elder_mode: Boolean(row.elder_mode),
      updated_at: row.updated_at
    });
  } catch (error) {
    console.error('获取云端同步数据失败:', error);
    res.status(500).json({ error: '获取云端数据失败' });
  }
});

router.put('/user-sync', verifyToken, async (req, res) => {
  try {
    await ensureV3Schema(db);
    const body = req.body || {};
    const mergeMode = body.mode === 'replace' ? 'replace' : 'merge';

    const existing = await db.get(
      `SELECT favorites_json, checklists_json, compare_ids_json, elder_mode
       FROM user_city_sync WHERE user_id = ?`,
      [req.user.id]
    );

    const prevFavs = existing ? JSON.parse(existing.favorites_json || '[]') : [];
    const prevChecks = existing ? JSON.parse(existing.checklists_json || '{}') : {};
    const prevComp = existing ? JSON.parse(existing.compare_ids_json || '[]') : [];

    const cleanIdList = (arr, max = 100) => {
      if (!Array.isArray(arr)) return [];
      const out = [];
      for (const x of arr) {
        const n = Number(x);
        if (Number.isInteger(n) && n > 0 && !out.includes(n)) out.push(n);
        if (out.length >= max) break;
      }
      return out;
    };

    const incomingFavs = cleanIdList(body.favorites, 100);
    const incomingComp = cleanIdList(body.compare_ids, 4);
    const incomingChecks = (body.checklists && typeof body.checklists === 'object' && !Array.isArray(body.checklists))
      ? body.checklists
      : {};

    let nextFavs;
    let nextComp;
    let nextChecks;

    if (mergeMode === 'replace') {
      nextFavs = Array.isArray(body.favorites) ? incomingFavs : prevFavs;
      nextComp = Array.isArray(body.compare_ids) ? incomingComp : prevComp;
      nextChecks = body.checklists ? { ...prevChecks, ...incomingChecks } : prevChecks;
    } else {
      nextFavs = cleanIdList([...incomingFavs, ...prevFavs], 100);
      nextComp = cleanIdList([...incomingComp, ...prevComp], 4);
      nextChecks = { ...prevChecks };
      for (const [k, v] of Object.entries(incomingChecks)) {
        if (!/^\d+$/.test(String(k)) || !v) continue;
        if (Array.isArray(v)) {
          const prevArr = Array.isArray(nextChecks[k]) ? nextChecks[k] : [];
          nextChecks[k] = [...new Set([...prevArr, ...v.map(Number).filter(Number.isFinite)])].slice(0, 20);
        } else if (typeof v === 'object') {
          const prevObj = (nextChecks[k] && typeof nextChecks[k] === 'object' && !Array.isArray(nextChecks[k])) ? nextChecks[k] : {};
          const mergedObj = { ...prevObj };
          for (const [ck, cv] of Object.entries(v)) {
            if (typeof ck === 'string' && ck.length <= 40) mergedObj[ck] = Boolean(cv);
          }
          nextChecks[k] = mergedObj;
        }
      }
    }

    const nextElder = typeof body.elder_mode === 'boolean'
      ? (body.elder_mode ? 1 : 0)
      : (existing ? Number(existing.elder_mode || 0) : 0);

    await db.run(
      `INSERT INTO user_city_sync (user_id, favorites_json, checklists_json, compare_ids_json, elder_mode, updated_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET
         favorites_json = excluded.favorites_json,
         checklists_json = excluded.checklists_json,
         compare_ids_json = excluded.compare_ids_json,
         elder_mode = excluded.elder_mode,
         updated_at = CURRENT_TIMESTAMP`,
      [req.user.id, JSON.stringify(nextFavs), JSON.stringify(nextChecks), JSON.stringify(nextComp), nextElder]
    );

    res.json({
      synced: true,
      favorites: nextFavs,
      checklists: nextChecks,
      compare_ids: nextComp,
      elder_mode: Boolean(nextElder),
      updated_at: new Date().toISOString()
    });
  } catch (error) {
    console.error('保存云端同步数据失败:', error);
    res.status(500).json({ error: '保存云端数据失败' });
  }
});

// 获取城市 V3 评分与实住点评列表
router.get('/:id/v3-ratings', validateId, async (req, res) => {
  try {
    await ensureV3Schema(db);
    const city = await db.get(
      `SELECT c.*, cd.living_cost, cd.air_quality, cd.medical_facilities,
              cd.employment, cd.safety, cd.elderly_care, cd.climate as climate_score,
              cd.rent_cost, cd.nature, cd.slow_pace
       FROM cities c LEFT JOIN city_dimensions cd ON cd.city_id = c.id
       WHERE c.id = ?`,
      [req.params.id]
    );
    if (!city) return res.status(404).json({ error: '城市不存在' });

    const [legacyStats, ratings] = await Promise.all([
      db.get(
        `SELECT COUNT(*) as total_reviews, AVG(rating) as avg_rating
         FROM reviews WHERE city_id = ? AND status = 'approved'`,
        [city.id]
      ),
      db.query(
        `SELECT id, author_name, relation, tier, weight_coeff, overall_score,
                climate_score, medical_score, cost_score, env_score, amenities_score,
                stay_duration, stay_seasons, district_name, actual_rent, comment,
                photo_urls, local_badge, created_at
         FROM city_v3_ratings
         WHERE city_id = ? AND status = 'approved' AND relation != 'want'
         ORDER BY weight_coeff DESC, created_at DESC
         LIMIT 50`,
        [city.id]
      )
    ]);

    const v3Score = await getCityV3Score(db, city, legacyStats);
    res.json({
      city_id: city.id,
      display_name: formatCityDisplayName(city),
      v3_score: v3Score,
      ratings: ratings.map(r => ({
        ...r,
        stay_seasons: r.stay_seasons ? String(r.stay_seasons).split(',').filter(Boolean) : [],
        photo_urls: r.photo_urls ? JSON.parse(r.photo_urls) : []
      }))
    });
  } catch (error) {
    console.error('获取 V3 评分失败:', error);
    res.status(500).json({ error: '获取 V3 评分失败' });
  }
});

// 提交城市 V3 评分（支持游客住过/去过 0.35、登录用户 1.00、实住深度用户 1.80，想去仅计热度）
router.post('/:id/v3-rating', validateId, optionalAuth, async (req, res) => {
  try {
    await ensureV3Schema(db);
    const city = await db.get(
      `SELECT c.*, cd.living_cost, cd.air_quality, cd.medical_facilities,
              cd.employment, cd.safety, cd.elderly_care, cd.climate as climate_score,
              cd.rent_cost, cd.nature, cd.slow_pace
       FROM cities c LEFT JOIN city_dimensions cd ON cd.city_id = c.id
       WHERE c.id = ?`,
      [req.params.id]
    );
    if (!city) return res.status(404).json({ error: '城市不存在' });

    const body = sanitizeObject(req.body || {});
    const relation = ['lived', 'visited', 'want'].includes(body.relation) ? body.relation : 'visited';
    const isLoggedIn = Boolean(req.user && req.user.id);
    const ip = req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : (req.ip || '');
    const guestHash = makeGuestHash(ip, req.headers['user-agent'] || '', body.client_id || '');

    const rawSeasons = Array.isArray(body.stay_seasons)
      ? body.stay_seasons.map(s => String(s).trim()).filter(Boolean).slice(0, 4)
      : String(body.stay_seasons || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 4);

    const photoUrls = Array.isArray(body.photo_urls)
      ? body.photo_urls.map(u => String(u).trim()).filter(u => /^(\/uploads\/|https?:\/\/)/i.test(u)).slice(0, 6)
      : [];

    const clampDim = (v) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return null;
      return Math.max(1, Math.min(10, n <= 5 ? n * 2 : n));
    };

    const dimVals = {
      climate: clampDim(body.climate_score),
      medical: clampDim(body.medical_score),
      cost: clampDim(body.cost_score),
      env: clampDim(body.env_score),
      amenities: clampDim(body.amenities_score)
    };
    const filledDims = Object.values(dimVals).filter(v => v != null);
    let overall10 = clampDim(body.overall_score);
    if (overall10 == null && filledDims.length > 0) {
      overall10 = Math.round((filledDims.reduce((a, b) => a + b, 0) / filledDims.length) * 10) / 10;
    }

    if (relation !== 'want' && overall10 == null) {
      return res.status(400).json({ error: '请先选择评分后再提交' });
    }

    const stayDuration = String(body.stay_duration || '').trim().slice(0, 40);
    const districtName = String(body.district_name || '').trim().slice(0, 60);
    const actualRent = Number(body.actual_rent) > 0 && Number(body.actual_rent) < 100000
      ? Math.round(Number(body.actual_rent))
      : null;
    const comment = String(body.comment || '').trim().slice(0, 800);
    const localBadge = body.local_badge ? 1 : 0;
    const authorName = isLoggedIn
      ? (req.user.username || '实住用户')
      : (String(body.author_name || '').trim().slice(0, 30) || (relation === 'lived' ? '住过旅友' : '去过旅友'));

    const tierInfo = classifyRatingTier({
      isLoggedIn,
      relation,
      stayDuration,
      staySeasons: rawSeasons,
      districtName,
      actualRent,
      comment,
      photoUrls
    });

    const isWant = relation === 'want';
    const existing = isLoggedIn
      ? await db.get(
          `SELECT id FROM city_v3_ratings
           WHERE city_id = ? AND user_id = ? AND ${isWant ? "relation = 'want'" : "relation != 'want'"}
           LIMIT 1`,
          [city.id, req.user.id]
        )
      : await db.get(
          `SELECT id FROM city_v3_ratings
           WHERE city_id = ? AND user_id IS NULL AND guest_hash = ? AND ${isWant ? "relation = 'want'" : "relation != 'want'"}
           LIMIT 1`,
          [city.id, guestHash]
        );

    const seasonsStr = rawSeasons.join(',');
    const photosStr = photoUrls.length ? JSON.stringify(photoUrls) : null;

    if (existing) {
      await db.run(
        `UPDATE city_v3_ratings
         SET author_name = ?, relation = ?, tier = ?, weight_coeff = ?, overall_score = ?,
             climate_score = ?, medical_score = ?, cost_score = ?, env_score = ?, amenities_score = ?,
             stay_duration = ?, stay_seasons = ?, district_name = ?, actual_rent = ?,
             comment = ?, photo_urls = ?, local_badge = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          authorName, relation, tierInfo.tier, tierInfo.weight, overall10 || 0,
          dimVals.climate, dimVals.medical, dimVals.cost, dimVals.env, dimVals.amenities,
          stayDuration || null, seasonsStr || null, districtName || null, actualRent,
          comment || null, photosStr, localBadge, existing.id
        ]
      );
    } else {
      await db.run(
        `INSERT INTO city_v3_ratings (
           city_id, user_id, guest_hash, author_name, relation, tier, weight_coeff, overall_score,
           climate_score, medical_score, cost_score, env_score, amenities_score,
           stay_duration, stay_seasons, district_name, actual_rent, comment, photo_urls, local_badge
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          city.id, isLoggedIn ? req.user.id : null, guestHash, authorName,
          relation, tierInfo.tier, tierInfo.weight, overall10 || 0,
          dimVals.climate, dimVals.medical, dimVals.cost, dimVals.env, dimVals.amenities,
          stayDuration || null, seasonsStr || null, districtName || null, actualRent,
          comment || null, photosStr, localBadge
        ]
      );
    }

    invalidateHomeBundleCache();
    const legacyStats = await db.get(
      `SELECT COUNT(*) as total_reviews, AVG(rating) as avg_rating
       FROM reviews WHERE city_id = ? AND status = 'approved'`,
      [city.id]
    );
    const v3Score = await getCityV3Score(db, city, legacyStats);

    res.status(existing ? 200 : 201).json({
      success: true,
      updated: Boolean(existing),
      tier: tierInfo.tier,
      tier_label: tierInfo.label,
      weight_coeff: tierInfo.weight,
      v3_score: v3Score
    });
  } catch (error) {
    console.error('提交 V3 评分失败:', error);
    res.status(500).json({ error: '提交评分失败' });
  }
});

// 【COO-20261230-04 第一方分端去重 UV 与同访客转化漏斗埋点】
const FUNNEL_CLIENTS = new Set(['web', 'mp']);
const FUNNEL_EVENTS = new Set([
  'home_view', 'landing_city', 'detail_view', 'compare_add', 'compare_view',
  'favorite_add', 'simulator_use', 'checklist_click', 'recommend_view'
]);
const FUNNEL_BOT_RE = /(bot|spider|crawler|headless|antigravity|yijureleasecheck|yiju-daily-health|curl|python|wget|go-http|axios|scrapy|visionheight|geedo|webindexer|keenable|zgrab|censys|monitor|uptime|probe)/i;
// 埋点于 2026-12-30 19:20 (Asia/Shanghai) 上线，12-30 仅为部分日；官网首个完整自然日为 2026-12-31
const WEB_FUNNEL_LAUNCH_DAY = '2026-12-30';
const WEB_FUNNEL_FIRST_COMPLETE_DAY = '2026-12-31';
const FUNNEL_RETENTION_DAYS = 90;

let funnelSchemaReady = false;
let lastFunnelPruneAt = 0;

async function ensureFunnelSchema() {
  if (!funnelSchemaReady) {
    await db.run(`
      CREATE TABLE IF NOT EXISTS city_funnel_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        day TEXT NOT NULL,
        client TEXT NOT NULL,
        visitor_hash TEXT NOT NULL,
        event_type TEXT NOT NULL,
        city_id INTEGER NOT NULL DEFAULT 0,
        source TEXT DEFAULT 'direct',
        medium TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(day, client, visitor_hash, event_type, city_id)
      )
    `);
    try {
      await db.run("ALTER TABLE city_funnel_events ADD COLUMN medium TEXT DEFAULT ''");
    } catch (_) {
      // Column already exists on fresh or migrated DBs
    }
    await db.run('CREATE INDEX IF NOT EXISTS idx_funnel_day_client ON city_funnel_events(day, client)');
    funnelSchemaReady = true;
  }
  const nowMs = Date.now();
  if (nowMs - lastFunnelPruneAt > 24 * 3600 * 1000) {
    try {
      const cutoffDay = getShanghaiDay(new Date(nowMs - FUNNEL_RETENTION_DAYS * 86400 * 1000));
      await db.run('DELETE FROM city_funnel_events WHERE day < ?', [cutoffDay]);
      lastFunnelPruneAt = nowMs;
    } catch (pruneErr) {
      console.warn('清理过期漏斗事件失败（保留上次清理时间戳以便下次重试）:', pruneErr && pruneErr.message ? pruneErr.message : pruneErr);
    }
  }
}

function getShanghaiDay(date = new Date()) {
  const shifted = new Date(date.getTime() + 8 * 3600 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function sanitizeFunnelSource(raw, fallback = 'direct') {
  const clean = String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 48);
  return clean || fallback;
}

function isDirectLoopbackRequest(req) {
  const remote = String(req.socket?.remoteAddress || req.connection?.remoteAddress || '');
  const isLocalSock = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  const hasProxyForwardHeaders = Boolean(
    req.headers['cf-connecting-ip'] ||
    req.headers['x-forwarded-for'] ||
    req.headers['x-real-ip']
  );
  return isLocalSock && !hasProxyForwardHeaders;
}

function requireLocalOrAdmin(req, res, next) {
  if (isDirectLoopbackRequest(req)) return next();
  return verifyToken(req, res, () => verifyAdmin(req, res, next));
}

router.post('/v3/event', async (req, res) => {
  try {
    const body = req.body || {};
    const client = String(body.client || '').trim().toLowerCase();
    const eventType = String(body.event_type || '').trim().toLowerCase();
    if (!FUNNEL_CLIENTS.has(client) || !FUNNEL_EVENTS.has(eventType)) {
      return res.status(400).json({ ok: false, error: 'invalid_event_payload' });
    }
    const ua = String(req.headers['user-agent'] || '');
    if (body.is_test === true || body.is_test === '1' || FUNNEL_BOT_RE.test(ua)) {
      return res.json({ ok: true, recorded: false, ignored: 'bot_or_test' });
    }
    const rawCityId = Number(body.city_id);
    const cityId = Number.isInteger(rawCityId) && rawCityId > 0 ? rawCityId : 0;
    const day = getShanghaiDay();
    const rawVid = String(body.visitor_id || '').trim().slice(0, 80);
    const fallbackIp = String(
      req.headers['cf-connecting-ip'] ||
      String(req.headers['x-forwarded-for'] || '').split(',')[0] ||
      req.ip || ''
    ).trim();
    const visitorSeed = rawVid.length >= 8 ? rawVid : `${fallbackIp}|${ua.slice(0, 120)}`;
    if (!visitorSeed || visitorSeed === '|') {
      return res.json({ ok: true, recorded: false, ignored: 'missing_visitor' });
    }
    const visitorHash = crypto.createHash('sha256')
      .update(`${day}|${client}|${visitorSeed}`)
      .digest('hex')
      .slice(0, 24);
    const source = sanitizeFunnelSource(body.source, 'direct');
    const medium = sanitizeFunnelSource(body.medium, '');

    await ensureFunnelSchema();
    const r = await db.run(
      `INSERT OR IGNORE INTO city_funnel_events (day, client, visitor_hash, event_type, city_id, source, medium)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [day, client, visitorHash, eventType, cityId, source, medium]
    );
    res.json({ ok: true, recorded: Number(r && r.changes) > 0, day, client });
  } catch (error) {
    console.error('记录漏斗事件失败:', error);
    res.status(500).json({ ok: false, error: 'event_record_failed' });
  }
});

function buildClientFunnel(rows) {
  const allVisitors = new Set();
  const byVisitor = new Map();
  const byCity = new Map();
  const bySource = new Map();
  const bySourceMedium = new Map();
  const landingByKey = new Map();

  for (const r of rows) {
    allVisitors.add(r.visitor_hash);
    let evs = byVisitor.get(r.visitor_hash);
    if (!evs) {
      evs = new Set();
      byVisitor.set(r.visitor_hash, evs);
    }
    evs.add(r.event_type);

    if (r.source) {
      let sSet = bySource.get(r.source);
      if (!sSet) {
        sSet = new Set();
        bySource.set(r.source, sSet);
      }
      sSet.add(r.visitor_hash);

      const smKey = r.medium ? `${r.source} / ${r.medium}` : r.source;
      let smSet = bySourceMedium.get(smKey);
      if (!smSet) {
        smSet = new Set();
        bySourceMedium.set(smKey, smSet);
      }
      smSet.add(r.visitor_hash);

      if (r.event_type === 'landing_city' && Number(r.city_id) > 0) {
        const lKey = `${r.city_id}|${smKey}`;
        let lSet = landingByKey.get(lKey);
        if (!lSet) {
          lSet = new Set();
          landingByKey.set(lKey, lSet);
        }
        lSet.add(r.visitor_hash);
      }
    }

    if (Number(r.city_id) > 0) {
      let cMap = byCity.get(Number(r.city_id));
      if (!cMap) {
        cMap = { detail: new Set(), compare: new Set(), favorite: new Set(), simulator: new Set(), checklist: new Set() };
        byCity.set(Number(r.city_id), cMap);
      }
      if (r.event_type === 'detail_view') cMap.detail.add(r.visitor_hash);
      else if (r.event_type === 'compare_add' || r.event_type === 'compare_view') cMap.compare.add(r.visitor_hash);
      else if (r.event_type === 'favorite_add') cMap.favorite.add(r.visitor_hash);
      else if (r.event_type === 'simulator_use') cMap.simulator.add(r.visitor_hash);
      else if (r.event_type === 'checklist_click') cMap.checklist.add(r.visitor_hash);
    }
  }

  let detailUv = 0;
  let compareUv = 0;
  let favoriteUv = 0;
  let simulatorUv = 0;
  let checklistUv = 0;
  let anyDecisionUv = 0;

  let standaloneHomeUv = 0;
  let standaloneLandingCityUv = 0;
  let standaloneRecommendUv = 0;
  let standaloneCompareUv = 0;
  let standaloneFavoriteUv = 0;
  let standaloneSimulatorUv = 0;
  let standaloneChecklistUv = 0;
  let standaloneAnyDecisionUv = 0;

  for (const [, evs] of byVisitor.entries()) {
    const didCompare = evs.has('compare_add') || evs.has('compare_view');
    const didFav = evs.has('favorite_add');
    const didSim = evs.has('simulator_use');
    const didCheck = evs.has('checklist_click');
    if (evs.has('home_view')) standaloneHomeUv += 1;
    if (evs.has('landing_city')) standaloneLandingCityUv += 1;
    if (evs.has('recommend_view')) standaloneRecommendUv += 1;
    if (didCompare) standaloneCompareUv += 1;
    if (didFav) standaloneFavoriteUv += 1;
    if (didSim) standaloneSimulatorUv += 1;
    if (didCheck) standaloneChecklistUv += 1;
    if (didCompare || didFav || didSim || didCheck) standaloneAnyDecisionUv += 1;

    if (!evs.has('detail_view')) continue;
    detailUv += 1;
    if (didCompare) compareUv += 1;
    if (didFav) favoriteUv += 1;
    if (didSim) simulatorUv += 1;
    if (didCheck) checklistUv += 1;
    if (didCompare || didFav || didSim || didCheck) anyDecisionUv += 1;
  }

  const pct = (n, d) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);
  const topCities = [...byCity.entries()]
    .map(([cityId, sets]) => {
      const d = sets.detail;
      const intersect = (s) => [...s].filter(v => d.has(v)).length;
      return {
        city_id: cityId,
        detail_uv: d.size,
        compare_uv: intersect(sets.compare),
        favorite_uv: intersect(sets.favorite),
        simulator_uv: intersect(sets.simulator),
        checklist_uv: intersect(sets.checklist)
      };
    })
    .filter(x => x.detail_uv > 0)
    .sort((a, b) => b.detail_uv - a.detail_uv)
    .slice(0, 10);

  const standaloneCompareCities = [...byCity.entries()]
    .map(([cityId, sets]) => ({
      city_id: cityId,
      compare_uv: sets.compare.size,
      detail_uv: sets.detail.size
    }))
    .filter(x => x.compare_uv > 0)
    .sort((a, b) => b.compare_uv - a.compare_uv || a.city_id - b.city_id)
    .slice(0, 10);

  const sources = Object.fromEntries(
    [...bySource.entries()]
      .map(([k, s]) => [k, s.size])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
  );
  const sourceMediums = Object.fromEntries(
    [...bySourceMedium.entries()]
      .map(([k, s]) => [k, s.size])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
  );
  const landingCities = [...landingByKey.entries()]
    .map(([k, s]) => {
      const [cid, sm] = k.split('|');
      return { city_id: Number(cid), source_medium: sm, uv: s.size };
    })
    .sort((a, b) => b.uv - a.uv)
    .slice(0, 10);

  return {
    uv: allVisitors.size,
    funnel: {
      detail_uv: detailUv,
      compare_uv: compareUv,
      favorite_uv: favoriteUv,
      simulator_uv: simulatorUv,
      checklist_uv: checklistUv,
      any_decision_uv: anyDecisionUv,
      standalone_home_uv: standaloneHomeUv,
      standalone_landing_city_uv: standaloneLandingCityUv,
      standalone_recommend_uv: standaloneRecommendUv,
      standalone_compare_uv: standaloneCompareUv,
      standalone_favorite_uv: standaloneFavoriteUv,
      standalone_simulator_uv: standaloneSimulatorUv,
      standalone_checklist_uv: standaloneChecklistUv,
      standalone_any_decision_uv: standaloneAnyDecisionUv,
      compare_rate_pct: pct(compareUv, detailUv),
      favorite_rate_pct: pct(favoriteUv, detailUv),
      simulator_rate_pct: pct(simulatorUv, detailUv),
      checklist_rate_pct: pct(checklistUv, detailUv),
      any_decision_rate_pct: pct(anyDecisionUv, detailUv)
    },
    top_cities: topCities,
    standalone_compare_cities: standaloneCompareCities,
    sources,
    source_mediums: sourceMediums,
    landing_cities: landingCities
  };
}

router.get('/v3/funnel-stats', requireLocalOrAdmin, async (req, res) => {
  try {
    await ensureFunnelSchema();
    const rawDays = Number(req.query.days || 7);
    const days = Math.max(1, Math.min(30, Number.isFinite(rawDays) ? Math.floor(rawDays) : 7));
    const today = getShanghaiDay();
    const startDate = new Date(Date.now() - (days - 1) * 86400 * 1000);
    const sinceDay = getShanghaiDay(startDate);

    const rows = await db.query(
      `SELECT day, client, visitor_hash, event_type, city_id, source, medium
       FROM city_funnel_events
       WHERE day >= ?
       ORDER BY day DESC`,
      [sinceDay]
    );

    const byDay = new Map();
    for (const r of rows) {
      if (!byDay.has(r.day)) byDay.set(r.day, { web: [], mp: [] });
      if (r.client === 'web') byDay.get(r.day).web.push(r);
      else if (r.client === 'mp') byDay.get(r.day).mp.push(r);
    }

    const dayList = [];
    for (let i = 0; i < days; i++) {
      dayList.push(getShanghaiDay(new Date(Date.now() - i * 86400 * 1000)));
    }
    for (const d of byDay.keys()) {
      if (!dayList.includes(d)) dayList.push(d);
    }
    dayList.sort((a, b) => (a < b ? 1 : -1));

    const daily = dayList.map((day) => {
      const buckets = byDay.get(day) || { web: [], mp: [] };
      const eventRowsCount = buckets.web.length + buckets.mp.length;
      const hasEventRows = eventRowsCount > 0;

      if (day < WEB_FUNNEL_LAUNCH_DAY && !hasEventRows) {
        return {
          day,
          day_status: 'pre_launch',
          is_complete_day: false,
          has_event_rows: false,
          event_rows_count: 0,
          web_uv: null,
          mp_uv: null,
          web_funnel: null,
          mp_funnel: null,
          web_top_cities: [],
          mp_top_cities: [],
          web_standalone_compare_cities: [],
          mp_standalone_compare_cities: [],
          web_sources: {},
          web_source_mediums: {},
          web_landing_cities: []
        };
      }

      const webStats = buildClientFunnel(buckets.web);
      const mpStats = buildClientFunnel(buckets.mp);
      const dayStatus = day >= today
        ? 'live_incomplete'
        : (day < WEB_FUNNEL_FIRST_COMPLETE_DAY ? 'partial_launch_day' : 'complete');
      return {
        day,
        day_status: dayStatus,
        is_complete_day: dayStatus === 'complete',
        has_event_rows: hasEventRows,
        event_rows_count: eventRowsCount,
        web_uv: webStats.uv,
        mp_uv: mpStats.uv,
        web_funnel: webStats.funnel,
        mp_funnel: mpStats.funnel,
        web_top_cities: webStats.top_cities,
        mp_top_cities: mpStats.top_cities,
        web_standalone_compare_cities: webStats.standalone_compare_cities,
        mp_standalone_compare_cities: mpStats.standalone_compare_cities,
        web_sources: webStats.sources,
        web_source_mediums: webStats.source_mediums,
        web_landing_cities: webStats.landing_cities
      };
    });

    res.json({
      timezone: 'Asia/Shanghai',
      today,
      web_launch_day: WEB_FUNNEL_LAUNCH_DAY,
      web_first_complete_day: WEB_FUNNEL_FIRST_COMPLETE_DAY,
      retention_days: FUNNEL_RETENTION_DAYS,
      mp_telemetry_coverage: 'pending_next_mp_release',
      mp_coverage_note: '小程序线上正式版 v2.3.0 未包含 12-30 新增埋点补丁，小程序新漏斗基线待下一正式版发布后另行起算',
      days_requested: days,
      note: 'web_uv 与 mp_uv 严格分端统计，严禁异口径相加；detail_uv=0 时转化率为 null（报表标 N/A）；零事件日显式标 has_event_rows=false，埋点上线前标 pre_launch 且 UV 为 null；正式环比仅比较 is_complete_day=true 且 day>=2026-12-31 的完整自然日',
      daily
    });
  } catch (error) {
    console.error('获取漏斗统计失败:', error);
    res.status(500).json({ error: '获取漏斗统计失败' });
  }
});

router._testFunnelPrune = {
  reset() { lastFunnelPruneAt = 0; },
  getLastPruneAt() { return lastFunnelPruneAt; },
  ensureFunnelSchema
};

module.exports = router;
