'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../public/data');
const dir = path.join(root, 'dossiers');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');

fs.mkdirSync(dir, { recursive: true });
const legacy = read(path.join(root, 'city-decision-dossiers.json')).cities;
const byId = new Map(legacy.map(city => [city.city_id, city]));
for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.json')).sort()) {
    const city = read(path.join(dir, file));
    if (!Number.isSafeInteger(city.city_id)) throw new Error('Invalid city_id in ' + file);
    byId.set(city.city_id, city);
}

const first = new Set(legacy.slice(0, 30).map(city => city.city_id));
const extra = [...byId.keys()].filter(id => !first.has(id)).sort((a, b) => a - b);
const alias_map = {};
const cities = [...first, ...extra].map(id => {
    const city = byId.get(id);
    const { city_id, alias_ids = [], name, province, archetype, one_liner } = city;
    for (const alias of alias_ids) alias_map[alias] = city_id;
    write(path.join(dir, id + '.json'), city);
    const { heating = '', jan_avg = '', jul_avg = '', annual_avg = '' } = city.climate || {};
    return {
        city_id, alias_ids, name, province, archetype, one_liner,
        can_see_sea: city.sea_access?.can_see_sea === true,
        heating, jan_avg, jul_avg, annual_avg,
        off_rent_1br: city.rent_seasons?.off_season?.rent_1br ?? '',
        frugal_rent: city.cost_simulator?.tiers?.frugal?.rent ?? 0,
        tier3_count: city.medical?.tier3_hospitals?.filter(h => /三级甲等|三甲/.test(h.name)).length ?? 0
    };
});
write(path.join(root, 'dossiers-index.json'), {
    version: '2.2', updated_at: '2026-12-29', count: cities.length, alias_map, cities
});
