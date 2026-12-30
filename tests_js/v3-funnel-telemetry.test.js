const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
process.env.DB_PATH = ':memory:';
const db = require('../server/models/database');
const v3Cities = require('../server/routes/v3Cities');

let server, origin;
before(async () => {
  await db.init();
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

test('deduplicates same-visitor events, filters bots/self-tests, separates web vs mp, and computes intersection rates', async () => {
  // Bot and self-test requests must be ignored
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

  // Visitor A (web): views Xi'an twice (dedup to 1), uses simulator, adds compare, favorites
  const r1 = await postEvent({ client: 'web', event_type: 'detail_view', city_id: 1238, visitor_id: 'web_user_alpha_01', source: 'yanglao.zhibeimao.com' });
  const r2 = await postEvent({ client: 'web', event_type: 'detail_view', city_id: 1238, visitor_id: 'web_user_alpha_01', source: 'yanglao.zhibeimao.com' });
  assert.equal(r1.json.recorded, true);
  assert.equal(r2.json.recorded, false);
  await postEvent({ client: 'web', event_type: 'simulator_use', city_id: 1238, visitor_id: 'web_user_alpha_01' });
  await postEvent({ client: 'web', event_type: 'compare_add', city_id: 1238, visitor_id: 'web_user_alpha_01' });
  await postEvent({ client: 'web', event_type: 'favorite_add', city_id: 1238, visitor_id: 'web_user_alpha_01' });

  // Visitor B (web): views Hegang only (no decision conversion)
  await postEvent({ client: 'web', event_type: 'detail_view', city_id: 1502, visitor_id: 'web_user_beta_02', source: 'baidu' });

  // Visitor C (web): only opens compare page without detail_view (must NOT inflate detail->compare numerator)
  await postEvent({ client: 'web', event_type: 'compare_view', city_id: 0, visitor_id: 'web_user_gamma_03' });

  // Visitor M (mp): views Xi'an and favorites (strictly separated from web_uv)
  await postEvent({ client: 'mp', event_type: 'detail_view', city_id: 1238, visitor_id: 'mp_user_00000001', source: 'miniprogram' });
  await postEvent({ client: 'mp', event_type: 'favorite_add', city_id: 1238, visitor_id: 'mp_user_00000001', source: 'miniprogram' });

  const statsRes = await fetch(origin + '/api/cities/v3/funnel-stats?days=3');
  assert.equal(statsRes.status, 200);
  const stats = await statsRes.json();
  assert.equal(stats.daily.length, 1);
  const d = stats.daily[0];

  // Strict web vs mp separation
  assert.equal(d.web_uv, 3);
  assert.equal(d.mp_uv, 1);
  assert.equal(d.is_complete_day, false);

  // Same-visitor intersection funnel: 2 web detail visitors (A & B); only A converted (50%)
  assert.equal(d.web_funnel.detail_uv, 2);
  assert.equal(d.web_funnel.compare_uv, 1);
  assert.equal(d.web_funnel.favorite_uv, 1);
  assert.equal(d.web_funnel.simulator_uv, 1);
  assert.equal(d.web_funnel.any_decision_uv, 1);
  assert.equal(d.web_funnel.compare_rate_pct, 50);
  assert.equal(d.web_funnel.any_decision_rate_pct, 50);

  // Mini program funnel: 1 detail visitor, 1 favorite (100%)
  assert.equal(d.mp_funnel.detail_uv, 1);
  assert.equal(d.mp_funnel.favorite_uv, 1);
  assert.equal(d.mp_funnel.favorite_rate_pct, 100);

  // Source attribution preserved
  assert.equal(d.web_sources['yanglao.zhibeimao.com'], 1);
  assert.equal(d.web_sources['baidu'], 1);
});
