(function () {
    'use strict';

    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
        });
    }

    function getCompareIds() {
        try {
            var raw = localStorage.getItem('compareCities');
            var arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr.map(Number).filter(function (n) { return n > 0; }) : [];
        } catch (e) { return []; }
    }

    function saveCompareIds(ids) {
        try { localStorage.setItem('compareCities', JSON.stringify(ids)); } catch (e) {}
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

    function buildPortalLinks(portals, keyword) {
        var p = portals || {};
        var kw = cleanRentalKeyword(keyword);
        var cityQ = String(p.city_query || '').trim();
        return {
            ke: p.ke_host && p.ke_host + (kw ? '/zufang/rs' + encodeURIComponent(kw) + '/' : '/zufang/'),
            anjuke: (p.anjuke_host || 'https://zu.anjuke.com') + (kw ? '/fangyuan/?kw=' + encodeURIComponent(kw) : '/'),
            amap: 'https://uri.amap.com/search?keyword=' + encodeURIComponent((cityQ ? cityQ + ' ' : '') + (kw || cityQ))
        };
    }

    function injectStyles() {
        if (document.getElementById('yijuDossierStyles')) return;
        var style = document.createElement('style');
        style.id = 'yijuDossierStyles';
        style.textContent = [
            '.dossier-verified-badge{display:inline-flex;align-items:center;gap:5px;font-size:13px;font-weight:700;color:#065f46;background:#d1fae5;border:1px solid #6ee7b7;padding:4px 12px;border-radius:999px;vertical-align:middle;margin-left:10px}',
            '.dossier-sticky-nav{position:sticky;top:0;z-index:90;background:rgba(255,255,255,.96);backdrop-filter:blur(10px);border:1px solid #e2e8f0;border-radius:14px;padding:8px 10px;margin:0 0 18px;box-shadow:0 6px 20px rgba(15,23,42,.08);display:flex;gap:6px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}',
            '.dossier-sticky-nav::-webkit-scrollbar{display:none}',
            '.dossier-nav-pill{flex-shrink:0;padding:7px 14px;border-radius:999px;font-size:.84rem;font-weight:700;color:#475569;text-decoration:none;background:#f8fafc;border:1px solid transparent;transition:all .15s}',
            '.dossier-nav-pill:hover{color:#1d4ed8;background:#eff6ff;text-decoration:none}',
            '.dossier-nav-pill.active{color:#fff;background:#2563eb;border-color:#2563eb}',
            '.dossier-wrap{margin:0 0 28px;display:flex;flex-direction:column;gap:22px}',
            '.dossier-card{background:#fff;border-radius:16px;padding:24px;box-shadow:0 4px 18px rgba(15,23,42,.06);border:1px solid #e2e8f0;scroll-margin-top:68px}',
            '.dossier-card-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:18px;padding-bottom:12px;border-bottom:1px solid #f1f5f9}',
            '.dossier-card-title{font-size:1.2rem;font-weight:800;color:#0f172a;margin:0;display:flex;align-items:center;gap:8px}',
            '.dossier-card-sub{font-size:.82rem;color:#64748b}',
            '.dossier-subhead{font-size:1rem;font-weight:800;color:#0f172a;margin:20px 0 12px;padding-left:10px;border-left:3.5px solid #2563eb;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}',
            '.dossier-two-col{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}',
            '.dossier-box{border-radius:12px;padding:15px 17px;border:1px solid #e2e8f0}',
            '.dossier-box.good{background:#f0fdf4;border-color:#bbf7d0}',
            '.dossier-box.warn{background:#fffbeb;border-color:#fde68a}',
            '.dossier-box.bad{background:#fff1f2;border-color:#fecdd3}',
            '.dossier-box.info{background:#f8fafc;border-color:#e2e8f0}',
            '.dossier-box.sea{background:#ecfeff;border-color:#a5f3fc}',
            '.dossier-box h3{font-size:.94rem;font-weight:800;margin:0 0 8px;color:#0f172a}',
            '.dossier-box.good h3{color:#166534}',
            '.dossier-box.warn h3{color:#92400e}',
            '.dossier-box.bad h3{color:#9f1239}',
            '.dossier-box.sea h3{color:#155e75}',
            '.dossier-list{margin:0;padding-left:18px;font-size:.88rem;line-height:1.7;color:#334155}',
            '.dossier-list li{margin-bottom:5px}',
            '.dossier-list li:last-child{margin-bottom:0}',
            '.dossier-cal-legend{display:flex;flex-wrap:wrap;gap:10px;font-size:.76rem;color:#64748b;font-weight:500}',
            '.dossier-cal-dot{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:middle}',
            '.dossier-cal-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin-top:8px}',
            '.dossier-cal-cell{border-radius:10px;padding:9px 6px;text-align:center;cursor:pointer;border:2px solid transparent;transition:transform .15s,border-color .15s}',
            '.dossier-cal-cell:hover,.dossier-cal-cell.active{transform:translateY(-2px);border-color:#2563eb}',
            '.dossier-cal-cell.lvl-best{background:#dcfce7;color:#14532d}',
            '.dossier-cal-cell.lvl-good{background:#e0f2fe;color:#0c4a6e}',
            '.dossier-cal-cell.lvl-fair{background:#fef9c3;color:#713f12}',
            '.dossier-cal-cell.lvl-avoid{background:#ffe4e6;color:#881337}',
            '.dossier-cal-m{font-weight:800;font-size:.9rem}',
            '.dossier-cal-t{font-size:.74rem;opacity:.9;margin-top:2px}',
            '.dossier-cal-tag{font-size:.69rem;font-weight:700;margin-top:3px;opacity:.92}',
            '.dossier-cal-detail{margin-top:10px;padding:11px 15px;border-radius:10px;background:#f8fafc;border-left:4px solid #2563eb;font-size:.88rem;color:#1e293b}',
            '.dossier-season-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}',
            '.dossier-season{border-radius:12px;padding:15px 17px;border:1px solid #e2e8f0}',
            '.dossier-season.off{background:#f0fdf4;border-color:#86efac}',
            '.dossier-season.peak{background:#fff7ed;border-color:#fdba74}',
            '.dossier-season-tag{display:inline-block;font-size:.74rem;font-weight:700;padding:2px 9px;border-radius:999px;margin-bottom:7px}',
            '.dossier-season.off .dossier-season-tag{background:#16a34a;color:#fff}',
            '.dossier-season.peak .dossier-season-tag{background:#ea580c;color:#fff}',
            '.dossier-season-line{font-size:.92rem;color:#0f172a;margin:3px 0;font-weight:700}',
            '.dossier-season-tip{font-size:.82rem;color:#475569;margin-top:7px;line-height:1.55}',
            '.dossier-compound-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}',
            '.dossier-compound{background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:15px 17px;display:flex;flex-direction:column;gap:7px}',
            '.dossier-compound-name{font-size:1.02rem;font-weight:800;color:#0f172a}',
            '.dossier-compound-dist{font-size:.77rem;color:#64748b}',
            '.dossier-pill-row{display:flex;flex-wrap:wrap;gap:5px}',
            '.dossier-pill{font-size:.72rem;font-weight:600;padding:2px 8px;border-radius:999px;background:#eff6ff;color:#1d4ed8}',
            '.dossier-c-meta{font-size:.83rem;color:#334155;line-height:1.55}',
            '.dossier-c-meta strong{color:#0f172a}',
            '.dossier-c-caveat{font-size:.79rem;color:#92400e;background:#fffbeb;padding:7px 10px;border-radius:8px;line-height:1.5}',
            '.dossier-portal-row{display:flex;flex-wrap:wrap;gap:7px;margin-top:auto;padding-top:8px;border-top:1px dashed #cbd5e1}',
            '.dossier-portal-btn{display:inline-flex;align-items:center;gap:4px;font-size:.77rem;font-weight:700;padding:6px 11px;border-radius:8px;text-decoration:none;transition:opacity .15s}',
            '.dossier-portal-btn:hover{opacity:.88;text-decoration:none}',
            '.dossier-portal-btn.ke{background:#2563eb;color:#fff}',
            '.dossier-portal-btn.anjuke{background:#16a34a;color:#fff}',
            '.dossier-portal-btn.amap{background:#fff;color:#334155;border:1px solid #cbd5e1}',
            '.dossier-market-grid{display:grid;grid-template-columns:1.1fr 1fr;gap:14px}',
            '.dossier-market-item{background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #f59e0b;border-radius:10px;padding:11px 13px;margin-bottom:9px}',
            '.dossier-market-item:last-child{margin-bottom:0}',
            '.dossier-price-table{width:100%;border-collapse:collapse;font-size:.84rem;background:#fff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden}',
            '.dossier-price-table td{padding:8px 11px;border-bottom:1px solid #f1f5f9}',
            '.dossier-price-table tr:last-child td{border-bottom:none}',
            '.dossier-price-table td:last-child{font-weight:700;color:#0f172a;text-align:right}',
            '.dossier-sim-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:13px 15px;margin-bottom:12px}',
            '.dossier-seg{display:inline-flex;background:#e2e8f0;padding:3px;border-radius:9px;gap:3px}',
            '.dossier-seg button{border:none;background:transparent;padding:6px 12px;border-radius:7px;font-size:.82rem;font-weight:700;color:#475569;cursor:pointer}',
            '.dossier-seg button.active{background:#fff;color:#1d4ed8;box-shadow:0 1px 4px rgba(15,23,42,.12)}',
            '.dossier-total-box{text-align:right}',
            '.dossier-total-num{font-size:1.5rem;font-weight:900;color:#1d4ed8;line-height:1.15}',
            '.dossier-total-save{font-size:.77rem;font-weight:700;color:#16a34a;margin-top:3px}',
            '.dossier-breakdown{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-bottom:14px}',
            '.dossier-bd-item{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:9px;text-align:center}',
            '.dossier-bd-k{font-size:.74rem;color:#64748b}',
            '.dossier-bd-v{font-size:.96rem;font-weight:800;color:#0f172a;margin-top:2px}',
            '.dossier-cuts-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}',
            '.dossier-cut{display:flex;align-items:flex-start;gap:10px;padding:11px 13px;border-radius:10px;border:1.5px solid #e2e8f0;background:#fff;cursor:pointer;transition:all .15s}',
            '.dossier-cut.checked{border-color:#16a34a;background:#f0fdf4}',
            '.dossier-cut input{margin-top:3px;width:16px;height:16px;accent-color:#16a34a;flex-shrink:0}',
            '.dossier-cut-title{font-size:.85rem;font-weight:700;color:#0f172a;line-height:1.45}',
            '.dossier-cut-save{display:inline-block;font-size:.74rem;font-weight:800;color:#15803d;background:#dcfce7;padding:1px 7px;border-radius:999px;margin-left:6px}',
            '.dossier-cut-detail{font-size:.77rem;color:#475569;margin-top:3px;line-height:1.5}',
            '.dossier-kv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}',
            '.dossier-kv{padding:11px 13px;border-radius:10px;background:#f8fafc;border:1px solid #f1f5f9}',
            '.dossier-kv-k{font-size:.77rem;font-weight:700;color:#64748b;margin-bottom:3px}',
            '.dossier-kv-v{font-size:.88rem;color:#1e293b;line-height:1.58}',
            '.dossier-hosp-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:11px}',
            '.dossier-hosp{background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #10b981;border-radius:10px;padding:12px 14px}',
            '.dossier-hosp-name{font-weight:800;color:#0f172a;font-size:.93rem}',
            '.dossier-hosp-area{display:inline-block;margin-top:4px;font-size:.74rem;color:#047857;background:#d1fae5;padding:2px 8px;border-radius:999px;font-weight:600}',
            '.dossier-hosp-note{font-size:.82rem;color:#475569;margin-top:5px;line-height:1.5}',
            '.dossier-dist-item{background:#fff;border-radius:10px;padding:11px 13px;margin-bottom:9px;border:1px solid rgba(15,23,42,.07)}',
            '.dossier-dist-item:last-child{margin-bottom:0}',
            '.dossier-dist-name{font-weight:700;color:#0f172a;font-size:.9rem;margin-bottom:3px}',
            '.dossier-dist-why{font-size:.83rem;color:#475569;line-height:1.55}',
            '.dossier-alt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}',
            '.dossier-alt-card{display:block;padding:13px 15px;border-radius:12px;border:1px solid #bfdbfe;background:#eff6ff;color:#1e3a8a;text-decoration:none;transition:transform .15s,box-shadow .15s}',
            '.dossier-alt-card:hover{transform:translateY(-2px);box-shadow:0 6px 16px rgba(37,99,235,.12);text-decoration:none}',
            '.dossier-alt-title{font-weight:800;font-size:.96rem;margin-bottom:3px}',
            '.dossier-alt-reason{font-size:.83rem;color:#334155;line-height:1.5}',
            '.dossier-note-bar{margin-top:11px;padding:10px 14px;border-radius:10px;background:#eff6ff;color:#1e40af;font-size:.85rem;line-height:1.6}',
            '.dossier-sources{margin-top:12px;font-size:.81rem;color:#64748b}',
            '.dossier-sources summary{cursor:pointer;font-weight:600;color:#475569}',
            '.unified-voice-card,.voice-example{background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 18px;margin-bottom:14px}',
            '.unified-voice-top{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px}',
            '.unified-voice-author{font-weight:800;font-size:.94rem;color:#0f172a}',
            '.unified-voice-badges{display:flex;flex-wrap:wrap;gap:6px}',
            '.unified-badge-src{font-size:.73rem;font-weight:700;color:#475569;background:#e2e8f0;padding:2px 8px;border-radius:999px}',
            '.unified-badge-rent{font-size:.73rem;font-weight:700;color:#1d4ed8;background:#dbeafe;padding:2px 9px;border-radius:999px}',
            '.unified-voice-line{font-size:.88rem;color:#334155;line-height:1.65;margin:5px 0 0}',
            '@media(max-width:768px){.dossier-two-col,.dossier-season-grid,.dossier-kv-grid,.dossier-market-grid,.dossier-cuts-grid{grid-template-columns:1fr}.dossier-cal-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.dossier-breakdown{grid-template-columns:repeat(2,minmax(0,1fr))}.dossier-card{padding:18px 14px}.dossier-total-box{text-align:left}}'
        ].join('');
        document.head.appendChild(style);
    }

    function levelText(level) {
        return { best: '极佳', good: '舒适', fair: '一般', avoid: '慎选' }[level] || '参考';
    }

    function splitHead(str) {
        var s = String(str || '');
        var idx = s.indexOf('（');
        return idx > 0 ? s.slice(0, idx) : s;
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

        var meta = document.getElementById('cityMeta');
        if (meta) {
            Array.prototype.slice.call(meta.querySelectorAll('.meta-item')).forEach(function (el) {
                var txt = el.textContent || '';
                if (txt.indexOf('参考月租') !== -1 || txt.indexOf('平均气温') !== -1) el.remove();
            });
            var pills = [
                (d.sea_access ? d.sea_access.label.split('（')[0] : ''),
                '🏠 淡季1居: ' + (d.rent_seasons ? d.rent_seasons.off_season.rent_1br : splitHead(d.living_cost.rent_1br_mature)),
                '🔥 供暖: ' + String(d.climate.heating || '').split('｜')[0],
                '⛰️ 海拔: ' + splitHead(d.climate.altitude),
                '🏥 本地医院: ' + (d.medical.tier3_hospitals ? d.medical.tier3_hospitals.length + ' 家' : '已核验')
            ].filter(Boolean);
            pills.forEach(function (text) {
                var div = document.createElement('div');
                div.className = 'meta-item';
                div.textContent = text;
                meta.appendChild(div);
            });
        }

        var header = document.querySelector('.city-header');
        if (header) {
            header.querySelectorAll('div').forEach(function (el) {
                if (!el.id && !el.className && (el.textContent || '').indexOf('城市评价：') !== -1) {
                    el.style.display = 'none';
                }
            });
        }

        var checkLink = document.getElementById('cityChecklistLink');
        if (checkLink && !document.getElementById('dossierAddCompareBtn')) {
            var wrap = checkLink.parentNode;
            wrap.style.display = 'flex';
            wrap.style.flexWrap = 'wrap';
            wrap.style.gap = '10px';

            var addBtn = document.createElement('button');
            addBtn.type = 'button';
            addBtn.id = 'dossierAddCompareBtn';
            addBtn.className = 'btn btn-outline';

            var goBtn = document.createElement('a');
            goBtn.id = 'dossierGoCompareBtn';
            goBtn.className = 'btn btn-primary';
            goBtn.style.background = '#0f766e';

            var canonicalId = Number(d.city_id);
            function syncCompareBtns() {
                var ids = getCompareIds();
                var inList = ids.indexOf(canonicalId) !== -1;
                addBtn.textContent = inList ? '✓ 已加入最终对比 · 点此移出' : '+ 加入最终待选对比';
                var altId = (d.alternatives && d.alternatives[0]) ? d.alternatives[0].city_id : 9;
                if (ids.length >= 2) {
                    goBtn.href = 'city-compare.html?ids=' + encodeURIComponent(ids.join(','));
                    goBtn.textContent = '⚔️ 去终极对比 · 已选 ' + ids.length + ' 城 →';
                } else {
                    var pair = ids.length === 1 && ids[0] !== canonicalId ? [ids[0], canonicalId] : [canonicalId, altId];
                    goBtn.href = 'city-compare.html?ids=' + encodeURIComponent(pair.join(','));
                    goBtn.textContent = '⚔️ 对比 ' + ((d.alternatives && d.alternatives[0]) ? d.alternatives[0].name : '其他城') + ' →';
                }
            }
            addBtn.addEventListener('click', function () {
                var ids = getCompareIds();
                var idx = ids.indexOf(canonicalId);
                if (idx !== -1) {
                    ids.splice(idx, 1);
                } else {
                    if (ids.length >= 4) ids.shift();
                    ids.push(canonicalId);
                    if (window.yijuTrack) window.yijuTrack('compare_add', canonicalId);
                }
                saveCompareIds(ids);
                syncCompareBtns();
            });
            goBtn.addEventListener('click', function () {
                if (window.yijuTrack) window.yijuTrack('compare_add', canonicalId);
            });
            var simJumpBtn = document.createElement('a');
            simJumpBtn.id = 'dossierSimJumpBtn';
            simJumpBtn.className = 'btn btn-outline';
            simJumpBtn.href = '#sec-cost';
            simJumpBtn.textContent = '🧮 算算月花费';
            syncCompareBtns();
            wrap.appendChild(simJumpBtn);
            wrap.appendChild(addBtn);
            wrap.appendChild(goBtn);
        }

        var ta = document.getElementById('reviewComment');
        if (ta) {
            ta.placeholder = '欢迎分享你的真实居住体验：住了几个月、实际月租多少、最满意哪一点、最劝退哪一点？帮助后来人少踩坑…';
        }
    }

    function softenLowRentForNonDossier(cityData) {
        if (!cityData || !(cityData.avg_rent > 0 && cityData.avg_rent < 400)) return;
        var meta = document.getElementById('cityMeta');
        if (!meta) return;
        meta.querySelectorAll('.meta-item').forEach(function (el) {
            if ((el.textContent || '').indexOf('参考月租') !== -1) {
                el.textContent = '💰 历史低价样本: ¥' + cityData.avg_rent + '/月 · 非成熟小区整租';
            }
        });
    }

    function mountUnifiedReviews(d) {
        var host = document.getElementById('communityVoicesList');
        if (!host || !Array.isArray(d.resident_voices) || !d.resident_voices.length) return;

        host.innerHTML = d.resident_voices.map(function (v) {
            return (d.voices_are_examples ? '<div class="voice-example">' : '<div class="unified-voice-card">')
                + '<div class="unified-voice-top">'
                +   '<div class="unified-voice-author">👤 ' + esc(v.author) + '</div>'
                +   '<div class="unified-voice-badges">'
                +     '<span class="unified-badge-rent">' + (d.voices_are_examples ? '' : '实租：') + esc(v.actual_rent) + '</span>'
                +     '<span class="unified-badge-src">' + (d.voices_are_examples ? '预算示例' : '实地调研整理') + '</span>'
                +   '</div>'
                + '</div>'
                + '<p class="unified-voice-line"><strong style="color:#15803d;">👍 最满意：</strong>' + esc(v.likes) + '</p>'
                + '<p class="unified-voice-line"><strong style="color:#be123c;">🧊 实话吐槽：</strong>' + esc(v.gripes) + '</p>'
                + '</div>';
        }).join('');

        var empty = document.getElementById('emptyReviews');
        if (empty) empty.style.display = 'none';

        var badge = document.getElementById('reviewsCountBadge');
        if (badge) {
            var v3Count = document.querySelectorAll('#v3RatingsList .v3-rv').length;
            var existingUserCount = document.querySelectorAll('#reviewsList .review-item').length;
            var total = v3Count + existingUserCount + (d.voices_are_examples ? 0 : d.resident_voices.length);
            badge.textContent = total + ' 条实住反馈';
            badge.style.display = 'inline-block';
        }

        // Collapse write-review form by default when real reviews are already visible; 1 click opens it
        var formWrap = document.getElementById('reviewFormWrap');
        if (formWrap && !formWrap.dataset.userToggled) {
            formWrap.style.display = 'none';
        }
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
        var cityLinks = buildPortalLinks(d.rental_portals, '');

        var compHtml = (d.recommended_compounds || []).map(function (c) {
            var links = buildPortalLinks(d.rental_portals, c.name);
            var tags = (c.tags || []).map(function (t) { return '<span class="dossier-pill">' + esc(t) + '</span>'; }).join('');
            return '<div class="dossier-compound">'
                + '<div><div class="dossier-compound-name">🏘️ ' + esc(c.name) + '</div><div class="dossier-compound-dist">' + esc(c.district) + '</div></div>'
                + '<div class="dossier-pill-row">' + tags + '</div>'
                + '<div class="dossier-c-meta"><strong>淡季参考：</strong>' + esc(c.rent_off) + '</div>'
                + '<div class="dossier-c-meta"><strong>旺季短租：</strong>' + esc(c.rent_peak) + '</div>'
                + '<div class="dossier-c-meta"><strong>看海/位置：</strong>' + esc(c.sea_distance) + '</div>'
                + '<div class="dossier-c-meta"><strong>附近菜场：</strong>' + esc(c.nearby_market) + '</div>'
                + '<div class="dossier-c-meta"><strong>核心优势：</strong>' + esc(c.pros) + '</div>'
                + '<div class="dossier-c-caveat">⚠️ 注意：' + esc(c.caveat) + '</div>'
                + '<div class="dossier-portal-row">'
                +   (links.ke ? '<a class="dossier-portal-btn ke" href="' + esc(links.ke) + '" target="_blank" rel="noopener noreferrer">🏠 贝壳看该小区在租</a>' : '')
                +   '<a class="dossier-portal-btn anjuke" href="' + esc(links.anjuke) + '" target="_blank" rel="noopener noreferrer">🏠 安居客查房源</a>'
                +   '<a class="dossier-portal-btn amap" href="' + esc(links.amap) + '" target="_blank" rel="noopener noreferrer">🗺️ 高德看周边</a>'
                + '</div>'
                + '</div>';
        }).join('');

        var marketsHtml = ((d.wet_markets && d.wet_markets.markets) || []).map(function (m) {
            return '<div class="dossier-market-item">'
                + '<div style="font-weight:800;color:#0f172a;font-size:.92rem;">🥬 ' + esc(m.name) + ' <span style="font-size:.75rem;color:#b45309;font-weight:600;">(' + esc(m.area) + ')</span></div>'
                + '<div style="font-size:.83rem;color:#475569;margin-top:3px;line-height:1.55;">' + esc(m.highlight) + '</div>'
                + '</div>';
        }).join('');

        var priceRows = ((d.wet_markets && d.wet_markets.price_examples) || []).map(function (p) {
            return '<tr><td>' + esc(p.item) + '</td><td>' + esc(p.price) + '</td></tr>';
        }).join('');

        var sim = d.cost_simulator;
        var cutsHtml = (sim && Array.isArray(sim.cost_cuts) ? sim.cost_cuts : []).map(function (cut, i) {
            return '<label class="dossier-cut" data-cut-idx="' + i + '">'
                + '<input type="checkbox" data-cut-save="' + esc(cut.saving_monthly) + '" />'
                + '<div><div class="dossier-cut-title">' + esc(cut.sacrifice) + '<span class="dossier-cut-save">省 ¥' + esc(cut.saving_monthly) + '/月</span></div>'
                + '<div class="dossier-cut-detail">' + esc(cut.detail) + '</div></div>'
                + '</label>';
        }).join('');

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
            // Sticky Quick-Jump Nav Bar
            + '<nav class="dossier-sticky-nav" id="dossierStickyNav" aria-label="城市档案快速导航">'
            + '  <a class="dossier-nav-pill active" href="#sec-overview">🧭 适住结论</a>'
            + '  <a class="dossier-nav-pill" href="#sec-cost">💰 房租与月花费</a>'
            + '  <a class="dossier-nav-pill" href="#sec-living">🏘️ 推荐小区与菜场</a>'
            + '  <a class="dossier-nav-pill" href="#sec-safety">🏥 医疗、供暖与交通</a>'
            + '  <a class="dossier-nav-pill" href="#reviewsSection">💬 真实居住评价</a>'
            + '</nav>'

            + '<div class="dossier-wrap">'
            // CHAPTER 1: 适住结论 + 爽点/劝退硬伤 + 1-12月适居日历
            + '<section class="dossier-card" id="sec-overview">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">🧭 适住结论与全年体感</h2>'
            + '    <span class="dossier-card-sub">' + esc(d.archetype) + '</span>'
            + '  </div>'
            + '  <div class="dossier-two-col">'
            + '    <div class="dossier-box good"><h3>✅ 最适合这几类人</h3><ul class="dossier-list">' + (d.best_for || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'
            + '    <div class="dossier-box warn"><h3>⚠️ 这类人群建议慎选</h3><ul class="dossier-list">' + (d.not_for || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'
            + '  </div>'
            + '  <div class="dossier-two-col" style="margin-top:12px;">'
            + '    <div class="dossier-box good"><h3>👍 让人想留下来的 3 个理由</h3><ul class="dossier-list">' + (d.honest_pros || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'
            + '    <div class="dossier-box bad"><h3>🧊 最容易劝退的 3 个硬伤</h3><ul class="dossier-list">' + (d.honest_cons || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'
            + '  </div>'
            + '  <div class="dossier-subhead">'
            + '    <span>📅 1–12 月适居日历</span>'
            + '    <div class="dossier-cal-legend">'
            + '      <span><i class="dossier-cal-dot" style="background:#dcfce7;border:1px solid #86efac"></i>极佳</span>'
            + '      <span><i class="dossier-cal-dot" style="background:#e0f2fe;border:1px solid #7dd3fc"></i>舒适</span>'
            + '      <span><i class="dossier-cal-dot" style="background:#fef9c3;border:1px solid #fde047"></i>一般</span>'
            + '      <span><i class="dossier-cal-dot" style="background:#ffe4e6;border:1px solid #fda4af"></i>慎选</span>'
            + '    </div>'
            + '  </div>'
            + '  <div class="dossier-cal-grid" id="dossierCalGrid">' + calCells + '</div>'
            + '  <div class="dossier-cal-detail" id="dossierCalDetail"><strong>' + esc(firstCal.month) + '月 · ' + esc(firstCal.temp) + '：</strong>' + esc(firstCal.note) + '</div>'
            + '</section>'

            // CHAPTER 2: 淡旺季房租 + 交互式月花费试算器 & 舍弃压缩成本
            + '<section class="dossier-card" id="sec-cost">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">💰 淡旺季房租与月花费</h2>'
            + '    <a class="dossier-portal-btn ' + (cityLinks.ke ? 'ke' : 'anjuke') + '" href="' + esc(cityLinks.ke || cityLinks.anjuke) + '" target="_blank" rel="noopener noreferrer">🔍 查全城实时在租房源 →</a>'
            + '  </div>'
            + (d.rent_seasons ? (
              '  <div class="dossier-season-grid">'
            + '    <div class="dossier-season off">'
            + '      <span class="dossier-season-tag">🟢 淡季长租｜' + esc(d.rent_seasons.off_season.months) + '</span>'
            + '      <div class="dossier-season-line">成熟1居：' + esc(d.rent_seasons.off_season.rent_1br) + '</div>'
            + '      <div class="dossier-season-line">成熟2居：' + esc(d.rent_seasons.off_season.rent_2br) + '</div>'
            + '      <div class="dossier-season-tip">' + esc(d.rent_seasons.off_season.tip) + '</div>'
            + '    </div>'
            + '    <div class="dossier-season peak">'
            + '      <span class="dossier-season-tag">🟠 旺季短租｜' + esc(d.rent_seasons.peak_season.months) + '</span>'
            + '      <div class="dossier-season-line">成熟1居：' + esc(d.rent_seasons.peak_season.rent_1br) + '</div>'
            + '      <div class="dossier-season-line">成熟2居：' + esc(d.rent_seasons.peak_season.rent_2br) + '</div>'
            + '      <div class="dossier-season-tip">' + esc(d.rent_seasons.peak_season.tip) + '</div>'
            + '    </div>'
            + '  </div>'
            + '  <div class="dossier-note-bar"><strong>⏰ 最佳签租省钱窗口期：</strong>' + esc(d.rent_seasons.best_sign_window) + '</div>'
            ) : '')
            + (sim ? (
              '  <div class="dossier-subhead"><span>🧮 旅居月花费试算</span><span class="dossier-card-sub">勾选愿意舍弃的项，实时压缩成本</span></div>'
            + '  <div class="dossier-sim-bar">'
            + '    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">'
            + '      <div class="dossier-seg" id="simPeopleSeg"><button type="button" data-people="1" class="active">单人旅居</button><button type="button" data-people="2">双人同行/夫妻</button></div>'
            + '      <div class="dossier-seg" id="simTierSeg"><button type="button" data-tier="comfort" class="active">舒适旅居档</button><button type="button" data-tier="frugal">省钱自煮档</button></div>'
            + '    </div>'
            + '    <div class="dossier-total-box"><div class="dossier-total-num" id="simTotalNum">¥0 / 月</div><div class="dossier-total-save" id="simTotalSave">勾选下方舍弃项，看看最多能省多少</div></div>'
            + '  </div>'
            + '  <div class="dossier-breakdown" id="simBreakdown"></div>'
            + '  <div class="dossier-cuts-grid" id="simCutsGrid">' + cutsHtml + '</div>'
            + '  <div class="dossier-note-bar"><strong>水电与取暖实话：</strong>' + esc(d.living_cost.utility_note) + '</div>'
            + '  <div class="dossier-sim-next" style="margin-top:14px;padding:14px 16px;border-radius:12px;background:#f0fdfa;border:1px solid #99f6e4;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">'
            + '    <div style="font-size:.88rem;font-weight:700;color:#115e59;">算完月花费，下一步直接做决定</div>'
            + '    <div style="display:flex;flex-wrap:wrap;gap:8px;">'
            + '      <a id="dossierSimCompareBtn" class="dossier-portal-btn ke" style="background:#0f766e;" href="city-compare.html?ids=' + encodeURIComponent(d.city_id + ',' + ((d.alternatives && d.alternatives[0]) ? d.alternatives[0].city_id : 9)) + '">⚔️ 带着预算去对比 ' + esc((d.alternatives && d.alternatives[0]) ? d.alternatives[0].name : '其他城') + ' →</a>'
            + '      <button type="button" id="dossierSimFavBtn" class="dossier-portal-btn amap" style="cursor:pointer;">⭐ 收藏这座城慢慢看</button>'
            + '    </div>'
            + '  </div>'
            ) : '')
            + '</section>'

            // CHAPTER 3: 住哪几个小区 + 看海选址 + 本地菜市场与买菜物价
            + '<section class="dossier-card" id="sec-living">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">🏘️ 推荐小区、看海选址与买菜物价</h2>'
            + '    <span class="dossier-card-sub">定好心仪小区后，直接点按钮看贝壳/安居客当前在租房源</span>'
            + '  </div>'
            + (d.sea_access ? '<div class="dossier-box sea" style="margin-bottom:16px;"><h3>' + esc(d.sea_access.label.split('（')[0]) + ' · 住哪里最方便</h3><p style="margin:0;font-size:.87rem;color:#164e63;line-height:1.65;">' + esc(d.sea_access.best_spots) + '</p></div>' : '')
            + (compHtml ? '<div class="dossier-compound-grid">' + compHtml + '</div>' : '')
            + (marketsHtml ? (
              '  <div class="dossier-subhead"><span>🥬 本地菜市场与日常物价</span><span class="dossier-card-sub">避开景区溢价，像本地人一样逛早市</span></div>'
            + '  <div class="dossier-market-grid">'
            + '    <div>' + marketsHtml + '</div>'
            + '    <div><table class="dossier-price-table"><tbody>' + priceRows + '</tbody></table></div>'
            + '  </div>'
            ) : '')
            + '</section>'

            // CHAPTER 4: 医疗、气候供暖、片区红黑榜、交通与平替城
            + '<section class="dossier-card" id="sec-safety">'
            + '  <div class="dossier-card-head">'
            + '    <h2 class="dossier-card-title">🏥 医疗、气候供暖、片区避坑与交通</h2>'
            + '    <span class="dossier-card-sub">退休长住最关键的安全底线与同预算平替选择</span>'
            + '  </div>'
            + '  <div class="dossier-kv-grid">'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">❄️ 1月 / ☀️ 7月均温</div><div class="dossier-kv-v">1月：' + esc(d.climate.jan_avg) + '<br>7月：' + esc(d.climate.jul_avg) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">🔥 集中供暖政策</div><div class="dossier-kv-v">' + esc(d.climate.heating) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">💧 湿度 / 风雪 / 回南天</div><div class="dossier-kv-v">' + esc(d.climate.humidity_wind) + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">⛰️ 海拔与空气质量</div><div class="dossier-kv-v">' + esc(d.climate.altitude) + '；' + esc(d.climate.air_quality) + '</div></div>'
            + '  </div>'
            + '  <div class="dossier-subhead"><span>🏥 本地医院与等级</span></div>'
            + '  <div class="dossier-hosp-list">' + hospHtml + '</div>'
            + '  <div class="dossier-two-col" style="margin-top:12px;">'
            + '    <div class="dossier-box info"><h3>💳 异地医保结算</h3><p style="margin:0;font-size:.84rem;color:#334155;line-height:1.6;">' + esc(d.medical.insurance_note) + '</p></div>'
            + '    <div class="dossier-box info"><h3>🚄 重症转诊大城方案</h3><p style="margin:0;font-size:.84rem;color:#334155;line-height:1.6;">' + esc(d.medical.referral_note) + '</p></div>'
            + '  </div>'
            + '  <div class="dossier-subhead"><span>🗺️ 居住片区红黑榜</span></div>'
            + '  <div class="dossier-two-col">'
            + '    <div class="dossier-box good"><h3>✅ 推荐长住片区</h3>' + recDistHtml + '</div>'
            + '    <div class="dossier-box bad"><h3>🚫 明确避坑片区</h3>' + avoidDistHtml + '</div>'
            + '  </div>'
            + '  <div class="dossier-subhead"><span>🚄 交通通达与日常烟火</span></div>'
            + '  <div class="dossier-kv-grid">'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">🚄 高铁通达</div><div class="dossier-kv-v">' + esc((d.transport && d.transport.high_speed_rail) || '市内及周边城际交通便捷') + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">✈️ 机场航线</div><div class="dossier-kv-v">' + esc((d.transport && d.transport.airport) || '可经周边枢纽机场通航全国主要城市') + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">🚌 市内出行</div><div class="dossier-kv-v">' + esc((d.transport && d.transport.local_transit) || '市区公交与步行骑行网络完善') + '</div></div>'
            + '    <div class="dossier-kv"><div class="dossier-kv-k">🍜 饮食与日常便利</div><div class="dossier-kv-v">' + esc(d.daily_life) + '</div></div>'
            + '  </div>'
            + (altHtml ? '<div class="dossier-subhead"><span>🔄 某个硬伤接受不了？换看这几座同预算平替城</span></div><div class="dossier-alt-grid">' + altHtml + '</div>' : '')
            + (srcHtml ? '<details class="dossier-sources"><summary>查看参考依据</summary><ul style="margin:6px 0 0;padding-left:18px;">' + srcHtml + '</ul></details>' : '')
            + '</section>'
            + '</div>';

        host.style.display = 'block';

        // Sticky nav click active state
        var nav = document.getElementById('dossierStickyNav');
        if (nav) {
            nav.addEventListener('click', function (e) {
                var a = e.target.closest('.dossier-nav-pill');
                if (!a) return;
                nav.querySelectorAll('.dossier-nav-pill').forEach(function (el) { el.classList.toggle('active', el === a); });
            });
        }

        // Interactive 1-12 month calendar
        var grid = document.getElementById('dossierCalGrid');
        var detail = document.getElementById('dossierCalDetail');
        if (grid && detail && Array.isArray(d.monthly_calendar)) {
            function selectMonth(idx) {
                var m = d.monthly_calendar[idx];
                if (!m) return;
                grid.querySelectorAll('.dossier-cal-cell').forEach(function (el) {
                    el.classList.toggle('active', Number(el.getAttribute('data-month-idx')) === idx);
                });
                detail.innerHTML = '<strong>' + esc(m.month) + '月 · ' + esc(m.temp) + ' · ' + esc(levelText(m.level)) + '：</strong>' + esc(m.note);
            }
            selectMonth(Math.max(0, Math.min(11, new Date().getMonth())));
            grid.addEventListener('click', function (e) {
                var cell = e.target.closest('.dossier-cal-cell');
                if (cell) selectMonth(Number(cell.getAttribute('data-month-idx')));
            });
        }

        // Interactive Cost Simulator
        if (sim) {
            var state = { people: 1, tier: 'comfort', checked: {} };
            var peopleSeg = document.getElementById('simPeopleSeg');
            var tierSeg = document.getElementById('simTierSeg');
            var cutsGrid = document.getElementById('simCutsGrid');
            var totalNum = document.getElementById('simTotalNum');
            var totalSave = document.getElementById('simTotalSave');
            var bdHost = document.getElementById('simBreakdown');

            function recalc() {
                var base = (sim.tiers && sim.tiers[state.tier]) || sim.tiers.comfort;
                var mult = state.people === 2 ? (sim.couple_multiplier || 1.48) : 1;
                var rent = Math.round(base.rent * (state.people === 2 ? 1.25 : 1));
                var food = Math.round(base.food * (state.people === 2 ? 1.85 : 1));
                var utility = Math.round(base.utility * (state.people === 2 ? 1.25 : 1));
                var transport = Math.round(base.transport * (state.people === 2 ? 1.5 : 1));
                var misc = Math.round(base.misc * mult);
                var rawTotal = rent + food + utility + transport + misc;

                var saved = 0;
                (sim.cost_cuts || []).forEach(function (c, i) {
                    if (state.checked[i]) saved += Math.round(c.saving_monthly * (state.people === 2 ? 1.2 : 1));
                });
                var floor = Math.round(rawTotal * 0.55);
                var finalTotal = Math.max(floor, rawTotal - saved);
                var actualSaved = rawTotal - finalTotal;

                totalNum.textContent = '¥' + finalTotal.toLocaleString() + ' / 月';
                totalSave.textContent = actualSaved > 0
                    ? '已通过舍弃项压缩 ¥' + actualSaved.toLocaleString() + '/月 · 原估 ¥' + rawTotal.toLocaleString()
                    : '勾选下方舍弃项，看看每月最多可压缩多少成本';

                bdHost.innerHTML = [
                    ['🏠 房租参考', rent],
                    ['🥬 买菜吃饭', food],
                    ['💡 水电物业', utility],
                    ['🚌 市内交通', transport],
                    ['🧾 医疗杂费', misc]
                ].map(function (pair) {
                    return '<div class="dossier-bd-item"><div class="dossier-bd-k">' + pair[0] + '</div><div class="dossier-bd-v">¥' + pair[1].toLocaleString() + '</div></div>';
                }).join('');
            }

            if (peopleSeg) peopleSeg.addEventListener('click', function (e) {
                var btn = e.target.closest('button');
                if (!btn) return;
                state.people = Number(btn.getAttribute('data-people')) || 1;
                peopleSeg.querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b === btn); });
                if (window.yijuTrack) window.yijuTrack('simulator_use', Number(d.city_id));
                recalc();
            });
            if (tierSeg) tierSeg.addEventListener('click', function (e) {
                var btn = e.target.closest('button');
                if (!btn) return;
                state.tier = btn.getAttribute('data-tier') || 'comfort';
                tierSeg.querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b === btn); });
                if (window.yijuTrack) window.yijuTrack('simulator_use', Number(d.city_id));
                recalc();
            });
            if (cutsGrid) cutsGrid.addEventListener('change', function (e) {
                var label = e.target.closest('.dossier-cut');
                if (!label) return;
                var idx = Number(label.getAttribute('data-cut-idx'));
                state.checked[idx] = e.target.checked;
                label.classList.toggle('checked', e.target.checked);
                if (window.yijuTrack) window.yijuTrack('simulator_use', Number(d.city_id));
                recalc();
            });
            var simCompareBtn = document.getElementById('dossierSimCompareBtn');
            if (simCompareBtn) simCompareBtn.addEventListener('click', function () {
                if (window.yijuTrack) window.yijuTrack('compare_add', Number(d.city_id));
            });
            var simFavBtn = document.getElementById('dossierSimFavBtn');
            if (simFavBtn) {
                if (typeof window.yijuIsFavoriteCity === 'function' && window.yijuIsFavoriteCity(d.city_id)) {
                    simFavBtn.textContent = '★ 已收藏这座城';
                }
                simFavBtn.addEventListener('click', function () {
                    if (typeof window.yijuToggleFavoriteCity === 'function') {
                        window.yijuToggleFavoriteCity();
                    }
                });
            }
            recalc();
        }
    }

    function normalizeProv(p) {
        return String(p || '').replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/g, '').trim();
    }

    function renderNonDossierFallback(cityData) {
        var host = document.getElementById('decisionDossierSection');
        if (!host || !cityData || !cityData.id) return Promise.resolve(null);
        var loadIdx = (window.yijuDossiers && typeof window.yijuDossiers.loadIndex === 'function')
            ? window.yijuDossiers.loadIndex().catch(function () { return null; })
            : Promise.resolve(null);
        return loadIdx.then(function (idx) {
            var all = (idx && Array.isArray(idx.cities)) ? idx.cities : [];
            var prov = normalizeProv(cityData.province);
            var sameProv = prov ? all.filter(function (c) {
                return Number(c.city_id) !== Number(cityData.id) && normalizeProv(c.province) === prov;
            }) : [];
            var picks = sameProv.slice(0, 3);
            var flagshipIds = [9, 1021, 1106, 1238, 1];
            if (picks.length < 3) {
                flagshipIds.forEach(function (fid) {
                    if (picks.length >= 3) return;
                    var found = all.find(function (c) { return Number(c.city_id) === fid; });
                    if (found && !picks.some(function (x) { return Number(x.city_id) === fid; })) {
                        picks.push(found);
                    }
                });
            }

            var avgRent = Number(cityData.avg_rent);
            var rentNotice = (Number.isFinite(avgRent) && avgRent >= 500)
                ? '本城目前展示历史参考月租 ¥' + avgRent + '/月，淡旺季与采暖物业口径仍在进一步实查中；建议结合实地核查清单与下方已实查样板城交叉对比。'
                : '本城成熟社区淡旺季月租仍在实查补充中，本站不展示未经核实的单点低价；建议先参考下方同省或热门已实查样板城的租金与生活成本，再做实地考察。';

            var cardsHtml = picks.map(function (c) {
                var cid = Number(c.city_id);
                var cmpHref = 'city-compare.html?ids=' + encodeURIComponent(cityData.id + ',' + cid);
                return '<div class="dossier-compound">'
                    + '<div><div class="dossier-compound-name">🧭 ' + esc(c.name) + '</div><div class="dossier-compound-dist">' + esc(c.province || '') + ' · ' + esc((c.archetype || '').split(/[（(]/)[0]) + '</div></div>'
                    + '<div class="dossier-c-meta"><strong>淡季实查一居：</strong>' + esc(c.off_rent_1br || '详见实查档案') + '</div>'
                    + '<div class="dossier-c-meta"><strong>1月 / 7月均温：</strong>' + esc(c.jan_avg || '—') + ' / ' + esc(c.jul_avg || '—') + '</div>'
                    + '<div class="dossier-portal-row">'
                    +   '<a class="dossier-portal-btn ke" style="background:#0f766e;" href="city-detail.html?id=' + encodeURIComponent(cid) + '">看实查档案 →</a>'
                    +   '<a class="dossier-portal-btn amap dossier-fallback-cmp" href="' + esc(cmpHref) + '">⚔️ 与本城对比</a>'
                    + '</div>'
                    + '</div>';
            }).join('');

            host.innerHTML = ''
                + '<div class="dossier-wrap">'
                + '<section class="dossier-card" id="sec-non-dossier-fallback">'
                + '  <div class="dossier-card-head">'
                + '    <h2 class="dossier-card-title">🧭 实查建档进展与同省平替参考</h2>'
                + '    <span class="dossier-card-sub">数据有口径，未实查项不猜不编</span>'
                + '  </div>'
                + '  <div class="dossier-note-bar" style="margin-top:0;margin-bottom:16px;"><strong>租金口径说明：</strong>' + esc(rentNotice) + '</div>'
                + (cardsHtml ? '<div class="dossier-subhead"><span>🔄 同省与热门已实查样板城参考</span></div><div class="dossier-compound-grid">' + cardsHtml + '</div>' : '')
                + '  <div style="margin-top:16px;display:flex;flex-wrap:wrap;gap:10px;">'
                + '    <button type="button" id="nonDossierFavBtn" class="dossier-portal-btn amap" style="cursor:pointer;">⭐ 收藏这座城</button>'
                + '    <a class="dossier-portal-btn ke" style="background:#0f766e;" href="recommend.html">🧭 30秒按预算和气候选城 →</a>'
                + '  </div>'
                + '</section>'
                + '</div>';
            host.style.display = 'block';

            host.querySelectorAll('.dossier-fallback-cmp').forEach(function (a) {
                a.addEventListener('click', function () {
                    if (window.yijuTrack) window.yijuTrack('compare_add', Number(cityData.id));
                });
            });
            var favBtn = document.getElementById('nonDossierFavBtn');
            if (favBtn) {
                if (typeof window.yijuIsFavoriteCity === 'function' && window.yijuIsFavoriteCity(cityData.id)) {
                    favBtn.textContent = '★ 已收藏这座城';
                }
                favBtn.addEventListener('click', function () {
                    if (typeof window.yijuToggleFavoriteCity === 'function') {
                        var nowFav = window.yijuToggleFavoriteCity();
                        favBtn.textContent = nowFav ? '★ 已收藏这座城' : '⭐ 收藏这座城';
                    }
                });
            }
            return null;
        });
    }

    window.renderCityDecisionDossier = function (cityData) {
        if (!cityData || !cityData.id) return Promise.resolve(null);
        injectStyles();
        return window.yijuDossiers.loadCity(cityData.id).catch(() => null).then(function (d) {
            if (!d) {
                softenLowRentForNonDossier(cityData);
                return renderNonDossierFallback(cityData);
            }
            upgradeHeaderWithDossier(cityData, d);
            renderDossierSection(cityData, d);
            mountUnifiedReviews(d);
            return d;
        });
    };
})();
