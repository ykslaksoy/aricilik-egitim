/* #154: QR derin bağlantı + NFC etiket desteği. */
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
globalThis.location = { protocol: 'https:', origin: 'https://superari.vercel.app', pathname: '/qr-etiket.html', href: 'https://superari.vercel.app/qr-etiket.html', search: '' };
Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: { serviceWorker: { ready: Promise.resolve({}) }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' } });
localStorage.setItem('superari.workMode', 'live');
localStorage.setItem('superari.ariliklar.v1', JSON.stringify([{ id: 'a1', name: 'Arılık 1' }, { id: 'a2', name: 'Arılık 2' }]));
localStorage.setItem('superari.kovanlar.v1', JSON.stringify([{ id: 12, name: 'Kovan 12', apiaryId: 'a1' }, { id: 13, name: 'Kovan 13', apiaryId: 'a2' }]));
require(W + 'demo-data.js');
require(W + 'nfc.js');
const N = globalThis.SuperAriNfc, D = globalThis.SuperAriDemo;
assert.ok(D.hiveById(12), 'test kovanı 12 canlı modda yüklü');

/* ---- derin bağlantı çözümleme ---- */
let p = N.parseDeepLink('https://superari.vercel.app/kovan.html?id=12');
assert.deepStrictEqual([p.kind, p.id, p.page], ['link', '12', 'kovan.html']);
p = N.parseDeepLink('kovan.html?id=12&apiary=a1');
assert.deepStrictEqual([p.kind, p.id, p.apiary], ['link', '12', 'a1']);
p = N.parseDeepLink('/bakim-yap.html?id=13&apiary=a2&km=1');
assert.deepStrictEqual([p.kind, p.id, p.apiary, p.page, p.km], ['link', '13', 'a2', 'bakim-yap.html', true]);
p = N.parseDeepLink('https://superari-git-satis-154-nfc-qr-yuksel2.vercel.app/apps/web/kovan.html?apiary=a1&hiveId=12');
assert.deepStrictEqual([p.kind, p.id, p.apiary], ['link', '12', 'a1']);
assert.strictEqual(N.parseDeepLink('12').kind, 'id');
assert.strictEqual(N.parseDeepLink('12').id, '12');
assert.strictEqual(N.parseDeepLink('K-7').kind, 'id');
for (const bad of ['', '   ', 'https://example.com/', 'https://superari.vercel.app/arilik.html?id=12', 'merhaba dünya', 'mailto:a@b.c', 'kovan.html?id=', 'javascript:alert(1)', 'wifi:T:WPA;S:x;;'])
  assert.strictEqual(N.parseDeepLink(bad).kind, 'unknown', 'bilinmeyen: ' + bad);

/* ---- eşleme ve hedef ---- */
let r = N.resolveHive('https://superari.vercel.app/kovan.html?id=12');
assert.strictEqual(r.hive && r.hive.id, 12);
assert.strictEqual(N.targetHref(r), 'kovan.html?id=12&apiary=a1');
r = N.resolveHive('bakim-yap.html?id=13&apiary=a2');
assert.strictEqual(N.targetHref(r), 'bakim-yap.html?id=13&apiary=a2&km=1');
assert.strictEqual(N.resolveHive('12').hive.id, 12);
r = N.resolveHive('https://superari.vercel.app/kovan.html?id=999');
assert.strictEqual(r.hive, null);
assert.ok(/Kovan bulunamadı \(999\)/.test(r.message) && /Canlı modda/.test(r.message) && /Demo/.test(r.message), r.message);
r = N.resolveHive('https://example.com/x');
assert.strictEqual(r.hive, null);
assert.ok(/SüperArı kovan bağlantısı değil/.test(r.message));

/* ---- kanonik adres ---- */
assert.strictEqual(N.buildHiveUrl({ id: 12, apiaryId: 'a1' }), 'https://superari.vercel.app/kovan.html?id=12&apiary=a1');
assert.strictEqual(N.buildHiveUrl({ id: 12, apiaryId: 'a1' }, { location: { protocol: 'https:', origin: 'https://superari-git-x-yuksel2.vercel.app', pathname: '/qr-etiket.html' } }), 'https://superari-git-x-yuksel2.vercel.app/kovan.html?id=12&apiary=a1');
assert.strictEqual(N.buildHiveUrl({ id: 12, apiaryId: 'a1' }, { location: { protocol: 'http:', origin: 'http://localhost:3000', pathname: '/kovan.html' } }), 'https://superari.vercel.app/kovan.html?id=12&apiary=a1');
assert.strictEqual(N.buildHiveUrl({ id: 'a b', apiaryId: 'x&y' }), 'https://superari.vercel.app/kovan.html?id=a%20b&apiary=x%26y');

/* ---- kovan-ara.js QR çözümlemesi nfc.js'i kullanır ---- */
require(W + 'kovan-ara.js');
const KA = globalThis.SuperAriKovanAra;
assert.strictEqual(KA.parseHiveFromText('https://superari.vercel.app/kovan.html?id=12&apiary=a1').id, 12);
assert.strictEqual(KA.parseHiveFromText('bakim-yap.html?id=13').id, 13);
assert.strictEqual(KA.parseHiveFromText('https://superari.vercel.app/kovan.html?id=999'), null);
assert.ok(/bulunamadı/.test(KA.parseHiveFromText.last.message));

(async () => {
  /* ---- Web NFC yok (iPhone Safari): nazik geri dönüş ---- */
  assert.strictEqual(N.nfcSupported(), false);
  assert.strictEqual(N.isApple(), true);
  await assert.rejects(N.writeHive({ id: 12 }), (e) => e.name === 'NotSupportedError');
  await assert.rejects(N.readOnce(), (e) => e.name === 'NotSupportedError');

  const mkHost = () => {
    const els = {};
    const host = {
      innerHTML: '',
      querySelector(sel) { return els[sel] || (els[sel] = { textContent: '', className: '', addEventListener() {} }); },
      addEventListener(t, f) { this.click = f; }
    };
    return host;
  };
  let host = mkHost();
  N.mount(host, { hive: { id: 12, apiaryId: 'a1', name: 'Kovan 12' } });
  assert.ok(/NFC bağlantısını kopyala/.test(host.innerHTML), 'kopyala düğmesi');
  assert.ok(!/data-nfc-write|data-nfc-read/.test(host.innerHTML), 'iPhone’da yaz/oku düğmesi yok');
  assert.ok(/iPhone, içine bağlantı yazılmış NFC etiketini kendisi okur/.test(host.innerHTML), 'iPhone açıklaması');
  assert.ok(/NFC Tools/.test(host.innerHTML) && /QR okutma/.test(host.innerHTML));
  assert.ok(/font-size:16px/.test(rd('nfc.js')), '16px denetimler');

  /* ---- Web NFC var (Android Chrome): yaz / oku ---- */
  const writes = [], scans = [];
  globalThis.NDEFReader = class {
    write(msg, opts) { writes.push({ msg, opts }); return Promise.resolve(); }
    scan(opts) { scans.push(opts); return Promise.resolve(); }
  };
  assert.strictEqual(N.nfcSupported(), true);
  const url = await N.writeHive({ id: 12, apiaryId: 'a1' });
  assert.strictEqual(url, 'https://superari.vercel.app/kovan.html?id=12&apiary=a1');
  assert.strictEqual(writes.length, 1);
  assert.deepStrictEqual(writes[0].msg, { records: [{ recordType: 'url', data: url }] });

  const enc = new TextEncoder();
  var inst = null;
  globalThis.NDEFReader = class {
    constructor() { inst = this; }
    write(msg) { writes.push({ msg }); return Promise.resolve(); }
    scan() { return Promise.resolve(); }
  };
  pend = N.readOnce({ timeoutMs: 2000 });
  await new Promise((res) => setTimeout(res, 0));
  inst.onreading({ message: { records: [{ recordType: 'url', data: enc.encode('https://superari.vercel.app/kovan.html?id=13&apiary=a2') }] } });
  let got = await pend;
  assert.strictEqual(got.text, 'https://superari.vercel.app/kovan.html?id=13&apiary=a2');
  assert.strictEqual(N.resolveHive(got.text).hive.id, 13);
  assert.strictEqual(N.targetHref(N.resolveHive(got.text)), 'kovan.html?id=13&apiary=a2');

  pend = N.readOnce({ timeoutMs: 2000 });
  await new Promise((res) => setTimeout(res, 0));
  const txt = enc.encode('kovan.html?id=12');
  const payload = new Uint8Array(3 + txt.length); payload[0] = 2; payload[1] = 0x74; payload[2] = 0x72; payload.set(txt, 3); /* status + "tr" */
  inst.onreading({ message: { records: [{ recordType: 'text', data: payload, encoding: 'utf-8' }] } });
  got = await pend;
  assert.strictEqual(got.text, 'kovan.html?id=12');
  assert.strictEqual(N.resolveHive(got.text).hive.id, 12);
  assert.strictEqual(N.recordText({ recordType: 'text', data: 'düz metin' }), 'düz metin');

  host = mkHost();
  N.mount(host, { hive: { id: 12, apiaryId: 'a1' } });
  assert.ok(/data-nfc-write/.test(host.innerHTML) && /NFC etiketine yaz/.test(host.innerHTML) && /data-nfc-read/.test(host.innerHTML) && /NFC oku/.test(host.innerHTML));

  /* ---- bulunamadı iletisi ---- */
  const mp = { textContent: 'Listeye dönüp bir kovan seçin.' };
  N.explainMissing({ querySelector: () => mp }, '?id=999');
  assert.ok(/999/.test(mp.textContent) && /Canlı/.test(mp.textContent) && /Demo/.test(mp.textContent));

  /* ---- HTML / sw.js ---- */
  for (const f of ['qr-etiket.html', 'kovan.html', 'kovanlar.html', 'bakim-yap.html', 'bakim-plan.html']) assert.ok(rd(f).includes('src="nfc.js'), f + ' nfc.js yükler');
  assert.ok(rd('qr-etiket.html').indexOf('src="nfc.js') < rd('qr-etiket.html').indexOf('SuperAriNfc.buildHiveUrl'), 'qr-etiket: nfc.js önce');
  assert.ok(rd('qr-etiket.html').includes('SuperAriNfc.buildHiveUrl'), 'QR etiketi kanonik bağlantı');
  assert.ok(rd('sw.js').includes('"/nfc.js"'), 'sw.js çevrimdışı önbellek');
  assert.ok(/kovan-ara\.js/.test(rd('nav.js')) && /nfc\.js/.test(rd('nav.js')), 'nav hızlı seçici nfc.js yükler');
  assert.ok(/@media print\{\.nfc-box\{display:none!important;\}\}/.test(rd('nfc.js')), 'yazdırmada NFC paneli gizli');
  console.log('satis-154-nfc-qr: tüm kontroller geçti');
})().catch((e) => { console.error(e); process.exit(1); });
