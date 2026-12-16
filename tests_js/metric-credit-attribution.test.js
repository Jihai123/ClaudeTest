'use strict';
// V2.1 regression: CC BY / CC BY-SA attribution must be visible in page text,
// and the metric dictionary must be a complete static page.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const detail = fs.readFileSync(path.join(root, 'public', 'city-detail.html'), 'utf8');
const dictionary = fs.readFileSync(path.join(root, 'public', 'metric-dictionary.html'), 'utf8');
const dictionaryDoc = fs.readFileSync(path.join(root, 'docs', 'metrics-dictionary.md'), 'utf8');

function sliceFunction(name, endMarker) {
  const start = detail.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' helper must exist in city-detail.html');
  const end = detail.indexOf(endMarker, start);
  assert.ok(end > start, name + ' helper must be followed by ' + endMarker);
  return detail.slice(start, end);
}

const source = sliceFunction('escapeHtml', 'function licensedCredit') +
  '\n' + sliceFunction('licensedCredit', '// 渲染图片墙');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(source + '\n;this.escapeHtml = escapeHtml; this.safeImageUrl = safeImageUrl; this.licensedCredit = licensedCredit;', ctx);

const reviewedWikimedia = {
  image_url: 'https://upload.wikimedia.org/wikipedia/commons/9/96/20240607_Quzhou_Zhonglou.jpg',
  alt_text: '衢州钟楼城市实景（2024年）；摄影：Yumeto，CC BY-SA 4.0，来源 Wikimedia Commons',
  tags: '["wikimedia-commons","cc-by-sa-4.0","2026-12-06-self-audited"]'
};

