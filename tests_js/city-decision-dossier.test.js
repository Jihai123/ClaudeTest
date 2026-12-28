const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

test('city-decision-dossiers.json contains 5 complete verified benchmark dossiers', () => {
  const filePath = path.join(root, 'public', 'data', 'city-decision-dossiers.json');
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  assert.ok(Array.isArray(raw.cities));
  assert.ok(raw.cities.length >= 5, 'expected at least 5 flagship cities');

  const requiredIds = [9, 1243, 1021, 1051, 1106];
  for (const id of requiredIds) {
    const c = raw.cities.find(item => item.city_id === id);
    assert.ok(c, `missing flagship dossier for city_id=${id}`);
    assert.equal(c.monthly_calendar.length, 12, `city ${c.name} must have 12-month calendar`);
    assert.ok(c.medical.tier3_hospitals.length >= 1, `city ${c.name} must list named tier-3 hospitals`);
    assert.ok(c.districts.recommended.length >= 2, `city ${c.name} must list recommended districts`);
    assert.ok(c.districts.avoid.length >= 2, `city ${c.name} must list districts to avoid`);
    assert.ok(c.honest_pros.length >= 3 && c.honest_cons.length >= 3, `city ${c.name} must list 3 pros & 3 cons`);
    assert.ok(c.living_cost.rent_1br_mature && c.living_cost.monthly_budget_couple);
    assert.ok(c.climate.heating && c.climate.altitude && c.climate.jan_avg && c.climate.jul_avg);
    assert.ok(c.rent_seasons && c.rent_seasons.off_season && c.rent_seasons.peak_season, `city ${c.name} missing rent_seasons`);
    assert.ok(Array.isArray(c.recommended_compounds) && c.recommended_compounds.length >= 3, `city ${c.name} needs >=3 compounds`);
    assert.ok(c.wet_markets && c.wet_markets.markets.length >= 2 && c.wet_markets.price_examples.length >= 4, `city ${c.name} missing wet_markets`);
    assert.ok(c.cost_simulator && c.cost_simulator.cost_cuts.length >= 4, `city ${c.name} missing cost_simulator`);
    assert.ok(Array.isArray(c.resident_voices) && c.resident_voices.length >= 3, `city ${c.name} missing resident_voices`);
    assert.ok(c.rental_portals && /^https:\/\/.+\.zu\.ke\.com$/.test(c.rental_portals.ke_host), `city ${c.name} invalid ke_host`);
    assert.ok(c.sea_access && typeof c.sea_access.can_see_sea === 'boolean', `city ${c.name} missing sea_access`);
  }
});

test('public/js/city-detail-dossier.js, city-compare-dossier.js and miniprogram detail JS compile cleanly', () => {
  const webJs = fs.readFileSync(path.join(root, 'public', 'js', 'city-detail-dossier.js'), 'utf8');
  assert.doesNotThrow(() => new vm.Script(webJs));
  assert.match(webJs, /renderCityDecisionDossier/);

  const cmpJs = fs.readFileSync(path.join(root, 'public', 'js', 'city-compare-dossier.js'), 'utf8');
  assert.doesNotThrow(() => new vm.Script(cmpJs));
  assert.match(cmpJs, /renderUltimateCompareMatrix/);

  const cmpHtml = fs.readFileSync(path.join(root, 'public', 'city-compare.html'), 'utf8');
  assert.match(cmpHtml, /id="ultimateCompareMatrix"/);
  assert.match(cmpHtml, /city-compare-dossier\.js/);

  const detailHtml = fs.readFileSync(path.join(root, 'public', 'city-detail.html'), 'utf8');
  assert.match(detailHtml, /id="decisionDossierSection"/);
  assert.match(detailHtml, /city-detail-dossier\.js/);

  const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  assert.match(indexHtml, /id="dossierShowcase"/);
  assert.match(indexHtml, /city-detail\.html\?id=9/);
  assert.match(indexHtml, /city-detail\.html\?id=1243/);
  assert.match(indexHtml, /city-detail\.html\?id=1021/);
  assert.match(indexHtml, /city-detail\.html\?id=1051/);
  assert.match(indexHtml, /city-detail\.html\?id=1106/);
});
