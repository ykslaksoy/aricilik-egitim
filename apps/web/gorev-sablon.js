/* #159 — Görev şablonları (kontrol listesi) ve görev ↔ muayene bağlantısı.
   Şablon: ad + kontrol maddeleri (+ isteğe bağlı gün). Hazır şablonlar koddadır; kullanıcının şablonları
   localStorage'da (demo / canlı ayrı). Şablon uygulanınca her kovan için TEK kullanıcı görevi açılır;
   kontrol maddeleri görevin «checklist» alanında durur (görevlerle birlikte buluta eşitlenir, yeni tablo yok).
   Muayene bağlantısı: görevden «Muayene et» → bakim-yap.html?id=…&gorev=…; Bakım yap sayfasında kovanın
   açık görevleri listelenir, işaretlenenler muayene kaydedilince «Muayenede yapıldı» notuyla kapanır. */
(function (global) {
  'use strict';
  var D = global.SuperAriDemo;
  var TPL_LIVE = 'superari.gorevSablon.v1', TPL_DEMO = 'superari.gorevSablon.demo.v1';
  var USER_LIVE = 'superari.gorevler.v1', USER_DEMO = 'superari.gorevler.demo.v1';
  var MAX_ITEMS = 12, MAX_TPL = 30;
  var BUILTIN = [
    { id: 'hz-ilkbahar', name: 'İlkbahar kontrolü', builtin: true, items: ['Ana arı ve yumurta var mı bak', 'Besin (bal / polen) stoğunu kontrol et', 'Koloni gücünü ve arılı çerçeve sayısını yaz', 'Nem, küf ve petek durumuna bak', 'Kovan altı ve uçuş deliğini temizle'] },
    { id: 'hz-ogul', name: 'Oğul dönemi kontrolü', builtin: true, items: ['Çerçevelerin alt kenarında yüksük var mı bak', 'Yer darlığı var mı kontrol et (kat / boş çerçeve)', 'Ana arının durumunu kontrol et'] },
    { id: 'hz-sonbahar', name: 'Sonbahar / kışlık hazırlık', builtin: true, items: ['Kışlık besin stoğunu kontrol et', 'Varroa kontrolü / takibi yap', 'Koloni gücünü değerlendir, gerekirse birleştirmeyi planla', 'Kovan kapağı, havalandırma ve nem durumuna bak', 'Fare koruyucusu / uçuş deliği daraltmasını kontrol et'] },
    { id: 'hz-hasat', name: 'Hasat öncesi kontrol', builtin: true, items: ['Ballık çerçevelerinin sırlanma durumuna bak', 'Boş kavanoz ve süzme ekipmanını hazırla', 'Hasat için hava durumunu kontrol et'] }
  ];
  function live() { try { return localStorage.getItem('superari.workMode') === 'live'; } catch (e) { return false; } }
  function tplKey() { return live() ? TPL_LIVE : TPL_DEMO; }
  function userKey() { return live() ? USER_LIVE : USER_DEMO; }
  function readJ(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function writeJ(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function txt(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 120); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(iso, n) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return ''; var d = new Date(+m[1], +m[2] - 1, +m[3] + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function iso(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : ''; }
  function nid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function changed() { try { global.dispatchEvent(new Event('superari-records-changed')); } catch (e) { /* ignore */ } }

  function normItems(items) {
    var out = [], seen = {};
    (Array.isArray(items) ? items : String(items || '').split(/\n/)).forEach(function (x) {
      var t = txt(typeof x === 'object' && x ? x.t : x, 100);
      var k = t.toLocaleLowerCase('tr');
      if (!t || seen[k] || out.length >= MAX_ITEMS) return;
      seen[k] = 1; out.push(t);
    });
    return out;
  }
  function normTpl(t) {
    if (!t || !t.id) return null;
    var name = txt(t.name, 60), items = normItems(t.items);
    if (!name || !items.length) return null;
    var days = parseInt(t.days, 10);
    return { id: String(t.id), name: name, items: items, days: isFinite(days) && days >= 0 && days <= 365 ? days : null };
  }
  function custom() { var a = readJ(tplKey(), []); return (Array.isArray(a) ? a : []).map(normTpl).filter(Boolean); }
  function templates() { return BUILTIN.map(function (b) { return { id: b.id, name: b.name, items: b.items.slice(), days: null, builtin: true }; }).concat(custom()); }
  function templateById(id) { return templates().filter(function (t) { return t.id === String(id); })[0] || null; }
  function saveTemplate(t) {
    var n = normTpl({ id: (t && t.id) || nid('gs'), name: t && t.name, items: t && t.items, days: t && t.days });
    if (!n) return null;
    if (BUILTIN.some(function (b) { return b.id === n.id; })) return null;
    var a = custom(), i = -1; a.forEach(function (x, j) { if (x.id === n.id) i = j; });
    if (i >= 0) a[i] = n; else { if (a.length >= MAX_TPL) return null; a.push(n); }
    writeJ(tplKey(), a); changed();
    return n;
  }
  function removeTemplate(id) {
    var a = custom(), n = a.filter(function (x) { return x.id !== String(id); });
    if (n.length === a.length) return false;
    writeJ(tplKey(), n); changed(); return true;
  }

  /* ---- görevler ---- */
  function readUser() { var a = readJ(userKey(), []); return Array.isArray(a) ? a : []; }
  function hiveOf(id) { try { return id != null && id !== '' && D ? D.hiveById(id) : null; } catch (e) { return null; } }
  /** Şablonu uygula: her kovan için bir görev (kovan yoksa tek genel görev). Aynı şablon + kovan için açık görev varsa tekrar açılmaz. */
  function applyTemplate(tplId, opts) {
    var o = opts || {}, tpl = templateById(tplId);
    if (!tpl || !D || !D.taskStore) return { created: [], skipped: 0 };
    var ids = Array.isArray(o.hiveIds) ? o.hiveIds.filter(function (x) { return hiveOf(x); }) : [];
    if (!ids.length) ids = [null];
    var due = iso(o.due) || (tpl.days != null ? addDays(today(), tpl.days) : '');
    var pri = [1, 2, 3].indexOf(Number(o.priority)) >= 0 ? Number(o.priority) : 2;
    var open = []; try { open = D.taskStore.open(); } catch (e) { open = []; }
    var created = [], skipped = 0, rows = readUser();
    ids.forEach(function (hid) {
      var h = hid != null ? hiveOf(hid) : null;
      var dup = open.some(function (x) { return x.templateId === tpl.id && String(x.hiveId == null ? '' : x.hiveId) === String(h ? h.id : ''); });
      if (dup) { skipped++; return; }
      var row = { id: nid('u'), title: (tpl.name + (h ? ' — ' + h.name : '')).slice(0, 160), hiveId: h ? h.id : null,
        apiaryId: h ? h.apiaryId : (o.apiaryId != null && o.apiaryId !== '' && o.apiaryId !== 'all' ? o.apiaryId : null),
        due: due, priority: pri, createdAt: new Date().toISOString(), templateId: tpl.id,
        note: '[sablon:' + tpl.id + '] Kontrol listesi · ' + tpl.items.length + ' madde',
        checklist: tpl.items.map(function (t, i) { return { id: 'm' + (i + 1), t: t, done: false }; }) };
      rows.push(row); created.push(row);
    });
    if (created.length) { writeJ(userKey(), rows); changed(); }
    return { created: created, skipped: skipped };
  }
  function checklistOf(t) {
    if (!t || !Array.isArray(t.checklist)) return [];
    return t.checklist.filter(function (x) { return x && x.t; }).map(function (x) { return { id: String(x.id), t: String(x.t), done: !!x.done }; });
  }
  function progress(t) { var c = checklistOf(t); return { done: c.filter(function (x) { return x.done; }).length, total: c.length }; }
  /** Kontrol maddesini işaretle / geri al. Yalnız kullanıcı görevlerinde. */
  function toggleItem(taskId, itemId, done) {
    var a = readUser(), hit = null;
    a = a.map(function (t) {
      if (!t || String(t.id) !== String(taskId) || !Array.isArray(t.checklist)) return t;
      var c = {}; Object.keys(t).forEach(function (k) { c[k] = t[k]; });
      c.checklist = t.checklist.map(function (x) {
        if (!x || String(x.id) !== String(itemId)) return x;
        var y = { id: x.id, t: x.t, done: done == null ? !x.done : !!done }; return y;
      });
      hit = c; return c;
    });
    if (hit) { writeJ(userKey(), a); changed(); }
    return hit;
  }
  function openForHive(hiveId) {
    var out = []; try { out = D.taskStore.open(); } catch (e) { out = []; }
    return out.filter(function (t) { return t && t.hiveId != null && String(t.hiveId) === String(hiveId); })
      .sort(function (a, b) { return (a.priority || 3) - (b.priority || 3) || String(a.due || '9999').localeCompare(String(b.due || '9999')); });
  }
  /** Muayenede yapılan görevleri kapat. */
  function completeFromInspection(ids, date) {
    var n = 0;
    (ids || []).forEach(function (id) {
      try { if (D.taskStore.complete(id, { date: iso(date) || today(), note: 'Muayenede yapıldı' })) n++; } catch (e) { /* ignore */ }
    });
    if (n) changed();
    return n;
  }
  function inspectHref(t) {
    if (!t || t.hiveId == null) return '';
    var h = hiveOf(t.hiveId);
    return 'bakim-yap.html?id=' + encodeURIComponent(t.hiveId) + (h && h.apiaryId != null ? '&apiary=' + encodeURIComponent(h.apiaryId) : '') + '&gorev=' + encodeURIComponent(t.id);
  }

  global.SuperAriGorevSablon = { BUILTIN: BUILTIN, MAX_ITEMS: MAX_ITEMS, templates: templates, templateById: templateById, saveTemplate: saveTemplate,
    removeTemplate: removeTemplate, applyTemplate: applyTemplate, checklistOf: checklistOf, progress: progress, toggleItem: toggleItem,
    openForHive: openForHive, completeFromInspection: completeFromInspection, inspectHref: inspectHref, normItems: normItems, keys: { tplLive: TPL_LIVE, tplDemo: TPL_DEMO } };
})(typeof window !== 'undefined' ? window : globalThis);
