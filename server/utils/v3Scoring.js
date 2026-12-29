const crypto = require('crypto');

const BAYESIAN_M = 10;
const BAYESIAN_PRIOR = 7.2;
const MAX_REPUTATION_ALPHA = 0.45;
const ALPHA_HALF_WEIGHT = 25;

const TIER_WEIGHTS = {
  want_only: 0,
  guest_visited: 0.35,
  user_member: 1.0,
  verified_resident: 1.8
};

const RANKING_WEIGHTS = {
  china_general: [
    { key: 'medical', label: '医疗', pct: 28 },
    { key: 'climate', label: '气候', pct: 24 },
    { key: 'amenities', label: '配套', pct: 20 },
    { key: 'environment', label: '环境', pct: 16 },
    { key: 'cost', label: '成本', pct: 12 }
  ],
  china_layflat: [
    { key: 'climate', label: '气候', pct: 30 },
    { key: 'environment', label: '环境', pct: 25 },
    { key: 'cost', label: '成本', pct: 20 },
    { key: 'amenities', label: '配套', pct: 15 },
    { key: 'medical', label: '医疗', pct: 10 }
  ],
  world: [
    { key: 'climate', label: '气候', pct: 28 },
    { key: 'environment', label: '环境', pct: 24 },
    { key: 'amenities', label: '配套', pct: 20 },
    { key: 'medical', label: '医疗', pct: 16 },
    { key: 'cost', label: '成本', pct: 12 }
  ]
};

let schemaReadyPromise = null;

