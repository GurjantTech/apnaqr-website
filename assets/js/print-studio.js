/* Apna QR — QR Print Studio (PrintRenderer.kt / PrintStudioScreen in the app).
   A4 design canvas 1240 × 1754 = 210 × 297 mm, so label and sticker sheets line up with real stationery. */
(function () {
  'use strict';

  var root = document.querySelector('[data-studio]');
  if (!root || !window.QRCore) return;
  var Q = window.QRCore;
  var sheetsHolder = document.querySelector('[data-print-sheets]');
  if (sheetsHolder) document.body.appendChild(sheetsHolder); // must be a direct child of <body> for the print CSS
  var $ = function (s) { return document.querySelector(s); };

  var W = 1240, H = 1754, MM = W / 210, MAX_COPIES = 999;
  var PER_PAGE = { large: 6, medium: 12, small: 24, labels: 21, stickers: 20, tent: 1 };
  var HINTS = {
    labels: 'Fits standard A4 label sheets (63.5 × 38.1 mm, 3 × 7).',
    tent: 'Print, fold along the dotted line and stand it on the table.'
  };
  var SAMPLE = { key: 'sample', content: 'https://apnaqr.in', caption: 'Your QR', copies: 1 };

  var items = [];   // { key, content, caption, copies, style }
  var engine = Q.ready();
  var logo = Q.appLogo();

  /* ---------- State ---------- */
  function opts() {
    return {
      layout: root.querySelector('input[name="layout"]:checked').value,
      captions: root.querySelector('input[name="captions"]').checked,
      cut: root.querySelector('input[name="cut"]').checked,
      styles: root.querySelector('input[name="styles"]').checked
    };
  }
  function key() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function addItem(content, caption, style) {
    content = String(content || '').trim();
    if (!content) return;
    items.push({ key: key(), content: content, caption: caption != null ? caption : Q.parse(content).title.slice(0, 40), copies: 1, style: style || null });
  }
  function pages(list, o) {
    var cells = [];
    list.forEach(function (it) { for (var i = 0; i < Math.min(Math.max(1, it.copies | 0), MAX_COPIES); i++) cells.push(it); });
    var out = [];
    for (var j = 0; j < cells.length; j += PER_PAGE[o.layout]) out.push(cells.slice(j, j + PER_PAGE[o.layout]));
    return out;
  }

  /* ---------- Drawing ---------- */
  var cache = {};
  var cacheKeys = [];
  function qrFor(item, o, px, logoImg) {
    var styled = o.styles && item.style;
    var k = (styled ? JSON.stringify(item.style) : 'plain') + '|' + px + '|' + item.content;
    if (cache[k]) return cache[k];
    var style = styled ? Object.assign({}, item.style) : {};
    if (styled && !style.frameText) style.frameText = 'SCAN ME';
    if (styled && style.appLogo) style.logo = logoImg;
    var cv;
    try { cv = Q.render(item.content, style, px); } catch (e) { cv = Q.render(item.content.slice(0, 1000), {}, px); }
    cache[k] = cv; cacheKeys.push(k);
    if (cacheKeys.length > 80) delete cache[cacheKeys.shift()];
    return cv;
  }

  function drawQr(c, item, o, x, y, w, h, scale, logoImg) {
    var px = Math.max(120, Math.round(Math.min(w, h) * scale));
    var bmp = qrFor(item, o, px, logoImg);
    var s = Math.min(w / bmp.width, h / bmp.height);
    var dw = bmp.width * s, dh = bmp.height * s;
    c.drawImage(bmp, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  function cutStroke(c, dark) {
    c.lineWidth = 0.35 * MM;
    c.strokeStyle = dark ? 'rgba(0,0,0,.55)' : 'rgba(0,0,0,.35)';
    c.setLineDash([2 * MM, 1.5 * MM]);
  }
  function text(c, size, bold) { Q.font(c, size, bold); c.fillStyle = '#191919'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; }

  function drawPage(c, page, o, scale, logoImg) {
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, W, H);
    if (o.layout === 'large') grid(c, page, o, 2, 3, scale, logoImg);
    else if (o.layout === 'medium') grid(c, page, o, 3, 4, scale, logoImg);
    else if (o.layout === 'small') grid(c, page, o, 4, 6, scale, logoImg);
    else if (o.layout === 'labels') labels(c, page, o, scale, logoImg);
    else if (o.layout === 'stickers') stickers(c, page, o, scale, logoImg);
    else if (page[0]) tent(c, page[0], o, scale, logoImg);
  }

  function grid(c, page, o, cols, rows, scale, logoImg) {
    var margin = 10 * MM, gap = 5 * MM;
    var cw = (W - margin * 2 - gap * (cols - 1)) / cols;
    var ch = (H - margin * 2 - gap * (rows - 1)) / rows;
    page.forEach(function (item, i) {
      var x = margin + (i % cols) * (cw + gap), y = margin + Math.floor(i / cols) * (ch + gap);
      if (o.cut) { c.save(); cutStroke(c); c.beginPath(); Q.rr(c, x, y, cw, ch, 3 * MM); c.stroke(); c.restore(); }
      var pad = 3 * MM;
      var capH = o.captions ? Math.min(cw * 0.13, 9 * MM) : 0;
      drawQr(c, item, o, x + pad, y + pad, cw - pad * 2, ch - pad * 2 - capH, scale, logoImg);
      if (o.captions && item.caption) {
        text(c, capH * 0.62, true);
        c.fillText(Q.ellipsize(c, item.caption, cw - pad * 2), x + cw / 2, y + ch - pad - capH * 0.28);
      }
    });
  }

  function labels(c, page, o, scale, logoImg) {
    var w = 63.5 * MM, h = 38.1 * MM, left = 7.2 * MM, top = 15.15 * MM, pitchX = 66.0 * MM;
    page.forEach(function (item, i) {
      var x = left + (i % 3) * pitchX, y = top + Math.floor(i / 3) * h;
      if (o.cut) { c.save(); cutStroke(c); c.beginPath(); Q.rr(c, x, y, w, h, 2 * MM); c.stroke(); c.restore(); }
      var pad = 2.5 * MM, qr = h - pad * 2;
      var bx = o.captions ? x + pad : x + w / 2 - qr / 2;
      drawQr(c, item, o, bx, y + pad, qr, qr, scale, logoImg);
      if (o.captions && item.caption) {
        var tw = w - qr - pad * 3;
        text(c, 3.4 * MM, true); c.textAlign = 'left';
        var lines = Q.wrap(c, item.caption, tw, 4), lh = 3.4 * MM * 1.2;
        var ty = y + h / 2 - (lines.length * lh) / 2 + 3.4 * MM * 0.9;
        lines.forEach(function (l, j) { c.fillText(l, bx + qr + pad, ty + j * lh); });
      }
    });
  }

  function stickers(c, page, o, scale, logoImg) {
    var d = 45 * MM, pitch = 50 * MM;
    var left = (W - (pitch * 3 + d)) / 2, top = (H - (pitch * 4 + d)) / 2;
    page.forEach(function (item, i) {
      var cx = left + (i % 4) * pitch + d / 2, cy = top + Math.floor(i / 4) * pitch + d / 2;
      if (o.cut) { c.save(); cutStroke(c); c.beginPath(); c.arc(cx, cy, d / 2, 0, Math.PI * 2); c.stroke(); c.restore(); }
      var qr = (o.captions ? 27 : 30) * MM, qy = o.captions ? cy - 3 * MM : cy;
      drawQr(c, item, o, cx - qr / 2, qy - qr / 2, qr, qr, scale, logoImg);
      if (o.captions && item.caption) {
        text(c, 3 * MM, true);
        c.fillText(Q.ellipsize(c, item.caption, 28 * MM), cx, qy + qr / 2 + 4.2 * MM);
      }
    });
  }

  // Bottom half upright, top half rotated 180°: fold on the dotted line and both sides read correctly.
  function tent(c, item, o, scale, logoImg) {
    var half = H / 2;
    tentHalf(c, item, o, half, scale, logoImg);
    c.save(); c.translate(W / 2, half / 2); c.rotate(Math.PI); c.translate(-W / 2, -half / 2);
    tentHalf(c, item, o, 0, scale, logoImg);
    c.restore();
    c.save(); cutStroke(c, true); c.beginPath(); c.moveTo(8 * MM, half); c.lineTo(W - 8 * MM, half); c.stroke(); c.restore();
  }
  function tentHalf(c, item, o, top, scale, logoImg) {
    var title = o.captions && item.caption ? item.caption : 'SCAN ME';
    var maxW = W - 30 * MM;
    var fs = Q.fit(c, title, maxW, 11 * MM, 6 * MM, true);
    text(c, fs, true);
    c.fillText(Q.ellipsize(c, title, maxW), W / 2, top + 26 * MM);
    var qr = 88 * MM, qTop = top + 34 * MM;
    drawQr(c, item, o, W / 2 - qr / 2, qTop, qr, qr, scale, logoImg);
    text(c, 5 * MM, false); c.fillStyle = 'rgba(0,0,0,.67)';
    c.fillText('Scan with your phone camera', W / 2, qTop + qr + 10 * MM);
  }

  function renderPage(page, o, scale, logoImg) {
    var cv = document.createElement('canvas');
    cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
    var c = cv.getContext('2d');
    c.scale(scale, scale);
    drawPage(c, page, o, scale, logoImg);
    return cv;
  }

  /* ---------- UI ---------- */
  var list = $('[data-items]'), sheets = $('[data-sheets]'), errorEl = $('[data-error]');

  function renderItems() {
    $('[data-empty]').hidden = items.length > 0;
    $('[data-n]').textContent = items.length ? '(' + items.length + ')' : '';
    list.innerHTML = items.map(function (it, i) {
      return '<li data-key="' + it.key + '">' +
        '<div class="studio__content" title="' + Q.esc(it.content) + '">' + Q.esc(it.content) + '</div>' +
        '<label class="field"><span class="sr-only">Caption</span><input data-f="caption" type="text" maxlength="60" placeholder="Caption (optional)" value="' + Q.esc(it.caption) + '"></label>' +
        '<label class="field studio__copies"><span>Copies</span><input data-f="copies" type="number" inputmode="numeric" min="1" max="' + MAX_COPIES + '" value="' + it.copies + '"></label>' +
        '<button type="button" class="icon-btn" data-remove aria-label="Remove code ' + (i + 1) + '"><svg class="i" aria-hidden="true"><use href="/assets/img/icons.svg#i-x"/></svg></button>' +
        '</li>';
    }).join('');
  }

  var token = 0;
  function preview() {
    var o = opts();
    var hint = $('[data-layout-hint]');
    hint.textContent = HINTS[o.layout] || ''; hint.hidden = !HINTS[o.layout];
    var sample = !items.length;
    $('[data-sample]').hidden = !sample;
    var ps = pages(sample ? [SAMPLE] : items, o);
    $('[data-pages]').textContent = ps.length + (ps.length === 1 ? ' page' : ' pages') + (ps.length > 4 ? ' · showing the first 4' : '');
    var my = ++token;
    Promise.all([engine, logo]).then(function (r) {
      if (my !== token) return;
      sheets.textContent = '';
      ps.slice(0, 4).forEach(function (page) {
        var cv = renderPage(page, o, 0.4, r[1]);
        cv.className = 'sheet';
        sheets.appendChild(cv);
      });
    });
  }

  var timer;
  function queue() { clearTimeout(timer); timer = setTimeout(preview, 150); }

  list.addEventListener('input', function (e) {
    var li = e.target.closest('li'); if (!li) return;
    var it = items.filter(function (x) { return x.key === li.getAttribute('data-key'); })[0]; if (!it) return;
    var f = e.target.getAttribute('data-f');
    if (f === 'caption') it.caption = e.target.value;
    if (f === 'copies') it.copies = Math.min(MAX_COPIES, Math.max(1, parseInt(e.target.value, 10) || 1));
    queue();
  });
  list.addEventListener('click', function (e) {
    if (!e.target.closest('[data-remove]')) return;
    var k = e.target.closest('li').getAttribute('data-key');
    items = items.filter(function (x) { return x.key !== k; });
    renderItems(); queue();
  });
  $('[data-add]').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = e.target.elements.newCode;
    if (!input.value.trim()) return;
    addItem(input.value);
    input.value = '';
    renderItems(); queue();
  });
  root.querySelectorAll('input[name="layout"], .studio__opts input').forEach(function (i) { i.addEventListener('change', queue); });

  /* ---------- Export ---------- */
  function exportPages(scale) {
    if (!items.length) {
      errorEl.textContent = 'Add at least one QR code first. The preview only shows a sample.'; errorEl.hidden = false;
      errorEl.scrollIntoView({ block: 'center' });
      var add = document.querySelector('input[name="newCode"]'); if (add) add.focus({ preventScroll: true });
      return null;
    }
    errorEl.hidden = true;
    if (!scale) return true;
    var o = opts();
    return Promise.all([engine, logo]).then(function (r) {
      return pages(items, o).map(function (p) { return renderPage(p, o, scale, r[1]); });
    });
  }
  function requireItems() { return exportPages(0) !== null; } // shows the "add a code" message when empty
  function busy(btn, on) { root.querySelectorAll('.tool__actions .btn').forEach(function (b) { b.disabled = on; }); if (btn) btn.setAttribute('aria-busy', String(on)); }

  $('[data-pdf]').addEventListener('click', Q.gated('Print Studio', function () {
    var job = exportPages(2); if (!job) return;
    busy(this, true);
    job.then(function (cvs) { return Q.pdf(cvs); }).then(function (b) { Q.download(b, 'apnaqr-print-' + Q.stamp() + '.pdf'); if (window.ApnaQR) window.ApnaQR.confetti(); })
      .finally(function () { busy(null, false); });
  }, requireItems));
  $('[data-png]').addEventListener('click', Q.gated('Print Studio', function () {
    var job = exportPages(2); if (!job) return;
    busy(this, true);
    job.then(function (cvs) {
      return Promise.all(cvs.map(function (cv, i) {
        return Q.canvasBlob(cv).then(function (b) { return b.arrayBuffer(); }).then(function (buf) { return { name: 'page-' + (i + 1) + '.png', data: new Uint8Array(buf) }; });
      }));
    }).then(function (files) {
      if (files.length === 1) Q.download(new Blob([files[0].data], { type: 'image/png' }), 'apnaqr-print-' + Q.stamp() + '.png');
      else Q.download(Q.zip(files), 'apnaqr-print-' + Q.stamp() + '.zip');
    }).finally(function () { busy(null, false); });
  }, requireItems));
  $('[data-print-now]').addEventListener('click', Q.gated('Print Studio', function () {
    var job = exportPages(2); if (!job) return;
    busy(this, true);
    var holder = $('[data-print-sheets]');
    job.then(function (cvs) {
      return Promise.all(cvs.map(function (cv) { return Q.canvasBlob(cv); }));
    }).then(function (blobs) {
      holder.textContent = '';
      return Promise.all(blobs.map(function (b) {
        return new Promise(function (res) { var img = new Image(); img.onload = res; img.onerror = res; img.src = URL.createObjectURL(b); holder.appendChild(img); });
      }));
    }).then(function () {
      document.body.classList.add('is-printing-sheets');
      window.print();
    }).finally(function () { busy(null, false); });
  }, requireItems));
  window.addEventListener('afterprint', function () {
    document.body.classList.remove('is-printing-sheets');
    var holder = $('[data-print-sheets]');
    holder.querySelectorAll('img').forEach(function (i) { URL.revokeObjectURL(i.src); });
    holder.textContent = '';
  });

  /* ---------- Boot: codes sent from Bulk create / Batch scan ---------- */
  var queued = Q.printQueue.take();
  if (queued && queued.length) queued.forEach(function (q) { addItem(q.content, q.caption, q.style); });
  renderItems();
  preview();
})();
