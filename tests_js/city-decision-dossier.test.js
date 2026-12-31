const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

test('dossiers-index.json and all 90 per-city dossiers pass strict decision-grade validation', async () => {
  const indexPath = path.join(root, 'public', 'data', 'dossiers-index.json');
  const idx = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  assert.ok(Array.isArray(idx.cities));
  assert.ok(idx.cities.length >= 90, `expected at least 90 dossiers, got ${idx.cities.length}`);
  assert.equal(idx.count, idx.cities.length);

  // Also ensure backward-compatible Top 30 file remains intact for WeChat MP v2.1.0
  const legacyPath = path.join(root, 'public', 'data', 'city-decision-dossiers.json');
  const legacy = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
  assert.equal(legacy.cities.length, 30, 'legacy city-decision-dossiers.json must retain 30 flagship cities for MP v2.1.0');

  const seenIds = new Set();
  for (const summary of idx.cities) {
    assert.ok(Number.isInteger(summary.city_id) && summary.city_id > 0);
    assert.ok(!seenIds.has(summary.city_id), `duplicate city_id ${summary.city_id}`);
    seenIds.add(summary.city_id);

    const filePath = path.join(root, 'public', 'data', 'dossiers', `${summary.city_id}.json`);
    assert.ok(fs.existsSync(filePath), `missing split dossier file ${summary.city_id}.json`);
    const c = JSON.parse(fs.readFileSync(filePath, 'utf8'));

    assert.equal(c.monthly_calendar.length, 12, `city ${c.name} must have 12-month calendar`);
    assert.ok(c.monthly_calendar.every(m => Number.isInteger(m.month) && m.month >= 1 && m.month <= 12), `city ${c.name} invalid calendar months`);
    assert.ok(c.medical && c.medical.tier3_hospitals.length >= 1, `city ${c.name} must list local hospitals`);
    assert.ok(c.cost_simulator.tiers.frugal.rent >= 500, `invalid frugal rent for ${c.name}`);
    assert.ok(c.districts && c.districts.recommended.length >= 2, `city ${c.name} must list >=2 recommended districts`);
    assert.ok(c.districts && c.districts.avoid.length >= 2, `city ${c.name} must list >=2 districts to avoid`);
    assert.ok(c.honest_pros.length >= 3 && c.honest_cons.length >= 3, `city ${c.name} must list 3 pros & 3 cons`);
    assert.ok(c.living_cost && c.living_cost.rent_1br_mature && c.living_cost.monthly_budget_couple, `city ${c.name} missing living_cost`);
    assert.ok(c.climate && c.climate.heating && c.climate.altitude && c.climate.jan_avg && c.climate.jul_avg, `city ${c.name} missing climate`);
    assert.ok(c.rent_seasons && c.rent_seasons.off_season && c.rent_seasons.peak_season, `city ${c.name} missing rent_seasons`);
    assert.ok(Array.isArray(c.recommended_compounds) && c.recommended_compounds.length >= 3, `city ${c.name} needs >=3 compounds`);
    assert.ok(c.wet_markets && c.wet_markets.markets.length >= 2 && c.wet_markets.price_examples.length >= 4, `city ${c.name} missing wet_markets`);
    assert.ok(c.cost_simulator && c.cost_simulator.cost_cuts.length >= 4, `city ${c.name} missing cost_simulator`);
    assert.ok(Array.isArray(c.resident_voices) && c.resident_voices.length >= 3, `city ${c.name} missing resident_voices`);
    assert.ok(
      c.rental_portals &&
      (c.rental_portals.ke_host === '' || /^https:\/\/.+\.zu\.ke\.com$/.test(c.rental_portals.ke_host)) &&
      /^https:\/\/.+\.zu\.anjuke\.com$/.test(c.rental_portals.anjuke_host),
      `city ${c.name} invalid rental_portals`
    );
    assert.ok(c.sea_access && typeof c.sea_access.can_see_sea === 'boolean', `city ${c.name} missing sea_access`);
    assert.ok(c.transport && c.transport.high_speed_rail && c.transport.airport && c.transport.local_transit, `city ${c.name} missing transport`);
  }

  for (const id of [1238, 1502, 1343, 1490, 1418, 1400, 1117, 1025, 1012, 1070]) {
    assert.ok(seenIds.has(id), `missing expected city_id=${id}`);
    const city = JSON.parse(fs.readFileSync(path.join(root, 'public/data/dossiers', id + '.json'), 'utf8'));
    for (const key of ['nearby_market', 'caveat']) {
      const values = city.recommended_compounds.map(c => c[key]?.trim());
      assert.ok(values.every(Boolean) && new Set(values).size === values.length, `${id} needs distinct ${key}`);
    }
    assert.ok(city.wet_markets.price_examples.length >= 5);
    assert.deepEqual(city.monthly_calendar.map(m => m.month), Array.from({ length: 12 }, (_, i) => i + 1));
  }
  assert.equal(idx.alias_map['897'], 1502);
  assert.equal(idx.alias_map['970'], 1343);
  assert.equal(idx.alias_map['951'], 1490);
  assert.equal(idx.alias_map['1111'], 1418);
  assert.equal(idx.alias_map['1003'], 1400);
  assert.equal(idx.cities.find(c => c.city_id === 1025).tier3_count, 0);

  // Runtime render test: execute real renderCityDecisionDossier() for every single one of the 90 cities
  const webJs = fs.readFileSync(path.join(root, 'public', 'js', 'city-detail-dossier.js'), 'utf8');
  const makeEl = () => ({
    style: {},
    innerHTML: '',
    textContent: '',
    className: '',
    children: [],
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute() {},
    getAttribute() { return ''; },
    appendChild(child) { this.children.push(child); return child; },
    insertBefore(child) { this.children.push(child); return child; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    remove() {}
  });
  for (const summary of idx.cities) {
    const doc = JSON.parse(fs.readFileSync(path.join(root, 'public', 'data', 'dossiers', `${summary.city_id}.json`), 'utf8'));
    const host = makeEl();
    const elements = {
      decisionDossierSection: host,
      cityName: makeEl(),
      citySlogan: makeEl(),
      cityMeta: makeEl(),
      reviewsSection: makeEl(),
      dossierStickyNav: makeEl(),
      dossierCalGrid: makeEl(),
      dossierCalDetail: makeEl(),
      simPeopleSeg: makeEl(),
      simTierSeg: makeEl(),
      simCutsGrid: makeEl(),
      simTotalNum: makeEl(),
      simTotalSave: makeEl(),
      simBreakdown: makeEl()
    };
    const sandbox = {
      window: {
        location: { pathname: '/city-detail.html', search: `?id=${summary.city_id}` },
        yijuDossiers: { loadCity: async () => doc }
      },
      document: {
        head: makeEl(),
        getElementById: (id) => elements[id] || null,
        querySelector: () => null,
        createElement: () => makeEl()
      },
      localStorage: { getItem: () => null, setItem() {} },
      console, Date, Math, Number, String, Array, Object, JSON, Promise, encodeURIComponent
    };
    vm.runInNewContext(webJs, sandbox);
    const out = await sandbox.window.renderCityDecisionDossier({ id: summary.city_id, name: doc.name });
    assert.ok(out, `renderCityDecisionDossier returned null for ${doc.name}`);
    assert.equal(host.style.display, 'block', `dossier section stayed hidden for ${doc.name}`);
    assert.ok(host.innerHTML.includes('sec-living') && host.innerHTML.includes('sec-safety'), `incomplete render HTML for ${doc.name}`);
    assert.ok(elements.simTotalNum.textContent.includes('¥'), `cost simulator failed to calculate for ${doc.name}`);
  }

  for (const id of [9, 1243, 1021, 1051, 1106, 980, 1312, 1276, 1229, 2, 10]) {
    assert.ok(seenIds.has(id), `missing expected city_id=${id}`);
  }
  assert.equal(idx.alias_map['1074'], 1276, 'Xiangyang alias 1074 must resolve to 1276');
  assert.equal(idx.alias_map['1105'], 1447, 'Fangchenggang alias 1105 must resolve to 1447');
});

test('web dossier scripts, home showcase, and HTML wiring compile cleanly with clean headings', () => {
  const webJs = fs.readFileSync(path.join(root, 'public', 'js', 'city-detail-dossier.js'), 'utf8');
  assert.doesNotThrow(() => new vm.Script(webJs));
  assert.match(webJs, /renderCityDecisionDossier/);
  assert.doesNotMatch(webJs, /<h2>[^<]*[（(]/, 'city-detail-dossier headings must not contain parentheses');
  assert.doesNotMatch(webJs, /<h2>[^<]*[一二三四五六七八九]、/, 'city-detail-dossier headings must not use Chinese numerals');

  const cmpJs = fs.readFileSync(path.join(root, 'public', 'js', 'city-compare-dossier.js'), 'utf8');
  assert.doesNotThrow(() => new vm.Script(cmpJs));
  assert.match(cmpJs, /renderUltimateCompareMatrix/);
  assert.doesNotMatch(cmpJs, /<h[23][^>]*>[^<]*[（(]/, 'city-compare-dossier headings must not contain parentheses');
  assert.doesNotMatch(cmpJs, /<h[23][^>]*>[^<]*[一二三四五六七八九]、/, 'city-compare-dossier headings must not use Chinese numerals');

  const homeJs = fs.readFileSync(path.join(root, 'public', 'js', 'home-dossier-showcase.js'), 'utf8');
  assert.doesNotThrow(() => new vm.Script(homeJs));

  const cmpHtml = fs.readFileSync(path.join(root, 'public', 'city-compare.html'), 'utf8');
  assert.match(cmpHtml, /id="ultimateCompareMatrix"/);
  assert.match(cmpHtml, /city-compare-dossier\.js/);

  const detailHtml = fs.readFileSync(path.join(root, 'public', 'city-detail.html'), 'utf8');
  assert.match(detailHtml, /id="decisionDossierSection"/);
  assert.match(detailHtml, /city-detail-dossier\.js/);

  const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  assert.match(indexHtml, /id="dossierShowcase"/);
  assert.match(indexHtml, /id="crossSiteLandingBanner"/);
  assert.match(indexHtml, /handleCrossSiteCityParam/);
  assert.match(indexHtml, /cities\/v3\/catalog\?scope=all&search=/);
  assert.match(indexHtml, /home-dossier-showcase\.js/);
  assert.match(indexHtml, /city-detail\.html\?id=9/);
});

test('non-dossier high-visit city renders honest rent-gap fallback and same-province verified alternatives', async () => {
  const idx = JSON.parse(fs.readFileSync(path.join(root, 'public', 'data', 'dossiers-index.json'), 'utf8'));
  const webJs = fs.readFileSync(path.join(root, 'public', 'js', 'city-detail-dossier.js'), 'utf8');
  const makeEl = () => ({
    style: {},
    innerHTML: '',
    textContent: '',
    className: '',
    children: [],
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute() {},
    getAttribute() { return ''; },
    appendChild(child) { this.children.push(child); return child; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {}
  });
  const host = makeEl();
  const sandbox = {
    window: {
      location: { pathname: '/city-detail.html', search: '?id=1449' },
      yijuDossiers: {
        loadCity: async () => null,
        loadIndex: async () => idx
      }
    },
    document: {
      head: makeEl(),
      getElementById: (id) => (id === 'decisionDossierSection' ? host : null),
      querySelector: () => null,
      createElement: () => makeEl()
    },
    localStorage: { getItem: () => null, setItem() {} },
    console, Date, Math, Number, String, Array, Object, JSON, Promise, encodeURIComponent
  };
  vm.runInNewContext(webJs, sandbox);
  await sandbox.window.renderCityDecisionDossier({ id: 1449, name: '安康', province: '陕西省', avg_rent: null });
  assert.equal(host.style.display, 'block');
  assert.match(host.innerHTML, /sec-non-dossier-fallback/);
  assert.match(host.innerHTML, /西安|宝鸡|汉中/);
  assert.match(host.innerHTML, /city-compare\.html\?ids=1449%2C/);
});
