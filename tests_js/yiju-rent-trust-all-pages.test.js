'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,'../public',n),'utf8');

test('unverified historical rent cannot become a visible price, cheapest badge, or JSON-LD price',()=>{
 const detail=read('city-detail.html');
 assert.doesNotMatch(detail,/租金参考：¥\$\{cityData\.avg_rent\}/);
 assert.match(detail,/const rent = cityData\.avg_rent \?/);
 assert.match(detail,/站内历史参考值/);
 assert.match(detail,/站内历史参考值/);
 assert.match(detail,/if \(cityData\.avg_rent\) metaItems\.push/);
 assert.match(detail,/"priceRange": null/);
 assert.doesNotMatch(detail,/const rent = '待核实'/);
 assert.match(detail,/cityData\.avg_rent \? `¥/);
 const compare=read('city-compare.html');
 assert.doesNotMatch(compare,/const bestRent =/);
 assert.doesNotMatch(compare,/isBestRent/);
 assert.doesNotMatch(compare,/¥\$\{rent/);
 assert.doesNotMatch(compare,/calculateRentScore\(/);
 assert.doesNotMatch(compare,/\{ name: '房租成本'/);
 assert.match(compare,/站内历史参考值，来源与统计口径未统一，不用于横比结论/);
});
test('budget preference no longer ranks cities by unverified avg_rent',()=>{
 const recommend=read('recommend.html');
 const low=recommend.match(/case 'low':([\s\S]*?)break;/);
 assert.ok(low,'budget low clause must remain');
 assert.match(low[1],/china_layflat/);
 assert.doesNotMatch(low[1],/avg_rent/);
 assert.match(low[1],/overall_score/);
 const index=read('index.html');
 assert.match(index,/'¥' \+ n/);
});
test('budget filter discloses that historical rent ranges are unverified exploration only',()=>{
 const index=read('index.html');
 assert.match(index,/budget-note/);
 const note=index.match(/<p class="budget-note">([\s\S]*?)<\/p>/);
 assert.ok(note,' budget section must carry an explicit provenance note');
 assert.match(note[1],/按历史租金区间浏览城市/);
 assert.match(note[1],/来源、统计口径与采样时间尚未统一/);
 assert.match(note[1],/实际房租请以当地房源与地段为准/);
 // Tier headlines must not claim a verified citywide price level.
 assert.doesNotMatch(index,/<div class="budget-count">超低成本<\/div>/);
 assert.doesNotMatch(index,/<div class="budget-count">经济实惠<\/div>/);
});
test('hidden legacy rent protection does not touch database, official facts or approval paths',()=>{
 const compare=read('city-compare.html');
 const detail=read('city-detail.html');
 assert.match(compare,/查看详情/);
 assert.match(detail,/officialFacts/);
 assert.doesNotMatch(detail,/fetch\([^\n]*POST[^\n]*avg_rent/);
});

test('existing rent values are displayed with provenance; gaps stay empty',()=>{
 const pages=['index.html','city-detail.html','city-compare.html','metric-dictionary.html'];
 for(const p of pages){
  const text=read(p);
  assert.doesNotMatch(text,/租金待核实/,p+' must not show the unverified placeholder');
  assert.doesNotMatch(text,/历史区间·待核实/,p+' must not show unverified budget labels');
 }
 const index=read('index.html');
 const fn=index.slice(index.indexOf('function visibleRent(city)'),index.indexOf('// Historical tag labels'));
 assert.match(fn,/Number\.isFinite\(n\) && n > 0/);
 assert.match(fn,/\/月·历史参考/);
 assert.match(fn,/: null;/,'missing rent must not become a fabricated number');
 assert.match(index,/低成本筛选|按气候、养老、就业等特征与历史租金区间探索城市/);
});
