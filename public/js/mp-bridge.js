(function () {
  'use strict';
  function mount() {
    const targets = Array.from(document.querySelectorAll('[data-yiju-mp-bridge]'));
    if (!targets.length) {
      const footer = document.querySelector('footer');
      const target = document.createElement('div');
      target.setAttribute('data-yiju-mp-bridge', '');
      if (footer) footer.before(target);
      else document.body.appendChild(target);
      targets.push(target);
    }
    const style = document.createElement('style');
    style.textContent = `
      .yiju-mp{box-sizing:border-box;width:calc(100% - 24px);max-width:1100px;margin:28px auto;padding:clamp(18px,3vw,32px);border-radius:20px;border:1px solid #d4e7ef;background:linear-gradient(115deg,#eff5ff,#edfcf7);display:flex;align-items:center;gap:22px;text-align:left;color:#152a57;font:16px/1.6 system-ui,sans-serif}
      .yiju-mp strong{font-size:1.15em}.yiju-mp p{margin:6px 0 16px;color:#425677;font-size:15px}
      .yiju-mp nav{display:flex;align-items:center;flex-wrap:wrap;gap:10px;background:none;padding:0;position:static;box-shadow:none}
      .yiju-mp button,.yiju-mp a{font:bold 14px/1.4 system-ui,sans-serif;padding:12px 16px;border:0;border-radius:12px;cursor:pointer;background:#2252cf;color:white;text-decoration:none}
      .yiju-mp a{color:#204ab3;background:white}.yiju-mp img{width:118px;height:118px;border-radius:12px;margin:auto}
      .yiju-mp [role=status]:not(:empty){position:fixed;bottom:12%;left:50%;transform:translateX(-50%);background:#13254a;color:white;white-space:nowrap;border-radius:24px;padding:10px 20px;z-index:99999}
      @media(max-width:580px){.yiju-mp{flex-direction:column}.yiju-mp nav>*{flex:auto;text-align:center}}
    `;
    document.head.appendChild(style);
    const recommend = location.pathname.endsWith('/recommend.html');
    targets.forEach(target => {
      if (target.querySelector('.yiju-mp')) return;
      const card = document.createElement('aside');
      card.className = 'yiju-mp';
      card.innerHTML = '<div><strong>📱 用微信小程序查城更方便</strong>' +
        '<p>打开微信搜一搜「宜居城市」，随时查 460+ 城市真实数据、保存实地考察清单、一键转发给家人朋友对比。</p>' +
        '<nav><button type="button">复制「宜居城市」去微信搜</button>' +
        (recommend ? '<a href="/city-compare.html">对比城市 →</a>' : '<a href="/recommend.html">30秒选城 →</a>') +
        '</nav></div><span role="status"></span>';
      const qr = new Image();
      qr.alt = '宜居城市小程序码';
      qr.onload = () => card.appendChild(qr);
      qr.onerror = () => qr.remove();
      qr.src = '/images/miniprogram-qr.png';
      const toast = card.querySelector('[role=status]');
      let timer;
      card.querySelector('button').onclick = async () => {
        try {
          await navigator.clipboard.writeText('宜居城市');
        } catch (_) {
          const input = document.createElement('textarea');
          input.value = '宜居城市';
          input.style.cssText = 'position:fixed;top:0;opacity:0';
          document.body.appendChild(input);
          input.select();
          let copied = false;
          try { copied = document.execCommand('copy'); } catch (_) {}
          input.remove();
          if (!copied) return window.prompt('请长按复制小程序名', '宜居城市');
        }
        toast.textContent = '已复制「宜居城市」，去微信搜一搜';
        clearTimeout(timer);
        timer = setTimeout(() => { toast.textContent = ''; }, 2400);
      };
      target.appendChild(card);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
