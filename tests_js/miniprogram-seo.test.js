const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const mp = path.join(root, 'miniprogram');

test('miniprogram/sitemap.json enforces fine-grained SEO allow/disallow rules', () => {
  const sm = JSON.parse(fs.readFileSync(path.join(mp, 'sitemap.json'), 'utf8'));
  assert.ok(Array.isArray(sm.rules) && sm.rules.length >= 9);

  const findRule = (page) => sm.rules.find(r => r.page === page);
  for (const blocked of ['pages/login/login', 'pages/mine/mine', 'pages/legal/legal']) {
    const r = findRule(blocked);
    assert.ok(r && r.action === 'disallow', `${blocked} must be disallowed in sitemap.json`);
  }
  const detail = findRule('pages/city-detail/city-detail');
  assert.ok(detail && detail.action === 'allow' && detail.params.includes('id'), 'city-detail must allow ?id=');
  const ranking = findRule('pages/ranking/ranking');
  assert.ok(ranking && ranking.action === 'allow' && ranking.params.includes('tab'), 'ranking must allow ?tab=');
  const last = sm.rules[sm.rules.length - 1];
  assert.equal(last.page, '*');
  assert.equal(last.action, 'disallow', 'catch-all rule must be disallow');
});

test('all 6 public miniprogram pages define share hooks, clean copy, and dynamic titles', () => {
  const pages = [
    'pages/index/index.js',
    'pages/city-detail/city-detail.js',
    'pages/ranking/ranking.js',
    'pages/city-list/city-list.js',
    'pages/recommend/recommend.js',
    'pages/city-compare/city-compare.js'
  ];
  for (const rel of pages) {
    const src = fs.readFileSync(path.join(mp, rel), 'utf8');
    assert.doesNotThrow(() => new vm.Script(src), `syntax error in ${rel}`);
    assert.match(src, /onShareAppMessage\s*\(/, `${rel} missing onShareAppMessage`);
    assert.match(src, /onShareTimeline\s*\(/, `${rel} missing onShareTimeline`);
  }

  for (const rel of ['pages/city-detail/city-detail.js', 'pages/ranking/ranking.js', 'pages/city-list/city-list.js']) {
    const src = fs.readFileSync(path.join(mp, rel), 'utf8');
    assert.match(src, /wx\.setNavigationBarTitle/, `${rel} must set dynamic navigation bar title`);
  }
});

test('miniprogram personal-entity compliance: explicit login consent, working legal pages, zero UGC', () => {
  const appJson = JSON.parse(fs.readFileSync(path.join(mp, 'app.json'), 'utf8'));
  assert.ok(appJson.pages.includes('pages/legal/legal'), 'legal page must be registered in app.json');
  assert.ok(appJson.pages.includes('pages/mine/mine'), 'mine page must be registered in app.json');
  for (const forbidden of ['pages/review/write', 'pages/review/list', 'pages/review/detail', 'pages/my-reviews/my-reviews']) {
    assert.ok(!appJson.pages.includes(forbidden), `${forbidden} must not be registered in personal-entity app.json`);
  }
  assert.ok(!appJson.permission || !appJson.permission['scope.camera'], 'scope.camera permission must be removed');

  // Verify all registered page JS files parse cleanly
  for (const p of appJson.pages) {
    const jsPath = path.join(mp, `${p}.js`);
    assert.ok(fs.existsSync(jsPath), `missing ${jsPath}`);
    const src = fs.readFileSync(jsPath, 'utf8');
    assert.doesNotThrow(() => new vm.Script(src), `syntax error in ${p}.js`);
    assert.doesNotMatch(src, /wx\.chooseImage|wx\.chooseMedia|onWriteReview|onUploadCityImage/, `${p}.js must not contain UGC upload/review APIs`);
  }

  // Verify login consent is unchecked by default and legal links have active tap handlers
  const loginJs = fs.readFileSync(path.join(mp, 'pages/login/login.js'), 'utf8');
  const loginWxml = fs.readFileSync(path.join(mp, 'pages/login/login.wxml'), 'utf8');
  assert.match(loginJs, /agreedToTerms:\s*false/, 'login must default agreedToTerms to false');
  assert.match(loginJs, /ensureAgreedToTerms\s*\(/, 'login must gate login on explicit user consent');
  assert.match(loginWxml, /onOpenUserAgreement/, 'User Agreement must have a tap handler');
  assert.match(loginWxml, /onOpenPrivacyPolicy/, 'Privacy Policy must have a tap handler');
  assert.doesNotMatch(loginWxml, /登录即表示同意/, 'login must not imply auto-consent on login');
});
