const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const express = require('express');
process.env.DB_PATH = ':memory:';
const db = require('../server/models/database');
const detail = require('../server/routes/seo-detail');
const { getSummary } = require('../server/utils/officialCityFacts');

let server, origin;
before(async () => {
  await db.init();
  await db.run(`INSERT INTO cities
    (id,name,province,status,slogan,avg_rent,overall_score,layflat_score) VALUES
    (951,'张掖市','甘肃省','approved','气候凉爽',800,7.5,8.2),
    (897,'鹤岗市','黑龙江','approved','网上的话题比较高',100,9,6.6),
    (1238,'西安','陕西省','approved','西安，未来可期',NULL,5.25,0),
    (999,'无档案小城','测试省','approved','安静小城',250,6.5,6.8),
    (1026,'重复',NULL,'rejected',NULL,NULL,NULL,NULL),
    (1030,'重复',NULL,'rejected',NULL,NULL,NULL,NULL),
    (31,'待审',NULL,'pending',NULL,NULL,NULL,NULL),
    (32,'未通过',NULL,'rejected',NULL,NULL,NULL,NULL)`);
  await db.run("INSERT INTO cities(id,name,status,overall_score,layflat_score) VALUES(33,?,'approved',NULL,NULL)",
    ['<城&"$&</script><script>alert(1)</script>']);
  const app = express();
  app.use('/', detail);
  app.use('/base', detail);
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await db.close();
});

function get(query, prefix = '') {
  return fetch(origin + prefix + '/city-detail.html' + query, { redirect: 'manual' });
}

function schema(html) {
  return JSON.parse(html.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)[1]);
}

test('approved city has consistent server-rendered metadata at both mounts', async () => {
  for (const prefix of ['', '/base']) {
    const response = await get('?id=951&utm_source=test', prefix);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html; charset=utf-8/i);
    const html = await response.text();
    const title = '张掖市宜居吗？甘肃省房租、气候、医疗与真实数据｜宜居城市';
    const url = 'https://yiju.zhibeimao.com/city-detail.html?id=951';
    assert.ok(html.includes(`<title id="pageTitle">${title}</title>`));
    assert.ok(html.includes(`<link rel="canonical" id="canonicalUrl" href="${url}">`));
    const data = schema(html);
    assert.equal(data['@type'], 'City');
    assert.equal(data.name, '张掖市');
    assert.equal(data.url, url);
    assert.equal(data.containedInPlace.name, '甘肃省');
    assert.match(data.description, /甘肃省.*气候凉爽.*参考.*800.*7\.5.*8\.2/);
    assert.ok(data.description.includes(getSummary(951).count + ' 项官方统计数据'));
    assert.ok(html.includes(`name="description" id="pageDescription" content="${data.description}"`));
    for (const [key, value] of Object.entries({ title, description: data.description, url })) {
      assert.ok(html.includes(`property="og:${key}" id="og${key[0].toUpperCase() + key.slice(1)}" content="${value}"`));
    }
    assert.doesNotMatch(html, /^\s*updateSEOTags\(\);/m);
  }
});

test('HTML and JSON-LD escape markup and omit unavailable data', async () => {
  const html = await (await get('?id=33')).text();
  assert.match(html, /&lt;城&amp;&quot;\$&amp;/);
  assert.doesNotMatch(html, /<script>alert/);
  const data = schema(html);
  assert.equal(data.name, '<城&"$&</script><script>alert(1)</script>');
  assert.equal(data.containedInPlace, undefined);
  assert.doesNotMatch(data.description, /null|undefined|月租|评分|官方统计/);
});

test('no ID returns the original template byte for byte', async () => {
  const response = await get('?other=1');
  assert.equal(response.status, 200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), fs.readFileSync(require.resolve('../public/city-detail.html')));
});

test('invalid, missing, pending and rejected records are noindex 404s', async () => {
  for (const id of ['', '0', '-1', '1.5', '951x', '951&id=951', '999999', '31', '32']) {
    const response = await get('?id=' + id);
    assert.equal(response.status, 404, id);
    const html = await response.text();
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.match(html, /<a href="\/">/);
  }
});

test('known rejected duplicates redirect permanently', async () => {
  for (const [id, target] of [[1026, '/city-detail.html?id=1600'], [1030, '/?search=%E6%98%86%E6%98%8E']]) {
    const response = await get('?id=' + id);
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), target);
  }
});

test('SSR blocks sub-500 unverified rent and uses verified dossier rent & archetype', async () => {
  const hegangHtml = await (await get('?id=897')).text();
  const hegangData = schema(hegangHtml);
  assert.doesNotMatch(hegangData.description, /¥100/);
  assert.match(hegangData.description, /实查淡季一居 500-750元\/月/);

  const xianHtml = await (await get('?id=1238')).text();
  const xianData = schema(xianHtml);
  assert.doesNotMatch(xianData.description, /未来可期/);
  assert.match(xianData.description, /实查淡季一居 1300-1900元\/月/);

  const smallHtml = await (await get('?id=999')).text();
  const smallData = schema(smallHtml);
  assert.doesNotMatch(smallData.description, /¥250|月租/);
});
