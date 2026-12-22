/* #152: Ekip rol yetki matrisi — Sahip / Arıcı (Yardımcı) / Bakıcı (İzleyici) */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const p = require('path'); const vm = require('vm');
const W = p.join(__dirname, '..'); const r = f => fs.readFileSync(p.join(W, f), 'utf8');

function yetki(rol, ek) {
  const store = { 'superari.yetki.v1': JSON.stringify(Object.assign({ rol, onizleme: true }, ek || {})) };
  const win = { localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); } },
    location: { search: '', pathname: '/ana.html' }, document: { readyState: 'loading', addEventListener() {}, documentElement: { classList: { add() {} } }, querySelectorAll: () => [], querySelector: () => null },
    URLSearchParams, MutationObserver: null };
  win.window = win; vm.createContext(win);
  vm.runInContext('var localStorage=window.localStorage,location=window.location,document=window.document,NodeFilter=window.NodeFilter;' + r('yetki.js'), win);
  return win.SuperAriYetki;
}

test('#152 Sahip: tüm yetkiler açık, üye ayarı Sahibi kısıtlamaz', () => {
  const Y = yetki('owner', { mali: false, gorev: false, duzen: false });
  assert.strictEqual(Y.rol(), 'owner'); assert.strictEqual(Y.rolAd(), 'Sahip');
  ['mali', 'gorev', 'duzen'].forEach(k => assert.strictEqual(Y.izin(k), true, k));
});
test('#152 Arıcı (Yardımcı): varsayılan mali/görev/düzen açık; Sahip kapatabilir', () => {
  let Y = yetki('arici');
  assert.strictEqual(Y.rolAd(), 'Arıcı');
  ['mali', 'gorev', 'duzen'].forEach(k => assert.strictEqual(Y.izin(k), true, k));
  Y = yetki('arici', { mali: false, gorev: false });
  assert.strictEqual(Y.izin('mali'), false); assert.strictEqual(Y.izin('gorev'), false); assert.strictEqual(Y.izin('duzen'), true);
});
test('#152 Bakıcı (İzleyici): mali ve görev atama kapalı, düzenleme varsayılan açık', () => {
  const Y = yetki('bakici');
  assert.strictEqual(Y.rolAd(), 'Bakıcı');
  assert.strictEqual(Y.izin('mali'), false); assert.strictEqual(Y.izin('gorev'), false); assert.strictEqual(Y.izin('duzen'), true);
  assert.strictEqual(yetki('bakici', { mali: true }).izin('mali'), true, 'Sahip açarsa görür');
  assert.strictEqual(yetki('bakici', { duzen: false }).izin('duzen'), false);
});

