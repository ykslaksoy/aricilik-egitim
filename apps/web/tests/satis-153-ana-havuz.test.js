/* #153 / #146: ana arı havuzu ve çiftleştirme kutusu takibi. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..') + path.sep;
const rd = (p) => fs.readFileSync(W + p, 'utf8');

const mem = {};
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; },
  key: (i) => Object.keys(mem)[i], get length() { return Object.keys(mem).length; }
};
globalThis.document = { readyState: 'complete', addEventListener() {}, getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; },
  createElement() { return { setAttribute() {}, appendChild() {}, style: {}, textContent: '' }; }, head: { appendChild() {} }, body: { appendChild() {} }, documentElement: { setAttribute() {}, classList: { add() {}, remove() {} } } };
globalThis.addEventListener = () => {};
globalThis.dispatchEvent = () => {};
globalThis.setInterval = () => 0;
globalThis.navigator = { serviceWorker: { ready: Promise.resolve({}) } };
localStorage.setItem('superari.workMode', 'live');
localStorage.setItem('superari.ariliklar.v1', JSON.stringify([{ id: 'a1', name: 'Arılık 1' }, { id: 'a2', name: 'Arılık 2' }]));
localStorage.setItem('superari.kovanlar.v1', JSON.stringify([{ id: 1, name: 'Kovan 1', apiaryId: 'a1', currentQueenId: 'A-2025-1' }, { id: 2, name: 'Kovan 2', apiaryId: 'a1', queenless: true }, { id: 3, name: 'Kovan 3', apiaryId: 'a1' }, { id: 4, name: 'Kovan 4', apiaryId: 'a2' }]));
localStorage.setItem('superari.anaArilar.v1', JSON.stringify([{ id: 'A-2025-1', year: 2025, breed: 'Anadolu', placements: [{ hiveId: 1, from: '2025-05-01', to: null }] }]));
require(W + 'demo-data.js');
require(W + 'ana-havuz.js');
const D = globalThis.SuperAriDemo, A = globalThis.SuperAriAnaHavuz;

const aps = D.loadApiaries() || [];
const hs = (D.loadHives() || []).filter((h) => h.colonyState !== 'sonuk' && h.colonyState !== 'birlestirildi');
assert.ok(aps.length && hs.length >= 2, 'canlı modda arılık/kovan yoksa test verisi gerekir');
const ap1 = String(hs[0].apiaryId);

/* boş durum: «Veri yok» */
assert.deepStrictEqual({ ...A.summary(ap1) }, { hazir: 0, ciftlesmede: 0, yumurtladi: 0, kutu: 0, havuz: 0 });
assert.strictEqual(A.summaryText(0), 'Veri yok');
assert.strictEqual(A.summaryText(3), '3');
const fakeRoot = () => { const r = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [], addEventListener() {} }; return r; };
let root = fakeRoot();
A.render(root, ap1);
assert.ok((root.innerHTML.match(/Veri yok/g) || []).length >= 5, 'özet ve listelerde «Veri yok»');
assert.ok(/Çiftleşme uçuşu saat penceresi/.test(root.innerHTML) && /href="#keCiftlesme"/.test(root.innerHTML), 'mevcut çiftleşme penceresine bağlantı');

/* çiftleştirme kutusu yaşam döngüsü */
assert.throws(() => A.addBox({ apiaryId: ap1, no: '' }), /Kutu no/);
assert.throws(() => A.addBox({ no: 'ÇK-1' }), /Arılık/);
const b1 = A.addBox({ apiaryId: ap1, no: 'ÇK-1', date: '2026-06-01', source: 'satın alınan yüksük' });
assert.strictEqual(b1.status, 'beklemede');
assert.ok(mem['superari.anaHavuz.v1'], 'canlı anahtara yazılır');
assert.throws(() => A.addBox({ apiaryId: ap1, no: 'çk-1' }), /zaten var/);
assert.throws(() => A.setBoxStatus(b1.id, 'uçtu'), /Geçersiz/);
A.setBoxStatus(b1.id, 'ciftlesme', '2026-06-08');
assert.strictEqual(A.summary(ap1).ciftlesmede, 1);
A.setBoxStatus(b1.id, 'yumurtladi', '2026-06-20');
assert.strictEqual(A.summary(ap1).yumurtladi, 1);
assert.strictEqual(A.summary(ap1).ciftlesmede, 0);
assert.deepStrictEqual(A.boxById(b1.id).log.map((x) => x.status), ['beklemede', 'ciftlesme', 'yumurtladi']);
const b2 = A.addBox({ apiaryId: ap1, no: 'ÇK-2' });
A.setBoxStatus(b2.id, 'basarisiz');
assert.strictEqual(A.boxById(b2.id).status, 'basarisiz');

/* havuz yaşam döngüsü */
assert.throws(() => A.addQueen({ apiaryId: ap1 }), /en az birini/);
const q1 = A.addQueen({ boxId: b1.id, breed: 'Anadolu', mark: 'mavi', date: '2026-06-20' });
assert.strictEqual(q1.status, 'hazir');
assert.strictEqual(q1.apiaryId, ap1);
assert.strictEqual(String(q1.boxId), String(b1.id));
assert.throws(() => A.addQueen({ boxId: b1.id }), /zaten havuzda/);
assert.strictEqual(A.summary(ap1).hazir, 1);
const q2 = A.addQueen({ apiaryId: ap1, breed: 'Kafkas', line: 'Hat B' });
A.setQueenStatus(q2.id, 'satildi', '2026-06-25');
assert.strictEqual(A.poolById(q2.id).status, 'satildi');
A.setQueenStatus(q2.id, 'hazir');
A.setQueenStatus(q2.id, 'kayip');
assert.strictEqual(A.poolById(q2.id).status, 'kayip');
assert.strictEqual(A.summary(ap1).hazir, 1, 'satılan/kayıp hazır sayılmaz');

