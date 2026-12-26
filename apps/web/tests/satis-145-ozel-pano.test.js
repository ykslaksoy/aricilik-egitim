/* #145: Özel pano — Ana kutularını göster/gizle, ↑ ↓ ve sürükle-bırak ile sırala, varsayılana dön. */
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
  createElement() { return { setAttribute() {}, appendChild() {}, style: {} }; }, head: { appendChild() {} }, body: { appendChild() {} }, documentElement: { classList: { add() {}, remove() {} } } };
globalThis.addEventListener = () => {};

require(W + 'pano-duzen.js');
const P = globalThis.SuperAriPanoDuzen;
assert.ok(P, 'SuperAriPanoDuzen yüklü');
const VARSAYILAN = ['tarti', 'saglik', 'ogul', 'kovanlar', 'koloni', 'ariliklar', 'cihazlar', 'gorevler', 'uyarilar', 'raporlar', 'hava', 'kamera'];

/* ---- varsayılan sıra ve görünürlük ---- */
assert.deepStrictEqual(P.VARSAYILAN.map((v) => v.id), VARSAYILAN);
assert.deepStrictEqual(P.oku(), { sira: VARSAYILAN, gizli: [] });
assert.strictEqual(P.gorunurSayisi(P.varsayilan()), 12);
const ana = rd('ana.html');
const kodSirasi = [...ana.matchAll(/\{ key: '([a-z]+)', label: '([^']+)'/g)].map((m) => m[1]).filter((k) => VARSAYILAN.includes(k));
assert.deepStrictEqual(kodSirasi.slice(0, 12), VARSAYILAN, 'varsayılan sıra ana.html kutu sırasıyla aynı');

/* ---- canlı / demo ayrımı ---- */
localStorage.setItem('superari.workMode', 'live');
assert.strictEqual(P.depoAnahtari(), 'superari.panoDuzen.v1');
localStorage.setItem('superari.workMode', 'demo');
assert.strictEqual(P.depoAnahtari(), 'superari.panoDuzen.demo.v1');
localStorage.removeItem('superari.workMode');
assert.strictEqual(P.depoAnahtari(), 'superari.panoDuzen.demo.v1', 'mod yoksa Demo');

/* ---- gizle / göster ---- */
localStorage.setItem('superari.workMode', 'live');
let r = P.gizle(P.varsayilan(), 'kamera');
assert.ok(r.ok); assert.deepStrictEqual(r.duzen.gizli, ['kamera']);
P.yaz(r.duzen);
assert.deepStrictEqual(JSON.parse(localStorage.getItem('superari.panoDuzen.v1')).gizli, ['kamera']);
assert.strictEqual(localStorage.getItem('superari.panoDuzen.demo.v1'), null, 'Canlı düzen Demo deposuna yazılmaz');
assert.deepStrictEqual(P.oku('demo'), { sira: VARSAYILAN, gizli: [] }, 'Demo varsayılan kalır');
assert.deepStrictEqual(P.oku().gizli, ['kamera'], 'yeniden yüklemede korunur');
let d = P.goster(P.oku(), 'kamera');
assert.deepStrictEqual(d.gizli, []);
P.yaz(d);
assert.strictEqual(localStorage.getItem('superari.panoDuzen.v1'), null, 'varsayılana eşit düzen depoda tutulmaz');

/* son görünür kutu gizlenemez */
d = P.varsayilan();
VARSAYILAN.slice(1).forEach((id) => { const x = P.gizle(d, id); assert.ok(x.ok); d = x.duzen; });
assert.strictEqual(P.gorunurSayisi(d), 1);
r = P.gizle(d, 'tarti');
assert.strictEqual(r.ok, false);
assert.ok(/En az bir kutu/.test(r.uyari));
assert.deepStrictEqual(r.duzen.gizli.length, 11);

/* ---- yukarı / aşağı ---- */
d = P.asagi(P.varsayilan(), 'tarti');
assert.deepStrictEqual(d.sira.slice(0, 3), ['saglik', 'tarti', 'ogul']);
d = P.yukari(d, 'tarti');
assert.deepStrictEqual(d.sira, VARSAYILAN);
assert.deepStrictEqual(P.yukari(P.varsayilan(), 'tarti').sira, VARSAYILAN, 'ilk kutu yukarı gitmez');
assert.deepStrictEqual(P.asagi(P.varsayilan(), 'kamera').sira, VARSAYILAN, 'son kutu aşağı gitmez');
d = P.yukari(P.varsayilan(), 'kamera');
P.yaz(d);
assert.strictEqual(P.oku().sira[10], 'kamera');
assert.strictEqual(P.oku().sira[11], 'hava');

/* ---- sürükle-bırak taşıma ---- */
d = P.tasi(P.varsayilan(), 'kamera', 'tarti');
assert.deepStrictEqual(d.sira.slice(0, 3), ['kamera', 'tarti', 'saglik']);
d = P.tasi(P.varsayilan(), 'tarti', 'ogul');
assert.deepStrictEqual(d.sira.slice(0, 3), ['saglik', 'ogul', 'tarti']);
assert.deepStrictEqual(P.tasi(P.varsayilan(), 'tarti', 'tarti').sira, VARSAYILAN);
assert.deepStrictEqual(P.tasi(P.varsayilan(), 'yok', 'tarti').sira, VARSAYILAN);
assert.deepStrictEqual(P.tasi(P.varsayilan(), 'tarti', 'silinmis').sira, VARSAYILAN);

/* ---- varsayılana dön ---- */
P.yaz(P.gizle(P.tasi(P.varsayilan(), 'hava', 'tarti'), 'ogul').duzen);
assert.notStrictEqual(localStorage.getItem('superari.panoDuzen.v1'), null);
assert.deepStrictEqual(P.sifirla(), { sira: VARSAYILAN, gizli: [] });
assert.strictEqual(localStorage.getItem('superari.panoDuzen.v1'), null);
assert.deepStrictEqual(P.oku(), { sira: VARSAYILAN, gizli: [] });

/* ---- bilinmeyen / kaldırılmış / yeni kutular ---- */
let n = P.normalize({ sira: ['kamera', 'silinmis', 'tarti', 'tarti', 5], gizli: ['yok', 'hava', 'hava'] });
assert.deepStrictEqual(n.sira.slice(0, 2), ['kamera', 'tarti']);
assert.strictEqual(n.sira.length, 12);
assert.deepStrictEqual([...n.sira].sort(), [...VARSAYILAN].sort(), 'eksik kutular tamamlanır');
assert.deepStrictEqual(n.gizli, ['hava']);
n = P.normalize({ sira: ['kamera'], gizli: [] }, VARSAYILAN.concat(['yenikutu']));
assert.strictEqual(n.sira[0], 'kamera');
assert.strictEqual(n.sira[n.sira.length - 1], 'yenikutu', 'yeni kutu sona eklenir');
n = P.normalize({ sira: VARSAYILAN, gizli: VARSAYILAN });
assert.strictEqual(n.gizli.length, 11, 'hepsi gizliyse en az biri görünür kalır');
assert.deepStrictEqual(P.normalize(null), { sira: VARSAYILAN, gizli: [] });
assert.deepStrictEqual(P.normalize({ sira: 'bozuk', gizli: 3 }), { sira: VARSAYILAN, gizli: [] });
localStorage.setItem('superari.panoDuzen.v1', '{bozuk json');
assert.deepStrictEqual(P.oku(), { sira: VARSAYILAN, gizli: [] }, 'bozuk kayıt varsayılana düşer');
localStorage.removeItem('superari.panoDuzen.v1');

/* ---- DOM uygulama: sıra CSS order ile, gizleme sınıfla, yetki gizlemesi korunur ---- */
function el(key) {
  const cls = new Set();
  return { key, hidden: false, style: {}, attrs: { 'data-key': key },
    getAttribute(a) { return this.attrs[a]; },
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) } };
}
const tiles = VARSAYILAN.map(el);
globalThis.document.getElementById = (id) => (id === 'grid' ? grid : null);
var grid = { querySelectorAll: () => tiles };
P.baslat();
assert.ok(tiles.every((t, i) => t.style.order === String(i)), 'varsayılanda sıra değişmez');
assert.ok(tiles.every((t) => !t.classList.contains('pano-gizli')));

