(function () {
  'use strict';
  const ink = '#26241F', blue = '#2E6B63', mint = '#D7EFE8', muted = '#5F5A52';
  const colors = ['#2E6B63', '#C27A4E', '#3F7E93'];

  function score(c) {
    const n = Number(c.calibrated_score || c.match_score || c.layflat_score || c.overall_score || c.world_score);
    if (!(n > 0 && isFinite(n))) return '—';
    return (n > 10 ? n / 10 : n).toFixed(1);
  }
  function rent(c) {
    if (c && c.rent_range_label && !/待实查/.test(c.rent_range_label)) return c.rent_range_label;
    return c.avg_rent >= 500 && isFinite(c.avg_rent) ? '参考 ¥' + c.avg_rent + '/月' : '实租详见档案';
  }
  function temp(c) {
    return c.avg_temp != null && c.avg_temp !== '' && isFinite(c.avg_temp) ? c.avg_temp + '℃' : '暂无';
  }

  function render(cities, labels, compare, qr) {
    const canvas = document.createElement('canvas');
    canvas.width = 750;
    canvas.height = 1280;
    const ctx = canvas.getContext('2d');
    function box(x, y, w, h, r, color) {
      r = Math.min(r, w / 2, h / 2);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x+w, y, x+w, y+h, r);
      ctx.arcTo(x+w, y+h, x, y+h, r);
      ctx.arcTo(x, y+h, x, y, r);
      ctx.arcTo(x, y, x+w, y, r);
      ctx.fill();
    }
    function text(value, x, y, size, color, width, align, weight) {
      ctx.textAlign = align || 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.font = (weight || 700) + ' ' + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      let s = String(value);
      if (ctx.measureText(s).width > width * 1.2) {
        while (s.length && ctx.measureText(s + '…').width > width) s = s.slice(0, -1);
        s += '…';
      }
      ctx.fillText(s, x, y, width);
    }
    function pill(s, x, y, w, bg, fg, size) {
      box(x, y, w, 52, 26, bg);
      text(s, x+w/2, y+26, size || 24, fg, w-24, 'center');
    }
    const bg = ctx.createLinearGradient(0, 0, 750, 1180);
    bg.addColorStop(0, '#1D4943');
    bg.addColorStop(.48, '#2E6B63');
    bg.addColorStop(1, '#1B3F3A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 750, 1280);
    for (let r = 64; r < 360; r += 32) {
      ctx.beginPath();
      ctx.arc(706, 52, r, 0, Math.PI*2);
      ctx.strokeStyle = 'rgba(215,239,232,.16)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    box(48, 52, 28, 28, 14, mint);
    box(57, 61, 10, 10, 5, ink);
    text(compare ? '宜居城市 · 多维对比报告' : '宜居城市 · 30秒选城报告', 90, 67, 27, mint, 600);
    text(compare ? '2026 宜居城市硬核 PK' : '我的天选宜居城市', 46, 151, 62, '#fff', 665);
    const prefs = ['budget','climate','preference'].map(k => labels[k]).filter(Boolean);
    text(compare ? '城市评分与四项生活指标  /  10 分制' : prefs.join('  ·  ') || '从生活成本到四季体感，找到心仪的家', 50, 222, 25, '#dbe8ff', 650, 'left', 500);

    function recommend() {
      const hero = cities[0];
      const match = 92 + Math.round(Math.min(10, Number(score(hero)) || 0) / 2);
      box(36, 268, 678, 454, 34, '#fff');
      pill('TOP 01', 70, 302, 142, '#ffdf86', ink);
      pill('评分 ' + score(hero) + ' / 10', 450, 302, 230, '#edf1ff', blue);
      text(hero.display_name || hero.name, 70, 422, 76, ink, 343);
      text(hero.province || hero.country || '', 74, 490, 26, muted, 330);
      text('匹配度 ' + match + '%', 680, 422, 39, blue, 248, 'right');
      box(448, 467, 230, 13, 7, '#e5eaf7');
      box(448, 467, 230*match/100, 13, 7, blue);
      text('根据评分估算', 678, 503, 19, muted, 225, 'right', 400);
      const reasons = Array.isArray(hero.match_reasons) ? hero.match_reasons.slice(0,3) : [];
      const tags = reasons.length ? reasons : prefs.length ? prefs : ['宜居候选'];
      const slot = 620 / tags.length;
      tags.forEach((reason, i) => {
        const label = String(reason).replace(/^参考月租.*，符合/, '符合').replace(/，年均温.*/, '');
        pill(label, 70+slot*i, 536, slot-10, '#e4f9f4', '#006960', 21);
      });
      [rent(hero), temp(hero)].forEach((s,i) => {
        text(i ? '年均气温' : '参考月租', 74+i*310, 652, 23, muted, 100);
        text(s, 182+i*310, 652, 31, ink, 180);
      });
      if (cities.length === 1) {
        text('实地看城小贴士', 64, 811, 34, mint, 610);
        text('试住几天，走一遍从家到菜场、医院的路。', 64, 883, 29, '#fff', 630);
      }
      cities.slice(1).forEach((c,i) => {
        const y = 742+i*144;
        box(36, y, 678, 128, 24, '#f6f8ff');
        text('0'+(i+2), 68, y+64, 39, blue, 56);
        text(c.display_name || c.name, 146, y+42, 34, ink, 230);
        text(c.province || c.country || '', 146, y+90, 23, muted, 225);
        text('评分 ' + score(c), 676, y+41, 28, blue, 248, 'right');
        text(rent(c)+'   ·   '+temp(c), 676, y+90, 24, ink, 292, 'right');
      });
    }
    function comparison() {
      const slot = 690 / cities.length;
      cities.forEach((c,i) => {
        const x = 36 + slot*i, w = slot-12, mid = x+w/2, accent = colors[i];
        box(x, 268, w, 748, 28, '#fff');
        box(mid-32, 289, 64, 8, 4, accent);
        text(c.display_name || c.name, mid, 345, 39, ink, w-26, 'center');
        text(c.province || c.country || '', mid, 391, 22, muted, w-26, 'center');
        pill('评分 '+score(c), x+18, 425, w-36, accent, '#fff', 27);
        [rent(c), temp(c)].forEach((s,j) => {
          text(j ? '年均气温' : '参考月租', mid, 518+j*89, 22, muted, w-24, 'center');
          text(s, mid, 555+j*89, 30, ink, w-24, 'center');
        });
        const d = c.dimensions || {};
        const metrics = [
          ['生活成本', c.living_cost, d.living_cost],
          ['气候舒适', c.climate_score, d.climate, c.climate],
          ['医疗设施', c.medical_facilities, d.medical_facilities, d.medical],
          ['养老友好', c.elderly_care, d.elderly_care]
        ];
        metrics.forEach(([name, ...values], j) => {
          const value = values.find(v => v != null && v !== '' && isFinite(v) && v >= 0 && v <= 10);
          const y = 708+j*78;
          text(name, x+19, y, 22, muted, 104);
          text(value == null ? '—' : Number(value).toFixed(1), x+w-19, y, 23, accent, 55, 'right');
          box(x+19, y+22, w-38, 12, 6, '#e7ecf7');
          if (value > 0) box(x+19, y+22, (w-38)*value/10, 12, 6, accent);
        });
      });
    }
    if (compare) comparison();
    else recommend();

    const center = qr ? 279 : 375;
    text('30秒测测你的天选宜居城市', center, 1086, 33, '#fff', 468, 'center');
    box(center-223, 1124, 446, 64, 32, '#091840');
    text('微信搜一搜小程序：宜居城市', center, 1156, 28, mint, 420, 'center');
    text('yiju.zhibeimao.com/recommend.html', center, 1223, 24, '#dbe8ff', 478, 'center', 500);
    if (qr) {
      box(534, 1060, 180, 180, 18, '#fff');
      ctx.drawImage(qr, 544, 1070, 160, 160);
    }
    return canvas.toDataURL('image/png');
  }

  function preview(url) {
    const modal = document.createElement('dialog');
    modal.style.cssText = 'position:fixed;inset:0;margin:auto;background:#fff;color:#152354;width:min(94vw,440px);max-height:96vh;overflow:auto;border:0;border-radius:22px;padding:16px;box-sizing:border-box;text-align:center;box-shadow:0 16px 70px #05154055;z-index:99999';
    modal.className = 'yiju-poster';
    modal.setAttribute('aria-label','分享海报');
    modal.innerHTML = '<style>.yiju-poster::backdrop{background:#061135cc}.yiju-poster a,.yiju-poster button{display:block;box-sizing:border-box;width:100%;padding:12px;border-radius:12px;border:0;background:#edf2ff;color:#2445b5;font:bold 16px sans-serif;cursor:pointer;text-decoration:none;margin-top:8px}.yiju-poster a{background:#284cdc;color:white}.yiju-poster button:first-of-type{position:absolute;right:8px;top:0;width:36px;padding:8px;border-radius:50%;box-shadow:0 2px 10px #11235433}</style>' +
      '<button aria-label="关闭">✕</button><img alt="宜居城市分享海报" style="display:block;max-height:60vh;max-width:100%;margin:auto;border-radius:14px;-webkit-touch-callout:default">' +
      '<p style="margin:10px 0;font:13px/1.5 sans-serif;color:#536584">手机端也可直接长按上方海报保存或转发到微信群/朋友圈</p>' +
      '<a download="yiju-city-poster.png">⬇️ 保存海报图片</a><button aria-live="polite">复制小程序名「宜居城市」</button>';
    modal.querySelector('img').src = modal.querySelector('a').href = url;
    const [close, copy] = modal.querySelectorAll('button');
    close.onclick = () => modal.remove();
    modal.onclose = close.onclick;
    modal.onclick = e => { if (e.target === modal) modal.remove(); };
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText('宜居城市');
        copy.textContent = '已复制「宜居城市」';
      } catch (_) { window.prompt('请长按复制小程序名', '宜居城市'); }
    };
    document.body.appendChild(modal);
    if (modal.showModal) modal.showModal();
    else modal.setAttribute('open', '');
  }

  let pending = false;
  function open(cities, labels, compare) {
    if (pending || !Array.isArray(cities) || cities.length < (compare ? 2 : 1)) return;
    pending = true;
    const shortlist = cities.slice(0, 3);
    // Reject redirects before decoding so even a CORS-enabled external QR never reaches Canvas.
    const qr = new Image();
    let done = false;
    const timeout = setTimeout(() => finish(null), 1800);
    function finish(image) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      pending = false;
      preview(render(shortlist, labels, compare, image));
    }
    qr.onload = () => finish(qr);
    qr.onerror = () => finish(null);
    fetch('/images/miniprogram-qr.png', { mode: 'same-origin', redirect: 'error' })
      .then(response => {
        if (!response.ok) return finish(null);
        return response.blob();
      })
      .then(blob => {
        if (done) return;
        const reader = new FileReader();
        reader.onload = () => { if (!done) qr.src = reader.result; };
        reader.onerror = () => finish(null);
        reader.readAsDataURL(blob);
      })
      .catch(() => finish(null));
  }
  window.YijuPoster = {
    openRecommendPoster: (cities, selectionLabels) => open(cities, selectionLabels || {}, false),
    openComparePoster: cities => open(cities, {}, true)
  };
})();