test('CC BY-SA image produces visible author, license name and official license URL', () => {
  const out = ctx.licensedCredit(reviewedWikimedia);
  assert.match(out, /Yumeto/);
  assert.match(out, /CC BY-SA 4\.0 授权条款/);
  assert.match(out, /https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\//);
  assert.match(out, /来源 Wikimedia Commons/);
  assert.ok(!out.includes('<script'), 'credit must not contain executable markup');
});

test('CC BY 3.0 tag maps to the correct license URL', () => {
  const out = ctx.licensedCredit({
    alt_text: '铜川印台区耀州窑陈炉窑场实景（2013年）；摄影：薄兰安，CC BY 3.0，来源 Wikimedia Commons',
    tags: '["wikimedia-commons","cc-by-3.0","2026-12-06-self-audited"]'
  });
  assert.match(out, /薄兰安/);
  assert.match(out, /CC BY 3\.0 授权条款/);
  assert.match(out, /https:\/\/creativecommons\.org\/licenses\/by\/3\.0\//);
});

test('crawled images without attribution produce no credit block', () => {
  assert.equal(ctx.licensedCredit({ alt_text: '衢州市风景图', tags: '[]' }), '');
  assert.equal(ctx.licensedCredit({ alt_text: '', tags: 'not-json' }), '');
});

test('credit text is HTML-escaped, so DB content cannot inject markup', () => {
  const out = ctx.licensedCredit({
    alt_text: '衢州实景；摄影：<img src=x onerror=alert(1)>，CC BY 3.0',
    tags: '["cc-by-3.0"]'
  });
  assert.ok(!out.includes('<img'), 'raw img tag must be escaped');
  assert.match(out, /&lt;img/);
  assert.equal(ctx.escapeHtml('a&b"c\'<script>'), 'a&amp;b&quot;c&#39;&lt;script&gt;');
});

test('license helpers degrade safely on missing or inconsistent metadata', () => {
  assert.match(ctx.licensedCredit({ alt_text: '某城；摄影：作者甲，CC BY 4.0', tags: 'not-an-array' }), /协议信息待核实/);
  assert.match(ctx.licensedCredit({ alt_text: '某城；摄影：作者乙，CC BY-SA 4.0', tags: '["cc-by-3.0"]' }), /协议标注不一致，待人工复核/);
  assert.equal(ctx.safeImageUrl('javascript:alert(1)'), '');
  assert.equal(ctx.safeImageUrl('data:text/html,x'), '');
  assert.equal(ctx.safeImageUrl('https://example.com/a.jpg'), 'https://example.com/a.jpg');
});

test('CC0 image renders the official public-domain dedication instead of an unknown-license notice', () => {
  const out = ctx.licensedCredit({
    alt_text: '德阳城市天际线实景；摄影：Brian Dell(Bdell555)，CC0 1.0，来源 Wikimedia Commons',
    tags: '["wikimedia-commons","cc0-1.0","2026-12-16-commons-verified"]'
  });
  assert.match(out, /Brian Dell/);
  assert.match(out, /CC0 1\.0 公有领域贡献/);
  assert.match(out, /https:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\//);
  assert.ok(!out.includes('协议信息待核实'), 'verified CC0 must not be labelled as unverified');
  assert.ok(!out.includes('<script'), 'credit must not contain executable markup');
});

test('CC0 credit text is still HTML-escaped', () => {
  const out = ctx.licensedCredit({
    alt_text: '某城；摄影：<b>作者</b>，CC0 1.0 公有领域贡献',
    tags: '["cc0-1.0"]'
  });
  assert.ok(!out.includes('<b>'), 'raw markup in alt must be escaped');
  assert.match(out, /&lt;b&gt;/);
});

test('conflicting or missing CC0 metadata degrades to the honest unknown-license notice', () => {
  assert.match(ctx.licensedCredit({ alt_text: '某城；摄影：作者甲，CC BY 3.0', tags: '["cc0-1.0"]' }), /协议信息待核实/);
  assert.match(ctx.licensedCredit({ alt_text: '某城；摄影：作者乙，CC0 1.0', tags: '["cc-by-3.0"]' }), /协议信息待核实/);
  assert.match(ctx.licensedCredit({ alt_text: '某城；摄影：作者丙，CC0 1.0', tags: '[]' }), /协议信息待核实/);
  assert.match(ctx.licensedCredit({ alt_text: '某城；摄影：作者丁，CC0 1.0', tags: '["cc0-1.0","cc-by-3.0"]' }), /协议信息待核实/);
});

test('gallery renders credits into page text instead of alt-only', () => {
  assert.match(detail, /\.gallery-credits/);
  assert.match(detail, /gallery\.insertAdjacentElement\('afterend', note\)/);
  assert.match(detail, /\.map\(licensedCredit\)\.filter\(Boolean\)/);
  assert.ok(!detail.includes('onclick="openLightbox'), 'inline onclick must be replaced by data-full delegation');
  assert.match(detail, /item\.dataset\.full/);
  assert.match(detail, /safeImageUrl\(image\.image_url/);
});

test('city detail links to the metric dictionary with a comparison warning', () => {
  assert.match(detail, /href="\/metric-dictionary\.html"/);
  assert.match(detail, /不同统计口径的数据不直接横向比较/);
});

test('metric dictionary is a self-contained static page with one H1 and SEO basics', () => {
  assert.equal((dictionary.match(/<h1[\s>]/g) || []).length, 1);
  assert.match(dictionary, /<title>核心指标口径字典 - 易居城市<\/title>/);
  assert.match(dictionary, /name="description"/);
  assert.match(dictionary, /rel="canonical" href="https:\/\/yiju\.zhibeimao\.com\/metric-dictionary\.html"/);
  assert.match(dictionary, /name="viewport"/);
  assert.ok(!dictionary.includes('<script'), 'dictionary must not depend on JS to be crawlable');
  assert.match(dictionary, /不同统计口径不直接横向比较/);
});

test('authoritative dictionary document declares known gaps honestly', () => {
  assert.match(dictionaryDoc, /口径未逐城统一/);
  assert.match(dictionaryDoc, /不覆盖 B 类的评分/);
  assert.match(dictionaryDoc, /本字典不定义、不修改评分规则/);
  assert.match(dictionaryDoc, /已知缺口/);
});
