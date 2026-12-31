/* Satış: abonelik sistemi — 10 kovana kadar ücretsiz, 10 üzeri 30 gün deneme, sonra yalnız 10 üzeri yeni kovan engeli. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..') + path.sep;
const R = path.join(__dirname, '..', '..', '..') + path.sep;
const rd = (p) => fs.readFileSync(W + p, 'utf8');
const A = require(W + 'abonelik.js');
const GUN = 864e5, simdi = Date.parse('2026-12-31T12:00:00Z');
const once = (d) => new Date(simdi - d * GUN).toISOString();

assert.strictEqual(A.AYAR.ucretsizKovan, 10);
assert.strictEqual(A.AYAR.denemeGun, 30);
assert.strictEqual(A.AYAR.denemeSonrasi, 'yalniz_yeni_kovan_engelle', 'deneme sonrası davranış tek ayar noktasında');

/* ≤10 ücretsiz */
let k = A.karar({ kovanSayisi: 9, eklenecek: 1, durum: {}, simdi });
assert.strictEqual(k.engelle, false); assert.strictEqual(k.asama, 'ucretsiz');
k = A.karar({ kovanSayisi: 3, eklenecek: 7, durum: {}, simdi });
assert.strictEqual(k.engelle, false); assert.strictEqual(k.asama, 'ucretsiz');

/* 11. kovan denemeyi başlatır, engellenmez */
k = A.karar({ kovanSayisi: 10, eklenecek: 1, durum: { deneme_baslangic: null }, simdi });
assert.strictEqual(k.engelle, false); assert.strictEqual(k.asama, 'deneme'); assert.strictEqual(k.kalanGun, 30);

/* deneme sürerken serbest */
k = A.karar({ kovanSayisi: 14, eklenecek: 1, durum: { deneme_baslangic: once(10) }, simdi });
assert.strictEqual(k.engelle, false); assert.strictEqual(k.asama, 'deneme'); assert.strictEqual(k.kalanGun, 20);

/* 30 gün sonra paketsiz: yalnız 10 üzeri yeni kovan engellenir */
k = A.karar({ kovanSayisi: 14, eklenecek: 1, durum: { deneme_baslangic: once(31) }, simdi });
assert.strictEqual(k.engelle, true); assert.strictEqual(k.asama, 'deneme_bitti');
k = A.karar({ kovanSayisi: 10, eklenecek: 1, durum: { deneme_baslangic: once(31) }, simdi });
assert.strictEqual(k.engelle, true, '10 → 11 engellenir');
/* 10'un altına düşmüşse 10'a kadar eklemek serbest */
k = A.karar({ kovanSayisi: 7, eklenecek: 3, durum: { deneme_baslangic: once(40), kovan_sayisi: 7 }, simdi });
assert.strictEqual(k.engelle, false);
k = A.karar({ kovanSayisi: 7, eklenecek: 0, durum: { deneme_baslangic: once(40) }, simdi });
assert.strictEqual(k.engelle, false);

/* ücretli paket engeli kaldırır */
for (const paket of ['yazilim', 'donanim']) {
  k = A.karar({ kovanSayisi: 30, eklenecek: 1, durum: { deneme_baslangic: once(60), plan: paket, durum: 'aktif', paket_bitis: null }, simdi });
  assert.strictEqual(k.engelle, false, paket); assert.strictEqual(k.asama, 'paket');
}
k = A.karar({ kovanSayisi: 30, eklenecek: 1, durum: { deneme_baslangic: once(60), plan: 'yazilim', durum: 'aktif', paket_bitis: once(1) }, simdi });
assert.strictEqual(k.engelle, true, 'süresi geçmiş paket engeli kaldırmaz');
k = A.karar({ kovanSayisi: 30, eklenecek: 1, durum: { deneme_baslangic: once(60), plan: 'donanim', durum: 'iptal' }, simdi });
assert.strictEqual(k.engelle, true, 'iptal paket engeli kaldırmaz');

/* demo asla sınırlanmaz */
k = A.karar({ demo: true, kovanSayisi: 150, eklenecek: 5, durum: { deneme_baslangic: once(90) }, simdi });
assert.strictEqual(k.engelle, false); assert.strictEqual(k.asama, 'demo');

/* migration yok / sunucu bilgisi yok → engel yok */
k = A.karar({ kovanSayisi: 80, eklenecek: 1, durum: null, simdi });
assert.strictEqual(k.engelle, false); assert.strictEqual(k.asama, 'bilinmiyor');

