/* V3.0 Bayesian Hybrid Rating & Structured Resident Proof Widget for Web */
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
      .v3-shell{max-width:1120px;margin:24px auto;padding:0 16px;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#26241F}
      .v3-card{background:#FFFFFF;border-radius:16px;box-shadow:0 2px 14px rgba(60,48,30,.07);border:1px solid #ECE5D9;padding:24px;margin-bottom:20px}
      .v3-top{display:flex;flex-wrap:wrap;gap:20px;align-items:center;justify-content:space-between}
      .v3-score-box{display:flex;align-items:center;gap:18px}
      .v3-ring{width:92px;height:92px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .v3-ring-in{width:76px;height:76px;border-radius:50%;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center}
      .v3-ring-num{font-size:30px;font-weight:700;color:#2E6B63;line-height:1}
      .v3-ring-lbl{font-size:12px;color:#8E887E;margin-top:3px}
      .v3-meta h3{font-size:20px;margin:0 0 6px;color:#26241F}
      .v3-meta p{margin:3px 0;font-size:14px;color:#5F5A52}
      .v3-meta b{color:#26241F}
      .v3-actions{display:flex;gap:10px;flex-wrap:wrap}
      .v3-btn{height:42px;padding:0 18px;border-radius:999px;font-size:14px;font-weight:600;cursor:pointer;border:1px solid #ECE5D9;background:#FBF8F3;color:#26241F}
      .v3-btn.pri{background:#2E6B63;color:#fff;border-color:#2E6B63}
      .v3-btn.warm{background:#F7EADF;color:#C27A4E;border-color:#E7CBB5}
      .v3-dims{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-top:18px}
      @media(max-width:640px){.v3-dims{grid-template-columns:repeat(3,1fr)}}
      .v3-dim{background:#FBF8F3;border-radius:12px;padding:12px 8px;text-align:center}
      .v3-dim b{display:block;font-size:18px;color:#2E6B63}
      .v3-dim span{font-size:12px;color:#8E887E}
      .v3-explain{margin-top:16px;padding:16px;border-radius:12px;background:#F6F2EA;display:none}
      .v3-explain.on{display:block}
      .v3-tiers{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}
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
      .v3-inp,.v3-ta{width:100%;border:1px solid #DDD5C7;border-radius:10px;padding:10px 12px;font-size:14px;box-sizing:border-box;font-family:inherit}
      .v3-ta{min-height:92px;resize:vertical}
      .v3-stars-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px}
      .v3-star-item{background:#FBF8F3;border-radius:10px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center}
      .v3-star-btns button{border:none;background:none;font-size:20px;color:#D6CEC0;cursor:pointer;padding:0 2px}
      .v3-star-btns button.on{color:#C27A4E}
      .v3-list{margin-top:16px;display:flex;flex-direction:column;gap:12px}
      .v3-rv{background:#FBF8F3;border:1px solid #ECE5D9;border-radius:12px;padding:14px 16px}
      .v3-rv-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
      .v3-badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;margin-left:6px;background:#E3EEEA;color:#2E6B63}
      .v3-badge.deep{background:#2E6B63;color:#fff}
      .v3-rv-score{font-size:18px;font-weight:700;color:#2E6B63}
      .v3-msg{font-size:13px;margin-top:10px;color:#2E6B63;font-weight:600}
    `;
    document.head.appendChild(st);
  }

  function createMount() {
    let host = document.getElementById('yiju-v3-rating-root');
    if (host) return host;
    host = document.createElement('section');
    host.id = 'yiju-v3-rating-root';
    host.className = 'v3-shell';
    const reviewsEl = document.getElementById('reviewsSection') || document.querySelector('.reviews-section');
    if (reviewsEl && reviewsEl.parentNode) {
      reviewsEl.parentNode.insertBefore(host, reviewsEl);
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
    showExplain: false,
    showForm: false
  };

  function calcLiveWeight() {
    const isLoggedIn = Boolean(localStorage.getItem('token'));
    if (state.relation === 'want') return { w: '0.00', label: '仅计入想去热度' };
    if (!isLoggedIn) return { w: '0.35', label: '游客住过或去过' };
    const district = (document.getElementById('v3District') || {}).value || '';
    const rent = Number((document.getElementById('v3Rent') || {}).value || 0);
    const comment = ((document.getElementById('v3Comment') || {}).value || '').trim();
    const ok = state.relation === 'lived' && state.duration && state.seasons.length > 0 && district.trim() && rent > 0 && comment.length >= 40;
    return ok ? { w: '1.80', label: '实住深度用户' } : { w: '1.00', label: '登录用户' };
  }

  function render(data) {
    const host = createMount();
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
              <h3>透明混合评分与过来人实住口碑</h3>
              <p>客观五维 <b>${obj}</b> · 真实口碑 <b>${rep}</b></p>
              <p><b>${v3.lived_count || 0}</b> 人住过 · <b>${v3.visited_count || 0}</b> 人去过 · <b>${v3.want_count || 0}</b> 人想去 · 实住深度 <b>${v3.verified_resident_count || 0}</b> 位</p>
            </div>
          </div>
          <div class="v3-actions">
            <button type="button" class="v3-btn" id="v3BtnExplain">这个分数是怎么算的</button>
            <button type="button" class="v3-btn warm" id="v3BtnWant">♡ 想去</button>
            <button type="button" class="v3-btn pri" id="v3BtnOpenForm">我住过 / 去过，来打分</button>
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
          <p style="margin:0 0 10px;font-size:14px;color:#5F5A52">综合分由客观五维基准分与贝叶斯平滑后的真实口碑共同决定。样本少时向基准收敛，防止少数评价带偏分数；点「想去」仅计入热度，不影响分数。</p>
          <div class="v3-tiers">
            <div class="v3-tier"><b>0.35</b><span>游客住过或去过</span></div>
            <div class="v3-tier"><b>1.00</b><span>登录用户真实评价</span></div>
            <div class="v3-tier"><b style="color:#C27A4E">1.80</b><span>实住深度用户 · 填时长季节片区月租与40字点评</span></div>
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
              <input id="v3District" class="v3-inp" placeholder="例如 环翠区国际海水浴场" />
            </div>
            <div class="v3-row">
              <label>当时参考月租</label>
              <input id="v3Rent" class="v3-inp" type="number" placeholder="例如 1600" />
            </div>
          </div>

          <div class="v3-row">
            <label>真实优缺点感受</label>
            <textarea id="v3Comment" class="v3-ta" placeholder="写清优点和槽点，登录后满 40 字且填全时长与月租即可升级 1.80 实住权重，无需上传合同或证件"></textarea>
          </div>

          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
            <button type="button" class="v3-btn pri" id="v3SubmitBtn">提交真实评分</button>
            <span id="v3SubmitMsg" class="v3-msg"></span>
          </div>
        </div>

        ${ratings.length ? `
          <div class="v3-list">
            ${ratings.slice(0, 8).map(r => `
              <div class="v3-rv">
                <div class="v3-rv-head">
                  <div>
                    <b>${esc(r.author_name)}</b>
                    <span class="v3-badge ${r.tier === 'verified_resident' ? 'deep' : ''}">
                      ${r.tier === 'verified_resident' ? '实住深度 · 1.80' : (r.tier === 'user_member' ? '登录用户 · 1.00' : '游客实历 · 0.35')}
                    </span>
                    ${r.stay_duration ? `<span class="v3-badge">${esc(r.stay_duration)}</span>` : ''}
                    ${r.district_name ? `<span class="v3-badge">${esc(r.district_name)}</span>` : ''}
                    ${r.actual_rent ? `<span class="v3-badge">月租 ¥${esc(r.actual_rent)}</span>` : ''}
                  </div>
                  <span class="v3-rv-score">${Number(r.overall_score).toFixed(1)} 分</span>
                </div>
                ${r.comment ? `<p style="margin:8px 0 0;font-size:14px;line-height:1.65;color:#26241F">${esc(r.comment)}</p>` : ''}
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;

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
    document.getElementById('v3BtnOpenForm').onclick = () => {
      state.showForm = !state.showForm;
      document.getElementById('v3FormBox').classList.toggle('on', state.showForm);
      refreshMeter();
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

    ['v3District', 'v3Rent', 'v3Comment'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', refreshMeter);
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
        comment: (document.getElementById('v3Comment') || {}).value || ''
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
        if (typeof window.showNotification === 'function') {
          window.showNotification(`感谢打分！当前权重 ${json.weight_coeff}，已实时更新综合分`, 'success');
        } else if (msgEl) {
          msgEl.textContent = `已提交（权重 ${json.weight_coeff}）`;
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
