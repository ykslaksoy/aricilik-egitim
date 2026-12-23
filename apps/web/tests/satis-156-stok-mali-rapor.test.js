/* #156: Stok–finans birleşik rapor (stok hareketleri + gider / satış raporu). */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
const rd = (p) => fs.readFileSync(path.join(W, p), 'utf8');

function mkEnv(mode, data) {
  const store = Object.assign({}, data || {});
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  if (mode) localStorage.setItem('superari.workMode', mode);
  const ctx = { localStorage, console, Blob: function () {}, URL: { createObjectURL: () => '', revokeObjectURL: () => {} } };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(rd('stok-mali-rapor.js'), ctx);
  return { M: ctx.SuperAriStokMali, store, localStorage };
}
const J = (o) => JSON.stringify(o);
const plain = (x) => JSON.parse(JSON.stringify(x));

const LIVE = {
  'superari.stok.v1': J([
    { id: 's1', name: 'Toz şeker', category: 'seker', qty: 40, unit: 'kg', threshold: 25, log: [
      { date: '2026-06-10', delta: 50, reason: 'Başlangıç stoğu' },
      { date: '2026-07-02', delta: -10, reason: 'Besleme' },
      { date: '2026-02-10', delta: -5, reason: 'Kış beslemesi' },
      { date: '2025-03-01', delta: 5, reason: 'Eski' } ] },
    { id: 's2', name: 'Arı keki', category: 'kek', qty: 6, unit: 'kg', threshold: 10, log: [{ date: '2026-09-15', delta: 6, reason: 'Giriş' }] },
    { id: 's3', name: 'Boş çerçeve', category: 'cerceve', qty: 60, unit: 'adet', threshold: 30, log: [] }
  ]),
  'superari.giderler.v1': J([
    { id: 'g1', title: 'Şeker', category: 'yem', amount: 1000, date: '2026-06-10' },
    { id: 'g2', title: 'Mazot', category: 'fuel', amount: 500.5, date: '2026-08-01' },
    { id: 'g3', title: 'Kış ilacı', category: 'ilac', amount: 200, date: '2027-01-15' },
    { id: 'g4', title: 'Geçen sezon', category: 'yem', amount: 9999, date: '2026-04-30' }
  ]),
  'superari.rapor.gelir.live.v1': J([{ id: 'i1', date: '2026-09-01', amount: 3000, source: 'bal', note: 'Bal satışı' }]),
  'superari.satislar.v1': J([
    { id: 'x1', date: '2026-09-20', total: 1500, qty: 5, unit: 'kg', product: 'bal', customerName: 'Ali' },
    { id: 'x2', date: '2026-10-02', total: 0, qty: 1, unit: 'kg', product: 'bal' }
  ]),
  'superari.stok.talep.v1': J([
    { id: 't1', date: '2026-06-08', status: 'tamam', lines: [
      { name: 'Şeker (toz)', unit: 'kg', got: { q: 50, p: 30, d: '2026-06-10' }, stk: { id: 's1', a: 50, f: 1 } },
      { name: 'Çerçeve', unit: 'adet', got: { q: 10, p: null, d: '2026-06-11' } } ] },
    { id: 't2', date: '2026-07-01', status: 'iptal', lines: [{ name: 'İptal kalemi', unit: 'kg', got: { q: 5, p: 100, d: '2026-07-01' }, stk: { id: 's2', a: 5, f: 1 } }] }
  ]),
  'superari.stok.fiyat.v1': J({ 'stok:s2': { v: 120, d: '2026-09-01' }, kek: 50 })
};
const DEMO = {
  'superari.stok.demo.v1': J([{ id: 'd1', name: 'Demo şurup', category: 'surup', qty: 10, unit: 'L', threshold: 0, demo: true, log: [{ date: '2026-06-01', delta: 10, reason: 'Demo' }] }]),
  'superari.giderler.demo.v1': J([{ id: 'dg', title: 'Demo gider', category: 'yem', amount: 77, date: '2026-06-02' }]),
  'superari.rapor.gelir.v1': J([{ id: 'di', date: '2026-06-03', amount: 88, source: 'bal' }]),
  'superari.satislar.demo.v1': J([])
};

