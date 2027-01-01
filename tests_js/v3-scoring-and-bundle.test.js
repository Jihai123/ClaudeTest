const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  calibrateRawScore,
  computeIntrinsicLayflatScore,
  classifyRatingTier,
  computeV3Score
} = require('../server/utils/v3Scoring');
const {
  formatCityDisplayName,
  cleanOcrText,
  sanitizePublicCityClaims
} = require('../server/utils/publicCityTrust');
const {
  toPinyinTokens,
  buildCitySearchIndex,
  scoreSearchMatch,
  matchesSearchQuery
} = require('../server/utils/pinyinSearch');

test('calibrateRawScore eliminates 0-score rounding, normalizes 100-scale world scores, and prevents layflat inflation', () => {
  // Legacy compressed china_general city (e.g. Liupanshui 0.49) never rounds to 0
  const lowGeneral = calibrateRawScore({ list_type: 'china_general', overall_score: 0.49 });
  assert.ok(lowGeneral >= 5.2 && lowGeneral <= 5.6, `expected 5.2-5.6, got ${lowGeneral}`);
  // Top china_general preserved
  assert.equal(calibrateRawScore({ list_type: 'china_general', overall_score: 8.05 }), 8.1);
  // World 100-point scale normalized to 10-point scale
  assert.equal(calibrateRawScore({ list_type: 'world', world_score: 97.4, overall_score: 98 }), 9.7);
  // Layflat uses layflat_score, ignoring bogus overall_score=9.0
  assert.equal(calibrateRawScore({ list_type: 'china_layflat', overall_score: 9.0, layflat_score: 6.5 }), 6.5);
});

test('classifyRatingTier assigns exact weights for want, guest, member, and verified resident', () => {
  assert.equal(
    classifyRatingTier({ isLoggedIn: false, relation: 'want' }).weight,
    0
  );
  assert.equal(
    classifyRatingTier({ isLoggedIn: false, relation: 'visited' }).weight,
    0.35
  );
  assert.equal(
    classifyRatingTier({ isLoggedIn: false, relation: 'lived' }).weight,
    0.35
  );
  assert.equal(
    classifyRatingTier({ isLoggedIn: true, relation: 'visited' }).weight,
    1.0
  );
  // Logged-in lived user missing structured proof stays 1.0
  assert.equal(
    classifyRatingTier({
      isLoggedIn: true,
      relation: 'lived',
      stayDuration: '1-3个月',
      comment: '太短了'
    }).weight,
    1.0
  );
  // Full low-friction structured proof upgrades to 1.80
  const deep = classifyRatingTier({
    isLoggedIn: true,
    relation: 'lived',
    stayDuration: '3-6个月',
    staySeasons: ['夏', '秋'],
    districtName: '环翠区海水浴场',
    actualRent: 1600,
    comment: '七八月非常凉快，晚上完全不用开空调，菜市场海鲜便宜新鲜，唯一缺点是十一月之后风大转冷建议早点走。'
  });
  assert.equal(deep.tier, 'verified_resident');
  assert.equal(deep.weight, 1.8);

  // Photo proof also satisfies the 40-char OR photo requirement
  const deepPhoto = classifyRatingTier({
    isLoggedIn: true,
    relation: 'lived',
    stayDuration: '1-3个月',
    staySeasons: ['冬'],
    districtName: '银滩西区',
    actualRent: 1200,
    comment: '冬天很暖和',
    photoUrls: ['https://yiju.zhibeimao.com/uploads/sample.jpg']
  });
  assert.equal(deepPhoto.tier, 'verified_resident');
  assert.equal(deepPhoto.weight, 1.8);
});

test('computeV3Score uses Bayesian smoothing and ignores want-only votes in score calculation', () => {
  const city = {
    id: 1,
    list_type: 'china_layflat',
    layflat_score: 8.4,
    overall_score: 8.2,
    climate_score: 9.0,
    medical_facilities: 7.8,
    living_cost: 8.5,
    air_quality: 9.2,
    safety: 8.6
  };

  // Want-only votes never pollute the score
  const onlyWants = computeV3Score(city, [
    { relation: 'want', tier: 'want_only', weight_coeff: 0, overall_score: 10 },
    { relation: 'want', tier: 'want_only', weight_coeff: 0, overall_score: 1 }
  ]);
  const expectedBase = calibrateRawScore(city);
  assert.equal(onlyWants.want_count, 2);
  assert.equal(onlyWants.rated_count, 0);
  assert.equal(onlyWants.reputation_score, null);
  assert.equal(onlyWants.combined_score, expectedBase);

  // A single 10-point guest vote should not spike the score wildly (Bayesian damping)
  const oneGuest = computeV3Score(city, [
    { relation: 'visited', tier: 'guest_visited', weight_coeff: 0.35, overall_score: 10 }
  ]);
  assert.equal(oneGuest.rated_count, 1);
  assert.ok(oneGuest.reputation_score < 7.5, `expected damped reputation < 7.5, got ${oneGuest.reputation_score}`);
  assert.ok(Math.abs(oneGuest.combined_score - expectedBase) <= 0.2);

  // 20 verified deep residents rating 9.4 should lift reputation and combined score significantly
  const deepRows = Array.from({ length: 20 }, () => ({
    relation: 'lived',
    tier: 'verified_resident',
    weight_coeff: 1.8,
    overall_score: 9.4,
    local_badge: 1
  }));
  const manyDeep = computeV3Score(city, deepRows);
  assert.equal(manyDeep.verified_resident_count, 20);
  assert.equal(manyDeep.local_badge_count, 20);
  assert.ok(manyDeep.reputation_score >= 8.8, `expected >= 8.8, got ${manyDeep.reputation_score}`);
  assert.ok(manyDeep.combined_score >= expectedBase, `expected combined >= ${expectedBase}, got ${manyDeep.combined_score}`);
  assert.ok(manyDeep.reputation_weight_pct <= 45, 'reputation alpha capped at 45%');
});

