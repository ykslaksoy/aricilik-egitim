/* #154: QR derin bağlantı + NFC etiket desteği.
 * - Derin bağlantı: kovan.html?id=… (&apiry=… isteğe bağlı) / bakim-yap.html?id=… ; tam adres, göreli yol, düz kovan kimliği.
 * - Web NFC (Android Chrome): «NFC etiketine yaz» (NDEF url kaydı = kovanın kanonik HTTPS bağlantısı) ve «NFC oku».
 * - Web NFC yoksa (iPhone Safari vb.): düğme/hata yok; açıklama + «NFC bağlantısını kopyala».
 * Yalnız istemci tarafı; veritabanı değişikliği yok. Canlı / demo ayrımı mevcut depodan (SuperAriDemo) gelir. */
(function (global) {
  'use strict';
  var CANON = 'https://superari.vercel.app/';
  var PAGES = { 'kovan.html': 1, 'bakim-yap.html': 1 };

  function D() { return global.SuperAriDemo || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function modeName() {
    var d = D();
    try { if (d && d.workMode) return d.workMode() === 'live' ? 'Canlı' : 'Demo'; } catch (e) {}
    try { return global.localStorage.getItem('superari.workMode') === 'live' ? 'Canlı' : 'Demo'; } catch (e2) { return 'Demo'; }
  }
  function hiveNo(h) { var m = /(\d+)\s*$/.exec(String(h && h.name || '')); return m ? m[1] : String(h && h.id); }

  /** Kanonik taban: HTTPS yayında bulunulan köken (önizlemede önizleme), aksi halde canlı adres. */
  function baseUrl(loc) {
    loc = loc || global.location;
    try {
      if (loc && /^https:$/.test(loc.protocol)) return String(loc.origin) + String(loc.pathname || '/').replace(/[^\/]*$/, '');
    } catch (e) {}
    return CANON;
  }
  /** Kovanın kanonik HTTPS derin bağlantısı. opts.page = 'bakim-yap.html' isteğe bağlı; opts.km = hızlı muayene. */
  function buildHiveUrl(hive, opts) {
    opts = opts || {};
    if (hive == null) return '';
    var id = typeof hive === 'object' ? hive.id : hive;
    if (id == null || id === '') return '';
    var page = opts.page === 'bakim-yap.html' ? 'bakim-yap.html' : 'kovan.html';
    var u = baseUrl(opts.location) + page + '?id=' + encodeURIComponent(id);
    var ap = typeof hive === 'object' ? hive.apiaryId : opts.apiary;
    if (ap != null && ap !== '') u += '&apiary=' + encodeURIComponent(ap);
    if (opts.km) u += '&km=1';
    return u;
  }

  function paramsOf(qs) {
    var out = {};
    String(qs || '').replace(/^\?/, '').split('&').forEach(function (p) {
      if (!p) return;
      var i = p.indexOf('='), k = i < 0 ? p : p.slice(0, i), v = i < 0 ? '' : p.slice(i + 1);
      try { k = decodeURIComponent(k.replace(/\+/g, ' ')); v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) {}
      if (!(k in out)) out[k] = v;
    });
    return out;
  }

  /**
   * Derin bağlantı çözümleme. Dönen: { kind: 'link'|'id'|'unknown', id, apiary, page, km, raw }
   * Kabul: tam HTTPS/HTTP adres, göreli yol (/kovan.html?id=…, kovan.html?id=…), ?id=… , düz kimlik (12, "K-7").
   */
  function parseDeepLink(text) {
    var raw = String(text == null ? '' : text).trim().replace(/^\uFEFF/, '');
    var res = { kind: 'unknown', id: null, apiary: null, page: null, km: false, raw: raw };
    if (!raw) return res;
    var looksUrl = /^(https?:)?\/\//i.test(raw) || /^[\/.]/.test(raw) || /\.html?([?#]|$)/i.test(raw) || /^[?#]/.test(raw) || /(^|[?&])(id|hiveId|hive|kovan)=/i.test(raw);
    if (looksUrl) {
      var m = /^(?:(?:https?:)?\/\/([^\/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/i.exec(raw);
      if (!m) return res;
      var host = m[1], path = m[2] || '', qs = m[3] || '', hash = m[4] || '';
      if (/^(https?:)?\/\//i.test(raw) && !/^https?:/i.test(raw)) return res; /* ftp vb. */
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:/i.test(raw)) return res;
      var file = path.split('/').pop().toLowerCase();
      if (file && !PAGES[file]) return res; /* başka bir SüperArı sayfası ya da yabancı sayfa */
      if (!file && path && path !== '/' && !/\/$/.test(path)) return res;
      var p = paramsOf(qs);
      if (!p.id && !p.hiveId && !p.hive && !p.kovan && hash) p = paramsOf(hash.replace(/^[^?]*\??/, ''));
      var id = p.id || p.hiveId || p.hive || p.kovan || '';
      id = String(id).trim();
      if (!id || !/^[\w.:-]{1,64}$/.test(id)) return res;
      res.kind = 'link'; res.id = id;
      res.apiary = p.apiary || p.apiaryId ? String(p.apiary || p.apiaryId).trim() : null;
      res.page = PAGES[file] ? file : 'kovan.html';
      res.km = p.km === '1';
      void host;
      return res;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return res; /* mailto:, tel: … */
    if (/^[\w.:-]{1,64}$/.test(raw)) { res.kind = 'id'; res.id = raw; res.page = 'kovan.html'; }
    return res;
  }

  function allHives(hives) {
    if (hives && hives.length) return hives;
    var d = D();
    try { return d && d.loadHives ? d.loadHives() || [] : []; } catch (e) { return []; }
  }
  /** Çözümlenen bağlantıyı etkin moddaki kovanla eşler. { parsed, hive, message } */
  function resolveHive(text, hives) {
    var p = parseDeepLink(text), list = allHives(hives), hit = null;
    if (p.kind === 'unknown') return { parsed: p, hive: null, message: 'Bu kod bir SüperArı kovan bağlantısı değil' + (p.raw ? ': ' + p.raw.slice(0, 60) : '.') };
    list.forEach(function (h) { if (!hit && String(h.id) === String(p.id)) hit = h; });
    if (!hit && p.kind === 'id') {
      /* düz kod: kovan numarası (adın sonundaki sayı) ya da tam ad */
      var c = list.filter(function (h) { return hiveNo(h) === p.id || String(h.name || '').toLocaleLowerCase('tr') === p.id.toLocaleLowerCase('tr'); });
      if (p.apiary) { var s = c.filter(function (h) { return String(h.apiaryId) === String(p.apiary); }); if (s.length) c = s; }
      if (c.length === 1) hit = c[0];
    }
    if (!hit) {
      var other = modeName() === 'Canlı' ? 'Demo' : 'Canlı';
      return { parsed: p, hive: null, message: 'Kovan bulunamadı (' + p.id + '). Bu kovan ' + modeName() + ' modda yok; ' + other + ' modda kayıtlı ya da silinmiş olabilir. Modu kontrol edin.' };
    }
    return { parsed: p, hive: hit, message: '' };
  }
  /** Kovanın açılacağı göreli adres (etiketteki sayfa korunur). */
  function targetHref(r) {
    if (!r || !r.hive) return '';
    var p = r.parsed || {};
    var page = p.page === 'bakim-yap.html' ? 'bakim-yap.html' : 'kovan.html';
    var u = page + '?id=' + encodeURIComponent(r.hive.id);
    if (r.hive.apiaryId != null && r.hive.apiaryId !== '') u += '&apiary=' + encodeURIComponent(r.hive.apiaryId);
    if (p.km || page === 'bakim-yap.html') u += '&km=1';
    return u;
  }

  /* ---- NFC ---- */
  function nfcSupported(win) { win = win || global; return !!(win && 'NDEFReader' in win && typeof win.NDEFReader === 'function'); }
  function isApple(nav) { nav = nav || global.navigator || {}; var ua = String(nav.userAgent || ''); return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && nav.maxTouchPoints > 1); }

  function bytesOf(data) {
    if (data == null) return null;
    if (typeof data === 'string') return null;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    return null;
  }
  var URI_PREFIX = ['', 'http://www.', 'https://www.', 'http://', 'https://', 'tel:', 'mailto:', 'ftp://anonymous:anonymous@', 'ftp://ftp.', 'ftps://', 'sftp://', 'smb://', 'nfs://', 'ftp://', 'dav://', 'news:', 'telnet://', 'imap:', 'rtsp://', 'urn:', 'pop:', 'sip:', 'sips:', 'tftp:', 'btspp://', 'btl2cap://', 'btgoep://', 'tcpobex://', 'irdaobex://', 'file://', 'urn:epc:id:', 'urn:epc:tag:', 'urn:epc:pat:', 'urn:epc:raw:', 'urn:epc:', 'urn:nfc:'];
  /** NDEF kaydını metne çevirir (url, absolute-url, text). */
  function recordText(rec) {
    if (!rec) return '';
    var type = String(rec.recordType || '');
    if (typeof rec.data === 'string') return rec.data.trim();
    var b = bytesOf(rec.data);
    if (!b) return '';
    var td = typeof TextDecoder === 'function' ? new TextDecoder(rec.encoding || 'utf-8') : null;
    function dec(u8) { if (td) return td.decode(u8); var s = ''; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); try { return decodeURIComponent(escape(s)); } catch (e) { return s; } }
    if (type === 'text') {
      var lang = b.length ? b[0] & 0x3f : 0;
      var body = b.subarray(Math.min(b.length, 1 + lang));
      if ((b[0] & 0x80) && typeof TextDecoder === 'function') { try { return new TextDecoder(rec.encoding || 'utf-16').decode(body).trim(); } catch (e) {} }
      return dec(body).trim();
    }
    if (type === 'url' || type === 'absolute-url' || type === '') {
      var s = dec(b).trim();
      if (s && b[0] < 0x20 && b.length > 1 && !/^[\x20-\x7e]/.test(String.fromCharCode(b[0]))) s = (URI_PREFIX[b[0]] || '') + dec(b.subarray(1)).trim();
      return s;
    }
    if (type === 'mime' && /text|json/i.test(String(rec.mediaType || ''))) return dec(b).trim();
    return '';
  }
  /** Okuma olayındaki kayıtlardan ilk çözülebilir metni döndürür. */
  function messageText(message) {
    var recs = message && message.records ? message.records : [];
    for (var i = 0; i < recs.length; i++) { var t = recordText(recs[i]); if (t) return t; }
    return '';
  }

  function nfcError(e) {
    var n = e && e.name;
    if (n === 'NotAllowedError') return 'NFC izni verilmedi. Tarayıcı izin isteğini onaylayın (Android: Chrome, NFC açık olmalı).';
    if (n === 'NotSupportedError') return 'Bu cihazda NFC kapalı ya da desteklenmiyor. Telefon ayarlarından NFC’yi açın.';
    if (n === 'NotReadableError') return 'NFC okunamadı. Etiketi telefonun arkasına yaklaştırıp tekrar deneyin.';
    if (n === 'AbortError') return 'NFC işlemi iptal edildi.';
    if (n === 'NetworkError') return 'Etikete yazılamadı. Etiket kilitli ya da kapasitesi yetersiz olabilir.';
    return 'NFC işlemi tamamlanamadı' + (e && e.message ? ': ' + e.message : '.');
  }

  /** Etikete kovanın kanonik bağlantısını NDEF url kaydı olarak yazar. */
  function writeHive(hive, opts) {
    opts = opts || {};
    if (!nfcSupported()) return Promise.reject(Object.assign(new Error('unsupported'), { name: 'NotSupportedError' }));
    var url = buildHiveUrl(hive, opts);
    if (!url) return Promise.reject(new Error('Kovan yok'));
    var ndef = new global.NDEFReader();
    var o = { overwrite: true };
    if (opts.signal) o.signal = opts.signal;
    return Promise.resolve(ndef.write({ records: [{ recordType: 'url', data: url }] }, o)).then(function () { return url; });
  }

  /** Tek bir NFC etiketi okur; çözümlenen metni döndürür. */
  function readOnce(opts) {
    opts = opts || {};
    if (!nfcSupported()) return Promise.reject(Object.assign(new Error('unsupported'), { name: 'NotSupportedError' }));
    var ndef = new global.NDEFReader();
    var ctrl = opts.controller || (typeof AbortController === 'function' ? new AbortController() : null);
    return Promise.resolve(ndef.scan(ctrl ? { signal: ctrl.signal } : undefined)).then(function () {
      return new Promise(function (resolve, reject) {
        var t = null, settled = false;
        function fin() { settled = true; if (t) clearTimeout(t); if (ctrl) { try { ctrl.abort(); } catch (e) {} } }
        ndef.onreading = function (ev) { fin(); resolve({ text: messageText(ev && ev.message), serialNumber: ev && ev.serialNumber }); };
        ndef.onreadingerror = function () { /* okunamayan etiket: beklemeye devam */ };
        if (ctrl) ctrl.signal.addEventListener('abort', function () { if (settled) return; if (t) clearTimeout(t); reject(Object.assign(new Error('abort'), { name: 'AbortError' })); });
        t = setTimeout(function () { fin(); reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })); }, opts.timeoutMs || 30000);
      });
    });
  }

  function copyText(text) {
    if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.fontSize = '16px';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy'); document.body.removeChild(ta); return !!ok;
    } catch (e) { return false; }
  }

  /* ---- Arayüz ---- */
  var CSS = '' +
    '.nfc-box{display:grid;gap:.5rem;margin-top:.75rem;padding:.75rem;border:1px solid var(--border,#ead9b3);border-radius:14px;background:#fffdf6;min-width:0;text-align:left;}' +
    '.nfc-box h3{margin:0;font-size:.95rem;color:#5c4813;}' +
    '.nfc-row{display:grid;grid-template-columns:minmax(0,1fr);gap:.45rem;}' +
    '.nfc-row.two{grid-template-columns:repeat(2,minmax(0,1fr));}' +
    '.nfc-btn{font:inherit;font-weight:800;font-size:16px;min-height:46px;padding:.55rem .7rem;border-radius:12px;border:1.5px solid #e0c56a;background:linear-gradient(180deg,#fff6df,#fff3bf);color:#5c4813;cursor:pointer;white-space:normal;line-height:1.2;}' +
    '.nfc-btn[disabled]{opacity:.55;cursor:default;}' +
    '.nfc-box select{width:100%;min-width:0;font:inherit;font-size:16px;min-height:46px;padding:.5rem .6rem;border-radius:12px;border:1px solid var(--border,#ead9b3);background:#fff;}' +
    '.nfc-note{margin:0;font-size:.82rem;line-height:1.4;color:#4b5563;overflow-wrap:anywhere;}' +
    '.nfc-url{margin:0;font-size:.74rem;color:#6b7280;overflow-wrap:anywhere;min-height:1.1em;}' +
    '.nfc-status{margin:0;height:3.9em;overflow:hidden;font-size:.84rem;line-height:1.3;font-weight:700;color:#5c4813;overflow-wrap:anywhere;}' +
    '.nfc-status.err{color:#b42318;}.nfc-status.ok{color:#1b6b3a;}' +
    '@media print{.nfc-box{display:none!important;}}';
  function ensureCss() {
    if (document.getElementById('nfcCss')) return;
    var s = document.createElement('style'); s.id = 'nfcCss'; s.textContent = CSS; document.head.appendChild(s);
  }

  /**
   * Paneli çizer. opts: { hive, hives (seçici için liste), navigate(href) }
   */
  function mount(host, opts) {
    if (!host) return null;
    opts = opts || {};
    ensureCss();
    var hive = opts.hive || null;
    var list = opts.hives || null;
    var supported = nfcSupported();
    var picker = !hive && list ? '<label class="nfc-note" style="font-weight:700;color:#5c4813;">Kovan<select data-nfc-hive aria-label="NFC için kovan seç">' +
      list.map(function (h) { return '<option value="' + esc(h.id) + '">' + esc(h.name) + '</option>'; }).join('') + '</select></label>' : '';
    if (!hive && list && list.length) hive = list[0];
    var actions = supported
      ? '<div class="nfc-row two"><button type="button" class="nfc-btn" data-nfc-write>📲 NFC etiketine yaz</button><button type="button" class="nfc-btn" data-nfc-read>📡 NFC oku</button></div>' +
        '<div class="nfc-row"><button type="button" class="nfc-btn" data-nfc-copy>📋 NFC bağlantısını kopyala</button></div>' +
        '<p class="nfc-note">Etikete kovanın bağlantısı yazılır; Android ve iPhone etikete dokununca bu kovanı açar.</p>'
      : '<p class="nfc-note">' + (isApple() ? 'iPhone, içine bağlantı yazılmış NFC etiketini kendisi okur: ekran açıkken telefonun üst kısmını etikete yaklaştırın, çıkan bildirime dokununca kovan açılır. ' : 'Bu tarayıcı NFC yazmayı desteklemiyor. ') +
        'Etikete yazmak için bağlantıyı kopyalayıp NFC Tools gibi bir NFC yazma uygulamasına (iPhone’da Kestirmeler otomasyonu da olur) «URL» olarak ekleyin. QR okutma her telefonda çalışır.</p>' +
        '<div class="nfc-row"><button type="button" class="nfc-btn" data-nfc-copy>📋 NFC bağlantısını kopyala</button></div>';
    host.innerHTML = '<section class="nfc-box" aria-label="NFC etiket">' +
      '<h3>📶 NFC etiket</h3>' + picker + actions +
      '<p class="nfc-url" data-nfc-url></p><p class="nfc-status" data-nfc-status role="status" aria-live="polite"></p></section>';
    var status = host.querySelector('[data-nfc-status]'), urlEl = host.querySelector('[data-nfc-url]');
    function say(t, cls) { if (status) { status.textContent = t || ''; status.className = 'nfc-status' + (cls ? ' ' + cls : ''); } }
    function showUrl() { if (urlEl) urlEl.textContent = hive ? buildHiveUrl(hive) : 'Bu arılıkta kovan yok.'; }
    showUrl();
    var sel = host.querySelector('[data-nfc-hive]');
    if (sel) sel.addEventListener('change', function () {
      hive = null; list.forEach(function (h) { if (String(h.id) === String(sel.value)) hive = h; });
      showUrl(); say('');
    });
    var busy = false;
    host.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;
      if (t.hasAttribute('data-nfc-copy')) {
        if (!hive) { say('Önce bir kovan seçin.', 'err'); return; }
        var url = buildHiveUrl(hive);
        copyText(url).then(function (ok) { say(ok ? '✓ Bağlantı kopyalandı: ' + url : 'Kopyalanamadı. Bağlantı: ' + url, ok ? 'ok' : 'err'); });
        return;
      }
      if (busy) return;
      if (t.hasAttribute('data-nfc-write')) {
        if (!hive) { say('Önce bir kovan seçin.', 'err'); return; }
        busy = true; say('Etiketi telefonun arkasına yaklaştırın…');
        writeHive(hive).then(function (url) { say('✓ NFC etiketine yazıldı: ' + url, 'ok'); }, function (err) { say(nfcError(err), 'err'); }).then(function () { busy = false; });
      } else if (t.hasAttribute('data-nfc-read')) {
        busy = true; say('NFC etiketi bekleniyor… Telefonu etikete yaklaştırın.');
        readOnce().then(function (r) {
          var res = resolveHive(r.text, opts.allHives ? opts.allHives() : null);
          if (!res.hive) { say(res.message, 'err'); return; }
          say('✓ ' + res.hive.name + ' bulundu, açılıyor…', 'ok');
          var href = targetHref(res);
          if (typeof opts.navigate === 'function') opts.navigate(href, res.hive); else global.location.href = href;
        }, function (err) { say(err && err.name === 'TimeoutError' ? 'Etiket okunmadı (süre doldu). Tekrar deneyin.' : nfcError(err), 'err'); }).then(function () { busy = false; });
      }
    });
    return { say: say };
  }

  /** kovan.html: kovan yoksa derin bağlantı için anlaşılır Türkçe ileti. */
  function explainMissing(content, search) {
    if (!content) return;
    var q = paramsOf(String(search || '').replace(/^\?/, ''));
    var id = q.id || q.hiveId || q.hive;
    var box = content.querySelector('.missing p');
    if (!id || !box) return;
    var other = modeName() === 'Canlı' ? 'Demo' : 'Canlı';
    box.textContent = 'Bu bağlantıdaki kovan (' + id + ') ' + modeName() + ' modda bulunamadı. Kovan ' + other + ' modda kayıtlı ya da silinmiş olabilir; Ayarlar’dan modu kontrol edin veya listeden bir kovan seçin.';
  }

  function autoMount() {
    var path = String(global.location && location.pathname || '').split('/').pop();
    var d = D();
    if (path === 'qr-etiket.html') {
      var grid = document.getElementById('qeGrid');
      if (!grid || document.getElementById('nfcHost')) return;
      var host = document.createElement('div'); host.id = 'nfcHost'; host.className = 'no-print';
      grid.parentNode.insertBefore(host, grid);
      var apSel = document.getElementById('qeApiary');
      function hives() { try { return d ? d.hivesForApiary(apSel ? apSel.value : '') || [] : []; } catch (e) { return []; } }
      function draw() { mount(host, { hives: hives(), allHives: function () { return d ? d.loadHives() : []; } }); }
      draw();
      if (apSel) apSel.addEventListener('change', function () { setTimeout(draw, 0); });
    } else if (path === 'kovan.html') {
      var content = document.getElementById('content');
      if (!content || !d) return;
      var q = paramsOf(String(location.search || '').replace(/^\?/, ''));
      var id = q.id || q.hiveId || q.hive;
      var h = id ? d.hiveById(id) : null;
      if (!h) { explainMissing(content, location.search); return; }
      if (document.getElementById('nfcHost')) return;
      var host2 = document.createElement('div'); host2.id = 'nfcHost';
      content.appendChild(host2);
      mount(host2, { hive: h });
    }
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoMount); else setTimeout(autoMount, 0);
  }

  global.SuperAriNfc = {
    CANON: CANON, baseUrl: baseUrl, buildHiveUrl: buildHiveUrl, parseDeepLink: parseDeepLink, resolveHive: resolveHive, targetHref: targetHref,
    nfcSupported: nfcSupported, isApple: isApple, recordText: recordText, messageText: messageText, writeHive: writeHive, readOnce: readOnce, nfcError: nfcError,
    mount: mount, explainMissing: explainMissing, copyText: copyText
  };
})(typeof window !== 'undefined' ? window : globalThis);
