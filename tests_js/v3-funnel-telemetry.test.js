const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = 'test-funnel-jwt-secret';
const db = require('../server/models/database');
const v3Cities = require('../server/routes/v3Cities');

let server, origin, adminToken, userToken;
before(async () => {
  await db.init();
  await db.run(
    "INSERT INTO users (id, username, email, password, role) VALUES (1, 'ops_admin', 'admin@test.local', 'x', 'admin'), (2, 'normal_user', 'user@test.local', 'x', 'user')"
  );
  await db.run(
    `INSERT INTO cities (id, name, province, country, list_type, overall_score, layflat_score, status) VALUES
      (1211, '香港', '香港特别行政区', '中国', 'china_general', 9.56, 0, 'approved'),
      (1238, '西安', '陕西省', '中国', 'china_general', 5.25, 0, 'approved'),
      (966,  '咸阳市', '陕西', '中国', 'china_layflat', 8.2, 6.9, 'approved'),
      (5,    '大连', '辽宁省', '中国', 'china_general', 7.55, 0, 'approved'),
      (1021, '大理市', '云南', '中国', 'china_layflat', 8.5, 8.5, 'approved'),
      (1268, '哈尔滨', '黑龙江省', '中国', 'china_general', 4.01, 0, 'approved')`
  );
  adminToken = jwt.sign({ id: 1 }, process.env.JWT_SECRET, { expiresIn: '1h' });
  userToken = jwt.sign({ id: 2 }, process.env.JWT_SECRET, { expiresIn: '1h' });

  const app = express();
  app.use(express.json());
  app.use('/api/cities', v3Cities);
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server) await new Promise(resolve => server.close());
  await db.close();
});

async function postEvent(payload, ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/135.0.0.0 Safari/537.36') {
  const res = await fetch(origin + '/api/cities/v3/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': ua },
    body: JSON.stringify(payload)
  });
  return { status: res.status, json: await res.json() };
}