/* yetki.js mali izni olmayan üyede Raporlar kutusunu gizlemiş olsun */
const rapor = tiles.find((t) => t.key === 'raporlar');
rapor.hidden = true; rapor.style.display = 'none';
P.yaz({ sira: ['kamera'].concat(VARSAYILAN.filter((k) => k !== 'kamera')), gizli: ['ogul'] });
P.uygula(P.oku());
assert.strictEqual(tiles.find((t) => t.key === 'kamera').style.order, '0');
assert.strictEqual(tiles.find((t) => t.key === 'tarti').style.order, '1');
assert.ok(tiles.find((t) => t.key === 'ogul').classList.contains('pano-gizli'));
assert.strictEqual(rapor.hidden, true, 'yetki ile gizli kutu gizli kalır');
assert.strictEqual(rapor.style.display, 'none', 'yetki display:none korunur');
assert.ok(P.yetkiGizli(rapor));
/* kullanıcı gizleyip açsa bile yetki gizlemesi kalkmaz */
P.uygula(P.goster(P.oku(), 'ogul'));
assert.ok(!tiles.find((t) => t.key === 'ogul').classList.contains('pano-gizli'));
assert.strictEqual(rapor.hidden, true);
assert.strictEqual(rapor.style.display, 'none');
/* DOM sırası değişmez (arı turu / tıklama bağları bozulmaz) */
assert.deepStrictEqual(tiles.map((t) => t.key), VARSAYILAN);