test('intrinsic layflat score prioritizes balanced resort cities over fake-cheap low-medical towns without dossier bias', () => {
  const guilin = computeIntrinsicLayflatScore({
    climate: 8.8, air_quality: 8.5, nature: 9.0, living_cost: 8.5,
    medical_facilities: 5.61, elderly_care: 7.3, employment: 6, slow_pace: 7.5
  });
  const obscureDistrict = computeIntrinsicLayflatScore({
    climate: 8.8, air_quality: 8.0, nature: 7.0, living_cost: 10.0,
    medical_facilities: 3.4, elderly_care: 4.36, employment: 4, slow_pace: 7.5
  });
  assert.ok(guilin > obscureDistrict, `expected balanced Guilin (${guilin}) > low-medical district (${obscureDistrict})`);
});

test('display prefix, OCR cleanup, and transport-in-medical sanitization work cleanly', () => {
  assert.equal(formatCityDisplayName({ name: '红塔区' }), '玉溪·红塔区');
  assert.equal(formatCityDisplayName({ name: '麒麟区' }), '曲靖·麒麟区');
  assert.equal(formatCityDisplayName({ name: '威海' }), '威海');
  assert.equal(cleanOcrText('通往俄罗斯的交通框纽之一'), '通往俄罗斯的交通枢纽之一');
  assert.equal(cleanOcrText('把的票土地，不管什么时候喝不用愁'), null);
  const cleaned = sanitizePublicCityClaims({ id: 905, name: '绥化市', medical: '高铁/动车', evaluation: '把的票土地，不管什么时候喝不用愁' });
  assert.equal(cleaned.medical, null);
  assert.equal(cleaned.evaluation, null);
});

test('pinyinSearch matches Chinese, province, full pinyin, and initials including polyphone cities', () => {
  const weihai = buildCitySearchIndex({ name: '威海', display_name: '威海', province: '山东省', country: '中国' });
  const chongqing = buildCitySearchIndex({ name: '重庆', display_name: '重庆', province: '重庆市', country: '中国' });
  const hongta = buildCitySearchIndex({ name: '红塔区', display_name: '玉溪·红塔区', province: '云南', country: '中国' });
  assert.equal(matchesSearchQuery(weihai, 'weihai'), true);
  assert.equal(matchesSearchQuery(weihai, 'wh'), true);
  assert.equal(matchesSearchQuery(weihai, 'shandong'), true);
  assert.equal(matchesSearchQuery(weihai, '山东'), true);
  assert.equal(matchesSearchQuery(chongqing, 'cq'), true);
  assert.equal(matchesSearchQuery(chongqing, 'chongqing'), true);
  assert.equal(matchesSearchQuery(hongta, '玉溪'), true);
  assert.equal(matchesSearchQuery(hongta, 'yn'), true);
  assert.equal(toPinyinTokens('攀枝花').initials, 'pzh');

  // Exact full-pinyin / alias match must strictly outrank prefix-contains cities (COO-20261230-04)
  const xian = buildCitySearchIndex({ name: '西安', display_name: '西安', province: '陕西省', country: '中国' });
  const hongkong = buildCitySearchIndex({ name: '香港', display_name: '香港', province: '香港特别行政区', country: '中国' });
  const xianyang = buildCitySearchIndex({ name: '咸阳市', display_name: '咸阳市', province: '陕西', country: '中国' });
  assert.equal(scoreSearchMatch(xian, 'xian'), 100);
  assert.ok(scoreSearchMatch(xian, 'xian') > scoreSearchMatch(hongkong, 'xian'));
  assert.ok(scoreSearchMatch(xian, 'xian') > scoreSearchMatch(xianyang, 'xian'));
  assert.equal(scoreSearchMatch(hongkong, 'hongkong'), 100);

  const dali = buildCitySearchIndex({ name: '大理市', display_name: '大理市', province: '云南', country: '中国' });
  const dalian = buildCitySearchIndex({ name: '大连', display_name: '大连', province: '辽宁省', country: '中国' });
  assert.equal(scoreSearchMatch(dali, 'dali'), 100);
  assert.ok(scoreSearchMatch(dali, 'dali') > scoreSearchMatch(dalian, 'dali'));

  const harbin = buildCitySearchIndex({ name: '哈尔滨', display_name: '哈尔滨', province: '黑龙江省', country: '中国' });
  assert.equal(scoreSearchMatch(harbin, 'harbin'), 100);
  assert.equal(scoreSearchMatch(harbin, 'haerbin'), 100);
});
