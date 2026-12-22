/* #157: çevrimdışı yazma kuyruğu — yerel yazma kancası, kalıcı kuyruk, yeniden deneme tetikleri, idempotent upsert,
   ilk yüklemeden sonra eklenen arılığın bağlanması, çevrimdışı etikette bekleyen sayısı. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const rd = (p) => fs.readFileSync(path.join(W, p), 'utf8');
const b = rd('bulut.js'), pwa = rd('pwa.js'), sw = rd('sw.js');

assert.match(b, /S\.setItem = function \(k, v\) \{ var r = oSet\.apply\(this, arguments\); if \(!suppress && WATCH\[k\] && this === global\.localStorage\) onChange\(\);/, 'yerel yazmalar ağsız yakalanır');
assert.match(b, /STATE_KEY = 'superari\.bulut\.state\.v1'/, 'kuyruk kalıcı durumda');
assert.match(b, /if \(global\.navigator\.onLine === false\) return markPending\(\)/, 'çevrimdışıyken kuyruğa alınır');
assert.match(b, /addEventListener\('online', function \(\) \{ soon\(1000\); \}\)/, 'bağlantı dönünce gönderilir');
assert.match(b, /visibilitychange/, 'uygulamaya dönünce gönderilir');
assert.match(b, /sync-outbox/, 'Background Sync mesajı');
assert.match(b, /upsert\(ch\.map[\s\S]{0,80}onConflict/, 'tekrar gönderim idempotent (upsert)');
assert.match(sw, /superari-outbox/);

/* ilk yüklemeden sonra eklenen arılıklar bağlanır; kullanıcının yüklemediği arılıklar hariç */
assert.match(b, /!st\.links\[String\(a\.id\)\] && !haric\[String\(a\.id\)\]\) st\.links\[String\(a\.id\)\] = uuid\(\);/);
assert.match(b, /if \(a && a\.id != null && !chosen\[String\(a\.id\)\]\) haric\[String\(a\.id\)\] = 1;/);

/* çevrimdışı etiket: bekleyen sayısı, sabit konumlu (kayma yok) */
assert.match(pwa, /kayıt gönderilecek/);
assert.match(pwa, /superari-cloud-status/);
assert.match(pwa, /el\.style\.cssText = 'position:fixed;top:calc\(6px/);

/* pwa.js hemen her kayıt sayfasında; bulut.js oradan yüklenir */
['kayit.html', 'kovan.html', 'bakim.html', 'ana.html'].forEach((f) => assert.match(rd(f), /pwa\.js/, f));
assert.match(pwa, /bulut\.js\?v=/);
console.log('satis-157 çevrimdışı kuyruk ok');
