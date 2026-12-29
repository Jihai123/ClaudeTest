(function () {
    'use strict';

    var renderVersion = 0;

    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
        });
    }

    function cleanRentalKeyword(raw) {
        var s = String(raw || '').trim();
        if (!s) return '';
        var exampleMatch = s.match(/[（(]如([^）)\/、，,]+)/);
        if (exampleMatch && exampleMatch[1]) {
            s = exampleMatch[1].trim();
        } else {
            s = s.replace(/[（(][^）)]*[）)]/g, '').trim();
            if (s.indexOf('/') !== -1) s = s.split('/')[0].trim();
        }
        s = s.replace(/(周边)?(次新)?(成熟)?(海景|江景|湖景|地铁|温泉|康养|老城|滨海|高端|大型)?(电梯|步梯)?(住宅|社区|小区|大盘|组团|公寓|民居|盘|片区|带|沿线)+$/g, '').trim();
        s = s.replace(/周边$/g, '').trim();
        return s || String(raw || '').split(/[（(\/]/)[0].trim();
    }

    function portalLinks(portals, kw) {
        var p = portals || {};
        var k = cleanRentalKeyword(kw);
        var cq = String(p.city_query || '').trim();
        return {
            ke: p.ke_host && p.ke_host + (k ? '/zufang/rs' + encodeURIComponent(k) + '/' : '/zufang/'),
            anjuke: (p.anjuke_host || 'https://zu.anjuke.com') + (k ? '/fangyuan/?kw=' + encodeURIComponent(k) : '/'),
            amap: 'https://uri.amap.com/search?keyword=' + encodeURIComponent((cq ? cq + ' ' : '') + (k || cq))
        };
    }

    function injectStyles() {
        if (document.getElementById('yijuCompareDossierStyles')) return;
        var s = document.createElement('style');
        s.id = 'yijuCompareDossierStyles';
        s.textContent = [
            '.cmp-quick-bar{background:#fff;border-radius:16px;padding:18px 20px;margin-bottom:20px;box-shadow:0 4px 16px rgba(15,23,42,.06);border:1px solid #e2e8f0}',
            '.cmp-quick-title{font-size:.96rem;font-weight:800;color:#0f172a;margin-bottom:10px}',
            '.cmp-selector{margin-top:16px;padding-top:16px;border-top:1px solid #e2e8f0}',
            '.cmp-selector .cmp-preset-btn[aria-pressed=true],.cmp-selector .cmp-start{background:#2E6B63;border-color:#2E6B63;color:white}',
            '.cmp-selector button:disabled{opacity:.5;cursor:default}',
            '.cmp-selector-footer{display:flex;justify-content:space-between;align-items:center;margin-top:14px;color:#5F5A52;font-size:.85rem}',
            '.cmp-preset-row{display:flex;flex-wrap:wrap;gap:8px}',
            '.cmp-preset-btn{border:1px solid #D8CFC0;background:#FBF8F3;color:#26241F;padding:7px 14px;border-radius:999px;font-size:.84rem;font-weight:600;cursor:pointer;text-decoration:none;transition:all .15s}',
            '.cmp-preset-btn:hover{border-color:#2E6B63;color:#2E6B63;background:#E3EEEA;text-decoration:none}',
            '.cmp-matrix-wrap{margin-top:22px;background:#fff;border-radius:16px;padding:22px;box-shadow:0 6px 22px rgba(15,23,42,.07);border:1px solid #e2e8f0}',
            '.cmp-matrix-head{margin-bottom:14px}',
            '.cmp-matrix-head h3{font-size:1.22rem;font-weight:800;color:#0f172a;margin:0 0 4px}',
            '.cmp-matrix-head p{font-size:.84rem;color:#64748b;margin:0}',
            '.cmp-table-scroll{overflow-x:auto;border:1px solid #e2e8f0;border-radius:12px}',
            '.cmp-table{width:100%;border-collapse:collapse;font-size:.86rem;min-width:640px}',
            '.cmp-table th,.cmp-table td{padding:12px 14px;border-bottom:1px solid #e2e8f0;vertical-align:top;text-align:left;line-height:1.6}',
            '.cmp-table th{background:#f1f5f9;font-weight:800;color:#0f172a;white-space:nowrap}',
            '.cmp-table td:first-child{background:#f8fafc;font-weight:700;color:#334155;width:136px;white-space:nowrap}',
            '.cmp-table tr:last-child td{border-bottom:none}',
            '.cmp-rental-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:16px;margin-top:16px}',
            '.cmp-rental-col{background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:16px}',
            '.cmp-rental-col h4{margin:0 0 10px;font-size:1.02rem;font-weight:800;color:#0f172a;display:flex;justify-content:space-between;align-items:center;gap:8px}',
            '.cmp-comp-mini{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:11px 12px;margin-bottom:10px}',
            '.cmp-comp-mini:last-child{margin-bottom:0}',
            '.cmp-link-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}',
            '.cmp-pbtn{display:inline-flex;align-items:center;font-size:.75rem;font-weight:700;padding:5px 10px;border-radius:7px;text-decoration:none}',
            '.cmp-pbtn.ke{background:#2563eb;color:#fff}',
            '.cmp-pbtn.ajk{background:#16a34a;color:#fff}',
            '.cmp-pbtn.map{background:#fff;color:#334155;border:1px solid #cbd5e1}'
        ].join('');
        document.head.appendChild(s);
    }

    function renderQuickPresets() {
        var container = document.getElementById('compareQuickPresets');
        if (!container || container.querySelector('.cmp-quick-bar')) return;
        container.innerHTML = ''
            + '<div class="cmp-quick-bar">'
            + '  <div class="cmp-quick-title">⚡ 热门退休与旅居城市快速对比</div>'
            + '  <div class="cmp-preset-row">'
            + '    <a class="cmp-preset-btn" href="city-compare.html?ids=9,1243">🌊 威海 vs 烟台</a>'
            + '    <a class="cmp-preset-btn" href="city-compare.html?ids=1051,1106">☀️ 攀枝花 vs 北海</a>'
            + '    <a class="cmp-preset-btn" href="city-compare.html?ids=9,1021,1106">🧭 威海 vs 大理 vs 北海</a>'
            + '    <a class="cmp-preset-btn" href="city-compare.html?ids=1021,1051">🏔️ 大理 vs 攀枝花</a>'
            + '    <a class="cmp-preset-btn" href="city-compare.html?ids=9,1243,1051,1106">🏆 威海 / 烟台 / 攀枝花 / 北海</a>'
            + '  </div>'
            + '</div>';

        window.yijuDossiers.loadIndex().catch(() => null).then(function (index) {
            if (!index) return;
            var list = index.cities;
            var picker = document.createElement('div');
            picker.className = 'cmp-selector';
            picker.innerHTML = '<div class="cmp-quick-title">自选城市对比</div>'
                + '<input type="search" aria-label="搜索城市或省份" placeholder="搜索城市或省份" style="width:min(100%,320px);padding:9px 12px;margin:8px 0;border:1px solid #cbd5e1;border-radius:10px">'
                + '<div class="cmp-preset-row"></div>'
                + '<button type="button" class="cmp-preset-btn cmp-more"></button>'
                + '<div class="cmp-selector-footer"><span aria-live="polite"></span>'
                + '<button type="button" class="cmp-preset-btn cmp-start">开始对比</button></div>';
            var row = picker.querySelector('.cmp-preset-row');
            var status = picker.querySelector('span');
            var start = picker.querySelector('.cmp-start');
            var selected = new Set();

            function update() {
                Array.from(row.children).forEach(function (chip) {
                    var active = selected.has(chip.value);
                    chip.setAttribute('aria-pressed', active);
                    chip.disabled = !active && selected.size >= 4;
                });
                status.textContent = '请选择 2–4 座城市 · 已选 ' + selected.size;
                start.disabled = selected.size < 2;
            }

            var search = picker.querySelector('input');
            var more = picker.querySelector('.cmp-more');
            var expanded = false;
            function renderChoices() {
                var query = search.value.trim();
                var visible = query ? list.filter(c => c.name.includes(query) || c.province?.includes(query))
                    : expanded ? list : list.slice(0, 24);
                more.hidden = Boolean(query) || list.length <= 24;
                more.textContent = expanded ? '收起' : '展开全部 ' + list.length + ' 城';
                more.setAttribute('aria-expanded', expanded);
                row.textContent = visible.length ? '' : '暂无匹配城市';
                visible.forEach(function (city) {
                    var chip = document.createElement('button');
                    chip.type = 'button';
                    chip.className = 'cmp-preset-btn';
                    chip.textContent = city.name;
                    chip.value = city.city_id;
                    chip.onclick = function () {
                        if (selected.has(chip.value)) selected.delete(chip.value);
                        else if (selected.size < 4) selected.add(chip.value);
                        update();
                    };
                    row.appendChild(chip);
                });
                update();
            }
            search.oninput = renderChoices;
            more.onclick = function () { expanded = !expanded; renderChoices(); };
            start.onclick = function () {
                window.location.href = 'city-compare.html?ids=' + Array.from(selected).join(',');
            };
            renderChoices();
            container.firstElementChild.appendChild(picker);
        });
    }

    window.renderUltimateCompareMatrix = function (cities) {
        injectStyles();
        renderQuickPresets();
        var version = ++renderVersion;
        var host = document.getElementById('ultimateCompareMatrix');
        if (!host) return;
        if (!Array.isArray(cities) || cities.length === 0) {
            host.innerHTML = '';
            return;
        }

        return Promise.all(cities.map(async function (city) {
            const d = await window.yijuDossiers.loadCity(city.id).catch(() => null);
            return { city, d };
        })).then(function (pairs) {
            if (version !== renderVersion) return;
            var hasAny = pairs.some(function (x) { return Boolean(x.d); });
            if (!hasAny) {
                host.innerHTML = '';
                return;
            }

            var headers = '<th>决策维度</th>' + pairs.map(function (x) {
                return '<th>' + esc(x.city.display_name || x.city.name) + (x.d ? ' <span style="font-size:.72rem;background:#E3EEEA;color:#2E6B63;padding:2px 7px;border-radius:999px;">实查档案</span>' : '') + '</th>';
            }).join('');

            function row(label, fn) {
                return '<tr><td>' + label + '</td>' + pairs.map(function (x) { return '<td>' + fn(x.city, x.d) + '</td>'; }).join('') + '</tr>';
            }

            var rowsHtml = [
                row('🌊 能否看海', function (c, d) {
                    if (!d || !d.sea_access) return '—';
                    return '<strong>' + esc(d.sea_access.label) + '</strong><div style="font-size:.78rem;color:#475569;margin-top:4px;">' + esc(d.sea_access.best_spots) + '</div>';
                }),
                row('🟢 淡季房租', function (c, d) {
                    if (!d || !d.rent_seasons) return Number(c.avg_rent) >= 500 ? '参考 ¥' + esc(c.avg_rent) + '/月' : '以实时房源为准';
                    var o = d.rent_seasons.off_season;
                    return '<div style="font-size:.78rem;color:#15803d;font-weight:700;">' + esc(o.months) + '</div>1居：<strong>' + esc(o.rent_1br) + '</strong><br>2居：<strong>' + esc(o.rent_2br) + '</strong>';
                }),
                row('🟠 旺季短租', function (c, d) {
                    if (!d || !d.rent_seasons) return '—';
                    var p = d.rent_seasons.peak_season;
                    return '<div style="font-size:.78rem;color:#c2410c;font-weight:700;">' + esc(p.months) + '</div>1居：<strong>' + esc(p.rent_1br) + '</strong><br>2居：<strong>' + esc(p.rent_2br) + '</strong>';
                }),
                row('🧮 月花费参考', function (c, d) {
                    if (!d || !d.living_cost) return '—';
                    return '单人：<strong>' + esc(d.living_cost.monthly_budget_single.split('（')[0]) + '</strong><br>双人：<strong>' + esc(d.living_cost.monthly_budget_couple.split('（')[0]) + '</strong>';
                }),
                row('🌤️ 气候与供暖', function (c, d) {
                    if (!d) return esc((c.avg_temp != null ? c.avg_temp + '℃ · ' : '') + (c.climate || '—'));
                    return '1月 ' + esc(d.climate.jan_avg.split('（')[0]) + ' ｜ 7月 ' + esc(d.climate.jul_avg.split('（')[0]) + '<br><strong>' + esc(d.climate.heating.split('｜')[0]) + '</strong><br><span style="font-size:.78rem;color:#475569;">' + esc(d.climate.humidity_wind) + '</span>';
                }),
                row('⛰️ 海拔与环境', function (c, d) {
                    if (!d) return '空气参考分 ' + esc(Number(c.air_quality || 0).toFixed(1));
                    return esc(d.climate.altitude.split('（')[0]) + '<br><span style="font-size:.78rem;color:#475569;">' + esc(d.climate.air_quality) + '</span>';
                }),
                row('🏥 实名三甲医院', function (c, d) {
                    if (!d || !d.medical || !d.medical.tier3_hospitals) return '医疗参考分 ' + esc(Number(c.medical_facilities || 0).toFixed(1));
                    return d.medical.tier3_hospitals.slice(0, 3).map(function (h) { return '• ' + esc(h.name.split('（')[0]); }).join('<br>')
                        + '<div style="font-size:.76rem;color:#475569;margin-top:4px;">' + esc(d.medical.referral_note) + '</div>';
                }),
                row('🥬 菜场与物价', function (c, d) {
                    if (!d || !d.wet_markets) return '—';
                    var ms = (d.wet_markets.markets || []).slice(0, 2).map(function (m) { return esc(m.name); }).join('、');
                    var ps = (d.wet_markets.price_examples || []).slice(0, 2).map(function (p) { return esc(p.item) + ' ' + esc(p.price); }).join('<br>');
                    return '<strong>' + ms + '</strong><div style="font-size:.78rem;color:#475569;margin-top:4px;">' + ps + '</div>';
                }),
                row('🧊 最容易劝退点', function (c, d) {
                    if (!d || !d.honest_cons) return '—';
                    return d.honest_cons.map(function (x) { return '<div style="color:#9f1239;font-size:.8rem;margin-bottom:4px;">• ' + esc(x) + '</div>'; }).join('');
                })
            ].join('');

            // Final action zone: direct live rental search per finalist city & compound!
            var rentalCols = pairs.filter(function (x) { return x.d && x.d.recommended_compounds; }).map(function (x) {
                var d = x.d;
                var allLinks = portalLinks(d.rental_portals, '');
                var comps = d.recommended_compounds.slice(0, 3).map(function (comp) {
                    var cl = portalLinks(d.rental_portals, comp.name);
                    return '<div class="cmp-comp-mini">'
                        + '<div style="font-weight:800;color:#0f172a;font-size:.9rem;">🏘️ ' + esc(comp.name) + ' <span style="font-size:.74rem;color:#64748b;font-weight:500;">' + esc(comp.district) + '</span></div>'
                        + '<div style="font-size:.78rem;color:#334155;margin-top:4px;">淡季：' + esc(comp.rent_off) + ' ｜ ' + esc(comp.sea_distance) + '</div>'
                        + '<div class="cmp-link-row">'
                        +   (cl.ke ? '<a class="cmp-pbtn ke" href="' + esc(cl.ke) + '" target="_blank" rel="noopener noreferrer">贝壳看实时在租</a>' : '')
                        +   '<a class="cmp-pbtn ajk" href="' + esc(cl.anjuke) + '" target="_blank" rel="noopener noreferrer">安居客查房源</a>'
                        +   '<a class="cmp-pbtn map" href="' + esc(cl.amap) + '" target="_blank" rel="noopener noreferrer">高德周边</a>'
                        + '</div>'
                        + '</div>';
                }).join('');
                return '<div class="cmp-rental-col">'
                    + '<h4><span>' + esc(d.name) + ' 推荐小区实时看房</span><a class="cmp-pbtn ' + (allLinks.ke ? 'ke' : 'ajk') + '" href="' + esc(allLinks.ke || allLinks.anjuke) + '" target="_blank" rel="noopener noreferrer">全城在租 →</a></h4>'
                    + comps
                    + '</div>';
            }).join('');

            host.innerHTML = ''
                + '<div class="cmp-matrix-wrap">'
                + '  <div class="cmp-matrix-head">'
                + '    <h3>⚖️ 待选城市核心指标对比</h3>'
                + '    <p>横向对比环境、气候供暖、淡旺季租金、月花费、菜场物价、看海条件、三甲医院与劝退点</p>'
                + '  </div>'
                + '  <div class="cmp-table-scroll"><table class="cmp-table"><thead><tr>' + headers + '</tr></thead><tbody>' + rowsHtml + '</tbody></table></div>'
                + (rentalCols ? '<div style="margin-top:22px;"><h3 style="font-size:1.12rem;font-weight:800;color:#0f172a;margin:0 0 4px;">🏠 推荐小区实时在租直达</h3><p style="font-size:.82rem;color:#64748b;margin:0;">直接跳转贝壳或安居客查看对应小区当前在租套数与实时挂牌价</p><div class="cmp-rental-grid">' + rentalCols + '</div></div>' : '')
                + '</div>';
        });
    };

    document.addEventListener('DOMContentLoaded', function () {
        injectStyles();
        renderQuickPresets();
    });
})();
