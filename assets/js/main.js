/* Apna QR — site interactions (theme, nav, reveal, motion polish, confetti). */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  var THEME_KEY = 'apnaqr-theme';

  function loadScript(src) {
    loadScript.cache = loadScript.cache || {};
    if (!loadScript.cache[src]) {
      loadScript.cache[src] = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    return loadScript.cache[src];
  }

  /* ---------- Theme ---------- */
  function currentTheme() {
    var t = root.getAttribute('data-theme');
    if (t === 'light' || t === 'dark') return t;
    return darkQuery.matches ? 'dark' : 'light';
  }

  function syncThemeButtons() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-label', 'Switch to ' + next + ' mode');
    });
  }

  document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* storage unavailable */ }
      syncThemeButtons();
    });
  });
  if (darkQuery.addEventListener) darkQuery.addEventListener('change', syncThemeButtons);
  syncThemeButtons();

  /* ---------- Nav ---------- */
  var nav = document.querySelector('[data-nav]');
  var menuBtn = document.querySelector('[data-menu-toggle]');
  var links = document.getElementById('nav-links');

  if (nav) {
    var onScroll = function () { nav.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  function setMenu(open) {
    if (!menuBtn || !links) return;
    links.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }

  if (menuBtn && links) {
    menuBtn.addEventListener('click', function () { setMenu(!links.classList.contains('is-open')); });
    links.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && links.classList.contains('is-open')) { setMenu(false); menuBtn.focus(); }
    });
    document.addEventListener('click', function (e) {
      if (links.classList.contains('is-open') && !links.contains(e.target) && !menuBtn.contains(e.target)) setMenu(false);
    });
  }

  // The website no longer keeps a QR history; delete any list saved by an earlier version.
  try { localStorage.removeItem('apnaqr-history'); } catch (e) { /* storage unavailable */ }

  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ---------- Scroll reveal ---------- */
  var revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion.matches) {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ---------- Pointer polish (desktop only) ---------- */
  if (finePointer.matches && !reduceMotion.matches) {
    // Hero cursor-follow glow
    var hero = document.querySelector('[data-hero]');
    if (hero) {
      hero.addEventListener('pointermove', function (e) {
        var r = hero.getBoundingClientRect();
        hero.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        hero.style.setProperty('--my', (e.clientY - r.top) + 'px');
        hero.classList.add('is-pointer');
      });
      hero.addEventListener('pointerleave', function () { hero.classList.remove('is-pointer'); });
    }

    // Magnetic CTAs
    document.querySelectorAll('.magnetic').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var x = (e.clientX - r.left - r.width / 2) * 0.25;
        var y = (e.clientY - r.top - r.height / 2) * 0.35;
        el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      });
      el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    });
  }

  /* ---------- Confetti ---------- */
  function confetti() {
    var canvas = document.querySelector('[data-confetti]');
    if (!canvas || reduceMotion.matches) return;
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.width = window.innerWidth * dpr;
    var h = canvas.height = window.innerHeight * dpr;
    var colors = ['#2D67E8', '#4F46E5', '#93C5FD', '#0E9F6E', '#DB2777', '#CA8A04', '#7C3AED'];
    var pieces = [];
    for (var i = 0; i < 140; i++) {
      pieces.push({
        x: w / 2 + (Math.random() - 0.5) * w * 0.2,
        y: h * 0.55,
        vx: (Math.random() - 0.5) * 16 * dpr,
        vy: (-Math.random() * 16 - 8) * dpr,
        s: (Math.random() * 6 + 5) * dpr,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        c: colors[i % colors.length]
      });
    }
    var start = performance.now();
    (function frame(now) {
      var t = now - start;
      ctx.clearRect(0, 0, w, h);
      pieces.forEach(function (p) {
        p.vy += 0.45 * dpr;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t / 2200);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66);
        ctx.restore();
      });
      if (t < 2200) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    })(start);
  }

  /* ---------- App prompt after free web exports ----------
     Each browser session gets FREE_PER_SESSION downloads / prints / shares on the web. The next export
     first suggests the Apna QR app once; after "Continue on the web" the visitor is not asked again in
     that session (a prompt on every click is intrusive).
     HARD_LIMIT = true blocks further web exports (and asks every time); false lets people continue. */
  var FREE_PER_SESSION = 2;
  var HARD_LIMIT = false;
  var EXPORTS_KEY = 'apnaqr-exports';
  var PLAY_URL = 'https://play.google.com/store/apps/details?id=com.app.apnaqrscanner&referrer=utm_source%3Dapnaqr.in%26utm_medium%3Dexport_limit';
  var PROMPTED_KEY = 'apnaqr-app-prompted';
  var memCount = 0, memPrompted = false; // fallbacks when sessionStorage is blocked

  function wasPrompted() {
    try { return sessionStorage.getItem(PROMPTED_KEY) === '1'; } catch (e) { return memPrompted; }
  }
  function markPrompted() {
    memPrompted = true;
    try { sessionStorage.setItem(PROMPTED_KEY, '1'); } catch (e) { /* use memPrompted */ }
  }

  function exportsUsed() {
    try { return parseInt(sessionStorage.getItem(EXPORTS_KEY), 10) || 0; } catch (e) { return memCount; }
  }
  function countExport() {
    memCount = exportsUsed() + 1;
    try { sessionStorage.setItem(EXPORTS_KEY, String(memCount)); } catch (e) { /* use memCount */ }
  }

  var dialog = null, resolveDialog = null;
  function buildDialog() {
    dialog = document.createElement('dialog');
    dialog.className = 'app-gate';
    dialog.setAttribute('aria-labelledby', 'app-gate-title');
    dialog.innerHTML =
      '<form method="dialog" class="app-gate__inner">' +
      '<button class="icon-btn app-gate__close" value="close" aria-label="Close"><svg class="i" aria-hidden="true"><use href="/assets/img/icons.svg#i-x"/></svg></button>' +
      '<img class="app-gate__icon" src="/assets/img/app-icon.webp" width="72" height="72" alt="">' +
      '<h2 id="app-gate-title" data-gate-title></h2>' +
      '<p class="app-gate__sub" data-gate-sub></p>' +
      '<ul class="app-gate__points">' +
      '<li><svg class="i" aria-hidden="true"><use href="/assets/img/icons.svg#i-check"/></svg>Unlimited downloads, prints and shares</li>' +
      '<li><svg class="i" aria-hidden="true"><use href="/assets/img/icons.svg#i-check"/></svg>Fast scanner with flash, history and backups</li>' +
      '<li><svg class="i" aria-hidden="true"><use href="/assets/img/icons.svg#i-check"/></svg>Business QR Kit, Print Studio, Bulk create and Batch scan</li>' +
      '<li><svg class="i" aria-hidden="true"><use href="/assets/img/icons.svg#i-check"/></svg>Works offline, in 6 languages, no sign-up</li>' +
      '</ul>' +
      '<a class="btn btn--grad app-gate__cta" href="' + PLAY_URL + '" rel="noopener" target="_blank" data-gate-app>' +
      '<svg class="i" aria-hidden="true"><use href="/assets/img/icons.svg#i-play"/></svg>Get the free app</a>' +
      '<button class="btn btn--ghost btn--sm" value="continue" data-gate-continue>Continue on the web</button>' +
      '</form>';
    document.body.appendChild(dialog);
    dialog.addEventListener('close', function () {
      var ok = dialog.returnValue === 'continue' && !HARD_LIMIT;
      if (resolveDialog) { var r = resolveDialog; resolveDialog = null; r(ok); }
    });
    dialog.querySelector('[data-gate-app]').addEventListener('click', function () { dialog.close('app'); });
  }

  /** Call before a download / print / share. Resolves true to go ahead, false if the visitor went to the app. */
  function gate(feature) {
    if (exportsUsed() < FREE_PER_SESSION || (!HARD_LIMIT && wasPrompted())) { countExport(); return Promise.resolve(true); }
    markPrompted();
    if (!dialog) buildDialog();
    dialog.querySelector('[data-gate-title]').textContent = HARD_LIMIT ? 'Keep going in the free Apna QR app' : 'Making a lot of QR codes?';
    dialog.querySelector('[data-gate-sub]').textContent = HARD_LIMIT
      ? 'You have used your ' + FREE_PER_SESSION + ' free web downloads for this visit. In the Android app, ' + (feature || 'this') + ' is free with no limits.'
      : 'The free Apna QR app for Android has every tool on this site and works offline. Or keep going here; we won\'t ask again during this visit.';
    dialog.querySelector('[data-gate-continue]').hidden = HARD_LIMIT;
    if (resolveDialog) resolveDialog(false);
    return new Promise(function (resolve) {
      resolveDialog = function (ok) { if (ok) countExport(); resolve(ok); };
      dialog.returnValue = '';
      if (dialog.showModal) dialog.showModal(); else { dialog.setAttribute('open', ''); }
      dialog.querySelector('[data-gate-app]').focus();
    });
  }

  window.ApnaQR = { loadScript: loadScript, confetti: confetti, reduceMotion: reduceMotion, gate: gate };
})();