/* ---- ana.html bağlantısı ve sw.js kaydı ---- */
assert.ok(ana.includes('<script src="pano-duzen.js'), 'ana.html pano-duzen.js yükler');
assert.ok(ana.indexOf('pano-duzen.js') < ana.indexOf('SuperAriPanoDuzen.baslat()'), 'betik çağrıdan önce yüklenir');
assert.ok(ana.indexOf('SuperAriPanoDuzen.baslat()') > ana.indexOf("grid.innerHTML = tiles.map"), 'kutular çizildikten sonra uygulanır');
assert.ok(ana.includes('<section class="grid" id="grid" aria-label="Ana paneller"></section>'), 'kilitli ızgara yapısı korunur');
const pj = rd('pano-duzen.js');
['Panoyu düzenle', 'Varsayılana dön', 'yukari', 'asagi', 'dragstart', 'En az bir kutu görünür kalmalı.'].forEach((s) => assert.ok(pj.includes(s), 'pano-duzen.js: ' + s));
assert.ok(/\.pd-etiket\{[^}]*font-size:16px/.test(pj), 'etiketler 16px');
assert.ok(/draggable="true"/.test(pj) && /data-yon="yukari"/.test(pj) && /data-yon="asagi"/.test(pj));
assert.ok(/panel\.hidden = true/.test(pj), 'panel varsayılan kapalı');
assert.ok(/position:absolute/.test(pj), 'düğme ve panel akış dışında (kayma yok)');
assert.ok(!/removeAttribute\(['"]hidden|style\.display = ''/.test(pj), 'yetki gizlemesi geri alınmaz');
const sw = rd('sw.js');
assert.ok(sw.includes('"/pano-duzen.js"'), 'sw.js çevrimdışı kaydı');

console.log('satis-145-ozel-pano: ok');