/* ekip üyesi: hedef arılık sahibinin planı (sunucu ekipler listesi) — karar aynı fonksiyonla sahibin özetine uygulanır */
k = A.karar({ kovanSayisi: 25, eklenecek: 1, durum: { kovan_sayisi: 25, deneme_baslangic: once(45), plan: 'deneme' }, simdi });
assert.strictEqual(k.engelle, true, 'sahibin denemesi bittiyse ekip üyesi de 10 üzeri ekleyemez');
k = A.karar({ kovanSayisi: 25, eklenecek: 1, durum: { kovan_sayisi: 25, deneme_baslangic: once(45), plan: 'yazilim', durum: 'aktif' }, simdi });
assert.strictEqual(k.engelle, false, 'sahibin paketi ekip üyesine de açar');

/* istemci bağlantıları */
const src = rd('abonelik.js');
['addApiary', 'updateApiary', "'split'", 'recordSwarm', 'captureToHive', "rpc('sa_paket_durum')", 'ekipler', "workMode') !== 'live'"].forEach((s) => assert.ok(src.includes(s), 'abonelik.js eksik: ' + s));
assert.ok(rd('nav.js').includes("'abonelik.js', 'SuperAriAbonelik'"), 'nav.js abonelik.js yükler');
assert.ok(rd('sw.js').includes('"/abonelik.js"'), 'sw.js abonelik.js içerir');
assert.ok(rd('paketler.html').includes('abonelik.js') && rd('hesap.html').includes('abonelik.js'));
assert.ok(rd('paketler.html').includes('10 kovana kadar ücretsiz'));
assert.ok(/height:7\.2rem/.test(src) && /height:3\.6em/.test(src), 'durum kutusu sabit yükseklikli');
assert.ok(fs.existsSync(R + 'apps/yonetici/paketler-panel.js'));
const adm = fs.readFileSync(R + 'apps/yonetici/paketler-panel.js', 'utf8');
['sa_admin_paket_listesi', 'sa_admin_talep_durum', 'sa_paket_ata', 'Paketler ve Talepler'].forEach((s) => assert.ok(adm.includes(s), 'yönetici eksik: ' + s));
assert.ok(fs.readFileSync(R + 'apps/yonetici/index.html', 'utf8').includes('paketler-panel.js'));
assert.ok(rd('sartlar.html').includes('10 kovana kadar ücretsiz') && rd('sartlar.html').includes('30 günlük ücretsiz deneme'));
assert.ok(rd('sartlar.html').includes('[Tebligat adresi: canlı ücretli satış öncesi eklenecek]'), 'adres yer tutucusu korunur');
assert.ok(!/\d[\d.,]*\s*(TL|₺)|₺\s*\d/i.test(rd('sartlar.html')), 'fiyat uydurulmaz');

/* migration */
const sql = fs.readFileSync(R + 'supabase/migrations/20261231170000_satis_abonelik_aktif.sql', 'utf8');
assert.ok(!/\b(drop\s+table|truncate|delete\s+from|drop\s+column)\b/i.test(sql), 'yıkıcı DDL yok');
assert.ok(!/fiyat|price/i.test(sql.replace(/--.*$/gm, '')), 'fiyat sütunu yok');
assert.ok(/add column if not exists deneme_baslangic timestamptz/.test(sql));
assert.ok(/function public\.sa_paket_durum\(\)[\s\S]*?security definer/.test(sql));
assert.ok(/function public\.sa_deneme_baslat/.test(sql));
assert.ok(/before insert on public\.hives/.test(sql), 'yalnız INSERT öncesi tetikleyici');
assert.ok(!/before[\s\S]{0,20}update[\s\S]{0,40}on public\.hives/i.test(sql), 'güncellemeler etkilenmez');
assert.ok(/exists \(select 1 from public\.hives h where h\.key = new\.key\)/.test(sql), 'upsert güncellemesi engellenmez');
assert.ok(/if public\.sa_is_admin\(\) then return new; end if;/.test(sql), 'yönetici muaf');
assert.ok(/if auth\.uid\(\) is null then return new; end if;/.test(sql), 'sunucu içi işlem muaf');
assert.ok(/a\.owner_id = sahip/.test(sql), 'sayım arılık sahibine göre (ekip üyesi sahibin planına tabi)');
['sa_admin_paket_listesi', 'sa_admin_talep_durum'].forEach((f) => assert.match(sql, new RegExp('function public\\.' + f + '[\\s\\S]*?sa_is_admin\\(\\)'), f + ' yönetici kontrolü'));
assert.ok(/grant execute on function public\.sa_paket_durum\(\) to authenticated;/.test(sql));
assert.ok(/revoke all on function public\.sa_paket_durum\(\) from public, anon;/.test(sql));
assert.ok(/'yalniz_yeni_kovan_engelle'/.test(sql), 'deneme sonrası davranış tek ayar noktasında');
console.log('satis-abonelik-aktif: tüm kontroller geçti');