/* kovana verme */
const target = hs.find((h) => String(h.apiaryId) === ap1) || hs[0];
assert.throws(() => A.assignToHive(q2.id, target.id), /hazır/);
assert.throws(() => A.assignToHive(q1.id, 999999), /Kovan/);
const before = target.currentQueenId || null;
const res = A.assignToHive(q1.id, target.id, '2026-06-26');
const hAfter = D.hiveById(target.id);
assert.ok(res.queenId, 'ana kaydı oluşur');
assert.strictEqual(hAfter.currentQueenId, res.queenId, 'kovanın mevcut anası havuz anası olur');
if (before) assert.notStrictEqual(hAfter.currentQueenId, before);
const pq = D.colony.queenById(res.queenId);
assert.ok(pq && pq.breed === 'Anadolu', 'ırk ana kaydına geçer');
assert.strictEqual(A.poolById(q1.id).status, 'verildi');
assert.strictEqual(A.poolById(q1.id).hiveId, target.id);
assert.strictEqual(A.boxById(b1.id).status, 'verildi', 'kaynak kutu «Verildi» olur');
assert.throws(() => A.setQueenStatus(q1.id, 'hazir'), /verilmiş/);
assert.strictEqual(A.summary(ap1).hazir, 0);

/* parti bağlantılı ana: partiden çıkan ana kaydı kullanılır */
const src = hs.find((h) => h.currentQueenId) || hs[0];
const batch = D.colonyOps.addBatch({ date: '2026-05-10', cups: 5, sourceHiveId: src.id });
const b3 = A.addBox({ apiaryId: String(src.apiaryId), no: 'ÇK-3', batchId: batch.id });
const q3 = A.addQueen({ boxId: b3.id });
assert.strictEqual(q3.batchId, batch.id);
if (batch.sourceBreed) assert.strictEqual(q3.breed, batch.sourceBreed, 'ırk partiden gelir');
const t2 = hs.find((h) => h.id !== target.id && String(h.apiaryId) === String(src.apiaryId)) || hs.find((h) => h.id !== target.id);
const r3 = A.assignToHive(q3.id, t2.id, '2026-06-27');
const bb = D.colonyOps.batches().find((x) => x.id === batch.id);
assert.ok(bb.results.some((x) => x.queenId === r3.queenId && x.hiveId === t2.id), 'parti sonucuna yazılır');

/* demo / canlı ayrımı */
const liveRaw = mem['superari.anaHavuz.v1'];
localStorage.setItem('superari.workMode', 'demo');
assert.strictEqual(A.key(), 'superari.anaHavuz.demo.v1');
assert.strictEqual(A.boxes('all').length, 0, 'demo canlı kutuları görmez');
assert.strictEqual(A.pool('all').length, 0, 'demo canlı havuzu görmez');
const db = A.addBox({ apiaryId: ap1, no: 'Demo kutu' });
assert.strictEqual(db.demo, true);
assert.strictEqual(mem['superari.anaHavuz.v1'], liveRaw, 'demo yazımı canlıyı değiştirmez');
localStorage.setItem('superari.workMode', 'live');
assert.ok(!A.boxes('all').some((x) => x.no === 'Demo kutu'), 'canlı demo kutusunu görmez');

/* HTML / yerleşim / entegrasyon */
const html = rd('koloni-ek.html'), ke = rd('koloni-ek.js'), sw = rd('sw.js'), js = rd('ana-havuz.js');
assert.ok(html.indexOf('ana-havuz.js') > 0 && html.indexOf('ana-havuz.js') < html.indexOf('koloni-ek.js'), 'ana-havuz.js koloni-ek.js öncesinde yüklenir');
assert.ok(/id="ahRoot"/.test(ke) && /SuperAriAnaHavuz\.mount/.test(ke), 'larva ekranına bağlanır');
assert.ok(/Yeni larva transferi/.test(ke) && /Kritik günler/.test(ke), 'larva takvimi korunur');
assert.ok(sw.includes('"/ana-havuz.js"'), 'sw.js çevrimdışı önbelleğe kayıtlı');
root = fakeRoot(); A.render(root, 'all');
const inputs = root.innerHTML.match(/<(input|select)[^>]*>/g) || [];
assert.ok(inputs.length > 5);
assert.ok(!/font-size:\s*(1[0-5])px/.test(js.match(/\.ah-give select\{[^}]*\}/)[0]), 'seçim 16px altı değil');
assert.ok(/font-size:17px/.test(js), 'form alanları 17px (iOS yakınlaştırma yok)');
assert.ok(/grid-template-columns:repeat\(3,1fr\)/.test(js), 'özet sabit 3 sütun');
assert.ok(!/location\.reload/.test(js), 'işlem sonrası sayfa yenilenmez (kayma yok)');
assert.ok(!/\b\d+\s*\.?\s*gün\b/.test(js.replace(/\/\*[\s\S]*?\*\//g, '')), 'yeni biyolojik gün değeri yok');
console.log('satis-153-ana-havuz: ok');
