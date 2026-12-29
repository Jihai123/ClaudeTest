(function () {
    'use strict';

    const section = document.getElementById('dossierShowcase');
    if (!section) return;

    function summary(c) {
        if (!c.climate) return c;
        return {
            ...c, ...c.climate,
            can_see_sea: c.sea_access?.can_see_sea,
            frugal_rent: c.cost_simulator?.tiers?.frugal?.rent,
            tier3_count: c.medical?.tier3_hospitals?.length,
            off_rent_1br: c.rent_seasons?.off_season?.rent_1br
        };
    }

    const filters = [
        ['全部城市', () => true],
        ['🌊 看海养老', c => c.can_see_sea === true],
        ['☀️ 暖冬避寒', c => temperature(c.jan_avg) >= 10 || temperature(c.annual_avg) >= 18],
        ['🌿 清凉避暑', c => temperature(c.jul_avg) <= 26 || temperature(c.annual_avg) <= 16.5],
        ['🔥 冬季供暖', c => c.heating?.includes('有集中供暖')],
        ['💰 低预算旅居', c => {
            const rent = Number(c.frugal_rent);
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

        const highlights = [];
        if (city.heating?.includes('有集中供暖')) {
            const days = city.heating.match(/(\d+)\s*天/);
            highlights.push(days ? days[1] + '天供暖' : '集中供暖');
        } else if (city.can_see_sea) {
            highlights.push('可看海');
        }
        const jan = temperature(city.jan_avg);
        const jul = temperature(city.jul_avg);
        if (jan >= 10) highlights.push('1月均温' + jan + '℃');
        if (jul <= 26 && !highlights.length) highlights.push('7月均温' + jul + '℃');
        const count = city.tier3_count;
        if (count) highlights.push(count + '家三甲');
        if (Number.isFinite(jul) && jul > 26) highlights.push('7月均温' + jul + '℃');

        const rent = city.off_rent_1br || '暂无报价';
        link.append(title, element('div', 'hd-rent', '淡季1居 ' + rent),
            element('div', '', highlights.slice(0, 2).join(' · ')));
        return link;
    }

    function show(cities) {
        const panel = element('div', 'hd-panel');
        const search = element('input', 'hd-search');
        search.type = 'search';
        search.placeholder = '搜索城市或省份';
        search.setAttribute('aria-label', search.placeholder);
        search.style.cssText = 'width:min(100%,320px);padding:9px 12px;margin-bottom:12px;border:1px solid #cbd5e1;border-radius:10px';
        search.oninput = () => { expanded = false; render(); };
        const tabs = element('div', 'hd-tabs');
        const grid = element('div', 'hd-grid');
        grid.id = 'homeDossierGrid';
        const toggle = element('button', 'hd-more');
        toggle.type = 'button';
        toggle.setAttribute('aria-controls', grid.id);
        let active = 0;
        let expanded = false;

        function render() {
            const query = search.value.trim();
            const matches = cities.filter(c => filters[active][1](c) &&
                (!query || c.name.includes(query) || c.province?.includes(query)));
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
        panel.append(search, tabs, grid, toggle);
        render();
        section.querySelector('.hd-fallback').replaceWith(panel);
    }

    window.yijuDossiers.loadIndex()
        .then(index => show(index.cities.map(summary)))
        .catch(() => { /* Keep the five static links available offline. */ });
})();
