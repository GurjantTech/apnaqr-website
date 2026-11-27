/* Apna QR — Business QR Kit (BusinessKit.kt + PosterRenderer.kt in the app).
   One A4 design canvas (1240 × 1754) drives the preview, the PNG and the PDF. */
(function () {
  'use strict';

  var form = document.querySelector('[data-kit]');
  if (!form || !window.QRCore) return;
  var Q = window.QRCore;
  var sheetsHolder = document.querySelector('[data-print-sheets]');
  if (sheetsHolder) document.body.appendChild(sheetsHolder); // must be a direct child of <body> for the print CSS
  var $ = function (s) { return document.querySelector(s); };

  var W = 1240, H = 1754, QR_PX = 640, STORE = 'apnaqr-kit';
  var ITEMS = ['upi', 'whatsapp', 'review', 'location', 'wifi'];
  var BRAND_COLORS = ['#2D67E8', '#059669', '#6D28D9', '#DC2626', '#C2410C', '#0F766E', '#DB2777', '#4338CA', '#B45309', '#111827'];
  var ACCENTS = { upi: '#059669', whatsapp: '#25D366', review: '#F59E0B', location: '#DC2626', wifi: '#2D67E8' };
  var LABELS = { upi: 'Scan & Pay', whatsapp: 'Chat on WhatsApp', review: 'Rate us on Google', location: 'Find us on Maps', wifi: 'Free Wi-Fi' };
  var UPI_RE = /^[\w.\-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

  var brand = BRAND_COLORS[0];
  var logoData = null, logoImg = null;
  var engine = Q.ready();

  /* ---------- Swatches ---------- */
  var sw = $('[data-swatches]');
  BRAND_COLORS.concat(['custom']).forEach(function (c) {
    var l = document.createElement('label');
    l.className = 'swatch' + (c === 'custom' ? ' swatch--custom' : '');
    if (c === 'custom') {
      l.innerHTML = '<input type="color" name="brandCustom" value="#2D67E8" aria-label="Custom colour">';
    } else {
      l.style.setProperty('--c', c);
      l.innerHTML = '<input type="radio" name="brand" value="' + c + '" aria-label="Colour ' + c + '">';
    }
    sw.appendChild(l);
  });

  /* ---------- State ---------- */
  function v(name) { var el = form.elements[name]; return el ? (el.type === 'checkbox' ? el.checked : el.value) : ''; }
  function kit() {
    var k = {
      shopName: v('shopName'), tagline: v('tagline'), brandColor: brand,
      design: form.querySelector('input[name="design"]:checked').value,
      enabled: ITEMS.filter(function (i) { return v('on_' + i); }),
      upiId: v('upiId'), whatsappPhone: v('whatsappPhone'), whatsappMessage: v('whatsappMessage'),
      reviewLink: v('reviewLink'), location: v('location'),
      wifiSsid: v('wifiSsid'), wifiPassword: v('wifiPassword'), wifiSecurity: v('wifiSecurity'), printWifiPassword: v('printWifiPassword')
    };
    return k;
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(Object.assign(kit(), { logo: logoData }))); } catch (e) { /* storage full or blocked */ }
  }
  function load() {
    var k;
    try { k = JSON.parse(localStorage.getItem(STORE)); } catch (e) { k = null; }
    if (!k) { selectBrand(brand); return; }
    ['shopName', 'tagline', 'upiId', 'whatsappPhone', 'whatsappMessage', 'reviewLink', 'location', 'wifiSsid', 'wifiPassword', 'wifiSecurity'].forEach(function (n) {
      if (k[n] != null && form.elements[n]) form.elements[n].value = k[n];
    });
    form.elements.printWifiPassword.checked = k.printWifiPassword !== false;
    if (k.enabled) ITEMS.forEach(function (i) { form.elements['on_' + i].checked = k.enabled.indexOf(i) !== -1; });
    var d = form.querySelector('input[name="design"][value="' + k.design + '"]'); if (d) d.checked = true;
    selectBrand(k.brandColor || brand);
    if (k.logo) setLogo(k.logo);
  }

  function selectBrand(c) {
    brand = c.toUpperCase();
    var r = form.querySelector('input[name="brand"][value="' + brand + '"]');
    form.querySelectorAll('input[name="brand"]').forEach(function (x) { x.checked = x === r; });
    var custom = form.querySelector('.swatch--custom');
    custom.classList.toggle('is-on', !r);
    if (!r) { custom.querySelector('input').value = brand; custom.style.setProperty('--c', brand); }
  }

  /* ---------- Payloads (KitPayloads) ---------- */
  function looksLikeUrl(s) {
    var t = s.trim().toLowerCase();
    return t.indexOf('://') !== -1 || /^(www\.|g\.page|maps\.|goo\.gl|maps\.app\.goo\.gl)/.test(t);
  }
  function reviewUrl(s) { return looksLikeUrl(s) ? Q.payload.url(s) : 'https://search.google.com/local/writereview?placeid=' + Q.payload.enc(s.trim()); }
  function locationUrl(s) { return looksLikeUrl(s) ? Q.payload.url(s) : 'https://www.google.com/maps/search/?api=1&query=' + Q.payload.enc(s.trim()); }

  function entries(k) {
    var out = [];
    ITEMS.forEach(function (item) {
      if (k.enabled.indexOf(item) === -1) return;
      if (item === 'upi' && k.upiId.trim()) out.push({ item: item, payload: Q.payload.upi(k.upiId, k.shopName, '', ''), details: [k.upiId.trim()] });
      if (item === 'whatsapp') { var d = k.whatsappPhone.replace(/\D/g, ''); if (d) out.push({ item: item, payload: Q.payload.whatsapp(d, k.whatsappMessage), details: ['+' + d] }); }
      if (item === 'review' && k.reviewLink.trim()) out.push({ item: item, payload: reviewUrl(k.reviewLink), details: ['Your review helps us grow'] });
      if (item === 'location' && k.location.trim()) out.push({ item: item, payload: locationUrl(k.location), details: looksLikeUrl(k.location) ? ['Directions to our shop'] : [k.location.trim()] });
      if (item === 'wifi' && k.wifiSsid.trim()) {
        var lines = ['Network: ' + k.wifiSsid];
        if (k.wifiSecurity !== 'nopass' && k.printWifiPassword && k.wifiPassword) lines.push('Password: ' + k.wifiPassword);
        out.push({ item: item, payload: Q.payload.wifi(k.wifiSsid, k.wifiPassword, k.wifiSecurity, false), details: lines });
      }
    });
    return out;
  }

  function validate(k) {
    var e = {};
    if (!k.shopName.trim()) e.shopName = 'Add your shop name';
    if (k.enabled.indexOf('upi') !== -1) { if (!k.upiId.trim()) e.upiId = 'Required'; else if (!UPI_RE.test(k.upiId.trim())) e.upiId = 'Enter a valid UPI ID, like shopname@okaxis'; }
    if (k.enabled.indexOf('whatsapp') !== -1) { var n = k.whatsappPhone.replace(/\D/g, '').length; if (!k.whatsappPhone.trim()) e.whatsappPhone = 'Required'; else if (n < 7 || n > 15) e.whatsappPhone = 'Enter the number with country code'; }
    if (k.enabled.indexOf('review') !== -1 && !k.reviewLink.trim()) e.reviewLink = 'Required';
    if (k.enabled.indexOf('location') !== -1 && !k.location.trim()) e.location = 'Required';
    if (k.enabled.indexOf('wifi') !== -1) {
      if (!k.wifiSsid.trim()) e.wifiSsid = 'Required';
      if (k.wifiSecurity === 'WPA' && (k.wifiPassword.length < 8 || k.wifiPassword.length > 63)) e.wifiPassword = 'WPA passwords are 8 to 63 characters';
      if (k.wifiSecurity === 'WEP' && !k.wifiPassword) e.wifiPassword = 'Required';
    }
    return e;
  }

  function showErrors(errs) {
    form.querySelectorAll('[data-err-for]').forEach(function (f) {
      var m = errs[f.getAttribute('data-err-for')];
      var em = f.querySelector('.field__err');
      em.textContent = m || ''; em.hidden = !m;
      f.classList.toggle('has-error', !!m);
      if (m) { var det = f.closest('details'); if (det) det.open = true; }
    });
  }

  /* ---------- Drawing (PosterRenderer.draw) ---------- */
  var qrCache = {};
  function qrBitmap(payload, color) {
    var k = color + '|' + payload;
    if (!qrCache[k]) qrCache[k] = Q.render(payload, { fg: color, dot: 'rounded', eyeStyle: 'rounded' }, QR_PX);
    return qrCache[k];
  }

  function tp(c, color, size, bold) { Q.font(c, size, bold); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; }
  function centerY(c, size) { return size * 0.35; } // approx. half cap-height for vertical centring

  function draw(c, k, list) {
    var w = W, h = H, cx = w / 2;
    var look = background(c, k.design, k.brandColor, w, h);

    // Logo badge (or initials)
    var cy = look.logoY;
    c.save(); c.shadowColor = 'rgba(0,0,0,.27)'; c.shadowBlur = 18; c.shadowOffsetY = 6;
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(cx, cy, 100, 0, Math.PI * 2); c.fill(); c.restore();
    if (look.logoRing) { c.strokeStyle = look.logoRing; c.lineWidth = 8; c.beginPath(); c.arc(cx, cy, 108, 0, Math.PI * 2); c.stroke(); }
    if (logoImg) {
      var r = 86, iw = logoImg.naturalWidth || logoImg.width, ih = logoImg.naturalHeight || logoImg.height, s = (r * 2) / Math.min(iw, ih);
      c.save(); c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.clip();
      c.drawImage(logoImg, cx - iw * s / 2, cy - ih * s / 2, iw * s, ih * s); c.restore();
    } else {
      var initials = k.shopName.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0].toUpperCase(); }).join('') || 'QR';
      tp(c, k.brandColor, 84, true); c.fillText(initials, cx, cy + centerY(c, 84));
    }

    // Shop name + tagline
    var name = k.shopName.trim() || 'Your Shop';
    var nameMax = k.design === 'ribbon' ? w - 300 : w - 140;
    var ns = Q.fit(c, name, nameMax, 84, 44, true); tp(c, look.nameColor, ns, true);
    c.fillText(Q.ellipsize(c, name, nameMax), cx, look.nameY);
    var tag = k.tagline.trim() || 'Scan any code with your phone camera';
    var ts = Q.fit(c, tag, w - 160, 38, 26, false); tp(c, look.taglineColor, ts, false);
    c.fillText(Q.ellipsize(c, tag, w - 160), cx, look.taglineY);
    if (k.design === 'minimal' || k.design === 'frame') {
      c.strokeStyle = k.brandColor; c.lineCap = 'round'; c.lineWidth = 8;
      c.beginPath(); c.moveTo(cx - 60, look.taglineY + 42); c.lineTo(cx + 60, look.taglineY + 42); c.stroke();
    }

    // Grid of QR tiles
    var top = look.gridTop, bottom = look.footerY - 100;
    if (!list.length) {
      tp(c, look.emptyColor, 40, false);
      c.fillText(Q.ellipsize(c, 'Turn on a QR code to add it here', w - 160), cx, (top + bottom) / 2);
    } else {
      var rows = [[1], [2], [3], [2, 2]][list.length - 1] || [3, 2];
      var margin = 70, gap = 36, maxCols = Math.max.apply(null, rows);
      var tileW = (w - margin * 2 - gap * (maxCols - 1)) / maxCols;
      var availH = bottom - top;
      var tileH = Math.min((availH - gap * (rows.length - 1)) / rows.length, tileW * 1.45);
      var gridH = tileH * rows.length + gap * (rows.length - 1);
      var y = top + (availH - gridH) / 2, i = 0, qrColor = Q.qrSafe(k.brandColor);
      rows.forEach(function (cols) {
        var rowW = tileW * cols + gap * (cols - 1), x = (w - rowW) / 2;
        for (var j = 0; j < cols; j++) {
          if (i < list.length) tile(c, x, y, tileW, tileH, list[i], qrColor, k.brandColor, look);
          i++; x += tileW + gap;
        }
        y += tileH + gap;
      });
    }

    // Footer
    c.fillStyle = look.dividerColor; c.fillRect(140, look.footerY - 60, w - 280, 4);
    tp(c, look.footerColor, 30, false); c.fillText('Made with Apna QR · apnaqr.in', cx, look.footerY);
  }

  function tile(c, x, y, tw, th, e, qrColor, brandColor, look) {
    var radius = 36;
    c.save();
    if (look.tileShadow) { c.shadowColor = 'rgba(0,0,0,.16)'; c.shadowBlur = 22; c.shadowOffsetY = 8; }
    c.fillStyle = '#FFFFFF'; c.beginPath(); Q.rr(c, x, y, tw, th, radius); c.fill(); c.restore();
    if (look.tileBorderAlpha > 0) { c.strokeStyle = Q.alpha(brandColor, look.tileBorderAlpha); c.lineWidth = 3; c.beginPath(); Q.rr(c, x, y, tw, th, radius); c.stroke(); }

    var pad = tw * 0.08;
    var label = LABELS[e.item];
    var ls = Math.min(46, Math.max(26, tw * 0.072));
    ls = Q.fit(c, label, tw - pad * 2 - 30, ls, 20, true);
    var pillH = ls * 1.9;
    c.fillStyle = ACCENTS[e.item]; c.beginPath(); Q.rr(c, x + pad, y + pad, tw - pad * 2, pillH, pillH / 2); c.fill();
    tp(c, '#FFFFFF', ls, true);
    c.fillText(Q.ellipsize(c, label, tw - pad * 2 - 30), x + tw / 2, y + pad + pillH / 2 + centerY(c, ls));

    var details = e.details.slice(0, 2);
    var ds = Math.min(36, Math.max(20, tw * 0.058));
    var detailsH = details.length * ds * 1.35;
    var qrTop = y + pad + pillH + pad * 0.6;
    var qs = Math.min(tw - pad * 2, y + th - pad - detailsH - qrTop - pad * 0.3);
    if (qs > 40) {
      c.imageSmoothingEnabled = true;
      c.drawImage(qrBitmap(e.payload, qrColor), x + tw / 2 - qs / 2, qrTop, qs, qs);
      var ty = qrTop + qs + ds * 1.15;
      tp(c, 'rgba(30,30,30,.8)', ds, false);
      details.forEach(function (line) { c.fillText(Q.ellipsize(c, line, tw - pad * 2), x + tw / 2, ty); ty += ds * 1.35; });
    }
  }

  function background(c, design, brandColor, w, h) {
    var dark = Q.blend(brandColor, '#000000', 0.45), light = Q.blend(brandColor, '#FFFFFF', 0.55);
    var ink = '#111827', gray = 'rgba(40,40,40,.67)', white = '#FFFFFF';
    var base = { nameY: 375, taglineY: 440, logoY: 170, logoRing: null, tileShadow: true, tileBorderAlpha: 70, footerY: h - 50, emptyColor: 'rgba(0,0,0,.5)' };
    function look(o) { return Object.assign({}, base, o); }
    function circle(x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    function poly(pts) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fill(); }
    var g;
    switch (design) {
      case 'bold':
        g = c.createLinearGradient(0, 0, w * 0.4, h); g.addColorStop(0, brandColor); g.addColorStop(1, dark);
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(255,255,255,.094)'; circle(w + 40, 120, 360); circle(-60, h * 0.55, 300); circle(w - 120, h - 80, 220);
        c.fillStyle = 'rgba(255,255,255,.235)'; [[160, 110], [1060, 420], [220, 470], [990, 90], [120, 300]].forEach(function (p) { circle(p[0], p[1], 10); });
        return look({ nameColor: white, taglineColor: 'rgba(255,255,255,.88)', footerColor: 'rgba(255,255,255,.78)', dividerColor: 'rgba(255,255,255,.235)', gridTop: 540, tileBorderAlpha: 0, emptyColor: 'rgba(255,255,255,.8)' });
      case 'minimal':
        c.fillStyle = white; c.fillRect(0, 0, w, h);
        c.fillStyle = brandColor; c.fillRect(0, 0, w, 22); c.fillRect(0, h - 22, w, 22);
        return look({ nameColor: ink, taglineColor: gray, footerColor: 'rgba(0,0,0,.59)', dividerColor: Q.alpha(brandColor, 40), gridTop: 560, logoY: 190, nameY: 385, taglineY: 445, logoRing: brandColor, tileShadow: false, tileBorderAlpha: 110, footerY: h - 70 });
      case 'midnight':
        g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0B1220'); g.addColorStop(1, '#111827');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        g = c.createRadialGradient(w / 2, 170, 0, w / 2, 170, 620); g.addColorStop(0, Q.alpha(brandColor, 150)); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        g = c.createRadialGradient(w, h, 0, w, h, 520); g.addColorStop(0, Q.alpha(brandColor, 80)); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(255,255,255,.35)'; [[80, 90], [1150, 70], [1010, 300], [190, 420], [1120, 500], [60, 620], [640, 40]].forEach(function (p) { circle(p[0], p[1], 4); });
        return look({ nameColor: white, taglineColor: light, footerColor: 'rgba(255,255,255,.67)', dividerColor: Q.alpha(light, 70), gridTop: 540, logoRing: light, tileShadow: false, tileBorderAlpha: 0, emptyColor: 'rgba(255,255,255,.75)' });
      case 'ribbon':
        c.fillStyle = Q.blend('#FFFFFF', brandColor, 0.06); c.fillRect(0, 0, w, h);
        c.fillStyle = brandColor; poly([w, 0, w - 360, 0, w, 360]); poly([0, h, 360, h, 0, h - 360]);
        c.fillStyle = Q.alpha(brandColor, 70); poly([w - 380, 0, w - 420, 0, w, 420, w, 380]); poly([380, h, 420, h, 0, h - 420, 0, h - 380]);
        var t = 300, b = 410, inset = 110, mid = (t + b) / 2 + 30;
        c.fillStyle = dark;
        poly([40, t + 30, inset + 20, t + 30, inset + 20, b + 30, 40, b + 30, 80, mid]);
        poly([w - 40, t + 30, w - inset - 20, t + 30, w - inset - 20, b + 30, w - 40, b + 30, w - 80, mid]);
        g = c.createLinearGradient(0, t, 0, b); g.addColorStop(0, brandColor); g.addColorStop(1, Q.blend(brandColor, '#000000', 0.2));
        c.fillStyle = g; c.fillRect(inset, t, w - inset * 2, b - t);
        return look({ nameColor: white, taglineColor: ink, footerColor: 'rgba(0,0,0,.59)', dividerColor: Q.alpha(brandColor, 50), gridTop: 560, logoY: 165, nameY: 382, taglineY: 495, logoRing: brandColor, tileBorderAlpha: 60, footerY: h - 70 });
      case 'frame':
        c.fillStyle = Q.blend('#FFFFFF', brandColor, 0.14); c.fillRect(0, 0, w, h);
        c.fillStyle = white; c.beginPath(); Q.rr(c, 36, 36, w - 72, h - 72, 48); c.fill();
        c.strokeStyle = brandColor; c.lineWidth = 10; c.beginPath(); Q.rr(c, 36, 36, w - 72, h - 72, 48); c.stroke();
        c.strokeStyle = Q.alpha(brandColor, 90); c.lineWidth = 3; c.beginPath(); Q.rr(c, 58, 58, w - 116, h - 116, 32); c.stroke();
        c.fillStyle = brandColor; [[58, 58], [w - 58, 58], [58, h - 58], [w - 58, h - 58]].forEach(function (p) { circle(p[0], p[1], 12); });
        return look({ nameColor: dark, taglineColor: gray, footerColor: 'rgba(0,0,0,.59)', dividerColor: Q.alpha(brandColor, 40), gridTop: 560, logoY: 195, nameY: 385, taglineY: 445, logoRing: brandColor, tileShadow: false, tileBorderAlpha: 90, footerY: h - 95 });
      default: // classic
        c.fillStyle = white; c.fillRect(0, 0, w, h);
        var hh = 560;
        c.save();
        c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, hh - 70); c.quadraticCurveTo(w / 2, hh + 70, 0, hh - 70); c.closePath();
        g = c.createLinearGradient(0, 0, w, hh); g.addColorStop(0, brandColor); g.addColorStop(1, dark);
        c.fillStyle = g; c.fill(); c.clip();
        c.fillStyle = 'rgba(255,255,255,.11)'; circle(w - 80, 60, 230); circle(90, hh - 40, 170);
        c.restore();
        return look({ nameColor: white, taglineColor: 'rgba(255,255,255,.88)', footerColor: 'rgba(0,0,0,.59)', dividerColor: Q.alpha(brandColor, 40), gridTop: 630 });
    }
  }

  function renderPoster(scale) {
    var k = kit();
    var cv = document.createElement('canvas');
    cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
    var c = cv.getContext('2d');
    c.scale(scale, scale);
    draw(c, k, entries(k));
    return cv;
  }

  /* ---------- Preview ---------- */
  var preview = $('[data-poster]');
  var errorEl = $('[data-error]');
  function paint() {
    engine.then(function () {
      var k = kit();
      var c = preview.getContext('2d');
      var s = preview.width / W;
      c.setTransform(s, 0, 0, s, 0, 0);
      try { draw(c, k, entries(k)); errorEl.hidden = true; }
      catch (e) { errorEl.textContent = 'One of the codes has too much text. Shorten it.'; errorEl.hidden = false; }
    });
  }
  // Sharp preview on high-DPI screens.
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  preview.width = Math.round(620 * dpr); preview.height = Math.round(877 * dpr);

  var timer;
  function queue() { clearTimeout(timer); timer = setTimeout(function () { paint(); save(); }, 120); }
  form.addEventListener('input', function (e) {
    if (e.target.name === 'brand') selectBrand(e.target.value);
    if (e.target.name === 'brandCustom') selectBrand(e.target.value);
    if (currentErrors[e.target.name]) { delete currentErrors[e.target.name]; showErrors(currentErrors); }
    queue();
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); });

  /* ---------- Logo (downsized locally, like the app) ---------- */
  function setLogo(dataUrl) {
    var img = new Image();
    img.onload = function () { logoImg = img; logoData = dataUrl; $('[data-logo-remove]').hidden = false; $('[data-logo-label]').textContent = 'Change'; queue(); };
    img.src = dataUrl;
  }
  form.elements.logo.addEventListener('change', function () {
    var f = this.files && this.files[0];
    if (!f) return;
    if (!/^image\//.test(f.type) || f.size > 5 * 1024 * 1024) { errorEl.textContent = 'Pick a PNG, JPG, WebP or SVG under 5 MB.'; errorEl.hidden = false; return; }
    Q.fileToImage(f).then(function (img) {
      var side = 320, iw = img.naturalWidth || 320, ih = img.naturalHeight || 320, s = side / Math.min(iw, ih);
      var cv = document.createElement('canvas'); cv.width = side; cv.height = side;
      var c = cv.getContext('2d');
      c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, side, side);
      c.drawImage(img, side / 2 - iw * s / 2, side / 2 - ih * s / 2, iw * s, ih * s);
      setLogo(cv.toDataURL('image/jpeg', 0.9));
    });
  });
  $('[data-logo-remove]').addEventListener('click', function () {
    logoImg = null; logoData = null; form.elements.logo.value = '';
    this.hidden = true; $('[data-logo-label]').textContent = 'Add logo';
    queue();
  });

  /* ---------- Export ---------- */
  var currentErrors = {};
  function check() {
    var k = kit();
    if (!k.enabled.length) { errorEl.textContent = 'Turn on at least one QR code.'; errorEl.hidden = false; errorEl.scrollIntoView({ block: 'center' }); return false; }
    currentErrors = validate(k);
    showErrors(currentErrors);
    if (Object.keys(currentErrors).length) {
      errorEl.textContent = 'Please fix the highlighted fields.'; errorEl.hidden = false;
      var first = form.querySelector('.has-error input'); if (first) first.focus();
      return false;
    }
    errorEl.hidden = true;
    return true;
  }
  function fileName(ext) { return Q.slug(kit().shopName || 'shop') + '-qr-poster.' + ext; }
  function done() { if (window.ApnaQR) window.ApnaQR.confetti(); }

  $('[data-pdf]').addEventListener('click', Q.gated('the Business QR Kit', function () {
    if (!check()) return;
    engine.then(function () { return Q.pdf([renderPoster(2)]); }).then(function (b) { Q.download(b, fileName('pdf')); done(); });
  }, check));
  $('[data-png]').addEventListener('click', Q.gated('the Business QR Kit', function () {
    if (!check()) return;
    engine.then(function () { return Q.canvasBlob(renderPoster(1.5)); }).then(function (b) { Q.download(b, fileName('png')); done(); });
  }, check));
  $('[data-print]').addEventListener('click', Q.gated('the Business QR Kit', function () {
    if (!check()) return;
    var holder = $('[data-print-sheets]');
    engine.then(function () { return Q.canvasBlob(renderPoster(2)); }).then(function (b) {
      holder.textContent = '';
      var img = new Image();
      img.onload = function () { document.body.classList.add('is-printing-sheets'); window.print(); };
      img.src = URL.createObjectURL(b);
      holder.appendChild(img);
    });
  }, check));
  window.addEventListener('afterprint', function () {
    document.body.classList.remove('is-printing-sheets');
    var holder = $('[data-print-sheets]');
    holder.querySelectorAll('img').forEach(function (i) { URL.revokeObjectURL(i.src); });
    holder.textContent = '';
  });
  var shareBtn = $('[data-share]');
  if (navigator.share && navigator.canShare) {
    shareBtn.hidden = false;
    shareBtn.addEventListener('click', Q.gated('the Business QR Kit', function () {
      if (!check()) return;
      engine.then(function () { return Q.canvasBlob(renderPoster(1.5)); }).then(function (b) {
        var file = new File([b], fileName('png'), { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: kit().shopName });
        Q.download(b, fileName('png'));
      }).catch(function () { /* cancelled */ });
    }, check));
  }

  load();
  paint();
})();
