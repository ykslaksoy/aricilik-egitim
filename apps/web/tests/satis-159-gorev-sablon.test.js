/* #159: görev şablonları (kontrol listesi) ve görev ↔ muayene bağlantısı. */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
const rd = (p) => fs.readFileSync(path.join(W, p), 'utf8');

function mkEnv(mode) {
  const store = {};
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  localStorage.setItem('superari.workMode', mode || 'live');
  const hives = [{ id: 1, name: 'Kovan 1', apiaryId: 'a1' }, { id: 2, name: 'Kovan 2', apiaryId: 'a1' }, { id: 3, name: 'Kovan 3', apiaryId: 'a2' }];
  const done = {};
  const ukey = () => (localStorage.getItem('superari.workMode') === 'live' ? 'superari.gorevler.v1' : 'superari.gorevler.demo.v1');
  const taskStore = {
    open: () => JSON.parse(localStorage.getItem(ukey()) || '[]').filter((t) => !done[t.id]).map((t) => Object.assign({ manual: true }, t)),
    add: (t) => { const a = JSON.parse(localStorage.getItem(ukey()) || '[]'); const row = Object.assign({ id: 'u' + Math.random().toString(36).slice(2) }, t); a.push(row); localStorage.setItem(ukey(), JSON.stringify(a)); return row; },
    complete: (id, o) => { done[id] = o || {}; return done[id]; }
  };
  const ctx = { localStorage, console, Event: function () {}, CustomEvent: function () {}, dispatchEvent: () => true,
    SuperAriDemo: { taskStore, hiveById: (id) => hives.find((h) => String(h.id) === String(id)) || null } };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(rd('gorev-sablon.js'), ctx);
  return { G: ctx.SuperAriGorevSablon, store, done, taskStore };
}

/* hazır şablonlar */
let e = mkEnv('live');
assert.ok(e.G.templates().length >= 4, 'hazır şablonlar var');
assert.ok(e.G.templates().every((t) => t.items.length >= 3), 'her şablonda kontrol maddeleri');
assert.ok(!/kg|°C|eşik/i.test(JSON.stringify(e.G.BUILTIN)), 'şablonlar bilimsel değer içermez');

/* kendi şablonu: kaydet, madde temizleme, silme */
const c = e.G.saveTemplate({ name: '  Haftalık   tur ', items: 'Ana var mı bak\n\nAna var mı bak\nSu kontrolü', days: '7' });
assert.ok(c && c.name === 'Haftalık tur' && c.items.length === 2 && c.days === 7, 'özel şablon kaydedilir, tekrar madde atılır');
assert.ok(e.store['superari.gorevSablon.v1'], 'canlı anahtara yazılır');
assert.strictEqual(e.G.saveTemplate({ name: '', items: 'x' }), null, 'adsız şablon reddedilir');
assert.strictEqual(e.G.saveTemplate({ id: 'hz-ilkbahar', name: 'x', items: 'y' }), null, 'hazır şablon değiştirilemez');

/* uygulama: kovan başına bir görev, kontrol listesi ile */
let r = e.G.applyTemplate('hz-ilkbahar', { hiveIds: [1, 2], due: '2027-03-10', priority: 1 });
assert.strictEqual(r.created.length, 2);
assert.strictEqual(r.created[0].title, 'İlkbahar kontrolü — Kovan 1');
assert.strictEqual(r.created[0].checklist.length, e.G.templateById('hz-ilkbahar').items.length);
assert.strictEqual(r.created[0].due, '2027-03-10');
assert.strictEqual(r.created[0].apiaryId, 'a1');
r = e.G.applyTemplate('hz-ilkbahar', { hiveIds: [1, 3] });
assert.strictEqual(r.created.length, 1, 'açık görev olan kovana tekrar açılmaz');
assert.strictEqual(r.skipped, 1);
r = e.G.applyTemplate(c.id, {});
assert.strictEqual(r.created.length, 1, 'kovansız genel görev');
assert.strictEqual(r.created[0].hiveId, null);
assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(r.created[0].due), 'gün sayısı varsa tarih hesaplanır');

/* kontrol maddesi işaretleme ve ilerleme */
const t1 = e.taskStore.open().find((t) => t.hiveId === 1 && t.templateId === 'hz-ilkbahar');
e.G.toggleItem(t1.id, 'm1', true);
let t1b = e.taskStore.open().find((t) => t.id === t1.id);
assert.deepStrictEqual({ ...e.G.progress(t1b) }, { done: 1, total: t1.checklist.length });
e.G.toggleItem(t1.id, 'm1');
t1b = e.taskStore.open().find((t) => t.id === t1.id);
assert.strictEqual(e.G.progress(t1b).done, 0, 'geri alınır');

assert.ok(e.G.removeTemplate(c.id));
assert.ok(e.taskStore.open().some((t) => t.templateId === c.id), 'şablon silinse de açılmış görev kalır');

/* muayene bağlantısı */
assert.strictEqual(e.G.openForHive(1).filter((t) => t.templateId).length, 1);
assert.match(e.G.inspectHref(t1), /^bakim-yap\.html\?id=1&apiary=a1&gorev=/);
assert.strictEqual(e.G.inspectHref({ id: 'x', hiveId: null }), '');
assert.strictEqual(e.G.completeFromInspection([t1.id]), 1);
assert.strictEqual(e.done[t1.id].note, 'Muayenede yapıldı');

/* demo ayrı anahtar */
const d = mkEnv('demo');
d.G.saveTemplate({ name: 'Demo şablon', items: 'a\nb' });
assert.ok(d.store['superari.gorevSablon.demo.v1'] && !d.store['superari.gorevSablon.v1'], 'demo şablonları ayrı');

/* sayfa bağlantıları */
const g = rd('gorevler.html'), by = rd('bakim-yap.html'), km = rd('kolay-muayene.js'), sw = rd('sw.js');
assert.match(g, /gorev-sablon\.js/);
assert.match(g, /Kontrol listesi şablonları/);
assert.match(g, /🔍 Muayene et/);
assert.match(by, /gorev-sablon\.js/);
assert.match(by, /Bu kovanın açık görevleri/);
assert.match(by, /superari-muayene-saved/);
assert.match(by, /gtClose\('tamam'\)/);
assert.match(km, /superari-muayene-saved/);
assert.match(sw, /"\/gorev-sablon\.js"/);
assert.match(g, /\.gs-msg\{margin:0;min-height:1\.2em/, 'mesaj alanı sabit yükseklikte (kayma yok)');
assert.match(g, /font-size:1rem;min-height:48px/, 'iPhone yakınlaştırması yok (16px giriş)');
console.log('satis-159 görev şablonları + muayene bağlantısı ok');
