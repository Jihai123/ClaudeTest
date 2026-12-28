/* Source-linked city facts and photo credit. Public city API is the source of
 * truth for this view. This module never edits the legacy ranking fields. */
(function () {
  'use strict';
  function make(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = String(value);
    return node;
  }
  function safeSource(url) {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
    } catch (err) { return null; }
  }
  function link(url, text) {
    const a = make('a', '', text);
    const safe = safeSource(url);
    if (safe) a.href = safe;
    else a.removeAttribute('href');
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function factText(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '暂无';
    return new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 2}).format(value);
  }

  function renderOfficialFacts(city) {
    const box = document.getElementById('officialFactsSection');
    if (!box) return;
    const body = document.getElementById('officialFactsBody');
    body.replaceChildren();
    box.style.display = 'none';
    const facts = city && city.official_facts;
    if (!facts || !Array.isArray(facts.facts) || !facts.facts.length) return;
    const sources = new Map((facts.sources || []).map(s => [s.key, s]));
    const header = document.getElementById('cityMeta');
    if (header && !header.querySelector('.official-data-meta')) {
      header.appendChild(make('div', 'meta-item official-data-meta',
        '📊 ' + facts.statistical_year + '统计公报 · ' + facts.facts.length + '项指标'));
    }
    document.getElementById('officialFactsCount').textContent =
      facts.statistical_year + '年 · ' + facts.facts.length + '项';
    if (facts.focus) {
      body.appendChild(make('p', 'official-intro', facts.focus));
    }
    const grid = make('div', 'official-facts-grid');
    for (const fact of facts.facts) {
      if (typeof fact.label !== 'string' || !sources.has(fact.source)) continue;
      const card = make('article', 'official-fact-card');
      if (fact.note) card.title = fact.note;
      card.appendChild(make('span', 'official-fact-category', fact.category));
      card.appendChild(make('div', 'official-fact-label', fact.label));
      const number = make('div', 'official-fact-number');
      number.appendChild(document.createTextNode(factText(fact.value)));
      number.appendChild(make('span', 'official-fact-unit', fact.unit || ''));
      card.appendChild(number);
      grid.appendChild(card);
    }
    if (!grid.children.length) return;
    body.appendChild(grid);
    if (facts.tip) {
      body.appendChild(make('p', 'official-field-tip', '💡 选城建议：' + facts.tip));
    }
    const sourceDetails = make('details', 'official-source-details');
    sourceDetails.style.marginTop = '14px';
    sourceDetails.style.fontSize = '13px';
    sourceDetails.style.color = '#64748b';
    sourceDetails.appendChild(make('summary', '', '数据说明与参考来源'));
    const list = make('ul', '');
    for (const source of (facts.sources || [])) {
      const li = make('li', '');
      li.appendChild(link(source.url, source.title || '公开统计资料'));
      if (source.date) li.appendChild(make('span', '', '（' + source.date + '）'));
      list.appendChild(li);
    }
    sourceDetails.appendChild(list);
    if (facts.source_level === 'official_bulletin_reprint') {
      sourceDetails.appendChild(make('p', 'official-source-caveat',
        '注：部分数据摘自公开统计公报转载，具体口径以官方最新修订为准。'));
    }
    body.appendChild(sourceDetails);
    box.style.display = '';
  }

  function renderLicensedPhoto(city) {
    const host = document.getElementById('licensedPhotoFallback');
    if (!host) return;
    host.replaceChildren();
    host.style.display = 'none';
    const p = city && city.licensed_photo;
    if (!p || (city.images && city.images.length)) return;
    const image = safeSource(p.image_url);
    if (!image || !safeSource(p.source_url) || !safeSource(p.license_url)) return;

    const figure = make('figure', 'licensed-photo');
    const photo = make('img', '', '');
    photo.src = image;
    photo.alt = (p.caption || city.name + '城市风景') +
      '；摄影：' + (p.author || 'Wikimedia') + '，' + (p.license || '');
    photo.loading = 'lazy';
    photo.decoding = 'async';
    const credit = make('figcaption', '');
    credit.appendChild(document.createTextNode((p.caption || city.name + '实景') + ' · 摄影：'));
    credit.appendChild(link(p.source_url, p.author || 'Wikimedia Commons'));
    credit.appendChild(document.createTextNode('（'));
    credit.appendChild(link(p.license_url, p.license || '许可协议'));
    credit.appendChild(document.createTextNode('）'));
    figure.appendChild(photo);
    figure.appendChild(credit);
    photo.addEventListener('error', function () {
      host.replaceChildren();
      host.style.display = 'none';
      const upload = document.getElementById('uploadPrompt');
      if (upload) upload.style.display = 'block';
    });
    host.appendChild(figure);
    host.style.display = '';
    const uploadPrompt = document.getElementById('uploadPrompt');
    if (uploadPrompt) uploadPrompt.style.display = 'none';
    const uploadLink = document.getElementById('uploadLinkWithImages');
    if (uploadLink) {
      uploadLink.style.display = 'inline-block';
      const id = encodeURIComponent(String(city.id));
      uploadLink.href = 'upload-images.html?cityId=' + id +
        '&cityName=' + encodeURIComponent(city.name || '') +
        '&returnUrl=' + encodeURIComponent('city-detail.html?id=' + id);
    }
  }

  window.renderOfficialCityFacts = renderOfficialFacts;
  window.renderLicensedCityPhoto = renderLicensedPhoto;
})();
