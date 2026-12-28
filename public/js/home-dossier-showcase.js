(function () {
    'use strict';

    const section = document.getElementById('dossierShowcase');
    if (!section) return;

    const filters = [
        ['全部城市', () => true],
        ['🌊 看海养老', c => c.sea_access?.can_see_sea === true],
        ['☀️ 暖冬避寒', c => temperature(c.climate?.jan_avg) >= 10 || temperature(c.climate?.annual_avg) >= 18],
        ['🌿 清凉避暑', c => temperature(c.climate?.jul_avg) <= 26 || temperature(c.climate?.annual_avg) <= 16.5],
        ['🔥 冬季供暖', c => c.climate?.heating?.includes('有集中供暖')],
        ['💰 低预算旅居', c => {
            const rent = Number(c.cost_simulator?.tiers?.frugal?.rent);
            return rent > 0 && rent <= 1100;
        }]
    ];

    function temperature(value) {
        return parseFloat(String(value).match(/-?\d+(?:\.\d+)?/)?.[0]);
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function card(city) {
        const link = element('a', 'hd-card');
        link.href = 'city-detail.html?id=' + encodeURIComponent(city.city_id);
        const title = element('div', 'hd-name');
        title.append(element('strong', '', city.name), element('span', '', city.province));
        const type = (city.archetype || '').split(/[·（(]/)[0].trim();
        if (type) title.append(element('span', 'hd-type', type));

        const climate = city.climate || {};
        const highlights = [];
        if (climate.heating?.includes('有集中供暖')) {
            const days = climate.heating.match(/(\d+)\s*天/);
            highlights.push(days ? days[1] + '天供暖' : '集中供暖');
        } else if (city.sea_access?.can_see_sea) {
            highlights.push('可看海');
        }
        const jan = temperature(climate.jan_avg);
        const jul = temperature(climate.jul_avg);
        if (jan >= 10) highlights.push('1月均温' + jan + '℃');
        if (jul <= 26 && !highlights.length) highlights.push('7月均温' + jul + '℃');
        const count = city.medical?.tier3_hospitals?.length;
        if (count) highlights.push(count + '家三甲');
        if (Number.isFinite(jul) && jul > 26) highlights.push('7月均温' + jul + '℃');

        const rent = city.rent_seasons?.off_season?.rent_1br || '暂无报价';
        link.append(title, element('div', 'hd-rent', '淡季一居 ' + rent),
            element('div', '', highlights.slice(0, 2).join(' · ')));
        return link;
    }

    function show(cities) {
        const panel = element('div', 'hd-panel');
        const tabs = element('div', 'hd-tabs');
        const grid = element('div', 'hd-grid');
        grid.id = 'homeDossierGrid';
        const toggle = element('button', 'hd-more');
        toggle.type = 'button';
        toggle.setAttribute('aria-controls', grid.id);
        let active = 0;
        let expanded = false;

        function render() {
            const matches = cities.filter(filters[active][1]);
            Array.from(tabs.children).forEach((tab, i) => tab.setAttribute('aria-pressed', i === active));
            grid.replaceChildren(...matches.slice(0, expanded ? matches.length : 8).map(card));
            if (!matches.length) grid.textContent = '暂无匹配城市';
            toggle.hidden = matches.length <= 8;
            toggle.setAttribute('aria-expanded', expanded);
            toggle.textContent = expanded ? '收起' : '展开全部 ' + matches.length + ' 城';
        }

        filters.forEach(([label], i) => {
            const tab = element('button', '', label);
            tab.type = 'button';
            tab.onclick = () => {
                active = i;
                expanded = false;
                render();
            };
            tabs.append(tab);
        });
        toggle.onclick = () => {
            expanded = !expanded;
            render();
            if (!expanded) tabs.scrollIntoView({ block: 'nearest' });
        };
        panel.append(tabs, grid, toggle);
        render();
        section.querySelector('.hd-fallback').replaceWith(panel);
    }

    const prefix = /^\/livablecities(?:\/|$)/.test(location.pathname) ? '/livablecities' : '';
    fetch(prefix + '/data/city-decision-dossiers.json?v=20261228-top30')
        .then(response => response.ok ? response.json() : null)
        .then(data => {
            if (Array.isArray(data?.cities) && data.cities.length) show(data.cities.slice(0, 30));
        })
        .catch(() => { /* Keep the five static links available offline. */ });
})();
