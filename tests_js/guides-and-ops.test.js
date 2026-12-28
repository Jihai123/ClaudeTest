'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const pages = [
  { file: 'public/guides/low-rent-livable-cities.html', canonical: 'https://yiju.zhibeimao.com/guides/low-rent-livable-cities.html' },
  { file: 'public/guides/warm-winter-cities.html', canonical: 'https://yiju.zhibeimao.com/guides/warm-winter-cities.html' },
  { file: 'public/guides/coastal-livable-cities.html', canonical: 'https://yiju.zhibeimao.com/guides/coastal-livable-cities.html' },
  { file: 'public/guides/retirement-medical-cities.html', canonical: 'https://yiju.zhibeimao.com/guides/retirement-medical-cities.html' },
  { file: 'public/recommend.html', canonical: 'https://yiju.zhibeimao.com/recommend.html' }
];

for (const page of pages) {
  test(`${page.file} has valid SEO metadata, analytics tags, and inline JS syntax`, () => {
    const html = fs.readFileSync(path.join(root, page.file), 'utf8');
    assert.match(html, /G-H41YCVV2ZX/, 'missing GA4 tag');
    assert.match(html, /hm\.baidu\.com\/hm\.js\?3eaf50ddfdbaf68b66a16e8d4674f4c2/, 'missing Baidu Tongji tag');
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, 'must have exactly one H1');
    assert.ok(html.includes(page.canonical), `missing canonical ${page.canonical}`);
    assert.doesNotMatch(html, /tangping\.com|yourdomain\.com/i, 'must not contain legacy domains');
    assert.doesNotMatch(html, /cdn\.tailwindcss\.com/i, 'must not rely on runtime Tailwind CDN');

    // Parse inline JSON-LD and validate syntax of inline JS scripts
    const scriptRe = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = scriptRe.exec(html)) !== null) {
      const attrs = m[1] || '';
      const body = (m[2] || '').trim();
      if (!body || /\bsrc\s*=/i.test(attrs)) continue;
      if (/application\/ld\+json/i.test(attrs)) {
        const parsed = JSON.parse(body);
        assert.ok(parsed['@context'], 'JSON-LD missing @context');
      } else {
        new vm.Script(body, { filename: page.file });
      }
    }
  });
}
