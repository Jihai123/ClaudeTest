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

function invalidateHomeBundleCache() {
  homeBundleCache = { expiresAt: 0, payload: null };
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

function parseDossierRentMid(offRentStr) {
  const nums = String(offRentStr || '').replace(/[,，]/g, '').match(/\d{3,5}/g);
  if (!nums || nums.length === 0) return null;
  const a = Number(nums[0]);
  const b = nums[1] ? Number(nums[1]) : a;
  if (!Number.isFinite(a) || a <= 0) return null;
  return Math.round((a + b) / 2);
}

function buildDossierRentMap() {
  const idx = loadDossierIndexSafe();
  const map = new Map();
  for (const d of (idx.cities || [])) {
    const mid = parseDossierRentMid(d.off_rent_1br);
    if (mid) {
      map.set(Number(d.city_id), { rent: mid, off_rent_1br: d.off_rent_1br, couple_budget: d.monthly_budget_couple || '' });
      if (d.name) map.set(String(d.name).replace(/市$/, ''), { rent: mid, off_rent_1br: d.off_rent_1br, couple_budget: d.monthly_budget_couple || '' });
    }
  }
  return map;
}

function resolveEffectiveRent(city, dossierRentMap) {
  const byId = dossierRentMap.get(Number(city.id));
  if (byId) return byId.rent;
  const cleanName = String(city.name || '').replace(/市$/, '');
  const byName = dossierRentMap.get(cleanName);
  if (byName) return byName.rent;
  const dbRent = Number(city.avg_rent || 0);
  return dbRent > 0 ? Math.round(dbRent) : null;
}

function classifyBudgetTier(rent) {
  if (!rent || rent <= 0) return null;
  if (rent <= 1000) return '1';
  if (rent <= 2000) return '2';
  return '3';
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

// 【V2.2 性能优化】小程序/Web 首页单请求聚合包（服务端内存缓存 5 分钟，消灭 11+ 并发冷启动）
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
      allApprovedRows,
      generalRows,
      layflatRows,
      worldRows
    ] = await Promise.all([
      db.query(`SELECT id, name, list_type, avg_rent FROM cities WHERE status = 'approved'`),
      db.query(`${baseSelect} AND c.list_type = 'china_general' ORDER BY c.overall_score DESC, c.id ASC LIMIT 16`),
      db.query(`${baseSelect} AND c.list_type = 'china_layflat' ORDER BY c.layflat_score DESC, c.id ASC LIMIT 10`),
      db.query(`${baseSelect} AND c.list_type = 'world' ORDER BY c.world_score DESC, c.id ASC LIMIT 10`)
    ]);

    const dossierRentMap = buildDossierRentMap();
    const seenRentNames = new Set();
    const tierCounts = { '1': 0, '2': 0, '3': 0, all: allApprovedRows.length };
    for (const row of allApprovedRows) {
      const cleanName = String(row.name || '').replace(/市$/, '');
      const effRent = resolveEffectiveRent(row, dossierRentMap);
      const t = classifyBudgetTier(effRent);
      if (t && !seenRentNames.has(cleanName)) {
        seenRentNames.add(cleanName);
        tierCounts[t] += 1;
      }
    }

    // Featured picks: top calibrated china_general cities (preferring iconic livable cities with clean covers)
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
      const effRent = resolveEffectiveRent(c, dossierRentMap);
      if (effRent) clean.effective_rent = effRent;
      enrichedById.set(c.id, clean);
    }
    const pick = (list) => list.map(c => enrichedById.get(c.id)).filter(Boolean);

    const dossierIdx = loadDossierIndexSafe();
    const payload = {
      generated_at: new Date().toISOString(),
      totalCities: allApprovedRows.length,
      budgetCounts: tierCounts,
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

// 【V2.2.1】统一按月租档位查城市（融合 Top 80 深度档案淡季实查月租 + 数据库参考月租，按城市名去重）
router.get('/by-budget', async (req, res) => {
  try {
    const tier = String(req.query.tier || 'all');
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(50, parseInt(req.query.limit, 10) || 20));
    const province = String(req.query.province || '').trim();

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
    const byCleanName = new Map();
    for (const r of rows) {
      if (province && r.province !== province) continue;
      const effRent = resolveEffectiveRent(r, dossierRentMap);
      const t = classifyBudgetTier(effRent);
      if (tier !== 'all' && t !== tier) continue;

      const calibrated = calibrateRawScore(r);
      const cleanName = String(r.name || '').replace(/市$/, '');
      const hasDossier = dossierRentMap.has(Number(r.id));
      const candidate = {
        ...sanitizePublicCityClaims(r),
        effective_rent: effRent,
        calibrated_score: calibrated,
        has_dossier: hasDossier
      };

      const prev = byCleanName.get(cleanName);
      if (!prev || (candidate.has_dossier && !prev.has_dossier) || (candidate.has_dossier === prev.has_dossier && candidate.calibrated_score > prev.calibrated_score)) {
        byCleanName.set(cleanName, candidate);
      }
    }

    const allMatched = [...byCleanName.values()].sort((a, b) => {
      if (b.calibrated_score !== a.calibrated_score) return b.calibrated_score - a.calibrated_score;
      return (a.effective_rent || 99999) - (b.effective_rent || 99999);
    });

    const total = allMatched.length;
    const start = (page - 1) * limit;
    const slice = allMatched.slice(start, start + limit);

    res.json({
      tier,
      total,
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
