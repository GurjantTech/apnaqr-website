/* Apna QR — Bulk create (BulkCreateScreen in the app): one QR per line, ZIP download, print, save. */
(function () {
  'use strict';

  var root = document.querySelector('[data-bulk]');
  if (!root || !window.QRCore) return;
  var Q = window.QRCore;
  var MAX_ITEMS = 500, PREVIEW = 12;
  var $ = function (s) { return root.querySelector(s); };
  var ta = root.querySelector('textarea[name="lines"]');
  var grid = $('[data-grid]'), zipBtn = $('[data-zip]'), zipLabel = $('[data-zip-label]');
  var printBtn = $('[data-print]'), errorEl = $('[data-error]');
  var template = 'classic';
  var engine = Q.ready();

  /* Template picker */
  var picker = $('[data-templates]');
  Q.TEMPLATES.forEach(function (t) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'tpl'; b.textContent = t.label;
    b.style.setProperty('--s1', t.s1); b.style.setProperty('--s2', t.s2);
    b.setAttribute('aria-pressed', String(t.id === template));
    b.addEventListener('click', function () {
      template = t.id;
      picker.querySelectorAll('.tpl').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      queue();
    });
    picker.appendChild(b);
  });

  function lines() {
    var seen = {}, out = [];
    ta.value.split(/\r?\n/).forEach(function (l) { l = l.trim(); if (l && !seen[l]) { seen[l] = 1; out.push(l); } });
    return out.slice(0, MAX_ITEMS);
  }
  function caption(text) { return Q.parse(text).title.slice(0, 40); }
  function withLabel() { return root.querySelector('input[name="label"]').checked; }
  function size() { return +root.querySelector('input[name="size"]:checked').value; }

  function styleFor(text, base) {
    var s = Object.assign({}, base);
    if (withLabel()) {
      if (!s.frame || s.frame === 'none' || s.frame === 'border') { s.frame = 'bottom'; s.frameColor = s.frameColor || '#111827'; }
      s.frameText = caption(text);
    } else if (s.frame === 'bottom' || s.frame === 'top') {
      s.frameText = 'SCAN ME';
    }
    return s;
  }
  function baseStyle() {
    var t = Q.TEMPLATES.filter(function (x) { return x.id === template; })[0];
    return Q.resolveStyle(t.style);
  }

  function render() {
    var items = lines();
    $('[data-count]').textContent = items.length + (items.length === 1 ? ' code ready' : ' codes ready') + (items.length === MAX_ITEMS ? ' (limit reached)' : '');
    $('[data-more]').textContent = items.length > PREVIEW ? '· first ' + PREVIEW + ' of ' + items.length : '';
    [zipBtn, printBtn].forEach(function (b) { b.disabled = !items.length; });
    errorEl.hidden = true;
    if (!items.length) {
      grid.innerHTML = '<p class="gen__hint bulk-grid__empty">Your codes show up here as you type.</p>';
      return;
    }
    Promise.all([engine, baseStyle()]).then(function (r) {
      var base = r[1];
      grid.textContent = '';
      items.slice(0, PREVIEW).forEach(function (text) {
        var fig = document.createElement('figure');
        try {
          var cv = Q.render(text, styleFor(text, base), 360);
          fig.appendChild(cv);
        } catch (e) {
          fig.className = 'is-bad';
          fig.innerHTML = '<span>Too long for one QR</span>';
        }
        var cap = document.createElement('figcaption');
        cap.textContent = text;
        fig.appendChild(cap);
        grid.appendChild(fig);
      });
    });
  }

  var t;
  function queue() { clearTimeout(t); t = setTimeout(render, 180); }
  root.addEventListener('input', queue);

  zipBtn.addEventListener('click', Q.gated('bulk create', function () {
    var items = lines();
    if (!items.length) return;
    zipBtn.disabled = true;
    var px = size(), files = [], used = {}, bad = 0;
    Promise.all([engine, baseStyle()]).then(function (r) {
      var base = r[1];
      return items.reduce(function (p, text, i) {
        return p.then(function () {
          zipLabel.textContent = 'Making ' + (i + 1) + ' of ' + items.length + '…';
          var cv;
          try { cv = Q.render(text, styleFor(text, base), px); } catch (e) { bad++; return; }
          return Q.canvasBlob(cv).then(function (b) { return b.arrayBuffer(); }).then(function (buf) {
            var name = String(i + 1).padStart(3, '0') + '-' + Q.slug(text);
            while (used[name]) name += '-' + i;
            used[name] = 1;
            files.push({ name: name + '.png', data: new Uint8Array(buf) });
          });
        });
      }, Promise.resolve());
    }).then(function () {
      if (files.length) {
        Q.download(Q.zip(files), 'apnaqr-bulk-' + Q.stamp() + '.zip');
        if (window.ApnaQR) window.ApnaQR.confetti();
      }
      if (bad) { errorEl.textContent = bad + ' line' + (bad > 1 ? 's were' : ' was') + ' too long for a QR code and skipped.'; errorEl.hidden = false; }
    }).finally(function () { zipBtn.disabled = false; zipLabel.textContent = 'Download ZIP'; });
  }, function () { return lines().length > 0; }));

  printBtn.addEventListener('click', function () {
    var t = Q.TEMPLATES.filter(function (x) { return x.id === template; })[0];
    Q.printQueue.send(lines().map(function (text) { return { content: text, caption: caption(text), style: template === 'classic' ? null : t.style }; }));
    location.href = '/tools/print-studio/';
  });


  render();
})();