test('deduplicates same-visitor events, tracks utm_medium & landing_city, filters bots, separates web vs mp', async () => {
  const botRes = await postEvent(
    { client: 'web', event_type: 'detail_view', city_id: 1238, visitor_id: 'bot_visitor_001' },
    'Mozilla/5.0 HeadlessChrome/135.0.0.0'
  );
  assert.equal(botRes.status, 200);
  assert.equal(botRes.json.recorded, false);

  const testFlagRes = await postEvent({
    client: 'web', event_type: 'detail_view', city_id: 1238, visitor_id: 'test_visitor_001', is_test: true
  });
  assert.equal(testFlagRes.json.recorded, false);

  // Visitor A (web): arrives from JobTest city_parity -> landing_city + detail_view (twice) + simulator + compare + favorite
  await postEvent({
    client: 'web', event_type: 'landing_city', city_id: 1238,
    visitor_id: 'web_user_alpha_01', source: 'jobtest', medium: 'city_parity'
  });
  const r1 = await postEvent({
    client: 'web', event_type: 'detail_view', city_id: 1238,
    visitor_id: 'web_user_alpha_01', source: 'jobtest', medium: 'city_parity'
  });
  const r2 = await postEvent({
    client: 'web', event_type: 'detail_view', city_id: 1238,
    visitor_id: 'web_user_alpha_01', source: 'jobtest', medium: 'city_parity'
  });
  assert.equal(r1.json.recorded, true);
  assert.equal(r2.json.recorded, false);
  await postEvent({ client: 'web', event_type: 'simulator_use', city_id: 1238, visitor_id: 'web_user_alpha_01', source: 'jobtest', medium: 'city_parity' });
  await postEvent({ client: 'web', event_type: 'compare_add', city_id: 1238, visitor_id: 'web_user_alpha_01', source: 'jobtest', medium: 'city_parity' });
  await postEvent({ client: 'web', event_type: 'favorite_add', city_id: 1238, visitor_id: 'web_user_alpha_01', source: 'jobtest', medium: 'city_parity' });

  // Visitor B (web): arrives from JobTest home_card (different medium!)
  await postEvent({
    client: 'web', event_type: 'detail_view', city_id: 1502,
    visitor_id: 'web_user_beta_02', source: 'jobtest', medium: 'home_card'
  });

  // Visitor C (web): only opens compare page without detail_view
  await postEvent({ client: 'web', event_type: 'compare_view', city_id: 0, visitor_id: 'web_user_gamma_03' });

  // Visitor M (mp): strictly separated
  await postEvent({ client: 'mp', event_type: 'detail_view', city_id: 1238, visitor_id: 'mp_user_00000001', source: 'miniprogram' });
  await postEvent({ client: 'mp', event_type: 'favorite_add', city_id: 1238, visitor_id: 'mp_user_00000001', source: 'miniprogram' });

  // Insert partial launch day 2026-12-30 row to verify it is NEVER flagged as is_complete_day=true
  await db.run(
    `INSERT OR IGNORE INTO city_funnel_events (day, client, visitor_hash, event_type, city_id, source, medium)
     VALUES ('2026-12-30', 'web', 'partial_launch_hash_01', 'detail_view', 1238, 'direct', '')`
  );

  // Direct loopback query succeeds (no proxy headers)
  const statsRes = await fetch(origin + '/api/cities/v3/funnel-stats?days=10');
  assert.equal(statsRes.status, 200);
  const stats = await statsRes.json();
  assert.equal(stats.web_launch_day, '2026-12-30');
  assert.equal(stats.web_first_complete_day, '2026-12-31');
  assert.equal(stats.mp_telemetry_coverage, 'pending_next_mp_release');

  const todayRow = stats.daily.find(x => x.day === stats.today);
  assert.ok(todayRow);
  assert.equal(todayRow.web_uv, 3);
  assert.equal(todayRow.mp_uv, 1);
  assert.equal(todayRow.is_complete_day, false);
  assert.equal(todayRow.day_status, 'live_incomplete');
  assert.equal(todayRow.has_event_rows, true);
  assert.equal(todayRow.web_funnel.detail_uv, 2);
  assert.equal(todayRow.web_funnel.any_decision_rate_pct, 50);
  assert.equal(todayRow.web_source_mediums['jobtest / city_parity'], 1);
  assert.equal(todayRow.web_source_mediums['jobtest / home_card'], 1);
  assert.equal(todayRow.web_landing_cities.length, 1);
  assert.equal(todayRow.web_landing_cities[0].city_id, 1238);
  assert.equal(todayRow.web_landing_cities[0].source_medium, 'jobtest / city_parity');

  // Verify 2026-12-30 partial launch day is strictly marked partial_launch_day (is_complete_day=false)
  const partialRow = stats.daily.find(x => x.day === '2026-12-30');
  if (partialRow) {
    assert.equal(partialRow.is_complete_day, false);
    assert.equal(partialRow.day_status, 'partial_launch_day');
  }

  // Verify zero-event complete day & detail_uv=0 conversion rates return null (rendered as N/A, never 0.0%)
  const zeroDetailDay = stats.daily.find(x => x.day === '2026-12-31');
  if (zeroDetailDay && zeroDetailDay.day !== stats.today) {
    assert.equal(zeroDetailDay.day_status, 'complete');
    assert.equal(zeroDetailDay.has_event_rows, false);
    assert.equal(zeroDetailDay.web_funnel.detail_uv, 0);
    assert.equal(zeroDetailDay.web_funnel.compare_rate_pct, null);
    assert.equal(zeroDetailDay.web_funnel.favorite_rate_pct, null);
    assert.equal(zeroDetailDay.web_funnel.simulator_rate_pct, null);
    assert.equal(zeroDetailDay.web_funnel.any_decision_rate_pct, null);
  }

  // Verify pre-launch day (< 2026-12-30) is explicitly flagged pre_launch with null UV (never falsely 0)
  const preLaunchRow = stats.daily.find(x => x.day < '2026-12-30');
  if (preLaunchRow) {
    assert.equal(preLaunchRow.day_status, 'pre_launch');
    assert.equal(preLaunchRow.is_complete_day, false);
    assert.equal(preLaunchRow.has_event_rows, false);
    assert.equal(preLaunchRow.web_uv, null);
    assert.equal(preLaunchRow.mp_uv, null);
  }
});

