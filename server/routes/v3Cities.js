const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const db = require('../models/database');
const { optionalAuth } = require('../middleware/auth');
const { validateId } = require('../middleware/validator');
const { sanitizeObject } = require('../utils/sanitize');
const { getSummary, getLicensedPhoto } = require('../utils/officialCityFacts');
const { sanitizePublicTags, sanitizePublicCityClaims } = require('../utils/publicCityTrust');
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
let budgetCatalogCache = { expiresAt: 0, catalog: null };

function invalidateHomeBundleCache() {
  homeBundleCache = { expiresAt: 0, payload: null };
  budgetCatalogCache = { expiresAt: 0, catalog: null };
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
  return { cities: [], aliases: {} };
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
        couple_budget: d.monthly_budget_couple || ''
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
      rent_range_label: dInfo.label,
      budget_tier: tier,
      couple_budget: dInfo.couple_budget || ''
    };
  }
  const dbRent = Number(city.avg_rent || 0);
  if (dbRent >= 500) {
    const lo = Math.max(500, Math.floor((dbRent * 0.85) / 100) * 100);
    const hi = Math.max(lo + 200, Math.ceil((dbRent * 1.15) / 100) * 100);
    return {
      rent_verified: false,
      effective_rent: Math.round(dbRent),
      rent_range_label: `参考 ¥${lo}-${hi}/月`,
      budget_tier: null,
      couple_budget: ''
    };
  }
  if (dbRent > 0) {
    return {
      rent_verified: false,
      effective_rent: null,
      rent_range_label: '低成本小城 · 实租待实查',
      budget_tier: null,
      couple_budget: ''
    };
  }
  return {
    rent_verified: false,
    effective_rent: null,
    rent_range_label: '',
    budget_tier: null,
    couple_budget: ''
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

async function getBudgetCatalog() {
  const now = Date.now();
  if (budgetCatalogCache.catalog && now < budgetCatalogCache.expiresAt) {
    return budgetCatalogCache.catalog;
  }
  const rows = await db.query(`
    SELECT c.id, c.name, c.province, c.country, c.list_type, c.slogan, c.climate,
           c.avg_rent, c.avg_temp, c.distance_to_sea, c.population,
           c.overall_score, c.layflat_score, c.world_score,
           cd.living_cost, cd.air_quality, cd.medical_facilities,
           cd.employment, cd.safety, cd.elderly_care, cd.climate as climate_score
    FROM cities c
    LEFT JOIN city_dimensions cd ON cd.city_id = c.id
    WHERE c.status = 'approved'
  `);

  const dossierRentMap = buildDossierRentMap();
  const chinaMap = new Map();
  const worldMap = new Map();

  for (const r of rows) {
    const isWorld = r.list_type === 'world' || (r.country && r.country !== '中国');
    const rentMeta = buildHonestRentMeta(r, dossierRentMap);
    const calibrated = calibrateRawScore(r);
    const cleanName = String(r.name || '').replace(/市$/, '');
    const candidate = {
      ...sanitizePublicCityClaims(r),
      ...rentMeta,
      calibrated_score: calibrated,
      has_dossier: rentMeta.rent_verified
    };

    const targetMap = isWorld ? worldMap : chinaMap;
    const prev = targetMap.get(cleanName);
    if (
      !prev ||
      (candidate.has_dossier && !prev.has_dossier) ||
      (candidate.has_dossier === prev.has_dossier && candidate.calibrated_score > prev.calibrated_score)
    ) {
      targetMap.set(cleanName, candidate);
    }
  }

  const sortFn = (a, b) => {
    if (b.calibrated_score !== a.calibrated_score) return b.calibrated_score - a.calibrated_score;
    return (a.effective_rent || 99999) - (b.effective_rent || 99999);
  };

  const china = [...chinaMap.values()].sort(sortFn);
  const world = [...worldMap.values()].sort(sortFn);
  const tierCounts = { '1': 0, '2': 0, '3': 0, china: china.length, world: world.length, all: china.length };
  for (const c of china) {
    if (c.rent_verified && c.budget_tier) {
      tierCounts[c.budget_tier] += 1;
    }
  }

  const catalog = { china, world, tierCounts };
  budgetCatalogCache = { expiresAt: now + HOME_BUNDLE_TTL_MS, catalog };
  return catalog;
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

// 【V2.2 性能优化】小程序/Web 首页单请求聚合包（服务端内存缓存 5 分钟，同时预热按月租目录缓存）
router.get('/home-bundle', async (req, res) => {
  try {
    const now = Date.now();
    if (homeBundleCache.payload && now < homeBundleCache.expiresAt) {
      res.set('Cache-Control', 'public, max-age=180');
      return res.json(homeBundleCache.payload);
    }

    const baseSelect = `
      SELECT c.id, c.name, c.province, c.country, c.list_type, c.slogan, c.climate,
             c.avg_rent, c.avg_temp, c.distance_to_sea,
             c.overall_score, c.layflat_score, c.world_score,
             cd.living_cost, cd.air_quality, cd.medical_facilities,
             cd.employment, cd.safety, cd.elderly_care, cd.climate as climate_score
      FROM cities c
      LEFT JOIN city_dimensions cd ON cd.city_id = c.id
      WHERE c.status = 'approved'
    `;

    const [
      catalog,
      generalRows,
      layflatRows,
      worldRows
    ] = await Promise.all([
      getBudgetCatalog(),
      db.query(`${baseSelect} AND c.list_type = 'china_general' ORDER BY c.overall_score DESC, c.id ASC LIMIT 16`),
      db.query(`${baseSelect} AND c.list_type = 'china_layflat' ORDER BY c.layflat_score DESC, c.id ASC LIMIT 10`),
      db.query(`${baseSelect} AND c.list_type = 'world' ORDER BY c.world_score DESC, c.id ASC LIMIT 10`)
    ]);

    const dossierRentMap = buildDossierRentMap();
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
      const clean = sanitizePublicCityClaims(c);
      clean.v3_score = v3Map.get(c.id) || null;
      Object.assign(clean, buildHonestRentMeta(c, dossierRentMap));
      enrichedById.set(c.id, clean);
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

// 【V2.2.2 方案A】服务端内存缓存加速（5-6秒->毫秒级）+ 仅展示已实查淡季区间 + 国内/海外分离筛选
router.get('/by-budget', async (req, res) => {
  try {
    const tier = String(req.query.tier || 'all');
    const scope = String(req.query.scope || 'china') === 'world' ? 'world' : 'china';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(50, parseInt(req.query.limit, 10) || 20));
    const province = String(req.query.province || '').trim();
    const country = String(req.query.country || '').trim();
    const region = String(req.query.region || '').trim();

    const catalog = await getBudgetCatalog();
    let list = scope === 'world' ? catalog.world : catalog.china;

    if (tier !== 'all') {
      // 方案A：月租三档只返回已做深度实查的真实区间城市，彻底杜绝 ¥200 等历史单点脏数
      list = list.filter(c => c.rent_verified && c.budget_tier === tier);
    }
    if (scope === 'china') {
      if (province) list = list.filter(c => c.province === province);
      if (region && REGION_PROVINCES[region]) {
        const set = new Set(REGION_PROVINCES[region]);
        list = list.filter(c => set.has(c.province));
      }
    } else if (country) {
      list = list.filter(c => c.country === country);
    }

    const total = list.length;
    const start = (page - 1) * limit;
    const slice = list.slice(start, start + limit);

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

// 获取城市 V3 评分与实住点评列表
router.get('/:id/v3-ratings', validateId, async (req, res) => {
  try {
    await ensureV3Schema(db);
    const city = await db.get(
      `SELECT c.*, cd.living_cost, cd.air_quality, cd.medical_facilities,
              cd.employment, cd.safety, cd.elderly_care, cd.climate as climate_score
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
              cd.employment, cd.safety, cd.elderly_care, cd.climate as climate_score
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

module.exports = router;
