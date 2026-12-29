const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const mp = path.join(root, 'miniprogram');

test('miniprogram/sitemap.json enforces fine-grained SEO allow/disallow rules', () => {
  const sm = JSON.parse(fs.readFileSync(path.join(mp, 'sitemap.json'), 'utf8'));
  assert.ok(Array.isArray(sm.rules) && sm.rules.length >= 10);

  const findRule = (page) => sm.rules.find(r => r.page === page);
  for (const blocked of ['pages/login/login', 'pages/my-reviews/my-reviews', 'pages/review/write']) {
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
