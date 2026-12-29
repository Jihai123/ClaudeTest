/* V3.0 Unified Bayesian Hybrid Rating, Photo Upload & Resident Voices Widget for Web */
(function () {
  const params = new URLSearchParams(window.location.search);
  const cityId = Number(params.get('id'));
  if (!cityId) return;

  function getClientId() {
    try {
      let cid = localStorage.getItem('yiju_v3_client_id');
      if (!cid) {
        cid = 'c_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem('yiju_v3_client_id', cid);
      }
      return cid;
    } catch (e) {
      return 'web_guest';
    }
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function injectStyles() {
    if (document.getElementById('yiju-v3-widget-style')) return;
    const st = document.createElement('style');
    st.id = 'yiju-v3-widget-style';
    st.textContent = `
      .v3-unified{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#26241F;margin-bottom:20px}
      .v3-card{background:#FFFFFF;border-radius:16px;box-shadow:0 2px 14px rgba(60,48,30,.07);border:1px solid #ECE5D9;padding:24px;margin-bottom:18px}
      .v3-top{display:flex;flex-wrap:wrap;gap:20px;align-items:center;justify-content:space-between}
      .v3-score-box{display:flex;align-items:center;gap:18px}
      .v3-ring{width:92px;height:92px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .v3-ring-in{width:76px;height:76px;border-radius:50%;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center}
      .v3-ring-num{font-size:30px;font-weight:700;color:#2E6B63;line-height:1}
      .v3-ring-lbl{font-size:12px;color:#8E887E;margin-top:3px}
      .v3-meta h3{font-size:19px;margin:0 0 6px;color:#26241F}
      .v3-meta p{margin:3px 0;font-size:14px;color:#5F5A52}
      .v3-meta b{color:#26241F}
      .v3-actions{display:flex;gap:10px;flex-wrap:wrap}
      .v3-btn{height:40px;padding:0 16px;border-radius:999px;font-size:14px;font-weight:600;cursor:pointer;border:1px solid #ECE5D9;background:#FBF8F3;color:#26241F}
      .v3-btn.pri{background:#2E6B63;color:#fff;border-color:#2E6B63}
      .v3-btn.warm{background:#F7EADF;color:#C27A4E;border-color:#E7CBB5}
      .v3-dims{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-top:16px}
      @media(max-width:640px){.v3-dims{grid-template-columns:repeat(3,1fr)}}
      .v3-dim{background:#FBF8F3;border-radius:12px;padding:10px 8px;text-align:center}
      .v3-dim b{display:block;font-size:18px;color:#2E6B63}
      .v3-dim span{font-size:12px;color:#8E887E}
      .v3-explain{margin-top:16px;padding:16px;border-radius:12px;background:#F6F2EA;display:none}
      .v3-explain.on{display:block}
      .v3-tiers{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0 0}
      @media(max-width:640px){.v3-tiers{grid-template-columns:1fr}}
      .v3-tier{background:#fff;border-radius:12px;padding:12px;text-align:center;border:1px solid #ECE5D9}
      .v3-tier b{display:block;font-size:22px;color:#2E6B63}
      .v3-tier span{font-size:13px;color:#5F5A52}
      .v3-form{display:none;margin-top:18px;padding-top:18px;border-top:1px solid #ECE5D9}
      .v3-form.on{display:block}
      .v3-meter{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#F6F2EA;border-radius:12px;margin-bottom:14px}
      .v3-meter b{font-size:20px;color:#C27A4E}
      .v3-row{margin-bottom:14px}
      .v3-row label{display:block;font-size:14px;font-weight:600;margin-bottom:8px;color:#26241F}
      .v3-chips{display:flex;flex-wrap:wrap;gap:8px}
      .v3-chip{height:34px;padding:0 14px;border-radius:999px;border:1px solid #ECE5D9;background:#fff;color:#5F5A52;font-size:13px;cursor:pointer}
      .v3-chip.on{background:#E3EEEA;border-color:#2E6B63;color:#2E6B63;font-weight:600}
      .v3-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      @media(max-width:640px){.v3-grid2{grid-template-columns:1fr}}
      .v3-inp,.v3-ta{width:100%;border:1px solid #DDD5C7;border-radius:10px;padding:10px 12px;font-size:14px;box-sizing:border-box;font-family:inherit;background:#fff}
      .v3-ta{min-height:92px;resize:vertical}
      .v3-stars-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px}
      .v3-star-item{background:#FBF8F3;border-radius:10px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center}
      .v3-star-btns button{border:none;background:none;font-size:20px;color:#D6CEC0;cursor:pointer;padding:0 2px}
      .v3-star-btns button.on{color:#C27A4E}
      .v3-photo-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
      .v3-photo-add{width:76px;height:76px;border-radius:10px;border:1.5px dashed #A88A5A;background:#FBF8F3;color:#A88A5A;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:12px;cursor:pointer}
      .v3-photo-thumb{position:relative;width:76px;height:76px;border-radius:10px;overflow:hidden;border:1px solid #ECE5D9}
      .v3-photo-thumb img{width:100%;height:100%;object-fit:cover}
      .v3-photo-del{position:absolute;right:2px;top:2px;width:20px;height:20px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;border:none;font-size:12px;cursor:pointer;line-height:20px;text-align:center;padding:0}
      .v3-list{display:flex;flex-direction:column;gap:14px;margin-bottom:16px}
      .v3-rv{background:#FFFFFF;border:1px solid #ECE5D9;border-radius:14px;padding:16px 18px;box-shadow:0 2px 10px rgba(60,48,30,.04)}
      .v3-rv-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
      .v3-badge{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;margin-left:6px;background:#FBF8F3;color:#5F5A52;border:1px solid #ECE5D9}
      .v3-badge.deep{background:#2E6B63;color:#fff;border-color:#2E6B63}
      .v3-badge.member{background:#E3EEEA;color:#2E6B63;border-color:transparent}
      .v3-badge.rent{background:#F7EADF;color:#C27A4E;border-color:transparent}
      .v3-rv-score{font-size:18px;font-weight:700;color:#2E6B63}
      .v3-rv-photos{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
      .v3-rv-photos img{width:96px;height:72px;object-fit:cover;border-radius:8px;cursor:pointer;border:1px solid #ECE5D9}
      .v3-msg{font-size:13px;color:#2E6B63;font-weight:600}
    `;
    document.head.appendChild(st);
  }

  function getMount() {
    let host = document.getElementById('v3UnifiedMount');
    if (host) {
      host.className = 'v3-unified';
      return host;
    }
    host = document.createElement('div');
    host.id = 'v3UnifiedMount';
    host.className = 'v3-unified';
    const reviewsBox = document.querySelector('#reviewsSection .reviews-section');
    if (reviewsBox) {
      reviewsBox.insertBefore(host, reviewsBox.firstChild);
    } else {
      document.body.appendChild(host);
    }
    return host;
  }

  const state = {
    relation: 'lived',
    duration: '',
    seasons: [],
    stars: { climate: 4, medical: 4, cost: 4, env: 4, amenities: 4 },
    district: '',
    rent: '',
    comment: '',
    photoUrls: [],
    uploading: false,
    showExplain: false,
    showForm: false,
    lastData: null
  };

  function syncUnifiedBadgeAndEmpty(v3RatingsCount) {
    const legacyCount = document.querySelectorAll('#reviewsList .review-item').length;
    const voiceCount = document.querySelectorAll('#communityVoicesList .unified-voice-card').length;
    const total = v3RatingsCount + legacyCount + voiceCount;
    const badge = document.getElementById('reviewsCountBadge');
    if (badge && total > 0) {
      badge.textContent = `${total} 条实住反馈`;
      badge.style.display = 'inline-block';
    }
    const emptyEl = document.getElementById('emptyReviews');
    if (emptyEl && total > 0) {
      emptyEl.style.display = 'none';
    }
    // Always keep retired legacy form hidden so users only see ONE unified V3 form
    const oldForm = document.getElementById('reviewFormWrap');
    if (oldForm) oldForm.style.display = 'none';
  }

  function calcLiveWeight() {
    const isLoggedIn = Boolean(localStorage.getItem('token'));
    if (state.relation === 'want') return { w: '0.00', label: '仅计入想去热度' };
    if (!isLoggedIn) return { w: '0.35', label: '游客住过或去过' };
    const district = (document.getElementById('v3District') || {}).value || '';
    const rent = Number((document.getElementById('v3Rent') || {}).value || 0);
    const comment = ((document.getElementById('v3Comment') || {}).value || '').trim();
    const ok = state.relation === 'lived' && state.duration && state.seasons.length > 0 &&
      district.trim() && rent > 0 && (comment.length >= 40 || state.photoUrls.length > 0);
    return ok ? { w: '1.80', label: '实住深度用户' } : { w: '1.00', label: '登录用户' };
  }

  function render(data) {
    state.lastData = data;
    const host = getMount();
    const v3 = data.v3_score || {};
    const ratings = data.ratings || [];
    const combined = Number(v3.combined_score || 7.5).toFixed(1);
    const obj = Number(v3.objective_score || 7.5).toFixed(1);
    const rep = v3.reputation_score != null ? Number(v3.reputation_score).toFixed(1) : '待积累';
    const pct = Math.max(10, Math.min(100, Number(combined) * 10));
    const dims = v3.dimensions || {};
    const isLoggedIn = Boolean(localStorage.getItem('token'));

    host.innerHTML = `
      <div class="v3-card">
        <div class="v3-top">
          <div class="v3-score-box">
            <div class="v3-ring" style="background:conic-gradient(#2E6B63 0 ${pct}%,#E3EEEA ${pct}% 100%)">
              <div class="v3-ring-in">
                <span class="v3-ring-num">${combined}</span>
                <span class="v3-ring-lbl">综合分</span>
              </div>
            </div>
            <div class="v3-meta">
              <h3>透明混合评分与实住口碑</h3>
              <p>客观五维 <b>${obj}</b> · 真实口碑 <b>${rep}</b></p>
              <p><b>${v3.lived_count || 0}</b> 人住过 · <b>${v3.visited_count || 0}</b> 人去过 · <b>${v3.want_count || 0}</b> 人想去 · 实住深度 <b>${v3.verified_resident_count || 0}</b> 位</p>
            </div>
          </div>
          <div class="v3-actions">
            <button type="button" class="v3-btn" id="v3BtnExplain">这个分数是怎么算的</button>
            <button type="button" class="v3-btn warm" id="v3BtnWant">♡ 想去</button>
            <button type="button" class="v3-btn pri" id="v3BtnOpenForm">${state.showForm ? '收起表单' : '我住过 / 去过，来打分'}</button>
          </div>
        </div>

        <div class="v3-dims">
          <div class="v3-dim"><b>${dims.climate ?? '--'}</b><span>气候</span></div>
          <div class="v3-dim"><b>${dims.medical ?? '--'}</b><span>医疗</span></div>
          <div class="v3-dim"><b>${dims.cost ?? '--'}</b><span>成本</span></div>
          <div class="v3-dim"><b>${dims.environment ?? '--'}</b><span>环境</span></div>
          <div class="v3-dim"><b>${dims.amenities ?? '--'}</b><span>配套</span></div>
        </div>

        <div class="v3-explain ${state.showExplain ? 'on' : ''}" id="v3ExplainBox">
          <p style="margin:0 0 10px;font-size:14px;color:#5F5A52">综合分由客观五维基准分与贝叶斯平滑后的真实口碑共同决定，样本少时向基准收敛防止刷分带偏；点「想去」仅计入热度，不影响分数。</p>
          <div class="v3-tiers">
            <div class="v3-tier"><b>0.35</b><span>游客住过或去过</span></div>
            <div class="v3-tier"><b>1.00</b><span>登录用户真实评价</span></div>
            <div class="v3-tier"><b style="color:#C27A4E">1.80</b><span>实住深度用户 · 填时长季节片区月租与40字点评或实拍</span></div>
          </div>
        </div>

        <div class="v3-form ${state.showForm ? 'on' : ''}" id="v3FormBox">
          <div class="v3-meter">
            <span>当前评价权重 · <span id="v3WeightLbl">${isLoggedIn ? '登录用户' : '游客住过或去过'}</span></span>
            <b id="v3WeightVal">${isLoggedIn ? '1.00' : '0.35'}</b>
          </div>

          <div class="v3-row">
            <label>你和这座城市的关系</label>
            <div class="v3-chips" id="v3RelChips">
              <button type="button" class="v3-chip ${state.relation === 'lived' ? 'on' : ''}" data-rel="lived">住过</button>
              <button type="button" class="v3-chip ${state.relation === 'visited' ? 'on' : ''}" data-rel="visited">去过</button>
            </div>
          </div>

          <div class="v3-row">
            <label>五项真实打分</label>
            <div class="v3-stars-grid">
              ${[['climate', '气候体感'], ['medical', '医疗就医'], ['cost', '生活成本'], ['env', '空气环境'], ['amenities', '生活配套']].map(([k, lbl]) => `
                <div class="v3-star-item">
                  <span>${lbl}</span>
                  <div class="v3-star-btns" data-dim="${k}">
                    ${[1, 2, 3, 4, 5].map(n => `<button type="button" data-val="${n}" class="${state.stars[k] >= n ? 'on' : ''}">★</button>`).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="v3-grid2">
            <div class="v3-row">
              <label>居住时长</label>
              <div class="v3-chips" id="v3DurChips">
                ${['1个月内', '1-3个月', '3-6个月', '半年以上'].map(d => `<button type="button" class="v3-chip ${state.duration === d ? 'on' : ''}" data-dur="${d}">${d}</button>`).join('')}
              </div>
            </div>
            <div class="v3-row">
              <label>居住季节</label>
              <div class="v3-chips" id="v3SeasonChips">
                ${['春', '夏', '秋', '冬'].map(s => `<button type="button" class="v3-chip ${state.seasons.includes(s) ? 'on' : ''}" data-s="${s}">${s}</button>`).join('')}
              </div>
            </div>
          </div>

          <div class="v3-grid2">
            <div class="v3-row">
              <label>常住片区或小区</label>
              <input id="v3District" class="v3-inp" value="${esc(state.district)}" placeholder="例如 环翠区国际海水浴场" />
            </div>
            <div class="v3-row">
              <label>当时参考月租</label>
              <input id="v3Rent" class="v3-inp" type="number" value="${esc(state.rent)}" placeholder="例如 1600" />
            </div>
          </div>

          <div class="v3-row">
            <label>真实优缺点感受</label>
            <textarea id="v3Comment" class="v3-ta" placeholder="写清最满意的地方和真实槽点，登录后满 40 字或附实拍图且填全时长与月租即可升级 1.80 实住权重，无需合同和证件">${esc(state.comment)}</textarea>
          </div>

          <div class="v3-row">
            <label>上传当地实拍图</label>
            <div class="v3-photo-row">
              ${state.photoUrls.map((u, idx) => `
                <div class="v3-photo-thumb">
                  <img src="${esc(u)}" alt="实拍图">
                  <button type="button" class="v3-photo-del" data-idx="${idx}">×</button>
                </div>
              `).join('')}
              ${state.photoUrls.length < 6 ? `
                <label class="v3-photo-add">
                  <span style="font-size:22px;line-height:1">${state.uploading ? '…' : '+'}</span>
                  <span>${state.uploading ? '上传中' : '添加实拍'}</span>
                  <input type="file" id="v3PhotoInput" accept="image/*" multiple style="display:none" />
                </label>
              ` : ''}
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
            <button type="button" class="v3-btn pri" id="v3SubmitBtn">提交真实评价</button>
            <span id="v3SubmitMsg" class="v3-msg"></span>
          </div>
        </div>
      </div>

      <div id="v3RatingsList" class="v3-list">
        ${ratings.map(r => `
          <div class="v3-rv">
            <div class="v3-rv-head">
              <div>
                <b>${esc(r.author_name)}</b>
                <span class="v3-badge ${r.tier === 'verified_resident' ? 'deep' : (r.tier === 'user_member' ? 'member' : '')}">
                  ${r.tier === 'verified_resident' ? '实住深度 · 1.80' : (r.tier === 'user_member' ? '登录用户 · 1.00' : '游客实历 · 0.35')}
                </span>
                ${r.stay_duration ? `<span class="v3-badge">${esc(r.stay_duration)}</span>` : ''}
                ${r.stay_seasons && r.stay_seasons.length ? `<span class="v3-badge">${esc(r.stay_seasons.join('/'))}</span>` : ''}
                ${r.district_name ? `<span class="v3-badge">${esc(r.district_name)}</span>` : ''}
                ${r.actual_rent ? `<span class="v3-badge rent">实租 ¥${esc(r.actual_rent)}/月</span>` : ''}
              </div>
              <span class="v3-rv-score">${Number(r.overall_score).toFixed(1)} 分</span>
            </div>
            ${r.comment ? `<p style="margin:10px 0 0;font-size:14px;line-height:1.7;color:#26241F">${esc(r.comment)}</p>` : ''}
            ${r.photo_urls && r.photo_urls.length ? `
              <div class="v3-rv-photos">
                ${r.photo_urls.map(u => `<img src="${esc(u)}" alt="实住实拍" data-zoom="${esc(u)}">`).join('')}
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
    `;

    syncUnifiedBadgeAndEmpty(ratings.length);

    const refreshMeter = () => {
      const m = calcLiveWeight();
      const vEl = document.getElementById('v3WeightVal');
      const lEl = document.getElementById('v3WeightLbl');
      if (vEl) vEl.textContent = m.w;
      if (lEl) lEl.textContent = m.label;
    };

    document.getElementById('v3BtnExplain').onclick = () => {
      state.showExplain = !state.showExplain;
      document.getElementById('v3ExplainBox').classList.toggle('on', state.showExplain);
    };

    const toggleForm = () => {
      state.showForm = !state.showForm;
      document.getElementById('v3FormBox').classList.toggle('on', state.showForm);
      document.getElementById('v3BtnOpenForm').textContent = state.showForm ? '收起表单' : '我住过 / 去过，来打分';
      refreshMeter();
    };
    document.getElementById('v3BtnOpenForm').onclick = toggleForm;
    window.toggleReviewForm = () => {
      if (!state.showForm) toggleForm();
      const sec = document.getElementById('reviewsSection');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    document.getElementById('v3BtnWant').onclick = async () => {
      await submitPayload({ relation: 'want' });
    };

    host.querySelectorAll('#v3RelChips .v3-chip').forEach(btn => {
      btn.onclick = () => {
        state.relation = btn.dataset.rel;
        host.querySelectorAll('#v3RelChips .v3-chip').forEach(b => b.classList.toggle('on', b === btn));
        refreshMeter();
      };
    });
    host.querySelectorAll('#v3DurChips .v3-chip').forEach(btn => {
      btn.onclick = () => {
        state.duration = state.duration === btn.dataset.dur ? '' : btn.dataset.dur;
        host.querySelectorAll('#v3DurChips .v3-chip').forEach(b => b.classList.toggle('on', b.dataset.dur === state.duration));
        refreshMeter();
      };
    });
    host.querySelectorAll('#v3SeasonChips .v3-chip').forEach(btn => {
      btn.onclick = () => {
        const s = btn.dataset.s;
        state.seasons = state.seasons.includes(s) ? state.seasons.filter(x => x !== s) : [...state.seasons, s];
        btn.classList.toggle('on', state.seasons.includes(s));
        refreshMeter();
      };
    });
    host.querySelectorAll('.v3-star-btns').forEach(box => {
      const dim = box.dataset.dim;
      box.querySelectorAll('button').forEach(b => {
        b.onclick = () => {
          state.stars[dim] = Number(b.dataset.val);
          box.querySelectorAll('button').forEach(x => x.classList.toggle('on', Number(x.dataset.val) <= state.stars[dim]));
        };
      });
    });

    const dEl = document.getElementById('v3District');
    if (dEl) dEl.addEventListener('input', () => { state.district = dEl.value; refreshMeter(); });
    const rEl = document.getElementById('v3Rent');
    if (rEl) rEl.addEventListener('input', () => { state.rent = rEl.value; refreshMeter(); });
    const cEl = document.getElementById('v3Comment');
    if (cEl) cEl.addEventListener('input', () => { state.comment = cEl.value; refreshMeter(); });

    // Real photo upload via POST /api/upload
    const photoInput = document.getElementById('v3PhotoInput');
    if (photoInput) {
      photoInput.onchange = async (e) => {
        const files = Array.from(e.target.files || []).slice(0, 6 - state.photoUrls.length);
        if (!files.length) return;
        state.uploading = true;
        render(state.lastData);
        try {
          for (const file of files) {
            const fd = new FormData();
            fd.append('image', file);
            const r = await fetch('/api/upload', { method: 'POST', body: fd });
            const j = await r.json();
            if (r.ok && j.success && j.url) {
              state.photoUrls.push(j.url);
            }
          }
        } catch (err) {
          if (typeof window.showNotification === 'function') window.showNotification('图片上传失败，请重试', 'error');
        } finally {
          state.uploading = false;
          render(state.lastData);
          refreshMeter();
        }
      };
    }

    host.querySelectorAll('.v3-photo-del').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.idx);
        state.photoUrls = state.photoUrls.filter((_, i) => i !== idx);
        render(state.lastData);
      };
    });

    host.querySelectorAll('.v3-rv-photos img').forEach(img => {
      img.onclick = () => {
        const url = img.dataset.zoom;
        if (typeof window.openLightbox === 'function') window.openLightbox(url);
        else window.open(url, '_blank');
      };
    });

    document.getElementById('v3SubmitBtn').onclick = async () => {
      await submitPayload({
        relation: state.relation,
        climate_score: state.stars.climate,
        medical_score: state.stars.medical,
        cost_score: state.stars.cost,
        env_score: state.stars.env,
        amenities_score: state.stars.amenities,
        stay_duration: state.duration,
        stay_seasons: state.seasons,
        district_name: (document.getElementById('v3District') || {}).value || '',
        actual_rent: Number((document.getElementById('v3Rent') || {}).value || 0) || null,
        comment: (document.getElementById('v3Comment') || {}).value || '',
        photo_urls: state.photoUrls
      });
    };
  }

  async function submitPayload(payload) {
    const msgEl = document.getElementById('v3SubmitMsg');
    try {
      const headers = { 'Content-Type': 'application/json' };
      const token = localStorage.getItem('token');
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/cities/${cityId}/v3-rating`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...payload, client_id: getClientId() })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '提交失败');
      if (payload.relation === 'want') {
        if (typeof window.showNotification === 'function') window.showNotification('已记入想去热度', 'success');
      } else {
        state.showForm = false;
        state.district = '';
        state.rent = '';
        state.comment = '';
        state.photoUrls = [];
        if (typeof window.showNotification === 'function') {
          window.showNotification(`感谢分享！当前权重 ${json.weight_coeff}，已实时更新综合分与列表`, 'success');
        } else if (msgEl) {
          msgEl.textContent = `已提交，权重 ${json.weight_coeff}`;
        }
      }
      await loadAndRender();
    } catch (err) {
      if (msgEl) msgEl.textContent = err.message || '提交失败';
    }
  }

  async function loadAndRender() {
    try {
      const res = await fetch(`/api/cities/${cityId}/v3-ratings`);
      if (!res.ok) return;
      const data = await res.json();
      render(data);
    } catch (e) {}
  }

  injectStyles();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadAndRender);
  } else {
    loadAndRender();
  }
})();
