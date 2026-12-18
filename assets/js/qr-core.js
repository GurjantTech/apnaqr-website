/* Apna QR — shared engine for the web tools (scanner, bulk create, print studio, business kit).
   Ports of the Android app's QrRenderer, QrContentParser, PrintRenderer helpers and KitPayloads, so codes
   look and behave the same on the web. Everything runs on the device; nothing is uploaded. */
(function () {
  'use strict';

  var ENCODER = '/assets/vendor/qrcode-generator-1.4.4.min.js';
  var DECODER = '/assets/vendor/jsQR-1.4.0.min.js';

  function loadScript(src) {
    if (window.ApnaQR && window.ApnaQR.loadScript) return window.ApnaQR.loadScript(src);
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  /* ---------- Payload helpers (QrPayloadBuilder.kt) ---------- */
  function enc(s) {
    return encodeURIComponent(s).replace(/[!'()~]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); });
  }
  function cleanPhone(n) { return String(n || '').trim().replace(/[^0-9+]/g, ''); }
  function escMe(s) { return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/:/g, '\\:').replace(/"/g, '\\"'); }
  function url(input) { var t = String(input || '').trim(); return /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(t) ? t : 'https://' + t; }

  var payload = {
    url: url,
    wifi: function (ssid, password, security, hidden) {
      var s = 'WIFI:T:' + security + ';S:' + escMe(ssid) + ';';
      if (security !== 'nopass') s += 'P:' + escMe(password || '') + ';';
      if (hidden) s += 'H:true;';
      return s + ';';
    },
    whatsapp: function (number, message) {
      var digits = String(number || '').replace(/\D/g, '');
      return 'https://wa.me/' + digits + (message && message.trim() ? '?text=' + enc(message) : '');
    },
    upi: function (vpa, name, amount, note) {
      var s = 'upi://pay?pa=' + enc(vpa.trim());
      if (name && name.trim()) s += '&pn=' + enc(name.trim());
      if (amount && amount.trim()) s += '&am=' + amount.trim();
      if (note && note.trim()) s += '&tn=' + enc(note.trim());
      return s + '&cu=INR';
    },
    enc: enc,
    cleanPhone: cleanPhone
  };

  /* ---------- Colour helpers ---------- */
  function hexToRgb(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbToHex(r) { return '#' + r.map(function (c) { return ('0' + Math.round(c).toString(16)).slice(-2); }).join('').toUpperCase(); }
  function luminance(hex) {
    return hexToRgb(hex).map(function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); })
      .reduce(function (s, c, i) { return s + c * [0.2126, 0.7152, 0.0722][i]; }, 0);
  }
  function contrast(a, b) { var x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function blend(a, b, t) { var x = hexToRgb(a), y = hexToRgb(b); return rgbToHex(x.map(function (c, i) { return c + (y[i] - c) * t; })); }
  function alpha(hex, a) { var c = hexToRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a / 255).toFixed(3) + ')'; }
  /** Brand colour darkened until it reads as dark-on-white for scanners (PosterRenderer.qrSafe). */
  function qrSafe(hex) { var c = hex, i = 0; while (contrast(c, '#FFFFFF') < 4.5 && i < 6) { c = blend(c, '#000000', 0.2); i++; } return c; }

  /* ---------- Encoder ---------- */
  function ready() {
    return loadScript(ENCODER).then(function () {
      if (window.qrcode && window.qrcode.stringToBytesFuncs) window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
    });
  }

  function matrix(text, ec) {
    var q = window.qrcode(0, ec || 'M');
    q.addData(text, 'Byte');
    q.make();
    var n = q.getModuleCount();
    return { n: n, isDark: function (x, y) { return q.isDark(y, x); } };
  }

  /* ---------- Styled renderer (QrRenderer.kt) ----------
     style: { fg, g2, bg, eye, dot: square|rounded|soft|dots, eyeStyle: square|rounded|circle,
              frame: none|border|bottom|top, frameColor, frameText, logo: CanvasImageSource|null } */
  var QUIET = 4, FINDER = 7, LOGO_FRACTION = 0.24;
  var DEFAULT_STYLE = { fg: '#111827', g2: null, bg: '#FFFFFF', eye: null, dot: 'square', eyeStyle: 'square', frame: 'none', frameColor: '#2D67E8', frameText: 'SCAN ME', logo: null };

  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function render(text, style, size) {
    var s = Object.assign({}, DEFAULT_STYLE, style || {});
    var useLogo = !!s.logo;
    var ec = useLogo ? 'H' : (s.dot !== 'square' ? 'Q' : 'M');
    var m0 = matrix(text, ec);
    var n = m0.n;

    var framed = s.frame && s.frame !== 'none';
    var labelled = s.frame === 'bottom' || s.frame === 'top';
    var framePad = framed ? Math.floor(size * 0.045) : 0;
    var labelH = labelled ? Math.floor(size * 0.16) : 0;
    var cardSize = size - framePad * 2;
    var totalH = size + labelH;
    var module = Math.floor(cardSize / (n + QUIET * 2));
    var qrPx = module * n;
    var cardLeft = framePad;
    var cardTop = framePad + (s.frame === 'top' ? labelH : 0);
    var ox = Math.floor(cardLeft + (cardSize - qrPx) / 2);
    var oy = Math.floor(cardTop + (cardSize - qrPx) / 2);

    var canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = totalH;
    var c = canvas.getContext('2d');
    var radius = size * 0.06;
    if (framed) {
      c.fillStyle = s.frameColor; c.beginPath(); rr(c, 0, 0, size, totalH, radius); c.fill();
    } else {
      c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, size, totalH);
    }
    c.fillStyle = s.bg; c.beginPath(); rr(c, cardLeft, cardTop, cardSize, cardSize, framed ? radius * 0.7 : 0); c.fill();

    if (labelH > 0 && s.frameText && s.frameText.trim()) {
      var top = s.frame === 'top' ? 0 : framePad + cardSize;
      c.fillStyle = luminance(s.frameColor) > 0.5 ? '#000000' : '#FFFFFF';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      var fs = labelH * 0.42;
      var label = s.frameText.trim();
      var setFont = function () { c.font = '700 ' + fs + 'px Inter, system-ui, sans-serif'; if ('letterSpacing' in c) c.letterSpacing = (fs * 0.08) + 'px'; };
      setFont();
      while (c.measureText(label).width > size - framePad * 4 && fs > 10) { fs -= 2; setFont(); }
      c.fillText(label, size / 2, top + labelH / 2);
      if ('letterSpacing' in c) c.letterSpacing = '0px';
    }

    var logoModules = useLogo ? (Math.floor(n * LOGO_FRACTION) | 1) : 0;
    var hs = Math.floor((n - logoModules) / 2), he = hs + logoModules;
    function inHole(x, y) { return useLogo && x >= hs && x < he && y >= hs && y < he; }
    function isFinder(x, y) { return (x < FINDER && y < FINDER) || (x >= n - FINDER && y < FINDER) || (x < FINDER && y >= n - FINDER); }
    function dark(x, y) { return x >= 0 && y >= 0 && x < n && y < n && m0.isDark(x, y) && !isFinder(x, y) && !inHole(x, y); }

    if (s.g2) {
      var g = c.createLinearGradient(ox, oy, ox + qrPx, oy + qrPx);
      g.addColorStop(0, s.fg); g.addColorStop(1, s.g2);
      c.fillStyle = g;
    } else c.fillStyle = s.fg;

    var m = module;
    c.beginPath();
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      if (!dark(x, y)) continue;
      var l = ox + x * m, t = oy + y * m;
      if (s.dot === 'dots') { c.moveTo(l + m / 2 + m * 0.46, t + m / 2); c.arc(l + m / 2, t + m / 2, m * 0.46, 0, Math.PI * 2); }
      else if (s.dot === 'soft') { var ins = m * 0.06; rr(c, l + ins, t + ins, m - ins * 2, m - ins * 2, m * 0.3); }
      else if (s.dot === 'rounded') {
        rr(c, l, t, m, m, m / 2);
        if (dark(x + 1, y)) c.rect(l + m / 2, t, m / 2, m);
        if (dark(x - 1, y)) c.rect(l, t, m / 2, m);
        if (dark(x, y + 1)) c.rect(l, t + m / 2, m, m / 2);
        if (dark(x, y - 1)) c.rect(l, t, m, m / 2);
      } else c.rect(l, t, m, m);
    }
    c.fill('nonzero');

    c.fillStyle = s.eye || s.fg;
    [[0, 0], [n - FINDER, 0], [0, n - FINDER]].forEach(function (p) { drawEye(c, ox + p[0] * m, oy + p[1] * m, m, s.eyeStyle); });

    if (useLogo) {
      var plate = logoModules * m, px = ox + hs * m, py = oy + hs * m;
      c.fillStyle = s.bg; c.beginPath(); rr(c, px, py, plate, plate, plate * 0.22); c.fill();
      var inset = plate * 0.1, dw = plate - inset * 2;
      c.save(); c.beginPath(); rr(c, px + inset, py + inset, dw, dw, plate * 0.18); c.clip();
      var iw = s.logo.naturalWidth || s.logo.width, ih = s.logo.naturalHeight || s.logo.height;
      var sc = Math.max(dw / iw, dw / ih);
      c.drawImage(s.logo, px + inset + dw / 2 - iw * sc / 2, py + inset + dw / 2 - ih * sc / 2, iw * sc, ih * sc);
      c.restore();
    }
    return canvas;
  }

  function drawEye(c, x, y, m, style) {
    var r = style === 'circle' ? [3.5, 2.5, 1.5] : style === 'rounded' ? [2.2, 1.4, 1] : [0, 0, 0];
    c.beginPath();
    rr(c, x, y, 7 * m, 7 * m, r[0] * m);
    rr(c, x + m, y + m, 5 * m, 5 * m, r[1] * m);
    c.fill('evenodd');
    c.beginPath(); rr(c, x + 2 * m, y + 2 * m, 3 * m, 3 * m, r[2] * m); c.fill();
  }

  /* Templates from the app's QrTemplates (frames included). appLogo = the Apna QR mark in the centre. */
  var TEMPLATES = [
    { id: 'brand', label: 'Brand', s1: '#2D67E8', s2: '#0A1F66', style: { fg: '#2D67E8', eye: '#0A1F66', dot: 'rounded', eyeStyle: 'rounded', frame: 'bottom', frameColor: '#2D67E8', appLogo: true } },
    { id: 'classic', label: 'Classic', s1: '#111827', s2: '#111827', style: {} },
    { id: 'ocean', label: 'Ocean', s1: '#1E3A8A', s2: '#2D67E8', style: { fg: '#1E3A8A', g2: '#2D67E8', eye: '#1E3A8A', dot: 'rounded', eyeStyle: 'rounded', frame: 'bottom', frameColor: '#2D67E8' } },
    { id: 'sunset', label: 'Sunset', s1: '#B91C1C', s2: '#C2410C', style: { fg: '#B91C1C', g2: '#C2410C', bg: '#FFFBF5', eye: '#9A3412', dot: 'dots', eyeStyle: 'circle', frame: 'border', frameColor: '#EA580C' } },
    { id: 'forest', label: 'Forest', s1: '#065F46', s2: '#047857', style: { fg: '#065F46', g2: '#047857', bg: '#F0FDF4', dot: 'soft', eyeStyle: 'rounded', frame: 'top', frameColor: '#059669' } },
    { id: 'royal', label: 'Royal', s1: '#4C1D95', s2: '#7C3AED', style: { fg: '#4C1D95', g2: '#7C3AED', eye: '#4C1D95', dot: 'rounded', eyeStyle: 'circle', frame: 'bottom', frameColor: '#6D28D9', appLogo: true } },
    { id: 'midnight', label: 'Midnight', s1: '#0F172A', s2: '#2D67E8', style: { fg: '#0F172A', eye: '#2D67E8', dot: 'dots', eyeStyle: 'rounded', frame: 'bottom', frameColor: '#0F172A' } },
    { id: 'candy', label: 'Candy', s1: '#BE185D', s2: '#7E22CE', style: { fg: '#BE185D', g2: '#7E22CE', bg: '#FFF7FB', dot: 'soft', eyeStyle: 'circle', frame: 'border', frameColor: '#DB2777' } }
  ];

  function appLogo() {
    if (!appLogo.p) appLogo.p = new Promise(function (resolve) {
      var i = new Image();
      i.onload = function () { resolve(i); };
      i.onerror = function () { resolve(null); };
      i.src = '/assets/img/logo-mark.svg';
    });
    return appLogo.p;
  }

  /** A saved/template style with its app logo resolved, ready for render(). */
  function resolveStyle(style) {
    var s = Object.assign({}, style || {});
    if (!s.appLogo) return Promise.resolve(s);
    return appLogo().then(function (img) { s.logo = img; return s; });
  }

  /* ---------- Decoder (camera + images) ---------- */
  var detector = null;
  function decoderReady() {
    if ('BarcodeDetector' in window && !detector) {
      return window.BarcodeDetector.getSupportedFormats().then(function (f) {
        // QR first; product and shipping barcodes too where the browser's detector supports them
        // (Chrome on Android, ChromeOS and macOS). The jsQR fallback reads QR codes only.
        var wanted = ['qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'data_matrix', 'pdf417', 'aztec'];
        var formats = wanted.filter(function (x) { return f.indexOf(x) !== -1; });
        if (f.indexOf('qr_code') !== -1) detector = new window.BarcodeDetector({ formats: formats });
      }).catch(function () {}).then(function () { return loadScript(DECODER); });
    }
    return loadScript(DECODER);
  }

  var work = document.createElement('canvas');
  var wctx = work.getContext('2d', { willReadFrequently: true });

  // blur > 0 softens the image first: dot and soft styles leave gaps between modules that jsQR
  // samples as light; a light blur merges neighbouring dots back into solid runs.
  function jsqrDecode(source, w, h, maxSide, invert, blur) {
    var sc = Math.min(1, maxSide / Math.max(w, h));
    work.width = Math.max(1, Math.round(w * sc)); work.height = Math.max(1, Math.round(h * sc));
    wctx.fillStyle = '#FFFFFF'; wctx.fillRect(0, 0, work.width, work.height);
    wctx.filter = blur ? 'blur(' + blur + 'px)' : 'none';
    wctx.drawImage(source, 0, 0, work.width, work.height);
    wctx.filter = 'none';
    var data = wctx.getImageData(0, 0, work.width, work.height);
    var r = window.jsQR(data.data, data.width, data.height, { inversionAttempts: invert ? 'attemptBoth' : 'dontInvert' });
    return r ? r.data : null;
  }

  /** Decodes one QR from an image, video frame or canvas. Resolves with the text or null. */
  function decode(source, opts) {
    opts = opts || {};
    var w = source.videoWidth || source.naturalWidth || source.width;
    var h = source.videoHeight || source.naturalHeight || source.height;
    if (!w || !h) return Promise.resolve(null);
    var viaDetector = detector
      ? detector.detect(source).then(function (codes) {
          if (!codes.length) return null;
          var qrCode = codes.filter(function (c) { return c.format === 'qr_code'; })[0];
          return (qrCode || codes[0]).rawValue;
        }).catch(function () { return null; })
      : Promise.resolve(null);
    return viaDetector.then(function (text) {
      if (text || !window.jsQR) return text;
      if (opts.fast) {
        // Camera: alternate plain and softened frames so dotted codes are caught too.
        decode.flip = !decode.flip;
        return jsqrDecode(source, w, h, decode.flip ? 720 : 480, false, decode.flip ? 0 : 2);
      }
      // Still images: a few sizes (tiny codes in big screenshots, blurry photos), inverted codes,
      // then softened passes for dotted styles.
      var passes = [[1200, 0], [800, 0], [1800, 0], [500, 0], [600, 2], [400, 1.5], [900, 3], [300, 1]];
      for (var i = 0; i < passes.length; i++) {
        var t = jsqrDecode(source, w, h, passes[i][0], true, passes[i][1]);
        if (t) return t;
      }
      return null;
    });
  }

  function fileToImage(file) {
    return new Promise(function (resolve, reject) {
      var u = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { resolve(img); setTimeout(function () { URL.revokeObjectURL(u); }, 1000); };
      img.onerror = function () { URL.revokeObjectURL(u); reject(new Error('bad image')); };
      img.src = u;
    });
  }

  /* ---------- Content parser (QrContentParser.kt) ---------- */
  var BLOCKED = ['javascript', 'file', 'content', 'intent', 'data', 'vbscript', 'about', 'android-app', 'blob'];
  var TYPE_LABELS = { url: 'Link', deeplink: 'App link', upi: 'UPI payment', whatsapp: 'WhatsApp', phone: 'Phone', sms: 'SMS', email: 'Email', wifi: 'Wi-Fi', contact: 'Contact', geo: 'Location', event: 'Event', text: 'Text' };
  var TYPE_ICONS = { url: 'link', deeplink: 'deeplink', upi: 'upi', whatsapp: 'whatsapp', phone: 'phone', sms: 'sms', email: 'mail', wifi: 'wifi', contact: 'user', geo: 'pin', event: 'calendar', text: 'text' };
  var TYPE_COLORS = { url: '--c-url', deeplink: '--c-deeplink', upi: '--c-upi', whatsapp: '--c-whatsapp', phone: '--c-phone', sms: '--c-sms', email: '--c-email', wifi: '--c-wifi', contact: '--c-contact', geo: '--c-location', event: '--c-event', text: '--c-text' };

  function dec(s) { try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch (e) { return s; } }
  function query(q) {
    var o = {};
    String(q || '').split('&').forEach(function (p) { var i = p.indexOf('='); if (i > 0) o[p.slice(0, i).toLowerCase()] = dec(p.slice(i + 1)); });
    return o;
  }
  function after(s, ch) { var i = s.indexOf(ch); return i < 0 ? '' : s.slice(i + 1); }
  function before(s, ch) { var i = s.indexOf(ch); return i < 0 ? s : s.slice(0, i); }
  function meFields(body) {
    var out = {}, tok = '';
    function flush() { var i = tok.indexOf(':'); if (i > 0) { var k = tok.slice(0, i).toUpperCase(); (out[k] = out[k] || []).push(tok.slice(i + 1)); } tok = ''; }
    for (var i = 0; i < body.length; i++) {
      var c = body[i];
      if (c === '\\' && i + 1 < body.length) { tok += body[++i]; }
      else if (c === ';') flush();
      else tok += c;
    }
    flush();
    return out;
  }
  function unescapeV(s) { return s.replace(/\\[nN]/g, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';'); }
  function unfold(raw) {
    return raw.replace(/\r\n /g, '').replace(/\n /g, '').split(/\r?\n/).map(function (line) {
      var i = line.indexOf(':'); if (i <= 0) return null;
      var key = line.slice(0, i).split(';')[0].split('.').pop().toUpperCase();
      return [key, unescapeV(line.slice(i + 1)).trim()];
    }).filter(Boolean);
  }
  function icalDate(v) {
    var m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(v || '');
    if (!m) return v;
    var d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
    return d.toLocaleString(undefined, m[4] ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' });
  }

  function parse(input) {
    var raw = String(input || '').trim();
    var up = raw.toUpperCase();
    var r = { raw: raw, type: 'text', title: '', fields: [], unsafe: false };
    function f(label, value) { if (value != null && String(value).trim()) r.fields.push([label, String(value)]); }
    try {
      if (up.indexOf('WIFI:') === 0) {
        var w = meFields(raw.slice(5));
        if (!w.S) throw 0;
        r.type = 'wifi'; r.title = w.S[0];
        var sec = (w.T && w.T[0] || '').toUpperCase();
        r.wifi = { ssid: w.S[0], password: w.P && w.P[0] || '', security: sec === 'WEP' ? 'WEP' : (sec === 'NOPASS' || sec === '' && !(w.P && w.P[0])) ? 'nopass' : 'WPA' };
        f('Network', w.S[0]); f('Security', r.wifi.security === 'nopass' ? 'Open' : r.wifi.security === 'WEP' ? 'WEP' : 'WPA/WPA2/WPA3');
        f('Password', r.wifi.password); if (w.H && /true/i.test(w.H[0])) f('Hidden', 'Yes');
      } else if (up.indexOf('BEGIN:VCARD') === 0 || up.indexOf('MECARD:') === 0) {
        r.type = 'contact';
        var name, phones = [], emails = [], org, adr, site;
        if (up.indexOf('MECARD:') === 0) {
          var mc = meFields(raw.slice(7));
          name = mc.N && mc.N[0].split(',').reverse().join(' ').trim();
          phones = mc.TEL || []; emails = mc.EMAIL || []; org = mc.ORG && mc.ORG[0]; adr = mc.ADR && mc.ADR[0]; site = mc.URL && mc.URL[0];
        } else {
          var L = unfold(raw);
          var vals = function (k) { return L.filter(function (p) { return p[0] === k; }).map(function (p) { return p[1]; }); };
          name = vals('FN')[0];
          if (!name && vals('N')[0]) { var np = vals('N')[0].split(';'); name = ((np[1] || '') + ' ' + np[0]).trim(); }
          phones = vals('TEL'); emails = vals('EMAIL');
          org = vals('ORG')[0] && vals('ORG')[0].replace(/;/g, ' ').trim();
          adr = vals('ADR')[0] && vals('ADR')[0].split(';').filter(function (x) { return x.trim(); }).join(', ');
          site = vals('URL')[0];
        }
        r.title = name || phones[0] || emails[0] || 'Contact';
        f('Name', name); phones.forEach(function (p) { f('Phone', p); }); emails.forEach(function (e) { f('Email', e); });
        f('Company', org); f('Address', adr); f('Website', site);
      } else if (up.indexOf('BEGIN:VEVENT') === 0 || up.indexOf('BEGIN:VCALENDAR') === 0) {
        r.type = 'event';
        var E = unfold(raw), val = function (k) { var p = E.filter(function (x) { return x[0] === k; })[0]; return p && p[1]; };
        r.title = val('SUMMARY') || 'Event';
        f('Title', val('SUMMARY')); f('Starts', icalDate(val('DTSTART'))); f('Ends', icalDate(val('DTEND'))); f('Location', val('LOCATION')); f('Notes', val('DESCRIPTION'));
      } else if (up.indexOf('MATMSG:') === 0) {
        var mm = meFields(raw.slice(7));
        r.type = 'email'; r.title = mm.TO && mm.TO[0] || 'Email';
        r.email = { to: r.title, subject: mm.SUB && mm.SUB[0], body: mm.BODY && mm.BODY[0] };
        f('To', r.email.to); f('Subject', r.email.subject); f('Message', r.email.body);
      } else if (up.indexOf('SMSTO:') === 0 || up.indexOf('SMS:') === 0) {
        var body = after(raw, ':'), parts = [before(body, ':'), body.indexOf(':') >= 0 ? after(body, ':') : null];
        var num = before(parts[0], '?');
        var msg = parts[1] != null ? parts[1] : query(after(parts[0], '?')).body;
        r.type = 'sms'; r.title = 'SMS to ' + num; r.sms = { number: num, body: msg || '' };
        f('To', num); f('Message', msg);
      } else if (up.indexOf('MAILTO:') === 0) {
        var mb = after(raw, ':'), q = query(after(mb, '?'));
        r.type = 'email'; r.title = dec(before(mb, '?'));
        r.email = { to: r.title, subject: q.subject, body: q.body };
        f('To', r.title); f('Subject', q.subject); f('Message', q.body);
      } else if (up.indexOf('TEL:') === 0) {
        r.type = 'phone'; r.title = after(raw, ':').trim(); f('Number', r.title);
      } else if (up.indexOf('GEO:') === 0) {
        var gb = after(raw, ':'), co = before(gb, '?').split(','), gq = after(gb, 'q=');
        var lat = parseFloat(co[0]), lng = parseFloat(co[1]);
        var place = gq ? dec(gq) : null;
        r.type = 'geo'; r.geo = { lat: lat, lng: lng, q: place };
        r.title = place || (isNaN(lat) ? 'Location' : lat + ', ' + lng);
        f('Place', place); if (!isNaN(lat) && !isNaN(lng)) f('Coordinates', lat + ', ' + lng);
      } else if (up.indexOf('UPI://') === 0) {
        var uq = query(after(raw, '?'));
        r.type = 'upi'; r.title = uq.pn || uq.pa || 'UPI payment'; r.upi = uq;
        f('Payee', uq.pn); f('UPI ID', uq.pa); f('Amount', uq.am ? '₹' + uq.am : null); f('Note', uq.tn);
      } else if (/^https?:\/\//i.test(raw)) {
        parseHttp(raw, r, f);
      } else if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(raw)) {
        r.type = 'email'; r.title = raw; r.email = { to: raw }; f('To', raw);
      } else if (/^\+?[0-9][0-9 ()\-]{5,19}$/.test(raw) && raw.replace(/\D/g, '').length >= 6) {
        r.type = 'phone'; r.title = raw; f('Number', raw);
      } else if (raw.indexOf(' ') < 0 && /^(www\.)?([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,24}(:\d{1,5})?(\/\S*)?$/.test(raw)) {
        parseHttp('https://' + raw, r, f);
      } else {
        var sm = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(raw);
        var scheme = sm && sm[1].toLowerCase();
        if (scheme && BLOCKED.indexOf(scheme) !== -1) { r.unsafe = true; throw 0; }
        var looksLink = scheme && (raw.slice(scheme.length, scheme.length + 3) === '://' || ['market', 'whatsapp', 'tg', 'spotify', 'zoommtg', 'skype'].indexOf(scheme) !== -1);
        if (!looksLink || /\s/.test(raw)) throw 0;
        r.type = 'deeplink'; r.title = raw; f('Link', raw); f('App', scheme);
      }
    } catch (e) {
      r.type = 'text'; r.fields = [];
      r.title = raw.split('\n')[0].slice(0, 80);
      f('Text', raw);
    }
    if (!r.title) r.title = raw.slice(0, 80);
    if (!r.fields.length) f('Content', raw);
    r.label = TYPE_LABELS[r.type];
    r.icon = TYPE_ICONS[r.type];
    r.color = TYPE_COLORS[r.type];
    return r;
  }

  function parseHttp(raw, r, f) {
    var u;
    try { u = new URL(raw.replace(/ /g, '%20')); } catch (e) { throw 0; }
    var host = u.hostname.toLowerCase();
    if (host === 'wa.me' || (/whatsapp\.com$/.test(host) && u.pathname.indexOf('/send') === 0)) {
      var phone = host === 'wa.me' ? u.pathname.replace(/\//g, '') : u.searchParams.get('phone');
      r.type = 'whatsapp'; r.title = phone ? ('WhatsApp +' + phone).replace('++', '+') : 'WhatsApp chat'; r.href = raw;
      f('Number', phone); f('Message', u.searchParams.get('text')); f('Link', raw);
      return;
    }
    r.type = 'url'; r.href = raw; r.secure = /^https/i.test(raw);
    r.title = host.replace(/^www\./, '') || raw;
    f('Link', raw);
  }

  /* ---------- Downloads ---------- */
  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function canvasBlob(canvas, type, q) {
    return new Promise(function (resolve) { canvas.toBlob(resolve, type || 'image/png', q); });
  }
  function csvCell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function stamp() { var d = new Date(), p = function (x) { return ('0' + x).slice(-2); }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()); }
  function slug(s) { return String(s || 'qr').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'qr'; }

  /* Minimal PDF writer: one full-page JPEG per page (A4 = 595 × 842 pt). */
  function pdf(canvases, wPt, hPt) {
    wPt = wPt || 595; hPt = hPt || 842;
    return Promise.all(canvases.map(function (cv) {
      return canvasBlob(cv, 'image/jpeg', 0.92).then(function (b) { return b.arrayBuffer(); }).then(function (buf) { return { w: cv.width, h: cv.height, data: new Uint8Array(buf) }; });
    })).then(function (imgs) {
      var te = new TextEncoder(), parts = [], offsets = [], len = 0;
      function push(x) { var b = typeof x === 'string' ? te.encode(x) : x; parts.push(b); len += b.length; }
      function obj(id, body) { offsets[id] = len; push(id + ' 0 obj\n'); body.forEach(push); push('\nendobj\n'); }
      var N = imgs.length, kids = [];
      for (var i = 0; i < N; i++) kids.push((3 + i * 3) + ' 0 R');
      push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
      obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
      obj(2, ['<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + N + ' >>']);
      imgs.forEach(function (im, i) {
        var pid = 3 + i * 3, cid = pid + 1, iid = pid + 2;
        var content = 'q ' + wPt + ' 0 0 ' + hPt + ' 0 0 cm /Im0 Do Q';
        obj(pid, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + wPt + ' ' + hPt + '] /Resources << /XObject << /Im0 ' + iid + ' 0 R >> >> /Contents ' + cid + ' 0 R >>']);
        obj(cid, ['<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream']);
        obj(iid, ['<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.data.length + ' >>\nstream\n', im.data, '\nendstream']);
      });
      var xref = len, total = 3 + N * 3;
      var x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
      for (var k = 1; k < total; k++) x += ('0000000000' + offsets[k]).slice(-10) + ' 00000 n \n';
      push(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
      return new Blob(parts, { type: 'application/pdf' });
    });
  }

  /* Minimal ZIP writer (stored, no compression; PNGs are already compressed). */
  var CRC = (function () { var t = [], c; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var te = new TextEncoder(), parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = te.encode(f.name), data = f.data, crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 33, true); // 1980-01-01
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(h.buffer, name, data);
      var cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true); cd.setUint16(14, 33, true);
      cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true); cd.setUint16(28, name.length, true);
      cd.setUint32(42, offset, true);
      central.push(cd.buffer, name);
      offset += 30 + name.length + data.length;
    });
    var cdSize = central.reduce(function (s, b) { return s + b.byteLength; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [end.buffer]), { type: 'application/zip' });
  }

  /* ---------- Text helpers for canvas layouts ---------- */
  function font(c, size, bold) { c.font = (bold ? '700 ' : '400 ') + size + 'px Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'; }
  function fit(c, text, maxW, size, minSize, bold) { font(c, size, bold); while (c.measureText(text).width > maxW && size > minSize) { size -= 2; font(c, size, bold); } return size; }
  function ellipsize(c, text, maxW) {
    if (c.measureText(text).width <= maxW) return text;
    var s = text;
    while (s.length > 1 && c.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }
  function wrap(c, text, maxW, maxLines) {
    var words = String(text).split(/\s+/), lines = [], line = '';
    words.forEach(function (w) {
      var t = line ? line + ' ' + w : w;
      if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    });
    if (line) lines.push(line);
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = ellipsize(c, lines[maxLines - 1] + '…', maxW); }
    return lines.map(function (l) { return ellipsize(c, l, maxW); });
  }

  /* Hand-off to Print Studio (PrintQueue.kt), across pages. */
  var PRINT_KEY = 'apnaqr-print-queue';
  var printQueue = {
    send: function (items) { try { sessionStorage.setItem(PRINT_KEY, JSON.stringify(items)); } catch (e) { /* ignore */ } },
    take: function () { try { var v = JSON.parse(sessionStorage.getItem(PRINT_KEY)); sessionStorage.removeItem(PRINT_KEY); return v; } catch (e) { return null; } }
  };

  function toast(msg) {
    var t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.classList.remove('is-on'); }, 2400);
  }
  function copy(text) {
    var done = function () { toast('Copied'); };
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    fallback();
    function fallback() { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ } ta.remove(); }
    return Promise.resolve();
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /** Wraps a click handler: precheck (validation) first, then the free-export gate in main.js, then fn. */
  function gated(feature, fn, precheck) {
    return function () {
      var self = this, args = arguments;
      if (precheck && !precheck()) return;
      var g = window.ApnaQR && window.ApnaQR.gate;
      if (!g) return fn.apply(self, args);
      g(feature).then(function (ok) { if (ok) fn.apply(self, args); });
    };
  }

  window.QRCore = {
    ready: ready, matrix: matrix, render: render, rr: rr, TEMPLATES: TEMPLATES, appLogo: appLogo, resolveStyle: resolveStyle,
    decoderReady: decoderReady, decode: decode, fileToImage: fileToImage,
    parse: parse, payload: payload,
    contrast: contrast, luminance: luminance, blend: blend, alpha: alpha, qrSafe: qrSafe,
    download: download, canvasBlob: canvasBlob, pdf: pdf, zip: zip, csvCell: csvCell, stamp: stamp, slug: slug,
    font: font, fit: fit, ellipsize: ellipsize, wrap: wrap,
    printQueue: printQueue, gated: gated, toast: toast, copy: copy, esc: esc
  };
})();
