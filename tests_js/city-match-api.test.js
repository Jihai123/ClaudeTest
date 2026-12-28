const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
process.env.DB_PATH = ':memory:';
const db = require('../server/models/database');
const { getSummary } = require('../server/utils/officialCityFacts');
const cities = require('../server/routes/cities');

let server, origin;
before(async () => {
  await db.init();
  await db.run(`INSERT INTO cities
    (id,name,status,list_type,avg_rent,climate,avg_temp,distance_to_sea,overall_score,layflat_score) VALUES
    (951,'甲','approved','china_layflat',800,'避暑',16,NULL,6,8.2),
    (22,'乙','approved','china_general',2000,'暖冬',12,50,9,1),
    (23,'丙','approved','china_general',2001,'四季如春',NULL,NULL,7,1),
    (24,'丁','approved','china_general',NULL,NULL,NULL,NULL,NULL,NULL),
    (1002,'待核沿海','approved','china_general',400,'亚热带',20,1,5,1),
    (1004,'待核沿海二','approved','china_general',401,'凉爽',15,2,4,1),
    (1023,'暂缓','approved','china_layflat',400,'暖冬',18,1,10,10),
    (25,'拒绝','rejected','china_layflat',400,'暖冬',18,1,10,10),
    (26,'待审','pending','china_layflat',400,'暖冬',18,1,10,10)`);
  await db.run(`INSERT INTO city_dimensions(city_id,medical_facilities,elderly_care)
    VALUES (951,6,4),(22,5,5.5),(23,5.9,5.4)`);
  await db.run(`INSERT INTO city_tags(city_id,tag_key,tag_name,is_primary) VALUES
    (951,'coastal','沿海',1),(951,'low_rent','低租金',1),(951,'other','次要',0),
    (23,'beach','海滨',0),(1002,'coastal','沿海',1),(1004,'coastal','沿海',1)`);
  await db.run(`INSERT INTO city_images(city_id,image_url,image_type,status,is_cover) VALUES
    (951,'bad','photo','pending',1),(951,'good','photo','approved',0)`);
  const app = express();
  app.use('/api/cities', cities);
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await db.close();
});

async function match(query = '') {
  const response = await fetch(origin + '/api/cities/match?' + query);
  assert.equal(response.status, 200);
  return response.json();
}

async function ids(query) {
  return (await match(query)).cities.map(city => city.id);
}

test('match excludes held and unapproved cities before counting and limiting', async () => {
  const result = await match('limit=2');
  assert.equal(result.total_candidates, 6);
  assert.deepEqual(result.criteria, { budget: 'any', climate: 'any', preference: 'any', limit: 2 });
  assert.deepEqual(result.cities.map(city => city.id), [22, 951]);
  assert.deepEqual(result.cities.map(city => city.match_score), [9, 8.2]);
  assert.equal((await match('limit=99')).criteria.limit, 12);
  assert.equal((await match()).criteria.limit, 6);
  for (const city of (await match()).cities) {
    assert.ok(city.match_reasons.length);
    assert.ok(city.match_reasons.every(reason => typeof reason === 'string' && !/null|undefined/.test(reason)));
    if ([1002, 1004].includes(city.id)) assert.deepEqual(city.tags, []);
  }
});

test('budget and climate use inclusive boundaries and skip unknown values', async () => {
  assert.deepEqual(await ids('budget=low'), [951, 1002, 1004]);
  assert.deepEqual(await ids('budget=mid'), [22, 951, 1002, 1004]);
  assert.deepEqual(await ids('budget=high'), [22, 951, 23, 1002, 1004, 24]);
  assert.deepEqual(await ids('climate=warm'), [22, 951, 1002]);
  assert.deepEqual(await ids('climate=mild'), [22, 951, 23, 1002, 1004]);
  assert.deepEqual(await ids('climate=cool'), [22, 951, 1004]);
});

test('preferences honor list membership, medical alternatives and disputed coastal IDs', async () => {
  assert.deepEqual(await ids('preference=balanced'), [22, 23, 1002, 1004, 24]);
  assert.deepEqual(await ids('preference=medical'), [22, 951]);
  assert.deepEqual(await ids('preference=coastal'), [22, 951, 23]);
  assert.deepEqual(await ids('preference=coastal&budget=low'), [951]);
  assert.deepEqual(await ids('preference=balanced&budget=low&climate=cool'), [1004]);
});

test('combined match explains the score and includes only approved photos and safe primary tags', async () => {
  const result = await match('budget=low&climate=warm&preference=layflat');
  assert.equal(result.total_candidates, 1);
  const [city] = result.cities;
  assert.equal(city.id, 951);
  assert.deepEqual(city.tags.map(tag => tag.tag_key), ['coastal']);
  assert.equal(city.cover_image.image_url, 'good');
  assert.deepEqual(city.official_facts_summary, getSummary(951));
  assert.match(city.match_reasons.join(' '), /参考.*800.*低预算.*温暖.*躺平榜.*躺平评分 8\.2/);
});
