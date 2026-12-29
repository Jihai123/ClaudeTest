const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const db = require('../models/database');
const { verifyToken, optionalAuth } = require('../middleware/auth');
const { validateCity, validateDimensions, validateId } = require('../middleware/validator');
const { sanitizeObject } = require('../utils/sanitize');
const { getOfficialFacts, getSummary, getLicensedPhoto } = require('../utils/officialCityFacts');
const { isEditoriallyHeld, UNVERIFIED_COASTAL_CITY_IDS, sanitizePublicTags, sanitizePublicCityClaims } = require('../utils/publicCityTrust');
const {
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
     LIMIT 1`, [city.id]
  );
  city.cover_image = photo || null;
  city.official_facts_summary = getSummary(city.id);
  city.licensed_photo = photo ? null : getLicensedPhoto(city.id);
}

// 【新增】获取热门城市
router.get('/hot', async (req, res) => {
  try {
    const { type = 'weekly', limit = 6 } = req.query;
    const safeLimit = Math.max(1, Math.min(30, parseInt(limit, 10) || 6));
    let query, params;

    switch (type) {
      case 'weekly':
        // 本周热门 - 按浏览量排序（最近7天）
        query = `
          SELECT
            c.id, c.name, c.province, c.avg_rent,
            c.layflat_score, c.overall_score, c.world_score,
            c.views_count, c.created_at
          FROM cities c
          WHERE c.status = 'approved'
          ORDER BY c.views_count DESC, c.layflat_score DESC
          LIMIT ?
        `;
        params = [safeLimit];
        break;

      case 'featured':
        // 编辑推荐 - 高评分 + 低房租的优质城市
        query = `
          SELECT
            c.id, c.name, c.province, c.avg_rent,
            c.layflat_score, c.overall_score, c.world_score,
            c.views_count, c.created_at
          FROM cities c
          WHERE c.status = 'approved'
            AND c.avg_rent IS NOT NULL
            AND c.avg_rent < 2000
            AND (c.layflat_score >= 7.5 OR c.overall_score >= 7.5)
          ORDER BY c.layflat_score DESC, c.avg_rent ASC
          LIMIT ?
        `;
        // Fetch a broad candidate pool first: the previous top nine were
        // concentrated in one province, a poor first-visit discovery experience.
        params = [300];
        break;

      case 'new':
        // 最新上榜 - 最近添加的城市
        query = `
          SELECT
            c.id, c.name, c.province, c.avg_rent,
            c.layflat_score, c.overall_score, c.world_score,
            c.views_count, c.created_at
          FROM cities c
          WHERE c.status = 'approved'
          ORDER BY c.created_at DESC
          LIMIT ?
        `;
        params = [safeLimit];
        break;

      default:
        return res.status(400).json({ error: '无效的类型参数' });
    }

    const candidates = await db.query(query, params);
    let cities = candidates;
    if (type === 'featured') {
      // Editorial diversity is not a ranked score. Prefer at most two per
      // province, then fill remaining slots when insufficient regions qualify.
      const regionCounts = new Map();
      const selected = [];
      // Issue #147 editorial quarantine. The trust gate lives in publicCityTrust;
      // raw records and scores remain intact pending verified source correction.
      for (const city of candidates) {
        if (isEditoriallyHeld(city)) continue;
        const key = city.province || city.country || '未知';
        const used = regionCounts.get(key) || 0;
        if (used < 2 && selected.length < safeLimit) {
          selected.push(city);
          regionCounts.set(key, used + 1);
        }
      }
      if (selected.length < safeLimit) {
        const seen = new Set(selected.map(c => c.id));
        for (const city of candidates) {
          if (selected.length >= safeLimit) break;
          if (!seen.has(city.id) && !isEditoriallyHeld(city)) {
            selected.push(city); seen.add(city.id);
          }
        }
      }
      cities = selected;
    }

    for (const city of cities) await attachCityCardData(city);

    res.json({ cities: cities.map(sanitizePublicCityClaims) });

  } catch (error) {
    console.error('获取热门城市失败:', error);
    res.status(500).json({ error: '获取热门城市失败' });
  }
});

// 获取城市列表（支持搜索、排序、分页、榜单筛选、高级筛选）
router.get('/', optionalAuth, async (req, res) => {
  try {
    const {
      search,
      keywords, // 逗号分隔的关键词列表
      sort = 'overall_score',
      order = 'DESC',
      page = 1,
      limit = 20,
      status = 'approved',
      list_type, // 榜单类型: world, china_general, china_layflat
      filters // JSON字符串的筛选条件
    } = req.query;

    const offset = (page - 1) * limit;

    let whereClause = 'WHERE c.status = ?';
    let params = [status];

    // 榜单类型筛选
    if (list_type) {
      whereClause += ' AND c.list_type = ?';
      params.push(list_type);
    }

    // 搜索
    if (search) {
      whereClause += ' AND (c.name LIKE ? OR c.province LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    // 关键词匹配（用于智能搜索）
    if (keywords) {
      const keywordList = keywords.split(',').map(k => k.trim()).filter(k => k);
      if (keywordList.length > 0) {
        const keywordConditions = keywordList.map(() => 'c.name LIKE ?').join(' OR ');
        whereClause += ` AND (${keywordConditions})`;
        keywordList.forEach(keyword => {
          params.push(`%${keyword}%`);
        });
      }
    }

    // 高级筛选
    if (filters) {
      try {
        const filterObj = JSON.parse(filters);

        // 省份筛选
        if (filterObj.province) {
          whereClause += ' AND c.province = ?';
          params.push(filterObj.province);
        }

        // 国家筛选（用于世界榜单）
        if (filterObj.country) {
          whereClause += ' AND c.country = ?';
          params.push(filterObj.country);
        }

        // 【重构】沿海城市筛选 - 使用标签
        if (filterObj.coastal || filterObj.seaside) {
          whereClause += ` AND c.id IN (
            SELECT DISTINCT city_id FROM city_tags
            WHERE tag_key = 'coastal'
          )`;
          // #147: disputed coastal flags for inland cities must not satisfy coastal filters.
          whereClause += ` AND c.id NOT IN (${UNVERIFIED_COASTAL_CITY_IDS.join(',')})`;
        }

        // Rent filter: allow only known ranges; never interpolate client values into SQL.
        // NULL/0 means unverified and does not belong to any price bucket.
        if (filterObj.rent) {
          const rentRanges = {
            '0-500': [0, 500], '500-800': [500, 800], '800-1200': [800, 1200],
            '1200-9999': [1200, 999999], '0-1500': [0, 1500],
            '0-1000': [0, 1000], '500-1000': [500, 1000],
            '1000-2000': [1000, 2000], '2000-5000': [2000, 5000]
          };
          if (filterObj.rent === '5000+') {
            whereClause += ' AND c.avg_rent >= ?';
            params.push(5000);
          } else if (Object.prototype.hasOwnProperty.call(rentRanges, filterObj.rent)) {
            const [minimum, maximum] = rentRanges[filterObj.rent];
            whereClause += ' AND c.avg_rent > 0 AND c.avg_rent >= ? AND c.avg_rent <= ?';
            params.push(minimum, maximum);
          }
        }

        // 【新增】地区筛选
        if (filterObj.region) {
          const regionMapping = {
            '华东': ['上海', '江苏', '浙江', '安徽', '福建', '江西', '山东'],
            '华南': ['广东', '广西', '海南'],
            '华北': ['北京', '天津', '河北', '山西', '内蒙古'],
            '西南': ['重庆', '四川', '贵州', '云南', '西藏'],
            '西北': ['陕西', '甘肃', '青海', '宁夏', '新疆'],
            '东北': ['辽宁', '吉林', '黑龙江'],
            '华中': ['河南', '湖北', '湖南']
          };

          const provinces = regionMapping[filterObj.region];
          if (provinces) {
            const placeholders = provinces.map(() => '?').join(',');
            whereClause += ` AND c.province IN (${placeholders})`;
            params.push(...provinces);
          }
        }

        // 【新增】城市等级筛选
        if (filterObj.tier) {
          const tierMapping = {
            '一线': '一线',
            '新一线': '新一线',
            '二线': '二线',
            '三线': '三线'
          };

          const tierValue = tierMapping[filterObj.tier];
          if (tierValue) {
            if (tierValue === '三线') {
              whereClause += ` AND (c.city_tier = ? OR c.city_tier IS NULL OR c.city_tier NOT IN ('一线', '新一线', '二线'))`;
              params.push(tierValue);
            } else {
              whereClause += ' AND c.city_tier = ?';
              params.push(tierValue);
            }
          }
        }

        // 【重构】特色标签筛选 - 使用city_tags表进行筛选
        const features = filterObj.features || [];

        if (features.length > 0) {
          // 使用子查询检查城市是否有对应的标签
          const tagPlaceholders = features.map(() => '?').join(',');
          whereClause += ` AND c.id IN (
            SELECT DISTINCT city_id FROM city_tags
            WHERE tag_key IN (${tagPlaceholders})
              AND NOT (tag_key = 'coastal' AND city_id IN (${UNVERIFIED_COASTAL_CITY_IDS.join(',')}))
          )`;
          params.push(...features);
        }

        // 【兼容旧版】保留旧的 boolean 筛选方式支持（同样使用city_tags）
        const legacyFeatures = [];
        if (filterObj.seaside) legacyFeatures.push('seaside');
        if (filterObj.low_rent) legacyFeatures.push('low_rent');
        if (filterObj.spring_climate) legacyFeatures.push('spring_climate');
        if (filterObj.quiet) legacyFeatures.push('quiet');
        if (filterObj.medical) legacyFeatures.push('medical');
        if (filterObj.digital_nomad) legacyFeatures.push('digital_nomad');
        if (filterObj.elderly) legacyFeatures.push('elderly_friendly');
        if (filterObj.lake) legacyFeatures.push('lake');
        if (filterObj.mountain) legacyFeatures.push('mountain');

        if (legacyFeatures.length > 0) {
          const legacyPlaceholders = legacyFeatures.map(() => '?').join(',');
          whereClause += ` AND c.id IN (
            SELECT DISTINCT city_id FROM city_tags
            WHERE tag_key IN (${legacyPlaceholders})
          )`;
          params.push(...legacyFeatures);
        }

        // 【新增】维度范围筛选支持
        // 支持格式: field_min, field_max, field (精确匹配)
        const dimensionFields = [
          'living_cost', 'air_quality', 'medical_facilities', 'employment',
          'safety', 'elderly_care', 'rent_cost', 'climate',
          'slow_pace', 'medical_access', 'nature', 'population_density',
          'price_index', 'digital_facilities', 'medical', 'transportation',
          'internet', 'education', 'actual_level', 'overall_score'
        ];

        for (const field of dimensionFields) {
          // 最小值筛选
          if (filterObj[`${field}_min`] !== undefined) {
            const minValue = parseFloat(filterObj[`${field}_min`]);
            if (!isNaN(minValue)) {
              // overall_score在主表，其他在维度表
              const tablePrefix = field === 'overall_score' ? 'c' : 'cd';
              whereClause += ` AND ${tablePrefix}.${field} >= ?`;
              params.push(minValue);
            }
          }

          // 最大值筛选
          if (filterObj[`${field}_max`] !== undefined) {
            const maxValue = parseFloat(filterObj[`${field}_max`]);
            if (!isNaN(maxValue)) {
              const tablePrefix = field === 'overall_score' ? 'c' : 'cd';
              whereClause += ` AND ${tablePrefix}.${field} <= ?`;
              params.push(maxValue);
            }
          }

          // 精确匹配（如果没有_min/_max后缀）
          if (filterObj[field] !== undefined &&
              filterObj[`${field}_min`] === undefined &&
              filterObj[`${field}_max`] === undefined) {
            const exactValue = parseFloat(filterObj[field]);
            if (!isNaN(exactValue)) {
              const tablePrefix = field === 'overall_score' ? 'c' : 'cd';
              whereClause += ` AND ${tablePrefix}.${field} = ?`;
              params.push(exactValue);
            }
          }
        }

        // 人口范围筛选
        if (filterObj.population_min !== undefined) {
          const minPop = parseInt(filterObj.population_min);
          if (!isNaN(minPop)) {
            whereClause += ' AND c.population >= ?';
            params.push(minPop);
          }
        }

        if (filterObj.population_max !== undefined) {
          const maxPop = parseInt(filterObj.population_max);
          if (!isNaN(maxPop)) {
            whereClause += ' AND c.population <= ?';
            params.push(maxPop);
          }
        }

      } catch (e) {
        console.warn('筛选条件解析失败:', e);
      }
    }

    // 根据榜单类型决定排序字段
    const validSortFields = [
      'name', 'overall_score', 'layflat_score', 'world_score', 'population', 'created_at',
      'avg_rent', 'house_price',  // 主表字段
      // 维度字段排序支持
      'living_cost', 'air_quality', 'medical_facilities', 'employment',
      'safety', 'elderly_care', 'rent_cost', 'climate'
    ];
    let sortField = validSortFields.includes(sort) ? sort : 'overall_score';

    // 判断排序字段是在主表还是维度表
    const dimensionSortFields = [
      'living_cost', 'air_quality', 'medical_facilities', 'employment',
      'safety', 'elderly_care', 'rent_cost', 'climate'
    ];
    const sortTablePrefix = dimensionSortFields.includes(sortField) ? 'cd' : 'c';

    let orderByClause = '';

    // 躺平榜首页保留多样化展示，但每次请求的 RANDOM() 会令不同分页
    // 重排，产生跨页重复与遗漏。改为以 UTC 日期为种子的稳定伪随机顺序。
    // 同一天的所有页保持一致；显式传 sort（含 overall_score）则尊重排序。
    // c.id 是唯一的，必须作为稳定的最后 tie-breaker。
    const userSpecifiedSort = req.query.sort !== undefined && req.query.sort !== '';
    if (list_type === 'china_layflat' && !userSpecifiedSort) {
      const utcDay = Math.floor(Date.now() / 86400000);
      const multiplier = (1103515245 ^ utcDay) >>> 0;
      const offsetSeed = (utcDay * 12345) % 2147483647;
      orderByClause =
        `ORDER BY ((c.id * ${multiplier} + ${offsetSeed}) % 2147483647) ASC, c.id ASC`;
    } else {
      if (list_type === 'world' && sort === 'overall_score') {
        sortField = 'world_score';
      }
      const sortOrder = String(order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
      orderByClause = `ORDER BY ${sortTablePrefix}.${sortField} ${sortOrder}, c.id ASC`;
    }

    const query = `
      SELECT
        c.id, c.name, c.name_en, c.province, c.country, c.city_name, c.district,
        c.standard_location, c.city_level, c.grade_level, c.location_intro,
        c.population, c.gdp, c.area, c.link, c.key_points, c.climate, c.climate_desc,
        c.evaluation, c.notes, c.latitude, c.longitude, c.altitude,
        c.distance_to_sea, c.has_lake, c.overall_score, c.world_score, c.layflat_score,
        c.list_type, c.city_tier, c.avg_rent, c.house_price, c.avg_temp,
        c.slow_pace_score, c.digital_nomad_score, c.slogan, c.status,
        c.user_id, c.views_count, c.favorites_count, c.created_at, c.updated_at,
        cd.living_cost, cd.air_quality, cd.medical_facilities, cd.employment,
        cd.safety, cd.elderly_care, cd.rent_cost, cd.climate as climate_score,
        cd.slow_pace, cd.medical_access, cd.nature, cd.population_density,
        cd.price_index, cd.digital_facilities, cd.medical, cd.transportation,
        cd.internet, cd.education, cd.actual_level,
        COUNT(DISTINCT r.id) as review_count,
        AVG(r.rating) as avg_rating
      FROM cities c
      LEFT JOIN city_dimensions cd ON c.id = cd.city_id
      LEFT JOIN reviews r ON c.id = r.city_id AND r.status = 'approved'
      ${whereClause}
      GROUP BY c.id
      ${orderByClause}
      LIMIT ? OFFSET ?
    `;

    const cities = await db.query(query, [...params, parseInt(limit), parseInt(offset)]);

    // 获取城市标签和封面图片
    for (let city of cities) {
      const tags = await db.query(
        'SELECT * FROM city_tags WHERE city_id = ? AND is_primary = 1',
        [city.id]
      );
      city.tags = sanitizePublicTags(tags, city.id);

      // 获取城市封面图片
      const coverImage = await db.get(
        `SELECT id, image_url, thumbnail_url, alt_text, is_cover FROM city_images
         WHERE city_id = ? AND status = 'approved'
         ORDER BY is_cover DESC, weight DESC, likes_count DESC, created_at DESC
         LIMIT 1`,
        [city.id]
      );
      city.cover_image = coverImage || null;
      // Supplementary sourced facts remain separate from scored/legacy city columns.
      city.official_facts_summary = getSummary(city.id);
      city.licensed_photo = coverImage ? null : getLicensedPhoto(city.id);
    }

    const countQuery = `SELECT COUNT(*) as total FROM cities c LEFT JOIN city_dimensions cd ON c.id = cd.city_id ${whereClause}`;
    const { total } = await db.get(countQuery, params);

    res.json({
      cities: cities.map(sanitizePublicCityClaims),
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('获取城市列表失败:', error);
    console.error('请求参数:', req.query);
    console.error('错误详情:', error.message);
    res.status(500).json({
      error: '获取城市列表失败',
      message: error.message,
      detail: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// 获取省份/国家列表（必须在/:id路由之前）
// 根据榜单类型返回不同的地理筛选选项
router.get('/provinces', async (req, res) => {
  try {
    const { list_type } = req.query;

    if (list_type === 'world') {
      // 世界榜单：返回国家列表
      const countries = await db.query(
        `SELECT DISTINCT country
         FROM cities
         WHERE country IS NOT NULL AND country != '' AND list_type = 'world'
         ORDER BY country`
      );

      // 如果没有world类型的城市，返回所有非中国的国家
      if (countries.length === 0) {
        const allCountries = await db.query(
          `SELECT DISTINCT country
           FROM cities
           WHERE country IS NOT NULL AND country != '' AND country != '中国'
           ORDER BY country`
        );
        res.json({
          type: 'country',
          label: '选择国家',
          items: allCountries.map(c => c.country)
        });
      } else {
        res.json({
          type: 'country',
          label: '选择国家',
          items: countries.map(c => c.country)
        });
      }
    } else {
      // 中国榜单：返回省份列表
      const provinces = await db.query(
        `SELECT DISTINCT province
         FROM cities
         WHERE province IS NOT NULL AND province != '' AND country = '中国'
         ORDER BY province`
      );

      res.json({
        type: 'province',
        label: '选择省份',
        items: provinces.map(p => p.province)
      });
    }
  } catch (error) {
    console.error('获取省份/国家列表失败:', error);
    res.status(500).json({ error: '获取省份/国家列表失败' });
  }
});

function matchCriteria(query) {
  const choice = (value, options) => options.includes(value) ? value : 'any';
  const limit = Number(query.limit);
  return {
    budget: choice(query.budget, ['low', 'mid', 'high']),
    climate: choice(query.climate, ['warm', 'mild', 'cool']),
    preference: choice(query.preference, ['layflat', 'balanced', 'coastal', 'medical']),
    limit: Number.isInteger(limit) && limit > 0 ? Math.min(limit, 12) : 6
  };
}

function climateMatches({ climate, avg_temp: temp }, requested) {
  switch (requested) {
    case 'warm': return /warm|热带|暖冬/i.test(climate) || temp >= 16;
    case 'mild': return /四季如春|温和/.test(climate) || (temp >= 12 && temp <= 20);
    case 'cool': return /凉爽|避暑/.test(climate) || (temp != null && temp <= 15);
    default: return true;
  }
}

function rankCity(city, criteria) {
  const reasons = [];
  if (city.avg_rent > 0) {
    const note = { low: '，符合低预算', mid: '，符合中等预算' }[criteria.budget] || '';
    reasons.push(`参考月租 ¥${city.avg_rent}/月${note}`);
  }
  if (criteria.climate !== 'any') {
    const label = { warm: '温暖', mild: '温和', cool: '凉爽' }[criteria.climate];
    reasons.push(`符合${label}气候偏好` + (city.avg_temp == null ? '' : `，年均温 ${city.avg_temp}℃`));
  }
  switch (criteria.preference) {
    case 'layflat': reasons.push('入选躺平榜'); break;
    case 'balanced': reasons.push('入选综合榜'); break;
    case 'coastal':
      reasons.push(city.distance_to_sea != null && city.distance_to_sea <= 50
        ? `距海 ${city.distance_to_sea} 公里` : '有海滨标签');
      break;
    case 'medical':
      if (city.medical_facilities >= 6) reasons.push(`医疗设施评分 ${city.medical_facilities}`);
      if (city.elderly_care >= 5.5) reasons.push(`养老服务评分 ${city.elderly_care}`);
      break;
  }

  // Rank by the city's own list score, falling back to another published score.
  const scores = { china_layflat: ['躺平', city.layflat_score], china_general: ['综合', city.overall_score],
    world: ['世界', city.world_score] };
  const rating = [scores[city.list_type], ...Object.values(scores)].find(item => item?.[1] > 0);
  if (rating) reasons.push(`${rating[0]}评分 ${rating[1]}`);
  if (!reasons.length) reasons.push('已审核城市，暂无评分');
  return { ...city, match_score: rating?.[1] ?? null, match_reasons: reasons };
}

router.get('/match', async (req, res, next) => {
  try {
    const criteria = matchCriteria(req.query);
    const filters = ["c.status = 'approved'"];
    const params = [];
    if (criteria.budget === 'low' || criteria.budget === 'mid') {
      filters.push('c.avg_rent > 0 AND c.avg_rent <= ?');
      params.push(criteria.budget === 'low' ? 800 : 2000);
    }
    switch (criteria.preference) {
      case 'layflat':
      case 'balanced':
        filters.push('c.list_type = ?');
        params.push(criteria.preference === 'layflat' ? 'china_layflat' : 'china_general');
        break;
      case 'medical':
        filters.push('(cd.medical_facilities >= 6 OR cd.elderly_care >= 5.5)');
        break;
      case 'coastal':
        filters.push(`c.id NOT IN (${UNVERIFIED_COASTAL_CITY_IDS.join(',')})
          AND (c.distance_to_sea BETWEEN 0 AND 50 OR EXISTS (
            SELECT 1 FROM city_tags t WHERE t.city_id = c.id
              AND (t.tag_key IN ('coastal', '海滨') OR t.tag_name LIKE '%海滨%')
          ))`);
        break;
    }
    const rows = await db.query(`
      SELECT c.id, c.name, c.province, c.list_type, c.slogan, c.avg_rent, c.climate,
             c.avg_temp, c.distance_to_sea, c.overall_score, c.layflat_score, c.world_score,
             cd.medical_facilities, cd.elderly_care
      FROM cities c LEFT JOIN city_dimensions cd ON cd.city_id = c.id
      WHERE ${filters.join(' AND ')}`, params);
    const candidates = rows
      .filter(city => !isEditoriallyHeld(city) && climateMatches(city, criteria.climate))
      .map(city => rankCity(city, criteria))
      .sort((a, b) => b.match_score - a.match_score || a.id - b.id);
    const cities = candidates.slice(0, criteria.limit);
    await Promise.all(cities.map(attachCityCardData));
    res.json({ total_candidates: candidates.length, criteria, cities: cities.map(sanitizePublicCityClaims) });
  } catch (error) {
    next(error);
  }
});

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
      totalRow,
      budgetRow,
      topChinaRows,
      generalRows,
      layflatRows,
      worldRows
    ] = await Promise.all([
      db.get(`SELECT COUNT(*) as total FROM cities WHERE status = 'approved'`),
      db.get(`
        SELECT
          SUM(CASE WHEN avg_rent > 0 AND avg_rent <= 500 THEN 1 ELSE 0 END) as b_0_500,
          SUM(CASE WHEN avg_rent > 0 AND avg_rent >= 500 AND avg_rent <= 1000 THEN 1 ELSE 0 END) as b_500_1000,
          SUM(CASE WHEN avg_rent > 0 AND avg_rent >= 1000 AND avg_rent <= 2000 THEN 1 ELSE 0 END) as b_1000_2000,
          SUM(CASE WHEN avg_rent > 0 AND avg_rent >= 2000 AND avg_rent <= 5000 THEN 1 ELSE 0 END) as b_2000_5000
        FROM cities
        WHERE status = 'approved'
      `),
      db.query(`${baseSelect} AND c.country = '中国' ORDER BY c.overall_score DESC, c.id ASC LIMIT 12`),
      db.query(`${baseSelect} AND c.list_type = 'china_general' ORDER BY c.overall_score DESC, c.id ASC LIMIT 8`),
      db.query(`${baseSelect} AND c.list_type = 'china_layflat' ORDER BY c.layflat_score DESC, c.id ASC LIMIT 8`),
      db.query(`${baseSelect} AND c.list_type = 'world' ORDER BY c.world_score DESC, c.id ASC LIMIT 8`)
    ]);

    const featuredRaw = topChinaRows.slice(0, 6);
    const hotRaw = topChinaRows.length > 6 ? topChinaRows.slice(6, 12) : topChinaRows.slice(0, 6);

    // Deduplicate all cities so tags/images/v3_score are fetched in one clean pass
    const uniqueById = new Map();
    for (const c of [...featuredRaw, ...hotRaw, ...generalRows, ...layflatRows, ...worldRows]) {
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
      enrichedById.set(c.id, clean);
    }
    const pick = (list) => list.map(c => enrichedById.get(c.id)).filter(Boolean);

    const dossierIdx = loadDossierIndexSafe();
    const payload = {
      generated_at: new Date().toISOString(),
      totalCities: (totalRow && totalRow.total) || 0,
      budgetCounts: {
        '0-500': Number((budgetRow && budgetRow.b_0_500) || 0),
        '500-1000': Number((budgetRow && budgetRow.b_500_1000) || 0),
        '1000-2000': Number((budgetRow && budgetRow.b_1000_2000) || 0),
        '2000-5000': Number((budgetRow && budgetRow.b_2000_5000) || 0)
      },
      featured: pick(featuredRaw),
      hot: pick(hotRaw),
      rankings: {
        china_general: pick(generalRows),
        china_layflat: pick(layflatRows),
        world: pick(worldRows)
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
      ? body.photo_urls.map(u => String(u).trim()).filter(u => /^https?:\/\//i.test(u)).slice(0, 6)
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

    // Deduplicate per user/guest per city + relation bucket (want vs lived/visited)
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

// 获取城市详情
router.get('/:id', validateId, async (req, res) => {
  try {
    const city = await db.get(
      `SELECT
        c.*,
        cd.*
      FROM cities c
      LEFT JOIN city_dimensions cd ON c.id = cd.city_id
      WHERE c.id = ?`,
      [req.params.id]
    );

    if (!city) {
      return res.status(404).json({ error: '城市不存在' });
    }

    // 获取评价统计
    const reviewStats = await db.get(
      `SELECT
        COUNT(*) as total_reviews,
        AVG(rating) as avg_rating
      FROM reviews
      WHERE city_id = ? AND status = 'approved'`,
      [req.params.id]
    );

    // 计算综合评分（结合系统评分和用户评分）
    const reviewCount = reviewStats.total_reviews || 0;
    const avgRating = reviewStats.avg_rating || 0;
    const userScoreMapped = avgRating * 2; // 用户评分映射到10分制

    // 根据评价数量确定权重
    let userWeight = 0;
    if (reviewCount < 5) userWeight = 0.1;
    else if (reviewCount < 20) userWeight = 0.2;
    else if (reviewCount < 50) userWeight = 0.3;
    else userWeight = 0.4;
    const systemWeight = 1 - userWeight;

    // 根据榜单类型选择系统评分
    let systemScore;
    if (city.list_type === 'world') {
      systemScore = city.world_score || 0;
    } else if (city.list_type === 'china_layflat') {
      systemScore = city.layflat_score || 0;
    } else {
      systemScore = city.overall_score || 0;
    }

    // 计算综合评分
    let combinedScore = reviewCount === 0
      ? systemScore
      : systemScore * systemWeight + userScoreMapped * userWeight;
    combinedScore = Math.round(combinedScore * 100) / 100;

    // 评分详情
    const scoreBreakdown = {
      system_score: systemScore,
      user_score: reviewCount > 0 ? userScoreMapped : null,
      user_rating_original: reviewCount > 0 ? avgRating : null,
      review_count: reviewCount,
      user_weight: userWeight,
      system_weight: systemWeight,
      combined_score: combinedScore
    };

    // 获取城市标签
    const tags = await db.query(
      'SELECT * FROM city_tags WHERE city_id = ? ORDER BY is_primary DESC',
      [req.params.id]
    );

    // 获取城市图片
    const images = await db.query(
      `SELECT * FROM city_images
       WHERE city_id = ? AND status = 'approved'
       ORDER BY weight DESC, likes_count DESC
       LIMIT 10`,
      [req.params.id]
    );

    // 获取封面图
    const coverImage = await db.get(
      `SELECT * FROM city_images
       WHERE city_id = ? AND is_cover = 1 AND status = 'approved'
       LIMIT 1`,
      [req.params.id]
    );

    // 增加浏览次数
    await db.run(
      'UPDATE cities SET views_count = views_count + 1 WHERE id = ?',
      [req.params.id]
    );

    const v3Score = await getCityV3Score(db, city, reviewStats);

    res.json({
      ...sanitizePublicCityClaims(city),
      review_stats: reviewStats,
      score_breakdown: scoreBreakdown,
      v3_score: v3Score,
      tags: sanitizePublicTags(tags, city.id),
      images,
      cover_image: coverImage,
      official_facts: getOfficialFacts(city.id),
      licensed_photo: images.length ? null : getLicensedPhoto(city.id)
    });
  } catch (error) {
    console.error('获取城市详情失败:', error);
    res.status(500).json({ error: '获取城市详情失败' });
  }
});

// 创建城市（需要登录）
router.post('/', verifyToken, validateCity, async (req, res) => {
  try {
    const cityData = sanitizeObject(req.body);
    const {
      name, province, city_name, district, standard_location,
      city_level, grade_level, location_intro, population, gdp, area,
      link, key_points, climate, evaluation, notes, dimensions
    } = cityData;

    // 检查城市是否已存在
    const existingCity = await db.get('SELECT * FROM cities WHERE name = ?', [name]);
    if (existingCity) {
      return res.status(400).json({ error: '该城市已存在' });
    }

    // 计算综合评分
    let overallScore = 0;
    if (dimensions) {
      overallScore = (
        parseFloat(dimensions.living_cost || 0) +
        parseFloat(dimensions.air_quality || 0) +
        parseFloat(dimensions.medical_facilities || 0) +
        parseFloat(dimensions.employment || 0) +
        parseFloat(dimensions.safety || 0) +
        parseFloat(dimensions.elderly_care || 0)
      ) / 6;
    }

    // 创建城市
    const result = await db.run(
      `INSERT INTO cities (name, province, city_name, district, standard_location,
       city_level, grade_level, location_intro, population, gdp, area, link,
       key_points, climate, evaluation, notes, overall_score, user_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, province || null, city_name || null, district || null, standard_location || null,
       city_level || null, grade_level || null, location_intro || null,
       population || null, gdp || null, area || null, link || null,
       key_points || null, climate || null, evaluation || null, notes || null,
       overallScore.toFixed(2), req.user.id, 'pending']
    );

    // 插入维度数据
    if (dimensions) {
      await db.run(
        `INSERT INTO city_dimensions (city_id, living_cost, air_quality, medical_facilities,
         employment, safety, elderly_care, medical, transportation, internet, education, actual_level)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [result.id, dimensions.living_cost || 0, dimensions.air_quality || 0,
         dimensions.medical_facilities || 0, dimensions.employment || 0,
         dimensions.safety || 0, dimensions.elderly_care || 0,
         dimensions.medical || null, dimensions.transportation || null,
         dimensions.internet || null, dimensions.education || null, dimensions.actual_level || null]
      );
    }

    res.status(201).json({
      message: '城市提交成功，等待管理员审核',
      city_id: result.id
    });
  } catch (error) {
    console.error('创建城市失败:', error);
    res.status(500).json({ error: '创建城市失败' });
  }
});

// 更新城市维度数据（需要登录）
router.put('/:id/dimensions', verifyToken, validateId, validateDimensions, async (req, res) => {
  try {
    const city = await db.get('SELECT * FROM cities WHERE id = ?', [req.params.id]);

    if (!city) {
      return res.status(404).json({ error: '城市不存在' });
    }

    // 只有管理员或城市创建者可以更新
    if (req.user.role !== 'admin' && city.user_id !== req.user.id) {
      return res.status(403).json({ error: '无权限更新此城市' });
    }

    const dimensions = sanitizeObject(req.body);

    // 更新维度数据
    await db.run(
      `UPDATE city_dimensions
       SET living_cost = ?, air_quality = ?, medical_facilities = ?,
           employment = ?, safety = ?, elderly_care = ?, medical = ?,
           transportation = ?, internet = ?, education = ?, actual_level = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE city_id = ?`,
      [dimensions.living_cost, dimensions.air_quality, dimensions.medical_facilities,
       dimensions.employment, dimensions.safety, dimensions.elderly_care,
       dimensions.medical || null, dimensions.transportation || null,
       dimensions.internet || null, dimensions.education || null,
       dimensions.actual_level || null, req.params.id]
    );

    // 更新综合评分
    const overallScore = (
      parseFloat(dimensions.living_cost) +
      parseFloat(dimensions.air_quality) +
      parseFloat(dimensions.medical_facilities) +
      parseFloat(dimensions.employment) +
      parseFloat(dimensions.safety) +
      parseFloat(dimensions.elderly_care)
    ) / 6;

    await db.run(
      'UPDATE cities SET overall_score = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [overallScore.toFixed(2), req.params.id]
    );

    res.json({ message: '城市数据更新成功' });
  } catch (error) {
    console.error('更新城市数据失败:', error);
    res.status(500).json({ error: '更新城市数据失败' });
  }
});

// 城市对比
router.post('/compare', async (req, res) => {
  try {
    const { city_ids } = req.body;

    if (!Array.isArray(city_ids) || city_ids.length < 2 || city_ids.length > 5) {
      return res.status(400).json({ error: '请选择2-5个城市进行对比' });
    }

    const placeholders = city_ids.map(() => '?').join(',');
    const cities = await db.query(
      `SELECT
        c.*,
        cd.living_cost,
        cd.air_quality,
        cd.medical_facilities,
        cd.employment,
        cd.safety,
        cd.elderly_care,
        cd.medical,
        cd.transportation,
        cd.internet,
        cd.education,
        cd.actual_level
      FROM cities c
      LEFT JOIN city_dimensions cd ON c.id = cd.city_id
      WHERE c.id IN (${placeholders}) AND c.status = 'approved'`,
      city_ids
    );

    if (cities.length !== city_ids.length) {
      return res.status(404).json({ error: '部分城市不存在' });
    }

    // 记录对比历史（如果用户已登录）
    if (req.user) {
      await db.run(
        'INSERT INTO comparison_history (user_id, city_ids) VALUES (?, ?)',
        [req.user.id, JSON.stringify(city_ids)]
      );
    }

    res.json({ cities });
  } catch (error) {
    console.error('城市对比失败:', error);
    res.status(500).json({ error: '城市对比失败' });
  }
});

module.exports = router;