function bulutParcasi() {
  const s = r('bulut.js');
  const a = s.indexOf('function normRole('), b = s.indexOf('\n', a);
  const c = s.indexOf('function setMemberRole('), d = s.indexOf('\n  }\n', c) + 4;
  const e = s.indexOf('function roleOf('), f = s.indexOf('\n  }\n', e) + 4;
  const g = s.indexOf('function yetkiHatasi('), h = s.indexOf('\n  }\n', g) + 4;
  return s.slice(a, b) + '\n' + s.slice(c, d) + s.slice(e, f) + s.slice(g, h);
}
function bulut(rpcCagri, durum) {
  const ctx = {
    apUuidOf: () => Promise.resolve('ap-uuid'),
    client: () => Promise.resolve({ rpc: (ad, args) => { rpcCagri.push({ ad, args }); return Promise.resolve({ error: null }); } }),
    needsMigration: () => false, migErr: () => new Error('mig'),
    readJ: () => durum, STATE_KEY: 'x'
  };
  vm.createContext(ctx); vm.runInContext(bulutParcasi(), ctx); return ctx;
}
test('#152 rol değiştirme: canlı RPC yalnız eski adları kabul eder → yardımcı=yardimci, izleyici=izleyici gönderilir', async () => {
  const calls = []; const B = bulut(calls, null);
  for (const rol of ['arici', 'yardimci', 'bakici', 'izleyici']) await B.setMemberRole('a1', 'u2', rol);
  assert.deepStrictEqual(calls.map(c => c.args.new_role), ['yardimci', 'yardimci', 'izleyici', 'izleyici']);
  calls.forEach(c => { assert.strictEqual(c.ad, 'sa_set_member_role'); assert.ok(['yardimci', 'izleyici'].includes(c.args.new_role)); });
});
test('#152 roleOf: DB adları (arici/bakici) eski istemci adlarına eşlenir', () => {
  const mk = rol => bulut([], { links: { l1: 'u1' }, roles: { u1: rol } }).roleOf('l1');
  assert.strictEqual(mk('owner'), 'owner'); assert.strictEqual(mk('arici'), 'yardimci'); assert.strictEqual(mk('uye'), 'yardimci');
  assert.strictEqual(mk('bakici'), 'izleyici'); assert.strictEqual(mk('izleyici'), 'izleyici');
  assert.strictEqual(bulut([], null).roleOf('l1'), null);
});
test('#152 yetki reddi tanınır; başka hatalar tanınmaz', () => {
  const B = bulut([], null);
  assert.ok(B.yetkiHatasi({ code: '42501', message: 'x' }));
  assert.ok(B.yetkiHatasi({ message: 'new row violates row-level security policy for table "records"' }));
  assert.ok(!B.yetkiHatasi({ code: '23505', message: 'duplicate key' }));
  assert.ok(!B.yetkiHatasi({ message: 'Failed to fetch' }));
});
test('#152 bulut gönderimi: RLS reddinde satır satır denenir, reddedilen tekrar sıraya alınmaz', () => {
  const s = r('bulut.js');
  assert.match(s, /if \(r\.error && yetkiHatasi\(r\.error\)\)/);
  assert.match(s, /st\.yetkiRed\[x\.k\] = x\.del \? 'del'/);
  assert.match(s, /if \(st\.yetkiRed\[k\] === e\.hash\)/);
  assert.match(s, /if \(st\.yetkiRed && st\.yetkiRed\[k\] === 'del'\)/);
});
test('#152 Ayarlar › Ekip: rol yetki tablosu, üç rol, hata olursa eski role dönüş', () => {
  const ay = r('ayarlar.html');
  assert.match(ay, /id="rolMatris"/); assert.match(ay, /Rol yetki tablosu/);
  assert.match(ay, /<th scope="col">Sahip<\/th><th scope="col">Arıcı<\/th><th scope="col">Bakıcı<\/th>/);
  assert.match(ay, /Rol değiştirilemedi: /); assert.match(ay, /selRol\.value = oncekiRol/);
  assert.match(ay, /table-layout:fixed/);
});
test('#152 Hesap › Ekip: arici/bakici rolleri seçimde doğru işaretlenir, Bakıcı mesajı gösterilir', () => {
  const h = r('hesap.html');
  assert.match(h, /m\.role === 'arici'/); assert.match(h, /m\.role === 'bakici'/);
  assert.match(h, /mr === 'izleyici' \|\| mr === 'bakici'/);
});
test('#152 migration: sa_set_member_role iki ad kümesini kabul eder, yalnız sahip değiştirir, veri/RLS değişmez', () => {
  const m = fs.readFileSync(p.join(W, '..', '..', 'supabase', 'migrations', '20261222070000_satis_152_ekip_yetki.sql'), 'utf8');
  assert.match(m, /new_role in \('yardimci', 'uye', 'arici'\)/); assert.match(m, /new_role in \('izleyici', 'bakici'\)/);
  assert.match(m, /sa_is_owner\(aid\)/); assert.match(m, /role <> 'owner'/);
  assert.doesNotMatch(m, /\b(drop policy|create policy|alter table|delete from|truncate)\b/i);
  assert.match(m, /sa_rol_matrisi/);
});