/* --- hesaplamalar (canlı, 2026 sezonu) --- */
let e = mkEnv('live', Object.assign({}, LIVE, DEMO));
let rep = e.M.build({ kind: 'season', year: 2026 });
assert.strictEqual(rep.live, true);
assert.strictEqual(rep.finance.income, 4500, 'gelir = elle gelir + satış');
assert.strictEqual(rep.finance.incomeCount, 2, 'tutarı 0 satış sayılmaz');
assert.strictEqual(rep.finance.expense, 1700.5, 'gider: sezon içi 3 kayıt (Nisan 2026 önceki sezona ait)');
assert.strictEqual(rep.finance.net, 2799.5, 'net = gelir − gider');
assert.deepStrictEqual(plain(rep.finance.expenseByCategory).map((c) => c.label).sort(), ['Yakıt', 'Yem', 'İlaç'].sort(), 'fuel → Yakıt');
assert.strictEqual(rep.stock.itemCount, 3);
assert.strictEqual(rep.stock.lowCount, 1, 'kek 6 ≤ eşik 10');
assert.strictEqual(rep.stock.value, 40 * 30 + 6 * 120, 'stok değeri: alımda ödenen + sizin fiyatınız');
assert.strictEqual(rep.stock.unvaluedCount, 1, 'fiyatı bilinmeyen çerçeve');
assert.strictEqual(rep.moveSummary.count, 3, 'sezon içi hareketler (2025-03 ve dönem dışı hariç değil: 2026-02 önceki sezon)');
assert.deepStrictEqual(plain(rep.moves).map((m) => m.date), ['2026-09-15', '2026-07-02', '2026-06-10']);
assert.strictEqual(rep.moveSummary.inCount, 2); assert.strictEqual(rep.moveSummary.outCount, 1);
assert.strictEqual(rep.buySummary.count, 2, 'iptal edilen talep sayılmaz');
assert.strictEqual(rep.buySummary.total, 1500, 'ödenen alım = 50 × 30');
assert.strictEqual(rep.buySummary.unpricedCount, 1);
const months = plain(rep.byMonth);
assert.deepStrictEqual(months.map((m) => m.key), ['2026-06', '2026-07', '2026-08', '2026-09', '2027-01']);
assert.strictEqual(months.find((m) => m.key === '2026-09').income, 4500);
assert.strictEqual(months.find((m) => m.key === '2027-01').label, 'Ocak 2027');
assert.ok(!JSON.stringify(rep).includes('Demo'), 'canlıda demo verisi yok');

/* --- dönem filtreleri --- */
rep = e.M.build({ kind: 'month', month: '2026-09' });
assert.strictEqual(rep.finance.income, 4500); assert.strictEqual(rep.finance.expense, null); assert.strictEqual(rep.finance.net, 4500);
assert.strictEqual(rep.period.label, 'Eylül 2026');
rep = e.M.build({ kind: 'range', from: '2026-08-01', to: '2026-06-01' });
assert.strictEqual(rep.period.from, '2026-06-01', 'ters aralık düzeltilir'); assert.strictEqual(rep.finance.expense, 1500.5);
rep = e.M.build({ kind: 'all' });
assert.strictEqual(rep.finance.expense, 11699.5); assert.strictEqual(rep.moveSummary.count, 5);
rep = e.M.build({ kind: 'season', year: 2025 });
assert.strictEqual(rep.finance.expense, 9999, '2026-04-30 → 2025 sezonu');
assert.strictEqual(e.M.seasonYearOf('2027-04-30'), 2026); assert.strictEqual(e.M.seasonYearOf('2027-05-01'), 2027);
assert.strictEqual(e.M.resolvePeriod({ kind: 'month', month: '2028-02' }).to, '2028-02-29', 'artık yıl');

/* --- boş durum: «Veri yok», uydurma rakam yok --- */
e = mkEnv('live', {});
rep = e.M.build({ kind: 'all' });
assert.strictEqual(rep.finance.income, null); assert.strictEqual(rep.finance.expense, null); assert.strictEqual(rep.finance.net, null);
assert.strictEqual(rep.stock.value, null); assert.strictEqual(rep.buySummary.total, null); assert.strictEqual(rep.empty, true);
assert.strictEqual(e.M.fmtMoney(null), 'Veri yok');
let csv = e.M.toCsv(rep);
assert.ok(csv.includes('Toplam gelir;Veri yok'), 'CSV boş özette Veri yok');
assert.ok(!/;0;0 kayıt/.test(csv), 'boşken 0 uydurulmaz');
assert.deepStrictEqual(Object.keys(e.store), ['superari.workMode'], 'rapor hiçbir veri yazmaz');

/* yalnız gider varsa net = −gider (gerçek kayıt) */
e = mkEnv('live', { 'superari.giderler.v1': LIVE['superari.giderler.v1'] });
rep = e.M.build({ kind: 'month', month: '2026-08' });
assert.strictEqual(rep.finance.income, null); assert.strictEqual(rep.finance.net, -500.5);

/* --- demo / canlı ayrımı --- */
e = mkEnv('demo', Object.assign({}, LIVE, DEMO));
rep = e.M.build({ kind: 'all' });
assert.strictEqual(rep.mode, 'Demo');
assert.strictEqual(rep.finance.income, 88); assert.strictEqual(rep.finance.expense, 77);
assert.strictEqual(rep.stock.itemCount, 1); assert.strictEqual(rep.moves[0].name, 'Demo şurup');
assert.ok(!JSON.stringify(rep).includes('Toz şeker') && !JSON.stringify(rep).includes('Ali'), 'demoda canlı veri yok');
e = mkEnv(null, Object.assign({}, LIVE, DEMO));
assert.strictEqual(e.M.isLive(), false, 'mod yoksa demo (diğer depolarla aynı)');

