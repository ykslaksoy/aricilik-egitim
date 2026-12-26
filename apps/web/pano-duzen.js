/* #145 Özel pano: Ana sayfadaki 12 kutunun sırası ve görünürlüğü kullanıcı tarafından düzenlenir.
 * Yalnız cihaz deposu (localStorage): superari.panoDuzen.v1 (Canlı) / superari.panoDuzen.demo.v1 (Demo). Veritabanı değişikliği yok.
 * Kayıtlı düzen, kutular çizildikten hemen sonra (aynı betik akışında, ilk boyamadan önce) CSS «order» ile uygulanır; DOM sırası değişmez.
 * yetki.js tarafından gizlenen kutu (hidden / display:none) asla yeniden gösterilmez. */
(function (global) {
  'use strict';
  var KEY_LIVE = 'superari.panoDuzen.v1';
  var KEY_DEMO = 'superari.panoDuzen.demo.v1';
  var VARSAYILAN = [
    { id: 'tarti', ad: 'Tartı' }, { id: 'saglik', ad: 'Sağlık' }, { id: 'ogul', ad: 'Oğul' },
    { id: 'kovanlar', ad: 'Kovanlar' }, { id: 'koloni', ad: 'Koloni' }, { id: 'ariliklar', ad: 'Arılıklar' },
    { id: 'cihazlar', ad: 'Cihazlar' }, { id: 'gorevler', ad: 'Görevler' }, { id: 'uyarilar', ad: 'Uyarılar' },
    { id: 'raporlar', ad: 'Raporlar' }, { id: 'hava', ad: 'Hava' }, { id: 'kamera', ad: 'Kamera' }
  ];
  var GIZLI = 'pano-gizli';

  function canliMi() { try { return global.localStorage.getItem('superari.workMode') === 'live'; } catch (e) { return false; } }
  function depoAnahtari(mod) { var m = mod || (canliMi() ? 'live' : 'demo'); return m === 'live' ? KEY_LIVE : KEY_DEMO; }
  function varsayilanIds(ids) { return (ids && ids.length ? ids : VARSAYILAN.map(function (v) { return v.id; })).slice(); }
  function varsayilan() { return { sira: varsayilanIds(), gizli: [] }; }

  /** Kayıtlı düzeni bilinen kutulara göre temizler: bilinmeyen/kaldırılmış kimlikler atılır, yeni kutular sona eklenir, hepsi gizliyse ilki açılır. */
  function normalize(kayit, ids) {
    var bilinen = varsayilanIds(ids), set = {};
    bilinen.forEach(function (id) { set[id] = 1; });
    var sira = [], gorulen = {};
    var ks = kayit && Array.isArray(kayit.sira) ? kayit.sira : [];
    ks.forEach(function (id) { id = String(id); if (set[id] && !gorulen[id]) { gorulen[id] = 1; sira.push(id); } });
    bilinen.forEach(function (id) { if (!gorulen[id]) { gorulen[id] = 1; sira.push(id); } });
    var gizli = [], gg = {};
    var kg = kayit && Array.isArray(kayit.gizli) ? kayit.gizli : [];
    kg.forEach(function (id) { id = String(id); if (set[id] && !gg[id]) { gg[id] = 1; gizli.push(id); } });
    if (sira.length && gizli.length >= sira.length) gizli = gizli.filter(function (id) { return id !== sira[0]; });
    return { sira: sira, gizli: gizli };
  }
  function varsayilanMi(d) {
    var v = varsayilanIds();
    return !d.gizli.length && d.sira.length === v.length && d.sira.every(function (id, i) { return id === v[i]; });
  }
  function oku(mod) {
    var raw = null;
    try { raw = global.localStorage.getItem(depoAnahtari(mod)); } catch (e) { raw = null; }
    if (!raw) return varsayilan();
    try { return normalize(JSON.parse(raw)); } catch (e) { return varsayilan(); }
  }
  function yaz(d, mod) {
    var n = normalize(d);
    try {
      if (varsayilanMi(n)) global.localStorage.removeItem(depoAnahtari(mod));
      else global.localStorage.setItem(depoAnahtari(mod), JSON.stringify({ sira: n.sira, gizli: n.gizli }));
    } catch (e) { /* depo kapalıysa yalnız bu oturum */ }
    return n;
  }
  function sifirla(mod) { try { global.localStorage.removeItem(depoAnahtari(mod)); } catch (e) {} return varsayilan(); }

  function yukari(d, id) {
    var n = normalize(d), i = n.sira.indexOf(id);
    if (i > 0) { var t = n.sira[i - 1]; n.sira[i - 1] = id; n.sira[i] = t; }
    return n;
  }
  function asagi(d, id) {
    var n = normalize(d), i = n.sira.indexOf(id);
    if (i >= 0 && i < n.sira.length - 1) { var t = n.sira[i + 1]; n.sira[i + 1] = id; n.sira[i] = t; }
    return n;
  }
  /** Sürükle-bırak: kaynak kutuyu hedefin konumuna taşır. */
  function tasi(d, kaynak, hedef) {
    var n = normalize(d), a = n.sira.indexOf(kaynak), b = n.sira.indexOf(hedef);
    if (a < 0 || b < 0 || a === b) return n;
    n.sira.splice(a, 1);
    n.sira.splice(b, 0, kaynak);
    return n;
  }
  function gorunurSayisi(d) { var n = normalize(d); return n.sira.length - n.gizli.length; }
  /** Gizler; son görünür kutu gizlenemez → { ok:false, uyari }. */
  function gizle(d, id) {
    var n = normalize(d);
    if (n.gizli.indexOf(id) >= 0) return { ok: true, duzen: n };
    if (gorunurSayisi(n) <= 1) return { ok: false, duzen: n, uyari: 'En az bir kutu görünür kalmalı.' };
    n.gizli.push(id);
    return { ok: true, duzen: n };
  }
  function goster(d, id) { var n = normalize(d); n.gizli = n.gizli.filter(function (x) { return x !== id; }); return n; }

  /* ---------- DOM ---------- */
  var durum = null, grid = null, suruklenen = null;

  function kutular() { return grid ? [].slice.call(grid.querySelectorAll('.tile[data-key]')) : []; }
  function yetkiGizli(el) {
    if (!el) return false;
    if (el.hidden) return true;
    var s = el.style && el.style.display;
    return s === 'none';
  }
  function mevcutIds() { var ids = kutular().map(function (el) { return el.getAttribute('data-key'); }); return ids.length ? ids : null; }

  function uygula(d) {
    if (!grid) return;
    var ids = mevcutIds();
    var n = normalize(d || durum || oku(), ids);
    durum = n;
    var byId = {};
    kutular().forEach(function (el) { byId[el.getAttribute('data-key')] = el; });
    n.sira.forEach(function (id, i) {
      var el = byId[id]; if (!el) return;
      el.style.order = String(i);
      var gizle_ = n.gizli.indexOf(id) >= 0;
      if (gizle_) el.classList.add(GIZLI); else el.classList.remove(GIZLI);
    });
  }

  function kaydetVeUygula(d) { durum = yaz(d); uygula(durum); listeCiz(); }

  /* ---------- Düzenleme paneli ---------- */
  var panel = null, liste = null, uyariEl = null, acBtn = null;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ad(id) { for (var i = 0; i < VARSAYILAN.length; i++) if (VARSAYILAN[i].id === id) return VARSAYILAN[i].ad; return id; }
  function uyari(msg) { if (!uyariEl) return; uyariEl.textContent = msg || ''; uyariEl.hidden = !msg; }

  function listeCiz() {
    if (!liste || !durum) return;
    var byId = {};
    kutular().forEach(function (el) { byId[el.getAttribute('data-key')] = el; });
    liste.innerHTML = durum.sira.map(function (id, i) {
      var gizli = durum.gizli.indexOf(id) >= 0, yg = yetkiGizli(byId[id]);
      return '<li class="pd-satir' + (gizli ? ' is-gizli' : '') + '" draggable="true" data-id="' + esc(id) + '">' +
        '<span class="pd-tutamac" aria-hidden="true">⋮⋮</span>' +
        '<label class="pd-etiket"><input type="checkbox" class="pd-goster" data-id="' + esc(id) + '"' + (gizli ? '' : ' checked') + (yg ? ' disabled' : '') + '> ' +
          '<span>' + esc(ad(id)) + '</span>' + (yg ? '<small class="pd-yetki">Yetkin yok</small>' : (gizli ? '<small class="pd-yetki">Gizli</small>' : '')) + '</label>' +
        '<button type="button" class="pd-ok" data-yon="yukari" data-id="' + esc(id) + '" aria-label="' + esc(ad(id)) + ' yukarı taşı"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" class="pd-ok" data-yon="asagi" data-id="' + esc(id) + '" aria-label="' + esc(ad(id)) + ' aşağı taşı"' + (i === durum.sira.length - 1 ? ' disabled' : '') + '>↓</button>' +
      '</li>';
    }).join('');
  }

  function ac() {
    if (!panel) return;
    durum = normalize(oku(), mevcutIds());
    uyari('');
    listeCiz();
    panel.hidden = false;
    if (acBtn) acBtn.setAttribute('aria-expanded', 'true');
  }
  function kapat() {
    if (!panel) return;
    panel.hidden = true;
    if (acBtn) { acBtn.setAttribute('aria-expanded', 'false'); try { acBtn.focus({ preventScroll: true }); } catch (e) {} }
  }

  function stilEkle() {
    var doc = global.document;
    if (doc.getElementById('panoDuzenStil')) return;
    var s = doc.createElement('style');
    s.id = 'panoDuzenStil';
    s.textContent =
      '#grid .tile.pano-gizli{display:none!important;}' +
      '.pd-ac{position:absolute;right:124px;top:62px;z-index:13;height:26px;min-width:44px;padding:0 9px;border-radius:13px;border:1px solid #e0c56a;background:rgba(255,250,236,.94);color:#4a2f1a;font:700 11px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent;box-shadow:0 1px 2px rgba(0,0,0,.06);}' +
      '.pd-ac[aria-expanded="true"]{background:#f3e2ad;}' +
      '.pd-panel{position:absolute;left:0;right:0;bottom:0;top:0;z-index:960;display:flex;align-items:flex-end;justify-content:center;background:rgba(20,16,12,.35);}' +
      '.pd-panel[hidden]{display:none!important;}' +
      '.pd-kart{width:100%;max-height:calc(100% - 48px);display:flex;flex-direction:column;background:#fff;border-radius:18px 18px 0 0;box-shadow:0 -8px 28px rgba(0,0,0,.14);padding:14px 14px 18px;box-sizing:border-box;}' +
      '.pd-bas{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:0 0 auto;}' +
      '.pd-bas h2{margin:0;font-size:17px;font-weight:800;color:#4a2f1a;}' +
      '.pd-not{margin:4px 0 8px;font-size:12.5px;color:#6b635a;line-height:1.4;flex:0 0 auto;}' +
      '.pd-uyari{margin:0 0 8px;padding:6px 10px;border-radius:8px;background:#fdecea;color:#b02a2a;font-size:13px;font-weight:700;min-height:18px;flex:0 0 auto;}' +
      '.pd-uyari[hidden]{visibility:hidden;display:block!important;}' +
      '.pd-liste{list-style:none;margin:0;padding:0;overflow-y:auto;-webkit-overflow-scrolling:touch;flex:1 1 auto;min-height:0;}' +
      '.pd-satir{display:flex;align-items:center;gap:6px;height:48px;box-sizing:border-box;border-bottom:1px solid #eee6d8;background:#fff;}' +
      '.pd-satir.is-gizli .pd-etiket span{color:#9a9188;}' +
      '.pd-satir.pd-uzerinde{background:#fff6df;}' +
      '.pd-tutamac{color:#b3a89a;font-size:16px;width:18px;text-align:center;cursor:grab;flex:0 0 auto;}' +
      '.pd-etiket{flex:1 1 auto;display:flex;align-items:center;gap:8px;min-width:0;font-size:16px;font-weight:700;color:#2c241c;cursor:pointer;height:100%;}' +
      '.pd-etiket input{width:22px;height:22px;margin:0;flex:0 0 auto;accent-color:#b8860b;}' +
      '.pd-yetki{font-size:11px;font-weight:700;color:#9a9188;}' +
      '.pd-ok{flex:0 0 auto;width:44px;height:40px;border-radius:10px;border:1px solid #e4d6c2;background:#fbf7ef;color:#4a2f1a;font-size:20px;font-weight:800;cursor:pointer;}' +
      '.pd-ok:disabled{opacity:.35;cursor:default;}' +
      '.pd-alt{display:flex;gap:8px;margin-top:12px;flex:0 0 auto;}' +
      '.pd-alt button{flex:1 1 0;min-height:46px;border-radius:12px;font-size:16px;font-weight:800;cursor:pointer;border:1px solid #e4d6c2;}' +
      '.pd-sifirla{background:#fbf7ef;color:#4a2f1a;}' +
      '.pd-kapat{background:#4a2f1a;color:#fff;border-color:#4a2f1a!important;}' +
      '.pd-x{width:40px;height:40px;border-radius:10px;border:1px solid #e4e6ea;background:#f7f8fa;font-size:18px;cursor:pointer;}';
    (doc.head || doc.documentElement).appendChild(s);
  }

  function panelKur() {
    var doc = global.document;
    var host = doc.querySelector('.phone') || doc.body;
    var btnHost = doc.getElementById('brand-strip') || host;
    if (!host || doc.getElementById('panoDuzenPanel')) return;
    stilEkle();
    acBtn = doc.createElement('button');
    acBtn.type = 'button';
    acBtn.id = 'panoDuzenAc';
    acBtn.className = 'pd-ac';
    acBtn.textContent = 'Panoyu düzenle';
    acBtn.setAttribute('aria-expanded', 'false');
    acBtn.setAttribute('aria-controls', 'panoDuzenPanel');
    btnHost.appendChild(acBtn);

    panel = doc.createElement('div');
    panel.id = 'panoDuzenPanel';
    panel.className = 'pd-panel';
    panel.hidden = true;
    panel.innerHTML =
      '<div class="pd-kart" role="dialog" aria-modal="true" aria-labelledby="panoDuzenBaslik">' +
        '<div class="pd-bas"><h2 id="panoDuzenBaslik">Panoyu düzenle</h2><button type="button" class="pd-x" id="panoDuzenX" aria-label="Kapat">✕</button></div>' +
        '<p class="pd-not">Kutuları göster ya da gizle; ↑ ↓ ile veya sürükleyerek sırala. Değişiklikler bu cihazda saklanır.</p>' +
        '<p class="pd-uyari" id="panoDuzenUyari" role="status" hidden></p>' +
        '<ul class="pd-liste" id="panoDuzenListe" aria-label="Pano kutuları"></ul>' +
        '<div class="pd-alt"><button type="button" class="pd-sifirla" id="panoDuzenSifirla">Varsayılana dön</button><button type="button" class="pd-kapat" id="panoDuzenKapat">Bitti</button></div>' +
      '</div>';
    host.appendChild(panel);
    liste = panel.querySelector('#panoDuzenListe');
    uyariEl = panel.querySelector('#panoDuzenUyari');

    acBtn.addEventListener('click', function () { if (panel.hidden) ac(); else kapat(); });
    panel.querySelector('#panoDuzenX').addEventListener('click', kapat);
    panel.querySelector('#panoDuzenKapat').addEventListener('click', kapat);
    panel.addEventListener('click', function (e) { if (e.target === panel) kapat(); });
    panel.querySelector('#panoDuzenSifirla').addEventListener('click', function () { uyari(''); durum = sifirla(); uygula(durum); listeCiz(); });

    liste.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.pd-ok') : null;
      if (!b || b.disabled) return;
      var id = b.getAttribute('data-id');
      uyari('');
      kaydetVeUygula(b.getAttribute('data-yon') === 'yukari' ? yukari(durum, id) : asagi(durum, id));
      var again = liste.querySelector('.pd-ok[data-yon="' + b.getAttribute('data-yon') + '"][data-id="' + id + '"]');
      if (again && !again.disabled) { try { again.focus({ preventScroll: true }); } catch (e2) {} }
    });
    liste.addEventListener('change', function (e) {
      var c = e.target;
      if (!c || !c.classList || !c.classList.contains('pd-goster')) return;
      var id = c.getAttribute('data-id');
      if (c.checked) { uyari(''); kaydetVeUygula(goster(durum, id)); return; }
      var r = gizle(durum, id);
      if (!r.ok) { c.checked = true; uyari(r.uyari); return; }
      uyari('');
      kaydetVeUygula(r.duzen);
    });
    /* HTML5 sürükle-bırak (masaüstü / destekleyen tarayıcılar) */
    liste.addEventListener('dragstart', function (e) {
      var li = e.target.closest ? e.target.closest('.pd-satir') : null;
      if (!li) return;
      suruklenen = li.getAttribute('data-id');
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', suruklenen); } catch (e2) {}
    });
    liste.addEventListener('dragover', function (e) {
      var li = e.target.closest ? e.target.closest('.pd-satir') : null;
      if (!li || !suruklenen) return;
      e.preventDefault();
      li.classList.add('pd-uzerinde');
    });
    liste.addEventListener('dragleave', function (e) {
      var li = e.target.closest ? e.target.closest('.pd-satir') : null;
      if (li) li.classList.remove('pd-uzerinde');
    });
    liste.addEventListener('drop', function (e) {
      var li = e.target.closest ? e.target.closest('.pd-satir') : null;
      if (!li || !suruklenen) return;
      e.preventDefault();
      var hedef = li.getAttribute('data-id');
      kaydetVeUygula(tasi(durum, suruklenen, hedef));
      suruklenen = null;
    });
    liste.addEventListener('dragend', function () { suruklenen = null; [].forEach.call(liste.querySelectorAll('.pd-uzerinde'), function (x) { x.classList.remove('pd-uzerinde'); }); });
  }

  function konumla() {
    /* Düğme marka şeridinde, mod düğmesinin solundaki boşlukta durur (akışa girmez, kayma yok, kutuları örtmez). */
    if (!acBtn) return;
    try {
      var lock = global.document.getElementById('arilikLockBtn'), host = acBtn.parentNode;
      if (!lock || !host) return;
      var lr = lock.getBoundingClientRect(), sr = host.getBoundingClientRect(), hr = sr;
      var sag = hr.right - lr.left + 6, ust = sr.top - hr.top + (sr.height - acBtn.offsetHeight) / 2;
      if (isFinite(sag) && sag > 0) acBtn.style.right = Math.round(sag) + 'px';
      if (isFinite(ust) && ust > 0) acBtn.style.top = Math.round(ust) + 'px';
    } catch (e) {}
  }

  /** ana.html kutu ızgarası çizildikten hemen sonra çağrılır. */
  function baslat() {
    var doc = global.document;
    grid = doc.getElementById('grid');
    if (!grid) return;
    durum = normalize(oku(), mevcutIds());
    uygula(durum);
    function sonra() { try { panelKur(); konumla(); } catch (e) {} uygula(durum); }
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', sonra); else sonra();
    global.addEventListener('load', konumla);
    global.addEventListener('resize', konumla);
    /* yetki.js sonradan gizlerse yalnız listeyi tazele; yetki gizlemesini asla geri alma */
    doc.addEventListener('superari-yetki', function () { uygula(durum); listeCiz(); });
    global.addEventListener('storage', function (e) { if (e && e.key === depoAnahtari()) { durum = normalize(oku(), mevcutIds()); uygula(durum); listeCiz(); } });
  }

  global.SuperAriPanoDuzen = {
    KEY_LIVE: KEY_LIVE, KEY_DEMO: KEY_DEMO, VARSAYILAN: VARSAYILAN,
    depoAnahtari: depoAnahtari, normalize: normalize, varsayilan: varsayilan, oku: oku, yaz: yaz, sifirla: sifirla,
    yukari: yukari, asagi: asagi, tasi: tasi, gizle: gizle, goster: goster, gorunurSayisi: gorunurSayisi,
    uygula: uygula, baslat: baslat, yetkiGizli: yetkiGizli
  };
})(typeof window !== 'undefined' ? window : globalThis);
