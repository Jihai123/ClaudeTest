(function () {
    'use strict';

    var VID_KEY = 'yiju_anon_vid_v1';
    var sentKeys = new Set();

    function isDisabled() {
        try {
            if (typeof navigator !== 'undefined' && navigator.webdriver) return true;
            var qs = (typeof location !== 'undefined' && location.search) || '';
            if (/[?&]yiju_notrack=1(?:&|$)/.test(qs)) return true;
        } catch (_) {}
        return false;
    }

    function getVisitorId() {
        try {
            var existing = localStorage.getItem(VID_KEY);
            if (existing && existing.length >= 12) return existing;
            var rnd = '';
            if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
                var arr = new Uint8Array(12);
                crypto.getRandomValues(arr);
                for (var i = 0; i < arr.length; i++) {
                    rnd += ('0' + arr[i].toString(16)).slice(-2);
                }
            } else {
                rnd = String(Date.now().toString(36)) + Math.random().toString(36).slice(2, 12);
            }
            var vid = 'w_' + rnd;
            localStorage.setItem(VID_KEY, vid);
            return vid;
        } catch (_) {
            return '';
        }
    }

    function detectAttribution() {
        var source = 'direct';
        var medium = '';
        try {
            var params = new URLSearchParams(location.search || '');
            var utmSrc = (params.get('utm_source') || '').trim();
            var utmMed = (params.get('utm_medium') || '').trim();
            if (utmMed) medium = utmMed.slice(0, 48);
            if (utmSrc) {
                source = utmSrc.slice(0, 48);
            } else {
                var ref = String(document.referrer || '').trim();
                if (ref) {
                    var guideMatch = ref.match(/yiju\.zhibeimao\.com\/guides\/([a-z0-9_-]+)(?:\.html)?/i);
                    if (guideMatch && guideMatch[1]) {
                        source = 'guide';
                        if (!medium) medium = guideMatch[1].slice(0, 48);
                    } else if (ref.indexOf('yiju.zhibeimao.com') === -1) {
                        var host = ref.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
                        if (host) source = host.slice(0, 48);
                    }
                }
            }
        } catch (_) {}
        return { source: source, medium: medium };
    }

    function getApiBase() {
        try {
            var p = (typeof location !== 'undefined' && location.pathname) || '';
            if (p.indexOf('/livablecities/') === 0) return '/livablecities';
            if (p.indexOf('/yiju/') === 0) return '/yiju';
        } catch (_) {}
        return '';
    }

    function yijuTrack(eventType, cityId, extraSource, extraMedium) {
        if (!eventType || isDisabled()) return;
        var cid = Number(cityId) > 0 ? Math.floor(Number(cityId)) : 0;
        var dedupKey = eventType + ':' + cid;
        if (sentKeys.has(dedupKey)) return;
        sentKeys.add(dedupKey);

        var attr = detectAttribution();
        var payload = JSON.stringify({
            client: 'web',
            event_type: String(eventType),
            city_id: cid,
            visitor_id: getVisitorId(),
            source: extraSource || attr.source,
            medium: extraMedium !== undefined ? extraMedium : attr.medium
        });
        var url = getApiBase() + '/api/cities/v3/event';
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
                var blob = new Blob([payload], { type: 'application/json' });
                if (navigator.sendBeacon(url, blob)) return;
            }
        } catch (_) {}
        try {
            if (typeof fetch === 'function') {
                fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: payload,
                    keepalive: true
                }).catch(function () {});
            }
        } catch (_) {}
    }

    window.yijuTrack = yijuTrack;

    try {
        var path = (location.pathname || '').toLowerCase();
        if (path === '/' || path.endsWith('/index.html')) {
            yijuTrack('home_view', 0);
        } else if (path.endsWith('/city-compare.html')) {
            var idsParam = new URLSearchParams(location.search || '').get('ids') || '';
            var firstId = Number(idsParam.split(',')[0]) || 0;
            yijuTrack('compare_view', firstId);
        } else if (path.endsWith('/recommend.html')) {
            yijuTrack('recommend_view', 0);
        }
    } catch (_) {}
})();