test('v3/catalog ranks exact full-pinyin matches (xian->西安, dali->大理, harbin->哈尔滨) above higher-score prefix cities', async () => {
  const xianRes = await fetch(origin + '/api/cities/v3/catalog?scope=all&search=xian&limit=3');
  assert.equal(xianRes.status, 200);
  const xianJson = await xianRes.json();
  assert.ok(xianJson.cities.length >= 2);
  assert.equal(xianJson.cities[0].id, 1238, 'xian must hit 西安 (1238) first, not 香港 (1211)');
  assert.equal(xianJson.cities[0].name, '西安');

  const qAliasRes = await fetch(origin + '/api/cities/v3/catalog?scope=all&q=xian&limit=1');
  const qAliasJson = await qAliasRes.json();
  assert.equal(qAliasJson.cities[0].id, 1238);

  const daliRes = await fetch(origin + '/api/cities/v3/catalog?scope=all&search=dali&limit=3');
  const daliJson = await daliRes.json();
  assert.equal(daliJson.cities[0].id, 1021, 'dali must hit 大理市 (1021) first, not 大连 (5)');

  const harbinRes = await fetch(origin + '/api/cities/v3/catalog?scope=all&search=harbin&limit=2');
  const harbinJson = await harbinRes.json();
  assert.equal(harbinJson.cities[0].id, 1268, 'harbin alias must hit 哈尔滨 (1268)');
});

test('90-day funnel prune does not advance timestamp when DELETE fails', async () => {
  v3Cities._testFunnelPrune.reset();
  assert.equal(v3Cities._testFunnelPrune.getLastPruneAt(), 0);

  const origRun = db.run.bind(db);
  let injectedFail = false;
  db.run = async (sql, params) => {
    if (!injectedFail && String(sql).includes('DELETE FROM city_funnel_events')) {
      injectedFail = true;
      throw new Error('simulated transient sqlite busy');
    }
    return origRun(sql, params);
  };
  try {
    await v3Cities._testFunnelPrune.ensureFunnelSchema();
    assert.equal(injectedFail, true);
    assert.equal(v3Cities._testFunnelPrune.getLastPruneAt(), 0, 'must not update lastFunnelPruneAt on DELETE error');

    await v3Cities._testFunnelPrune.ensureFunnelSchema();
    assert.ok(v3Cities._testFunnelPrune.getLastPruneAt() > 0, 'should update lastFunnelPruneAt after successful DELETE');
  } finally {
    db.run = origRun;
  }
});

test('funnel-stats blocks unauthenticated external proxy requests and allows admin JWT', async () => {
  // Simulated external Cloudflare/Nginx proxied request without auth -> 401
  const extUnauth = await fetch(origin + '/api/cities/v3/funnel-stats', {
    headers: { 'CF-Connecting-IP': '1.2.3.4', 'X-Forwarded-For': '1.2.3.4' }
  });
  assert.equal(extUnauth.status, 401);

  // External proxied request with non-admin user JWT -> 403
  const extUser = await fetch(origin + '/api/cities/v3/funnel-stats', {
    headers: { 'X-Forwarded-For': '1.2.3.4', 'Authorization': `Bearer ${userToken}` }
  });
  assert.equal(extUser.status, 403);

  // External proxied request with admin JWT -> 200
  const extAdmin = await fetch(origin + '/api/cities/v3/funnel-stats', {
    headers: { 'CF-Connecting-IP': '1.2.3.4', 'Authorization': `Bearer ${adminToken}` }
  });
  assert.equal(extAdmin.status, 200);
});

test('public/index.html cross-site ?city= handoff calls /api/cities/v3/catalog with full /api prefix', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  assert.ok(
    html.includes('${API_BASE}/api/cities/v3/catalog?scope=all&search='),
    'handleCrossSiteCityParam must call ${API_BASE}/api/cities/v3/catalog'
  );
  assert.ok(
    !html.includes('${API_BASE}/cities/v3/catalog'),
    'must not omit /api prefix when fetching /api/cities/v3/catalog'
  );
});

