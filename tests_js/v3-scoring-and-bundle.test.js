const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  calibrateRawScore,
  classifyRatingTier,
  computeV3Score
} = require('../server/utils/v3Scoring');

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
  assert.equal(onlyWants.want_count, 2);
  assert.equal(onlyWants.rated_count, 0);
  assert.equal(onlyWants.reputation_score, null);
  assert.equal(onlyWants.combined_score, 8.4);

  // A single 10-point guest vote should not spike the score wildly (Bayesian damping)
  const oneGuest = computeV3Score(city, [
    { relation: 'visited', tier: 'guest_visited', weight_coeff: 0.35, overall_score: 10 }
  ]);
  assert.equal(oneGuest.rated_count, 1);
  assert.ok(oneGuest.reputation_score < 7.5, `expected damped reputation < 7.5, got ${oneGuest.reputation_score}`);
  assert.ok(Math.abs(oneGuest.combined_score - 8.4) <= 0.2);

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
  assert.ok(manyDeep.combined_score > 8.5, `expected combined > 8.5, got ${manyDeep.combined_score}`);
  assert.ok(manyDeep.reputation_weight_pct <= 45, 'reputation alpha capped at 45%');
});