function ensureV3Schema(db) {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await db.run(`
        CREATE TABLE IF NOT EXISTS city_v3_ratings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          city_id INTEGER NOT NULL,
          user_id INTEGER,
          guest_hash VARCHAR(64),
          author_name VARCHAR(80) DEFAULT '旅居游客',
          relation VARCHAR(20) NOT NULL DEFAULT 'visited',
          tier VARCHAR(30) NOT NULL DEFAULT 'guest_visited',
          weight_coeff REAL NOT NULL DEFAULT 0.35,
          overall_score REAL NOT NULL DEFAULT 0,
          climate_score REAL,
          medical_score REAL,
          cost_score REAL,
          env_score REAL,
          amenities_score REAL,
          stay_duration VARCHAR(40),
          stay_seasons VARCHAR(80),
          district_name VARCHAR(80),
          actual_rent INTEGER,
          comment TEXT,
          photo_urls TEXT,
          local_badge INTEGER DEFAULT 0,
          status VARCHAR(20) DEFAULT 'approved',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await db.run(`CREATE INDEX IF NOT EXISTS idx_v3_ratings_city ON city_v3_ratings(city_id, status)`);
      await db.run(`CREATE INDEX IF NOT EXISTS idx_v3_ratings_guest ON city_v3_ratings(city_id, guest_hash, relation)`);
      await db.run(`CREATE INDEX IF NOT EXISTS idx_v3_ratings_user ON city_v3_ratings(city_id, user_id, relation)`);
      await db.run(`
        CREATE TABLE IF NOT EXISTS user_city_sync (
          user_id INTEGER PRIMARY KEY,
          favorites_json TEXT NOT NULL DEFAULT '[]',
          checklists_json TEXT NOT NULL DEFAULT '{}',
          compare_ids_json TEXT NOT NULL DEFAULT '[]',
          elder_mode INTEGER NOT NULL DEFAULT 0,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

function clamp(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function round1(val) {
  return Math.round(Number(val || 0) * 10) / 10;
}

function round2(val) {
  return Math.round(Number(val || 0) * 100) / 100;
}

function classifyRatingTier({ isLoggedIn, relation, stayDuration, staySeasons, districtName, actualRent, comment, photoUrls }) {
  if (relation === 'want') {
    return { tier: 'want_only', weight: TIER_WEIGHTS.want_only, label: '想去心愿' };
  }
  if (!isLoggedIn) {
    return { tier: 'guest_visited', weight: TIER_WEIGHTS.guest_visited, label: '游客住过/去过' };
  }
  const hasDuration = Boolean(String(stayDuration || '').trim());
  const hasSeasons = Array.isArray(staySeasons)
    ? staySeasons.length > 0
    : Boolean(String(staySeasons || '').trim());
  const hasDistrict = Boolean(String(districtName || '').trim());
  const hasRent = Number(actualRent) > 0;
  const textLen = String(comment || '').trim().length;
  const hasPhotos = Array.isArray(photoUrls) ? photoUrls.length > 0 : Boolean(String(photoUrls || '').trim());
  const isDeepResident =
    relation === 'lived' &&
    hasDuration &&
    hasSeasons &&
    hasDistrict &&
    hasRent &&
    (textLen >= 40 || hasPhotos);

  if (isDeepResident) {
    return { tier: 'verified_resident', weight: TIER_WEIGHTS.verified_resident, label: '实住深度用户' };
  }
  return { tier: 'user_member', weight: TIER_WEIGHTS.user_member, label: '登录用户' };
}

function computeIntrinsicLayflatScore(city) {
  // Purely intrinsic multi-dimension score (NO dossier existence bias):
  // Climate 30% + Environment (air + nature) 25% + Cost (capped at 9.0 so bogus ¥200 rents cannot inflate) 18%
  // + Livability/Amenities (elderly + employment + slow_pace) 15% + Medical safety net 12%
  const climate = Number(city.climate_score || city.climate || 0);
  const air = Number(city.air_quality || 0);
  const nature = Number(city.nature || 0);
  const cost = Number(city.living_cost || city.rent_cost || 0);
  const med = Number(city.medical_facilities || 0);
  const elderly = Number(city.elderly_care || 0);
  const emp = Number(city.employment || 0);
  const slow = Number(city.slow_pace || 0);

  const hasDims = climate > 0 || air > 0 || med > 0 || elderly > 0 || cost > 0;
  if (!hasDims) return null;

  const cScore = climate > 0 ? clamp(climate, 4.0, 9.5) : 5.5;
  const envParts = [air, nature].filter(v => v > 0);
  const envScore = clamp(envParts.length ? envParts.reduce((a, b) => a + b, 0) / envParts.length : 6.5, 4.0, 9.5);
  const costScore = clamp(cost > 0 ? Math.min(cost, 9.0) : 7.0, 4.5, 9.0);
  const amenParts = [elderly, emp, slow].filter(v => v > 0);
  const amenScore = clamp(amenParts.length ? amenParts.reduce((a, b) => a + b, 0) / amenParts.length : 5.0, 3.5, 9.2);
  const medScore = clamp(med > 0 ? med : 4.0, 2.5, 9.5);

  let raw = cScore * 0.30 + envScore * 0.25 + costScore * 0.18 + amenScore * 0.15 + medScore * 0.12;
  if (medScore < 3.5) raw -= (3.5 - medScore) * 0.25;
  if (cScore < 5.8) raw -= (5.8 - cScore) * 0.20;

  return round1(clamp(raw * 1.08, 5.2, 9.2));
}

function calibrateRawScore(city) {
  const listType = city.list_type || 'china_general';
  if (listType === 'world') {
    const w = Number(city.world_score || city.overall_score || 0);
    if (w > 10) return round1(clamp(w / 10, 5.0, 9.8));
    if (w > 0 && w < 5.0) return round1(5.2 + (w / 5.0) * 1.8);
    return round1(clamp(w > 0 ? w : BAYESIAN_PRIOR, 5.0, 9.8));
  }
  if (listType === 'china_layflat') {
    // Use intrinsic multi-dimension score when DB dimensions exist so fake cheap rents cannot dominate
    const intrinsic = computeIntrinsicLayflatScore(city);
    const lf = Number(city.layflat_score || 0);
    if (intrinsic != null && lf > 0) {
      return round1(clamp(intrinsic * 0.78 + lf * 0.22, 5.0, 9.4));
    }
    if (intrinsic != null) return intrinsic;
    if (lf > 0) return round1(clamp(lf, 5.0, 9.5));
    const ov = Number(city.overall_score || BAYESIAN_PRIOR);
    return round1(clamp(ov, 5.0, 9.5));
  }
  // china_general: keep top tier (>=6.0) intact; monotonically calibrate legacy compressed <6.0 rows to 5.2-7.4
  const raw = Number(city.overall_score || 0);
  if (raw >= 6.0) return round1(clamp(raw, 6.0, 9.6));
  if (raw > 0) return round1(5.2 + (raw / 6.0) * 2.2);
  return BAYESIAN_PRIOR;
}

function extractObjectiveDimensions(city) {
  const baseFallback = calibrateRawScore(city);
  const pick = (...vals) => {
    for (const v of vals) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) {
        const scaled = n > 10 ? n / 10 : n;
        return round1(clamp(scaled, 1, 10));
      }
    }
    return round1(baseFallback);
  };
  return {
    climate: pick(city.climate_score, city.climate, baseFallback),
    medical: pick(city.medical_facilities, city.elderly_care, baseFallback),
    cost: pick(city.living_cost, city.rent_cost, baseFallback),
    environment: pick(city.air_quality, city.nature, baseFallback),
    amenities: pick(city.safety, city.employment, city.slow_pace, baseFallback)
  };
}

function computeV3Score(city, v3Rows = [], legacyReviewStats = null) {
  const listType = city.list_type || 'china_general';
  const objectiveScore = calibrateRawScore(city);
  const dims = extractObjectiveDimensions(city);

  let weightedScoreSum = 0;
  let totalWeight = 0;
  let ratedCount = 0;
  let livedCount = 0;
  let visitedCount = 0;
  let wantCount = 0;
  let verifiedResidentCount = 0;
  let localBadgeCount = 0;

  for (const r of v3Rows) {
    if (r.relation === 'want') {
      wantCount += 1;
      continue;
    }
    if (r.relation === 'lived') livedCount += 1;
    else visitedCount += 1;

    if (r.tier === 'verified_resident') verifiedResidentCount += 1;
    if (r.local_badge) localBadgeCount += 1;

    const w = Number(r.weight_coeff || 0);
    const s = Number(r.overall_score || 0);
    if (w > 0 && s > 0) {
      weightedScoreSum += clamp(s, 1, 10) * w;
      totalWeight += w;
      ratedCount += 1;
    }
  }

  // Incorporate approved legacy reviews (1-5 stars mapped to 10-point scale, w=1.0)
  const legacyCount = Number(legacyReviewStats && legacyReviewStats.total_reviews) || 0;
  const legacyAvg5 = Number(legacyReviewStats && legacyReviewStats.avg_rating) || 0;
  if (legacyCount > 0 && legacyAvg5 > 0) {
    const legacyScore10 = clamp(legacyAvg5 * 2, 1, 10);
    weightedScoreSum += legacyScore10 * legacyCount * TIER_WEIGHTS.user_member;
    totalWeight += legacyCount * TIER_WEIGHTS.user_member;
    ratedCount += legacyCount;
    livedCount += legacyCount;
  }

  let reputationScore = null;
  let alpha = 0;
  let combinedScore = objectiveScore;

  if (totalWeight > 0) {
    reputationScore = round1((weightedScoreSum + BAYESIAN_M * BAYESIAN_PRIOR) / (totalWeight + BAYESIAN_M));
    alpha = round2(Math.min(MAX_REPUTATION_ALPHA, totalWeight / (totalWeight + ALPHA_HALF_WEIGHT)));
    combinedScore = round1((1 - alpha) * objectiveScore + alpha * reputationScore);
  }

  return {
    version: '3.0',
    combined_score: combinedScore,
    objective_score: objectiveScore,
    reputation_score: reputationScore,
    reputation_weight_pct: Math.round(alpha * 100),
    objective_weight_pct: Math.round((1 - alpha) * 100),
    effective_weight: round2(totalWeight),
    rated_count: ratedCount,
    lived_count: livedCount,
    visited_count: visitedCount,
    want_count: wantCount,
    verified_resident_count: verifiedResidentCount,
    local_badge_count: localBadgeCount,
    dimensions: dims,
    ranking_weights: RANKING_WEIGHTS[listType] || RANKING_WEIGHTS.china_general,
    tier_weights: {
      guest_visited: TIER_WEIGHTS.guest_visited,
      user_member: TIER_WEIGHTS.user_member,
      verified_resident: TIER_WEIGHTS.verified_resident
    }
  };
}

function makeGuestHash(ip, userAgent, clientId) {
  return crypto
    .createHash('sha256')
    .update(`${ip || ''}|${userAgent || ''}|${clientId || ''}`)
    .digest('hex')
    .slice(0, 32);
}

async function getCityV3Score(db, city, legacyReviewStats = null) {
  await ensureV3Schema(db);
  const rows = await db.query(
    `SELECT relation, tier, weight_coeff, overall_score, local_badge
     FROM city_v3_ratings
     WHERE city_id = ? AND status = 'approved'`,
    [city.id]
  );
  return computeV3Score(city, rows, legacyReviewStats);
}

async function getCitiesV3ScoresBatch(db, cities) {
  await ensureV3Schema(db);
  if (!Array.isArray(cities) || cities.length === 0) return new Map();
  const ids = [...new Set(cities.map(c => Number(c.id)).filter(Boolean))];
  const placeholders = ids.map(() => '?').join(',');
  const [v3Rows, legacyRows] = await Promise.all([
    db.query(
      `SELECT city_id, relation, tier, weight_coeff, overall_score, local_badge
       FROM city_v3_ratings
       WHERE city_id IN (${placeholders}) AND status = 'approved'`,
      ids
    ),
    db.query(
      `SELECT city_id, COUNT(*) as total_reviews, AVG(rating) as avg_rating
       FROM reviews
       WHERE city_id IN (${placeholders}) AND status = 'approved'
       GROUP BY city_id`,
      ids
    )
  ]);

  const byCity = new Map();
  for (const r of v3Rows) {
    if (!byCity.has(r.city_id)) byCity.set(r.city_id, []);
    byCity.get(r.city_id).push(r);
  }
  const legacyByCity = new Map();
  for (const r of legacyRows) {
    legacyByCity.set(r.city_id, r);
  }

  const out = new Map();
  for (const c of cities) {
    out.set(c.id, computeV3Score(c, byCity.get(c.id) || [], legacyByCity.get(c.id) || null));
  }
  return out;
}

module.exports = {
  TIER_WEIGHTS,
  RANKING_WEIGHTS,
  computeIntrinsicLayflatScore,
  calibrateRawScore,
  ensureV3Schema,
  classifyRatingTier,
  computeV3Score,
  makeGuestHash,
  getCityV3Score,
  getCitiesV3ScoresBatch
};