/* --- CSV --- */
e = mkEnv('live', LIVE);
rep = e.M.build({ kind: 'season', year: 2026 });
csv = e.M.toCsv(rep);
assert.ok(csv.charCodeAt(0) === 0xFEFF, 'UTF-8 BOM');
const lines = csv.slice(1).split('\r\n');
assert.strictEqual(lines[0], 'Bölüm;Kalem;Değer;Birim / not');
assert.ok(lines.includes('Özet;Toplam gelir;4500;2 kayıt'));
assert.ok(lines.includes('Özet;Net kâr / zarar;2799,5;'), 'ondalık virgül');
assert.ok(lines.some((l) => l.startsWith('Stok hareketi;02.07.2026 · Toz şeker;-10;kg · Çıkış · Besleme')));
assert.ok(lines.some((l) => l.startsWith('Stok alımı;11.06.2026 · Çerçeve;Veri yok;10 adet · fiyat girilmedi')));
assert.ok(lines.some((l) => l.startsWith('Gelir;20.09.2026 · Bal;1500;Satış · Ali')));
assert.ok(/^superari-stok-mali-canli-2026-sezon\.csv$/.test(e.M.filename(rep)), e.M.filename(rep));
e.store['superari.stok.v1'] = J([{ id: 'q', name: '=CMD()', category: 'kek', qty: 1, unit: 'kg', log: [{ date: '2026-06-01', delta: 1, reason: 'a;b "c"' }] }]);
csv = e.M.toCsv(e.M.build({ kind: 'all' }));
assert.ok(csv.includes("· =CMD()"), 'formül enjeksiyonu engellenir');
assert.ok(/a;b ""c/.test(csv), "ayrac / tirnak kacisi");

/* --- yetki: mali izni olmayan göremez --- */
const yetki = rd('yetki.js');
assert.ok(/MALI_SAYFA = \[[^\]]*'rapor-stok-mali\.html'/.test(yetki), 'rapor-stok-mali.html mali sayfa listesinde');
{
  const store = { 'superari.yetki.v1': J({ rol: 'bakici', onizleme: true }) };
  const main = { innerHTML: '<h1>gizli 5.000 ₺</h1>' };
  const doc = { readyState: 'complete', documentElement: { classList: { add() {} } }, body: main, addEventListener() {},
    querySelector: (s) => (s === 'main' ? main : null), querySelectorAll: () => [], createTreeWalker: () => ({ nextNode: () => null }) };
  const ctx = { localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } }, document: doc, location: { pathname: '/rapor-stok-mali.html', search: '' }, URLSearchParams, setTimeout: () => 0, console };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(yetki, ctx);
  assert.ok(main.innerHTML.includes('saYetkiYok'), 'bakıcı (mali=0) rapor yerine yetki uyarısı görür');
  assert.ok(!main.innerHTML.includes('5.000'), 'mali rakam kalmaz');
}
assert.ok(/href="rapor-stok-mali\.html"[^>]*data-mali/.test(rd('raporlar.html')), 'Raporlar kartı data-mali ile gizlenir');

/* --- HTML / yerleşim / sw --- */
const html = rd('rapor-stok-mali.html');
assert.ok(html.includes('lang="tr"') && html.includes('width=device-width'));
['sensor-ham.js', 'demo-data.js', 'gider-store.js', 'rapor-store.js', 'stok-mali-rapor.js', 'yetki.js', 'nav.js', 'pwa.js'].forEach((s) => assert.ok(html.includes('src="' + s), 'script ' + s));
assert.ok(html.includes('id="btnCsv"') && html.includes('id="btnPrint"') && html.includes('id="printArea"') && html.includes('@media print'));
['season', 'month', 'range', 'all'].forEach((k) => assert.ok(html.includes('<option value="' + k + '"'), 'dönem seçeneği ' + k));
assert.ok(/\.sm-filters select, \.sm-filters input \{[^}]*font-size: 16px/.test(html), 'girdiler 16px (iOS yakınlaştırma yok)');
assert.ok(/\.sm-slot \{[^}]*min-height/.test(html) && html.includes('id="periodSlot"'), 'dönem alanı sabit yükseklik (ekran zıplamaz)');
assert.ok(/\.sm-kpi \{[^}]*min-height/.test(html), 'özet kutuları sabit yükseklik');
assert.ok(html.includes('overflow-x: hidden') || rd('rapor-common.css').includes('overflow-x: hidden'));
assert.strictEqual((html.match(/<nav class="tabbar"/g) || []).length, 1, 'tek alt menü');
assert.ok(!/lorem|TODO|placeholder=/i.test(html.replace(/placeholder="[^"]*"/g, '')), 'temiz metin');
const sw = rd('sw.js');
assert.ok(sw.includes('"/rapor-stok-mali.html"') && sw.includes('"/stok-mali-rapor.js"'), 'sw.js çevrimdışı listesinde');
console.log('satis-156-stok-mali-rapor: tüm kontroller geçti');
