/* Apna QR — web scanner: camera, images, paste/drop, single and batch mode (ports ScannerScreen, ResultScreen
   and BatchScanViewModel from the app). Decoding runs on the device; nothing is uploaded. */
(function () {
  'use strict';

  var root = document.querySelector('[data-scanner]');
  if (!root || !window.QRCore) return;
  var Q = window.QRCore;
  var $ = function (s) { return root.querySelector(s); };

  var video = $('[data-video]'), finder = $('[data-finder]'), idle = $('[data-idle]'), banner = $('[data-banner]');
  var camBtn = $('[data-camera]'), camLabel = $('[data-camera-label]'), flipBtn = $('[data-flip]'), torchBtn = $('[data-torch]');
  var fileIn = $('[data-file]'), errorEl = $('[data-error]'), drop = $('[data-drop]');
  var result = $('[data-result]'), batchEl = $('[data-batch]'), tips = $('[data-tips]');

  var stream = null, facing = 'environment', scanning = false, paused = false, busy = false, torchOn = false;
  var lastText = '', lastAt = 0, lastSource = '';
  var batch = [], repeats = 0;   // batch: newest first, { content, type, title, count, firstSeen }

  function mode() { return root.querySelector('input[name="scan-mode"]:checked').value; }
  function showError(msg) { errorEl.textContent = msg; errorEl.hidden = !msg; }

  var ready = Q.decoderReady();

  /* ---------- Camera ---------- */
  function start() {
    showError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showError('This browser cannot open the camera here. Use "Scan an image" instead.');
      return;
    }
    camBtn.disabled = true;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then(function (s) {
        stream = s;
        video.srcObject = s;
        video.hidden = false; finder.hidden = false; idle.hidden = true;
        return video.play();
      })
      .then(function () {
        scanning = true; paused = false;
        camLabel.textContent = 'Stop camera';
        camBtn.disabled = false;
        result.hidden = true;
        syncBatchButtons();
        navigator.mediaDevices.enumerateDevices().then(function (d) {
          flipBtn.hidden = d.filter(function (x) { return x.kind === 'videoinput'; }).length < 2;
        }).catch(function () {});
        var track = stream.getVideoTracks()[0];
        var caps = track.getCapabilities ? track.getCapabilities() : {};
        torchBtn.hidden = !caps.torch;
        ready.then(loop);
      })
      .catch(function (e) {
        camBtn.disabled = false;
        stop();
        showError(e && e.name === 'NotAllowedError'
          ? 'Camera access was blocked. Allow it in your browser settings, or use "Scan an image".'
          : 'Could not start the camera. Use "Scan an image" instead.');
      });
  }

  function stop() {
    scanning = false;
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null; torchOn = false;
    torchBtn.setAttribute('aria-pressed', 'false');
    video.hidden = true; finder.hidden = true; idle.hidden = false;
    flipBtn.hidden = true; torchBtn.hidden = true;
    camLabel.textContent = 'Start camera';
    syncBatchButtons();
  }

  function loop() {
    if (!scanning) return;
    if (!paused && !busy && video.readyState >= 2) {
      busy = true;
      Q.decode(video, { fast: true }).then(function (text) {
        busy = false;
        if (text) found(text, 'camera');
      }, function () { busy = false; });
    }
    setTimeout(function () { requestAnimationFrame(loop); }, 120);
  }

  camBtn.addEventListener('click', function () { if (stream) stop(); else start(); });
  flipBtn.addEventListener('click', function () { facing = facing === 'environment' ? 'user' : 'environment'; stop(); start(); });
  torchBtn.addEventListener('click', function () {
    if (!stream) return;
    torchOn = !torchOn;
    stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: torchOn }] }).catch(function () { torchOn = false; });
    torchBtn.setAttribute('aria-pressed', String(torchOn));
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && stream) stop(); });

  /* ---------- Images (file, drop, paste) ---------- */
  function scanFiles(files) {
    files = Array.prototype.filter.call(files || [], function (f) { return /^image\//.test(f.type); });
    if (!files.length) return;
    showError('');
    ready.then(function () {
      var misses = 0;
      return files.reduce(function (p, file) {
        return p.then(function () {
          return Q.fileToImage(file).then(function (img) { return Q.decode(img); }).then(function (text) {
            if (text) found(text, 'image'); else misses++;
          }, function () { misses++; });
        });
      }, Promise.resolve()).then(function () {
        if (misses) showError(files.length === 1
          ? 'No QR code found in that image. Try a sharper or closer picture.'
          : 'No QR code found in ' + misses + ' of ' + files.length + ' images.');
      });
    });
  }
  fileIn.addEventListener('change', function () { scanFiles(fileIn.files); fileIn.value = ''; });
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-drag'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-drag'); }); });
  drop.addEventListener('drop', function (e) { scanFiles(e.dataTransfer && e.dataTransfer.files); });
  document.addEventListener('paste', function (e) {
    var items = (e.clipboardData && e.clipboardData.files) || [];
    if (items.length) { e.preventDefault(); scanFiles(items); }
  });

  /* ---------- Handling a code ---------- */
  function buzz(ms) { if (navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* ignore */ } }

  function flash(msg, repeat) {
    banner.textContent = msg;
    banner.classList.toggle('is-repeat', !!repeat);
    banner.hidden = false;
    clearTimeout(flash.t);
    flash.t = setTimeout(function () { banner.hidden = true; }, 1600);
  }

  function found(text, source) {
    var now = Date.now();
    if (mode() === 'batch') {
      // The camera sees the same code many times a second; only count a repeat after a pause.
      if (source === 'camera' && text === lastText && now - lastAt < 2500) { lastAt = now; return; }
      lastText = text; lastAt = now;
      addToBatch(text);
      return;
    }
    lastSource = source;
    if (source === 'camera') stop();
    buzz(60);
    showResult(text);
  }

  /* ---------- Single result ---------- */
  function icon(name) { return '<svg class="i" aria-hidden="true"><use href="/assets/img/icons.svg#i-' + name + '"/></svg>'; }
  function action(label, opts) {
    var el = document.createElement(opts.href ? 'a' : 'button');
    el.className = 'btn btn--sm ' + (opts.primary ? 'btn--grad' : 'btn--soft');
    el.innerHTML = (opts.icon ? icon(opts.icon) : '') + Q.esc(label);
    if (opts.href) { el.href = opts.href; if (opts.external) { el.target = '_blank'; el.rel = 'noopener noreferrer'; } }
    else { el.type = 'button'; el.addEventListener('click', opts.onClick); }
    return el;
  }
  function file(name, type, text) { Q.download(new Blob([text], { type: type }), name); }

  function showResult(text) {
    var p = Q.parse(text);
    tips.hidden = true;
    result.hidden = false;
    var ic = $('[data-r-icon]');
    ic.style.setProperty('--a', 'var(' + p.color + ')');
    ic.innerHTML = icon(p.icon);
    $('[data-r-type]').textContent = p.label;
    $('[data-r-title]').textContent = p.title;

    var warn = $('[data-r-warn]');
    var w = '';
    if (p.unsafe) w = 'This code holds a script or local file link. It is shown as text only.';
    else if (p.type === 'url' && !p.secure) w = 'This link is not secure (http). Check the address before you open it.';
    else if (p.type === 'upi') w = 'Check that the payee name is who you expect before you pay.';
    else if (p.type === 'deeplink') w = 'This opens another app. Only continue if you trust where the code came from.';
    warn.textContent = w; warn.hidden = !w;

    var dl = $('[data-r-fields]');
    dl.innerHTML = p.fields.map(function (f) { return '<div><dt>' + Q.esc(f[0]) + '</dt><dd>' + Q.esc(f[1]) + '</dd></div>'; }).join('');

    var box = $('[data-r-actions]');
    box.textContent = '';
    var add = function (el) { box.appendChild(el); };
    switch (p.type) {
      case 'url': add(action('Open link', { href: p.href, external: true, primary: true, icon: 'deeplink' })); break;
      case 'whatsapp': add(action('Open WhatsApp', { href: p.href, external: true, primary: true, icon: 'whatsapp' })); break;
      case 'upi': add(action('Pay with UPI app', { href: p.raw, primary: true, icon: 'upi' })); break;
      case 'phone': add(action('Call', { href: 'tel:' + Q.payload.cleanPhone(p.title), primary: true, icon: 'phone' })); break;
      case 'sms': add(action('Send SMS', { href: 'sms:' + Q.payload.cleanPhone(p.sms.number) + (p.sms.body ? '?body=' + encodeURIComponent(p.sms.body) : ''), primary: true, icon: 'sms' })); break;
      case 'email':
        add(action('Write email', { href: 'mailto:' + p.email.to + (p.email.subject || p.email.body ? '?' + [p.email.subject && 'subject=' + encodeURIComponent(p.email.subject), p.email.body && 'body=' + encodeURIComponent(p.email.body)].filter(Boolean).join('&') : ''), primary: true, icon: 'mail' }));
        break;
      case 'wifi':
        if (p.wifi.password) add(action('Copy password', { primary: true, icon: 'wifi', onClick: function () { Q.copy(p.wifi.password); } }));
        break;
      case 'contact': add(action('Save contact', { primary: true, icon: 'user', onClick: function () { file(Q.slug(p.title) + '.vcf', 'text/vcard', p.raw); } })); break;
      case 'event':
        add(action('Add to calendar', { primary: true, icon: 'calendar', onClick: function () {
          var ics = /BEGIN:VCALENDAR/i.test(p.raw) ? p.raw : 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Apna QR//EN\r\n' + p.raw.replace(/\r?\n/g, '\r\n') + '\r\nEND:VCALENDAR';
          file(Q.slug(p.title) + '.ics', 'text/calendar', ics);
        } }));
        break;
      case 'geo':
        var g = p.geo;
        var q = !isNaN(g.lat) ? g.lat + ',' + g.lng : g.q;
        if (q) add(action('Open in Maps', { href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q), external: true, primary: true, icon: 'pin' }));
        break;
      case 'deeplink': add(action('Open app link', { href: p.raw, primary: true, icon: 'deeplink' })); break;
      default:
        if (!p.unsafe) add(action('Search the web', { href: 'https://www.google.com/search?q=' + encodeURIComponent(p.raw.slice(0, 300)), external: true, icon: 'search' }));
    }
    add(action('Copy', { icon: 'text', onClick: function () { Q.copy(p.raw); } }));
    if (navigator.share) add(action('Share', { icon: 'share', onClick: function () { navigator.share({ text: p.raw }).catch(function () {}); } }));
    result.scrollIntoView({ behavior: window.ApnaQR && window.ApnaQR.reduceMotion.matches ? 'auto' : 'smooth', block: 'nearest' });
  }

  $('[data-again]').addEventListener('click', function () { result.hidden = true; tips.hidden = false; if (lastSource === 'camera') start(); else fileIn.click(); });

  /* ---------- Batch ---------- */
  function addToBatch(text) {
    var existing = batch.filter(function (b) { return b.content === text; })[0];
    if (existing) {
      existing.count++; repeats++;
      buzz([30, 60, 30]);
      flash('Already scanned: ' + existing.title, true);
    } else {
      var p = Q.parse(text);
      batch.unshift({ content: text, type: p.type, label: p.label, title: p.title, count: 1, firstSeen: Date.now() });
      buzz(60);
      flash('Added: ' + p.title);
    }
    renderBatch();
  }

  function renderBatch() {
    $('[data-b-count]').textContent = batch.length;
    $('[data-b-repeats]').textContent = repeats;
    $('[data-b-empty]').hidden = batch.length > 0;
    $('[data-b-list]').innerHTML = batch.map(function (b, i) {
      return '<li><div><b>' + Q.esc(b.title) + '</b><span>' + Q.esc(b.label) + (b.count > 1 ? ' · ×' + b.count : '') + '</span></div>' +
        '<button type="button" class="icon-btn" data-b-remove="' + i + '" aria-label="Remove ' + Q.esc(b.title) + '">' + icon('x') + '</button></li>';
    }).join('');
    syncBatchButtons();
  }

  function syncBatchButtons() {
    var has = batch.length > 0;
    ['csv', 'print', 'copy', 'clear'].forEach(function (k) { $('[data-b-' + k + ']').disabled = !has; });
    var pause = $('[data-b-pause]');
    pause.disabled = !stream;
    pause.textContent = paused ? 'Resume' : 'Pause';
  }

  $('[data-b-list]').addEventListener('click', function (e) {
    var b = e.target.closest('[data-b-remove]');
    if (!b) return;
    var item = batch.splice(+b.getAttribute('data-b-remove'), 1)[0];
    if (item) repeats -= item.count - 1;
    renderBatch();
  });
  $('[data-b-pause]').addEventListener('click', function () { paused = !paused; syncBatchButtons(); });
  $('[data-b-csv]').addEventListener('click', function () {
    var csv = 'content,type,count,first_seen\n' + batch.map(function (b) {
      return [Q.csvCell(b.content), b.type.toUpperCase(), b.count, new Date(b.firstSeen).toISOString().replace('T', ' ').slice(0, 19)].join(',');
    }).join('\n') + '\n';
    Q.download(new Blob(['﻿' + csv], { type: 'text/csv' }), 'batch_scan_' + Q.stamp() + '.csv');
  });
  $('[data-b-copy]').addEventListener('click', function () { Q.copy(batch.map(function (b) { return b.content; }).join('\n')); });
  $('[data-b-print]').addEventListener('click', function () {
    Q.printQueue.send(batch.slice().reverse().map(function (b) { return { content: b.content, caption: b.title.slice(0, 40) }; }));
    location.href = '/tools/print-studio/';
  });
  $('[data-b-clear]').addEventListener('click', function () { batch = []; repeats = 0; renderBatch(); });

  function syncMode() {
    var isBatch = mode() === 'batch';
    batchEl.hidden = !isBatch;
    tips.hidden = isBatch || !result.hidden;
    if (isBatch) result.hidden = true;
    root.classList.toggle('is-batch', isBatch);
  }
  root.querySelectorAll('input[name="scan-mode"]').forEach(function (r) { r.addEventListener('change', syncMode); });

  if (location.hash === '#batch') {
    var r = root.querySelector('input[name="scan-mode"][value="batch"]');
    if (r) r.checked = true;
  }
  syncMode();
  renderBatch();
})();