test('ignores Antigravity agent UA and reports standalone_compare_uv & standalone_compare_cities when detail_uv is 0', async () => {
  const agRes = await postEvent(
    { client: 'web', event_type: 'home_view', city_id: 0, visitor_id: 'ag_probe_visitor_01', source: 'jobtest', medium: 'city_parity' },
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.40.0'
  );
  assert.equal(agRes.status, 200);
  assert.equal(agRes.json.recorded, false);
  assert.equal(agRes.json.ignored, 'bot_or_test');

  // Insert standalone compare-only visitors on a past complete day with detail_uv=0
  await db.run(
    `INSERT OR IGNORE INTO city_funnel_events (day, client, visitor_hash, event_type, city_id, source, medium)
     VALUES
       ('2026-12-31', 'web', 'standalone_cmp_hash_01', 'compare_view', 1447, 'guide', 'fangchenggang-vs-beihai'),
       ('2026-12-31', 'web', 'standalone_cmp_hash_02', 'compare_view', 1447, 'direct', ''),
       ('2026-12-31', 'web', 'standalone_cmp_hash_03', 'compare_view', 980, 'guide', 'rushan-vs-weihai')`
  );

  const res = await fetch(origin + '/api/cities/v3/funnel-stats?days=10');
  assert.equal(res.status, 200);
  const stats = await res.json();
  const dec31 = stats.daily.find(d => d.day === '2026-12-31');
  assert.ok(dec31, '2026-12-31 row must exist');
  assert.equal(dec31.web_uv, 3);
  assert.equal(dec31.web_funnel.detail_uv, 0);
  assert.equal(dec31.web_funnel.compare_uv, 0);
  assert.equal(dec31.web_funnel.compare_rate_pct, null);
  assert.equal(dec31.web_funnel.standalone_compare_uv, 3);
  assert.equal(dec31.web_funnel.standalone_any_decision_uv, 3);
  assert.deepEqual(dec31.web_standalone_compare_cities, [
    { city_id: 1447, compare_uv: 2, detail_uv: 0 },
    { city_id: 980, compare_uv: 1, detail_uv: 0 }
  ]);
  assert.equal(dec31.web_source_mediums['guide / fangchenggang-vs-beihai'], 1);
  assert.equal(dec31.web_source_mediums['guide / rushan-vs-weihai'], 1);
});

test('public/js/yiju-funnel.js attributes internal /guides/<slug>.html referrer as guide/<slug> and respects ?yiju_notrack=1', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const code = fs.readFileSync(path.join(__dirname, '../public/js/yiju-funnel.js'), 'utf8');

  function runFunnel({ pathname, search, referrer }) {
    const sent = [];
    const store = new Map();
    const sandbox = {
      window: {},
      location: { pathname, search },
      document: { referrer },
      navigator: {
        webdriver: false,
        sendBeacon(url, blob) {
          sent.push({ url, payload: JSON.parse(blob.parts.join('')) });
          return true;
        }
      },
      Blob: function Blob(parts) { this.parts = parts; },
      localStorage: {
        getItem: (k) => store.get(k) || null,
        setItem: (k, v) => store.set(k, String(v))
      },
      URLSearchParams,
      Set,
      Number,
      String,
      Date,
      Math
    };
    sandbox.window = sandbox;
    vm.runInNewContext(code, sandbox);
    return sent;
  }

  const fromGuide = runFunnel({
    pathname: '/city-compare.html',
    search: '?ids=1447,1106,1280',
    referrer: 'https://yiju.zhibeimao.com/guides/fangchenggang-vs-beihai.html'
  });
  assert.equal(fromGuide.length, 1);
  assert.equal(fromGuide[0].payload.event_type, 'compare_view');
  assert.equal(fromGuide[0].payload.city_id, 1447);
  assert.equal(fromGuide[0].payload.source, 'guide');
  assert.equal(fromGuide[0].payload.medium, 'fangchenggang-vs-beihai');

  const noTrack = runFunnel({
    pathname: '/city-compare.html',
    search: '?ids=1447,1106,1280&yiju_notrack=1',
    referrer: 'https://yiju.zhibeimao.com/guides/fangchenggang-vs-beihai.html'
  });
  assert.equal(noTrack.length, 0, '?yiju_notrack=1 must suppress all funnel beacons');
});
