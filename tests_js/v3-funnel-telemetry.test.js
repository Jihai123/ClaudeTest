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
  const statsRes = await fetch(origin + '/api/cities/v3/funnel-stats?days=5');
  assert.equal(statsRes.status, 200);
  const stats = await statsRes.json();
  assert.equal(stats.web_first_complete_day, '2026-12-31');
  assert.equal(stats.mp_telemetry_coverage, 'pending_next_mp_release');

  const todayRow = stats.daily.find(x => x.day === stats.today);
  assert.ok(todayRow);
  assert.equal(todayRow.web_uv, 3);
  assert.equal(todayRow.mp_uv, 1);
  assert.equal(todayRow.is_complete_day, false);
  assert.equal(todayRow.day_status, 'live_incomplete');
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
