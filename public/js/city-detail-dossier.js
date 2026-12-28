(function () {
    'use strict';

    var dossierCache = null;

    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
        });
    }

    function getBasePrefix() {
        var p = window.location.pathname || '';
        if (/^\/yiju(?:\/|$)/.test(p)) return '/yiju';
        if (/^\/livablecities(?:\/|$)/.test(p)) return '/livablecities';
        return '';
    }

    function injectStyles() {
        if (document.getElementById('yijuDossierStyles')) return;
        var style = document.createElement('style');
        style.id = 'yijuDossierStyles';
        style.textContent = [
            '.dossier-verified-badge{display:inline-flex;align-items:center;gap:5px;font-size:13px;font-weight:700;color:#065f46;background:#d1fae5;border:1px solid #6ee7b7;padding:4px 12px;border-radius:999px;vertical-align:middle;margin-left:10px}',
            '.dossier-wrap{margin:0 0 28px;display:flex;flex-direction:column;gap:20px}',
            '.dossier-card{background:#fff;border-radius:16px;padding:24px;box-shadow:0 4px 18px rgba(15,23,42,.06);border:1px solid #e2e8f0}',
            '.dossier-card-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid #f1f5f9}',
            '.dossier-card-title{font-size:1.18rem;font-weight:800;color:#0f172a;margin:0;display:flex;align-items:center;gap:8px}',
            '.dossier-card-sub{font-size:.82rem;color:#64748b}',
            '.dossier-two-col{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}',
            '.dossier-box{border-radius:12px;padding:16px 18px;border:1px solid #e2e8f0}',
            '.dossier-box.good{background:#f0fdf4;border-color:#bbf7d0}',
            '.dossier-box.warn{background:#fffbeb;border-color:#fde68a}',
            '.dossier-box.bad{background:#fff1f2;border-color:#fecdd3}',
            '.dossier-box.info{background:#f8fafc;border-color:#e2e8f0}',
            '.dossier-box h3{font-size:.96rem;font-weight:700;margin:0 0 10px;color:#0f172a}',
            '.dossier-box.good h3{color:#166534}',
            '.dossier-box.warn h3{color:#92400e}',
            '.dossier-box.bad h3{color:#9f1239}',
            '.dossier-list{margin:0;padding-left:18px;font-size:.9rem;line-height:1.7;color:#334155}',
            '.dossier-list li{margin-bottom:6px}',
            '.dossier-list li:last-child{margin-bottom:0}',
            '.dossier-cal-legend{display:flex;flex-wrap:wrap;gap:12px;font-size:.78rem;color:#64748b}',
            '.dossier-cal-dot{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:middle}',
            '.dossier-cal-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin-top:10px}',
            '.dossier-cal-cell{border-radius:10px;padding:10px 8px;text-align:center;cursor:pointer;border:2px solid transparent;transition:transform .15s,border-color .15s}',
            '.dossier-cal-cell:hover,.dossier-cal-cell.active{transform:translateY(-2px);border-color:#2563eb}',
            '.dossier-cal-cell.lvl-best{background:#dcfce7;color:#14532d}',
            '.dossier-cal-cell.lvl-good{background:#e0f2fe;color:#0c4a6e}',
            '.dossier-cal-cell.lvl-fair{background:#fef9c3;color:#713f12}',
            '.dossier-cal-cell.lvl-avoid{background:#ffe4e6;color:#881337}',
            '.dossier-cal-m{font-weight:800;font-size:.92rem}',
            '.dossier-cal-t{font-size:.76rem;opacity:.9;margin-top:2px}',
            '.dossier-cal-tag{font-size:.7rem;font-weight:700;margin-top:4px;opacity:.92}',
            '.dossier-cal-detail{margin-top:12px;padding:12px 16px;border-radius:10px;background:#f8fafc;border-left:4px solid #2563eb;font-size:.9rem;color:#1e293b}',
            '.dossier-cost-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}',
            '.dossier-kpi{background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px}',
            '.dossier-kpi-label{font-size:.8rem;color:#64748b;margin-bottom:4px}',
            '.dossier-kpi-val{font-size:1.06rem;font-weight:800;color:#0f172a;line-height:1.4}',
            '.dossier-kpi-sub{font-size:.78rem;color:#475569;margin-top:4px}',
            '.dossier-note-bar{margin-top:12px;padding:11px 14px;border-radius:10px;background:#eff6ff;color:#1e40af;font-size:.86rem;line-height:1.65}',
            '.dossier-kv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}',
            '.dossier-kv{padding:12px 14px;border-radius:10px;background:#f8fafc;border:1px solid #f1f5f9}',
            '.dossier-kv-k{font-size:.78rem;font-weight:700;color:#64748b;margin-bottom:4px}',
            '.dossier-kv-v{font-size:.9rem;color:#1e293b;line-height:1.6}',
            '.dossier-hosp-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}',
            '.dossier-hosp{background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #10b981;border-radius:10px;padding:13px 15px}',
            '.dossier-hosp-name{font-weight:800;color:#0f172a;font-size:.95rem}',
            '.dossier-hosp-area{display:inline-block;margin-top:4px;font-size:.75rem;color:#047857;background:#d1fae5;padding:2px 8px;border-radius:999px;font-weight:600}',
            '.dossier-hosp-note{font-size:.84rem;color:#475569;margin-top:6px;line-height:1.55}',
            '.dossier-dist-item{background:#fff;border-radius:10px;padding:12px 14px;margin-bottom:10px;border:1px solid rgba(15,23,42,.07)}',
            '.dossier-dist-item:last-child{margin-bottom:0}',
            '.dossier-dist-name{font-weight:700;color:#0f172a;font-size:.92rem;margin-bottom:4px}',
            '.dossier-dist-why{font-size:.85rem;color:#475569;line-height:1.6}',
            '.dossier-alt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}',
            '.dossier-alt-card{display:block;padding:14px 16px;border-radius:12px;border:1px solid #bfdbfe;background:#eff6ff;color:#1e3a8a;text-decoration:none;transition:transform .15s,box-shadow .15s}',
            '.dossier-alt-card:hover{transform:translateY(-2px);box-shadow:0 6px 16px rgba(37,99,235,.12);text-decoration:none}',
            '.dossier-alt-title{font-weight:800;font-size:.98rem;margin-bottom:4px}',
            '.dossier-alt-reason{font-size:.84rem;color:#334155;line-height:1.55}',
            '.dossier-sources{margin-top:8px;font-size:.82rem;color:#64748b}',
            '.dossier-sources summary{cursor:pointer;font-weight:600;color:#475569}',
            '@media(max-width:768px){.dossier-two-col,.dossier-cost-grid,.dossier-kv-grid{grid-template-columns:1fr}.dossier-cal-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.dossier-card{padding:18px 16px}}'
        ].join('');
        document.head.appendChild(style);
    }

    function loadDossiers() {
        if (dossierCache) return Promise.resolve(dossierCache);
        var url = getBasePrefix() + '/data/city-decision-dossiers.json?v=20261228';
        return fetch(url, { headers: { Accept: 'application/json' } })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (data) {
                dossierCache = (data && Array.isArray(data.cities)) ? data.cities : [];
                return dossierCache;
            })
            .catch(function () { return []; });
    }

    function findDossier(list, id) {
        var num = Number(id);
        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            if (Number(item.city_id) === num) return item;
            if (Array.isArray(item.alias_ids) && item.alias_ids.indexOf(num) !== -1) return item;
        }
        return null;
    }

    function levelText(level) {
        return { best: '极佳', good: '舒适', fair: '一般', avoid: '慎选' }[level] || '参考';
    }

    function splitRentHead(str) {
        var s = String(str || '');
        var idx = s.indexOf('（');
        return idx > 0 ? s.slice(0, idx) : s;
    }

    function splitRentSub(str) {
        var s = String(str || '');
        var idx = s.indexOf('（');
        return idx > 0 ? s.slice(idx).replace(/[（）]/g, '') : '';
    }

    function upgradeHeaderWithDossier(cityData, d) {
        var nameEl = document.getElementById('cityName');
        if (nameEl && !nameEl.querySelector('.dossier-verified-badge')) {
            var badge = document.createElement('span');
            badge.className = 'dossier-verified-badge';
            badge.textContent = '✓ ' + (d.badge || '深度实查决策档案');
            nameEl.appendChild(badge);
        }

        var sloganEl = document.getElementById('citySlogan');
        if (sloganEl) {
            sloganEl.textContent = d.archetype + '｜' + d.one_liner;
        }

        // Upgrade #cityMeta: replace misleading low rent (<400) or missing rent with real mature 1BR range + heating + altitude
        var meta = document.getElementById('cityMeta');
        if (meta) {
            var items = Array.prototype.slice.call(meta.querySelectorAll('.meta-item'));
            items.forEach(function (el) {
                var txt = el.textContent || '';
                if (txt.indexOf('参考月租') !== -1 || txt.indexOf('平均气温') !== -1) {
                    el.remove();
                }
            });
            var pills = [
                '🏠 成熟一居: ' + splitRentHead(d.living_cost.rent_1br_mature),
                '🔥 供暖: ' + String(d.climate.heating || '').split('｜')[0],
                '⛰️ 海拔: ' + splitRentHead(d.climate.altitude),
                '🏥 三甲医院: ' + (d.medical.tier3_hospitals ? d.medical.tier3_hospitals.length + ' 家实名核验' : '已核验')
            ];
            pills.forEach(function (text) {
                var div = document.createElement('div');
                div.className = 'meta-item';
                div.textContent = text;
                meta.appendChild(div);
            });
        }

        // Hide redundant thin extraInfo box inside .city-header when rich dossier is shown
        var header = document.querySelector('.city-header');
        if (header) {
            var extras = header.querySelectorAll('div');
            extras.forEach(function (el) {
                if (!el.id && !el.className && (el.textContent || '').indexOf('城市评价：') !== -1) {
                    el.style.display = 'none';
                }
            });
        }

        // Add direct compare button with first alternative city next to checklist link
        var checkLink = document.getElementById('cityChecklistLink');
        if (checkLink && d.alternatives && d.alternatives.length && !document.getElementById('dossierCompareBtn')) {
            var alt = d.alternatives[0];
            var cmpBtn = document.createElement('a');
            cmpBtn.id = 'dossierCompareBtn';
            cmpBtn.className = 'btn btn-outline';
            cmpBtn.style.marginLeft = '10px';
            cmpBtn.href = 'city-compare.html?ids=' + encodeURIComponent(cityData.id + ',' + alt.city_id);
            cmpBtn.textContent = '⚔️ 对比 ' + alt.name;
            checkLink.parentNode.appendChild(cmpBtn);
        }
    }

    function softenLowRentForNonDossier(cityData) {
        if (!cityData || !(cityData.avg_rent > 0 && cityData.avg_rent < 400)) return;
        var meta = document.getElementById('cityMeta');
        if (!meta) return;
        var items = meta.querySelectorAll('.meta-item');
        items.forEach(function (el) {
            if ((el.textContent || '').indexOf('参考月租') !== -1) {
                el.textContent = '💰 历史低价样本: ¥' + cityData.avg_rent + '/月（非成熟小区整租）';
            }
        });
    }

    function renderDossierSection(cityData, d) {
        var host = document.getElementById('decisionDossierSection');
        if (!host) return;

        var calCells = (d.monthly_calendar || []).map(function (m, idx) {
            return '<div class="dossier-cal-cell lvl-' + esc(m.level) + (idx === 0 ? ' active' : '') + '" data-month-idx="' + idx + '" role="button" tabindex="0">'
                + '<div class="dossier-cal-m">' + esc(m.month) + '月</div>'
                + '<div class="dossier-cal-t">' + esc(m.temp) + '</div>'
                + '<div class="dossier-cal-tag">' + esc(levelText(m.level)) + '</div>'
                + '</div>';
        }).join('');

        var firstCal = (d.monthly_calendar && d.monthly_calendar[0]) || { month: 1, temp: '', note: '' };

        var hospHtml = (d.medical.tier3_hospitals || []).map(function (h) {
            return '<div class="dossier-hosp">'
                + '<div class="dossier-hosp-name">' + esc(h.name) + '</div>'
                + '<span class="dossier-hosp-area">📍 ' + esc(h.area) + '</span>'
                + '<div class="dossier-hosp-note">' + esc(h.note) + '</div>'
                + '</div>';
        }).join('');

        var recDistHtml = (d.districts.recommended || []).map(function (x) {
            return '<div class="dossier-dist-item"><div class="dossier-dist-name">✅ ' + esc(x.name) + '</div><div class="dossier-dist-why">' + esc(x.why) + '</div></div>';
        }).join('');

        var avoidDistHtml = (d.districts.avoid || []).map(function (x) {
            return '<div class="dossier-dist-item"><div class="dossier-dist-name">🚫 ' + esc(x.name) + '</div><div class="dossier-dist-why">' + esc(x.why) + '</div></div>';
        }).join('');

        var altHtml = (d.alternatives || []).map(function (a) {
            return '<a class="dossier-alt-card" href="city-detail.html?id=' + encodeURIComponent(a.city_id) + '">'
                + '<div class="dossier-alt-title">换看：' + esc(a.name) + ' →</div>'
                + '<div class="dossier-alt-reason">' + esc(a.reason) + '</div>'
                + '</a>';
        }).join('');

        var srcHtml = (d.sources || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');

        host.innerHTML = ''
            + '<div class="dossier-wrap">'
            // 1. 适合人群 & 1-12月适居日历
            + '<div class="dossier-card">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">🧭 退休与旅居实查结论：适不适合你？</h2>'
            + '    <span class="dossier-card-sub">' + esc(d.archetype) + '</span>'
            + '  </div>'
            + '  <div class="dossier-two-col">'
            + '    <div class="dossier-box good"><h3>✅ 最适合这几类人</h3><ul class="dossier-list">'
            +        (d.best_for || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('')
            + '    </ul></div>'
            + '    <div class="dossier-box warn"><h3>⚠️ 这类人群建议慎选</h3><ul class="dossier-list">'
            +        (d.not_for || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('')
            + '    </ul></div>'
            + '  </div>'
            + '  <div style="margin-top:20px;">'
            + '    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">'
            + '      <strong style="font-size:.96rem;color:#0f172a;">📅 1–12 月适居日历（点击任意月份看真实体感）</strong>'
            + '      <div class="dossier-cal-legend">'
            + '        <span><i class="dossier-cal-dot" style="background:#dcfce7;border:1px solid #86efac"></i>极佳</span>'
            + '        <span><i class="dossier-cal-dot" style="background:#e0f2fe;border:1px solid #7dd3fc"></i>舒适</span>'
            + '        <span><i class="dossier-cal-dot" style="background:#fef9c3;border:1px solid #fde047"></i>一般</span>'
            + '        <span><i class="dossier-cal-dot" style="background:#ffe4e6;border:1px solid #fda4af"></i>慎选</span>'
            + '      </div>'
            + '    </div>'
            + '    <div class="dossier-cal-grid" id="dossierCalGrid">' + calCells + '</div>'
            + '    <div class="dossier-cal-detail" id="dossierCalDetail"><strong>' + esc(firstCal.month) + '月（' + esc(firstCal.temp) + '）：</strong>' + esc(firstCal.note) + '</div>'
            + '  </div>'
            + '</div>'

            // 2. 真实月花销账单
            + '<div class="dossier-card">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">💰 真实居住月花销账单</h2>'
            + '    <span class="dossier-card-sub">按成熟小区正常长住口径，告别网传极低假房租</span>'
            + '  </div>'
            + '  <div class="dossier-cost-grid">'
            + '    <div class="dossier-kpi"><div class="dossier-kpi-label">成熟小区一居室月租</div><div class="dossier-kpi-val">' + esc(splitRentHead(d.living_cost.rent_1br_mature)) + '</div><div class="dossier-kpi-sub">' + esc(splitRentSub(d.living_cost.rent_1br_mature)) + '</div></div>'
            + '    <div class="dossier-kpi"><div class="dossier-kpi-label">成熟小区两居室月租</div><div class="dossier-kpi-val">' + esc(splitRentHead(d.living_cost.rent_2br_mature)) + '</div><div class="dossier-kpi-sub">' + esc(splitRentSub(d.living_cost.rent_2br_mature)) + '</div></div>'
            + '    <div class="dossier-kpi"><div class="dossier-kpi-label">单人月均总花销（含租房）</div><div class="dossier-kpi-val">' + esc(splitRentHead(d.living_cost.monthly_budget_single)) + '</div><div class="dossier-kpi-sub">' + esc(splitRentSub(d.living_cost.monthly_budget_single)) + '</div></div>'
            + '    <div class="dossier-kpi"><div class="dossier-kpi-label">双人舒适养老月预算（含租房）</div><div class="dossier-kpi-val">' + esc(splitRentHead(d.living_cost.monthly_budget_couple)) + '</div><div class="dossier-kpi-sub">' + esc(splitRentSub(d.living_cost.monthly_budget_couple)) + '</div></div>'
            + '  </div>'
            + '  <div class="dossier-note-bar"><strong>淡旺季与杂费实话：</strong>' + esc(d.living_cost.seasonal_note) + ' ' + esc(d.living_cost.utility_note) + '</div>'
            + '</div>'

            // 3. 气候与体感档案
            + '<div class="dossier-card">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">🌤️ 气候、供暖与海拔真实体感</h2>'
            + '    <span class="dossier-card-sub">比单一“年均温”更决定每天舒不舒服</span>'
            + '  </div>'
            + '  <div class="dossier-kv-grid">'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">❄️ 1月冬季均温</div><div class="dossier-kv-v">' + esc(d.climate.jan_avg) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">☀️ 7月夏季均温</div><div class="dossier-kv-v">' + esc(d.climate.jul_avg) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">🔥 集中供暖政策</div><div class="dossier-kv-v">' + esc(d.climate.heating) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">💧 湿度 / 风雪 / 回南天</div><div class="dossier-kv-v">' + esc(d.climate.humidity_wind) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">⛰️ 海拔高度</div><div class="dossier-kv-v">' + esc(d.climate.altitude) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">🌿 空气与日照</div><div class="dossier-kv-v">' + esc(d.climate.air_quality) + '</div></div>'
            + '  </div>'
            + '</div>'

            // 4. 医疗兜底清单
            + '<div class="dossier-card">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">🏥 医疗兜底清单（实名三甲医院）</h2>'
            + '    <span class="dossier-card-sub">退休长住第一刚需：直接告诉你生病去哪家</span>'
            + '  </div>'
            + '  <div class="dossier-hosp-list">' + hospHtml + '</div>'
            + '  <div class="dossier-two-col" style="margin-top:14px;">'
            + '    <div class="dossier-box info"><h3>💳 异地医保直接结算</h3><p style="margin:0;font-size:.86rem;color:#334155;line-height:1.65;">' + esc(d.medical.insurance_note) + '</p></div>'
            + '    <div class="dossier-box info"><h3>🚄 重症转诊大城方案</h3><p style="margin:0;font-size:.86rem;color:#334155;line-height:1.65;">' + esc(d.medical.referral_note) + '</p></div>'
            + '  </div>'
            + '</div>'

            // 5. 居住片区红黑榜
            + '<div class="dossier-card">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">🗺️ 居住片区红黑榜：住哪省心、哪块避坑</h2>'
            + '    <span class="dossier-card-sub">同一座城，选错片区体验天差地别</span>'
            + '  </div>'
            + '  <div class="dossier-two-col">'
            + '    <div class="dossier-box good"><h3>✅ 推荐长住片区</h3>' + recDistHtml + '</div>'
            + '    <div class="dossier-box bad"><h3>🚫 明确避坑片区</h3>' + avoidDistHtml + '</div>'
            + '  </div>'
            + '</div>'

            // 6. 大实话优缺点 PK
            + '<div class="dossier-card">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">⚖️ 不吹不黑：3 条真实爽点 vs 3 条硬核劝退点</h2>'
            + '    <span class="dossier-card-sub">先看劝退点，能接受再订票试住</span>'
            + '  </div>'
            + '  <div class="dossier-two-col">'
            + '    <div class="dossier-box good"><h3>👍 让人想留下来的 3 个理由</h3><ul class="dossier-list">'
            +        (d.honest_pros || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('')
            + '    </ul></div>'
            + '    <div class="dossier-box bad"><h3>🧊 最容易劝退的 3 个硬伤</h3><ul class="dossier-list">'
            +        (d.honest_cons || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('')
            + '    </ul></div>'
            + '  </div>'
            + '</div>'

            // 7. 交通、日常烟火与同预算平替
            + '<div class="dossier-card">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">🚄 交通通达、日常烟火与平替选择</h2>'
            + '    <span class="dossier-card-sub">方便回家探亲，也方便货比三家</span>'
            + '  </div>'
            + '  <div class="dossier-kv-grid">'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">🚄 高铁通达</div><div class="dossier-kv-v">' + esc(d.transport.high_speed_rail) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">✈️ 机场航线</div><div class="dossier-kv-v">' + esc(d.transport.airport) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">🚌 市内出行</div><div class="dossier-kv-v">' + esc(d.transport.local_transit) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">🍜 饮食与日常便利</div><div class="dossier-kv-v">' + esc(d.daily_life) + '</div></div>'
            + '  </div>'
            + (altHtml ? '<div style="margin-top:16px;"><div style="font-weight:700;font-size:.94rem;color:#0f172a;margin-bottom:10px;">🔄 如果某个硬伤接受不了，可以直接看这几座平替城：</div><div class="dossier-alt-grid">' + altHtml + '</div></div>' : '')
            + (srcHtml ? '<details class="dossier-sources"><summary>查看参考依据</summary><ul style="margin:6px 0 0;padding-left:18px;">' + srcHtml + '</ul></details>' : '')
            + '</div>'
            + '</div>';

        host.style.display = 'block';

        // Interactive 1-12 month calendar click/focus handler
        var grid = document.getElementById('dossierCalGrid');
        var detail = document.getElementById('dossierCalDetail');
        if (grid && detail && Array.isArray(d.monthly_calendar)) {
            function selectMonth(idx) {
                var m = d.monthly_calendar[idx];
                if (!m) return;
                grid.querySelectorAll('.dossier-cal-cell').forEach(function (el) {
                    el.classList.toggle('active', Number(el.getAttribute('data-month-idx')) === idx);
                });
                detail.innerHTML = '<strong>' + esc(m.month) + '月（' + esc(m.temp) + ' · ' + esc(levelText(m.level)) + '）：</strong>' + esc(m.note);
            }
            // Highlight current calendar month by default!
            var curIdx = Math.max(0, Math.min(11, new Date().getMonth()));
            selectMonth(curIdx);
            grid.addEventListener('click', function (e) {
                var cell = e.target.closest('.dossier-cal-cell');
                if (cell) selectMonth(Number(cell.getAttribute('data-month-idx')));
            });
            grid.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    var cell = e.target.closest('.dossier-cal-cell');
                    if (cell) { e.preventDefault(); selectMonth(Number(cell.getAttribute('data-month-idx'))); }
                }
            });
        }
    }

    window.renderCityDecisionDossier = function (cityData) {
        if (!cityData || !cityData.id) return Promise.resolve(null);
        injectStyles();
        return loadDossiers().then(function (list) {
            var d = findDossier(list, cityData.id);
            if (!d) {
                softenLowRentForNonDossier(cityData);
                return null;
            }
            upgradeHeaderWithDossier(cityData, d);
            renderDossierSection(cityData, d);
            return d;
        });
    };
})();
