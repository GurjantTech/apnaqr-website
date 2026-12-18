/* Apna QR — Google AdSense banner slots.
   The mode is picked from the hostname, so nothing has to be toggled before deploying:
   - production (apnaqr.in, www.apnaqr.in): real AdSense units, adsbygoogle.js loaded once
   - demo (localhost, 127.0.0.1, ::1, private LAN IPs): house ads, no request to Google
     (add ?ads=placeholder to the URL to see the grey size placeholders instead)
   - anything else (github.io previews, file://, unknown hosts): house ads, no request to Google
   House ads promote our own apps (Docora, BrainBuzz, Radio Orbit), picked at random. In production they fill a slot when AdSense
   returns no ad ("unfilled", e.g. before the site is approved), when nothing has filled after
   HOUSE_AFTER_MS, or when the AdSense script is blocked. They keep the slot's normal "Advertisement" label. Never use AdMob (app) IDs here. */
(function () {
  'use strict';

  var ADSENSE = {
    client: 'ca-pub-2294761279203706',
    // Horizontal Display units only. data-ad-slot-key on each <aside class="ad-slot"> picks one.
    units: {
      'horizontal-1': { slot: '1993165487', label: 'Horizontal ad 1', sizes: { mobile: [320, 100], desktop: [728, 90] } },
      'horizontal-2': { slot: '1076678798', label: 'Horizontal ad 2', sizes: { mobile: [320, 100], desktop: [728, 90] } }
    }
  };

  // Our own apps, shown in the slot when no paid ad is available. Picked at random on each page view;
  // two slots on the same page never show the same app.
  var REF = '&referrer=utm_source%3Dapnaqr.in%26utm_medium%3Dhouse_ad';
  var HOUSE_ADS = [
    {
      name: 'Docora: Documents & PDF',
      short: 'Docora',
      text: 'Scan, sign, merge and find any document. Private, on your phone.',
      shortText: 'Scan, sign & find any document',
      icon: '/assets/img/apps/docora.webp',
      accent: '#5B4CDA',
      url: 'https://play.google.com/store/apps/details?id=com.docora.document' + REF
    },
    {
      name: 'BrainBuzz: Daily Challenge',
      short: 'BrainBuzz',
      text: 'Quick maths, memory, logic and word games. A daily workout for your mind.',
      shortText: 'Daily brain games: maths, memory & words',
      icon: '/assets/img/apps/brainbuzz.webp',
      accent: '#6C4BF4',
      url: 'https://play.google.com/store/apps/details?id=com.app.dailybrainchallenge' + REF
    },
    {
      name: 'Radio Orbit: FM Radio Online',
      short: 'Radio Orbit',
      text: 'Listen to live FM radio stations online, from India and around the world.',
      shortText: 'Live FM radio stations online',
      icon: '/assets/img/apps/radioorbit.webp',
      accent: '#651DE4',
      url: 'https://play.google.com/store/apps/details?id=com.radioorbit.app' + REF
    }
  ];
  var HOUSE_AFTER_MS = 8000;

  var PRODUCTION_HOSTS = ['apnaqr.in', 'www.apnaqr.in'];
  var LOADER = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=';

  var host = location.hostname.toLowerCase();
  var isProduction = location.protocol === 'https:' && PRODUCTION_HOSTS.indexOf(host) !== -1;
  var isDemo = !isProduction && (
    host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1' ||
    /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host) // phone on the same Wi-Fi
  );

  var boxes = [];
  document.querySelectorAll('[data-ad-slot-key]').forEach(function (box) {
    var unit = ADSENSE.units[box.getAttribute('data-ad-slot-key')];
    var ins = box.querySelector('ins.adsbygoogle');
    if (unit && ins) boxes.push({ box: box, ins: ins, unit: unit });
  });
  if (!boxes.length) return;

  /* ---------- House ads ---------- */
  // Random order for this page view (Fisher-Yates shuffle); slot i shows houseOrder[i].
  var houseOrder = HOUSE_ADS.slice();
  for (var k = houseOrder.length - 1; k > 0; k--) {
    var j = Math.floor(Math.random() * (k + 1));
    var tmp = houseOrder[k]; houseOrder[k] = houseOrder[j]; houseOrder[j] = tmp;
  }

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function showHouse(b) {
    if (b.house) return;
    var i = boxes.indexOf(b);
    var app = houseOrder[i % houseOrder.length];
    var a = document.createElement('a');
    a.className = 'house-ad';
    a.href = app.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.style.setProperty('--accent', app.accent);
    a.innerHTML =
      '<span class="house-ad__tag" aria-hidden="true">Ad</span>' +
      '<img class="house-ad__icon" src="' + app.icon + '" width="64" height="64" alt="" loading="lazy">' +
      '<span class="house-ad__body"><b><span class="house-ad__long">' + esc(app.name) + '</span><span class="house-ad__short">' + esc(app.short || app.name) + '</span></b>' +
      '<span><span class="house-ad__long">' + esc(app.text) + '</span><span class="house-ad__short">' + esc(app.shortText || app.text) + '</span></span>' +
      '<small class="house-ad__meta"><svg class="i" aria-hidden="true"><use href="/assets/img/icons.svg#i-play"/></svg>Free on Google Play</small></span>' +
      '<span class="house-ad__cta">Install</span>';
    a.setAttribute('aria-label', app.name + ' on Google Play. ' + app.text);
    var inner = b.box.querySelector('.ad-slot__box');
    inner.querySelectorAll('.ad-demo').forEach(function (d) { d.remove(); });
    b.ins.hidden = true;
    inner.appendChild(a);
    b.box.classList.add('is-house');
    b.box.hidden = false;
    b.house = true;
  }

  function hideHouse(b) {
    var inner = b.box.querySelector('.ad-slot__box');
    var a = inner.querySelector('.house-ad'); if (a) a.remove();
    b.ins.hidden = false;
    b.box.classList.remove('is-house');
    b.house = false;
  }

  // No AdSense here (previews, file://): our own apps only.
  if (!isProduction && !isDemo) { boxes.forEach(showHouse); return; }

  // "Ad privacy choices" in the footer reopens Google's consent message when one is configured;
  // otherwise it simply links to the ads section of the privacy policy.
  document.querySelectorAll('[data-ad-privacy]').forEach(function (link) {
    link.hidden = false;
    link.addEventListener('click', function (e) {
      if (window.googlefc && window.googlefc.callbackQueue && window.googlefc.showRevocationMessage) {
        e.preventDefault();
        window.googlefc.callbackQueue.push(window.googlefc.showRevocationMessage);
      }
    });
  });

  if (isDemo && !/[?&]ads=placeholder\b/.test(location.search)) {
    document.documentElement.setAttribute('data-ad-mode', 'demo');
    boxes.forEach(showHouse);
    return;
  }

  if (isDemo) {
    document.documentElement.setAttribute('data-ad-mode', 'demo');
    boxes.forEach(function (b) {
      var demo = document.createElement('div');
      var m = b.unit.sizes.mobile, d = b.unit.sizes.desktop;
      demo.className = 'ad-demo';
      demo.setAttribute('role', 'note');
      demo.innerHTML =
        '<strong>Demo Ad — Not a real advertisement</strong>' +
        '<span>' + b.unit.label + ' · slot ' + b.unit.slot + '</span>' +
        '<span class="ad-demo__size" data-mobile="' + m[0] + ' × ' + m[1] + '" data-desktop="' + d[0] + ' × ' + d[1] + '"></span>';
      b.ins.hidden = true; // the real unit is never filled or pushed in demo mode
      b.box.querySelector('.ad-slot__box').appendChild(demo);
      b.box.hidden = false;
    });
    return;
  }

  // Production: fill in the real IDs, load Google's script once after the page has loaded.
  boxes.forEach(function (b) {
    b.ins.setAttribute('data-ad-client', ADSENSE.client);
    b.ins.setAttribute('data-ad-slot', b.unit.slot);
    b.box.hidden = false;
  });

  // Script blocked or offline: show our own apps instead of leaving gaps.
  function houseAll() { boxes.forEach(showHouse); }

  // Watch each unit: Google sets data-ad-status="unfilled" when it has no ad (e.g. before approval).
  boxes.forEach(function (b) {
    if ('MutationObserver' in window) {
      new MutationObserver(function () {
        var st = b.ins.getAttribute('data-ad-status');
        if (st === 'unfilled') showHouse(b);
        if (st === 'filled' && b.house) hideHouse(b); // a slow paid ad arrived after the fallback
      }).observe(b.ins, { attributes: true, attributeFilter: ['data-ad-status'] });
    }
    setTimeout(function () {
      var filled = b.ins.getAttribute('data-ad-status') === 'filled' || b.ins.querySelector('iframe') && b.ins.offsetHeight > 0;
      if (!filled) showHouse(b);
    }, HOUSE_AFTER_MS);
  });

  function load() {
    if (!document.querySelector('script[src^="' + LOADER + '"]')) {
      var s = document.createElement('script');
      s.async = true;
      s.src = LOADER + encodeURIComponent(ADSENSE.client);
      s.crossOrigin = 'anonymous';
      s.onerror = houseAll;
      document.head.appendChild(s);
    }
    window.adsbygoogle = window.adsbygoogle || [];
    boxes.forEach(function (b) {
      if (b.ins.getAttribute('data-adsbygoogle-status')) return;
      try { window.adsbygoogle.push({}); } catch (e) { showHouse(b); }
    });
  }

  if (document.readyState === 'complete') load();
  else window.addEventListener('load', load, { once: true });
})();
