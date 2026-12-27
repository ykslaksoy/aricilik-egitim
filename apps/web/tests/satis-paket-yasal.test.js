/* Satış: paketler (Deneme / Yazılım / Yazılım + Donanım), ön talep ve yasal metin güncellemesi. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..') + path.sep;
const R = path.join(__dirname, '..', '..', '..') + path.sep;
const rd = (p) => fs.readFileSync(W + p, 'utf8');

/* ---- sartlar.html ---- */
const sartlar = rd('sartlar.html');
assert.ok(!sartlar.includes('ücretsiz bir arıcılık uygulaması'), 'eski «ücretsiz» ifadesi kaldırılmalı');
assert.ok(sartlar.includes('Yürürlük tarihi:</b> 27 Aralık 2026'), 'yürürlük tarihi');
['id="paketler"', 'Paketler, Deneme ve Aktivasyon Koşulları', 'id="iade"', 'İptal ve İade (Cayma) İlkeleri',
 'Ücretsiz Deneme', 'Yazılım Paketi', 'Yazılım + Donanım Paketi', 'manuel aktivasyon',
 '7499 sayılı Kanun', 'KVKK m.9', '[Tebligat adresi: canlı ücretli satış öncesi eklenecek]',
 'Yüksel Aksoy', 'ykslaksoy@gmail.com'].forEach((s) => assert.ok(sartlar.includes(s), 'sartlar.html eksik: ' + s));
assert.ok(!/\d[\d.,]*\s*(TL|₺)|₺\s*\d/i.test(sartlar), 'sartlar.html uydurma TL fiyatı içermemeli');
assert.ok(!/(vergi\s*(no|kimlik)|VKN)\s*[:：]?\s*\d/i.test(sartlar), 'vergi no uydurulmamalı');

const sartlarJs = rd('sartlar.js');
assert.match(sartlarJs, /VERSION = '2026-12-27'/);

/* ---- kayit.html onay kutusu ---- */
const kayit = rd('kayit.html');
assert.match(kayit, /<input type="checkbox" id="kayitOnay"[^>]*required/);
assert.ok(kayit.includes("Kullanım Şartları, Gizlilik ve KVKK Aydınlatma Metni</a>'ni okudum, kabul ediyorum"));
assert.match(kayit, /href="sartlar\.html"/);
assert.match(kayit, /stopImmediatePropagation/);

/* ---- paket.js: plan normalizasyonu, doğrulama, geri dönüş ---- */
const P = require(W + 'paket.js');
assert.strictEqual(P.normalizePlan(null).rozet, 'Deneme');
assert.strictEqual(P.normalizePlan(undefined).paket, 'deneme');
assert.strictEqual(P.normalizePlan({}).paket, 'deneme');
assert.strictEqual(P.normalizePlan({ paket: 'altin' }).paket, 'deneme', 'bilinmeyen paket → deneme');
assert.strictEqual(P.normalizePlan({ paket: 'yazilim', durum: 'aktif' }).rozet, 'Yazılım');
assert.strictEqual(P.normalizePlan({ paket: 'donanim', durum: 'aktif' }).rozet, 'Yazılım + Donanım');
assert.strictEqual(P.normalizePlan({ paket: 'YAZILIM' }).paket, 'yazilim');
assert.match(P.normalizePlan({ paket: 'yazilim', durum: 'suresi_doldu' }).rozet, /Süresi doldu/);
assert.strictEqual(P.normalizePlan({ paket: 'donanim', durum: 'garip' }).durum, 'aktif');

let v = P.validateTalep({ ad_soyad: 'Ali Veli', iletisim: 'ali@example.com', paket: 'yazilim', kovan_sayisi: '40', notlar: ' merhaba ' });
assert.ok(v.ok, JSON.stringify(v.hatalar));
assert.deepStrictEqual(v.veri, { ad_soyad: 'Ali Veli', iletisim: 'ali@example.com', paket: 'yazilim', kovan_sayisi: 40, notlar: 'merhaba' });
v = P.validateTalep({ ad_soyad: ' Ayşe  Kaya ', iletisim: '0532 123 45 67', paket: 'donanim' });
assert.ok(v.ok); assert.strictEqual(v.veri.ad_soyad, 'Ayşe Kaya'); assert.strictEqual(v.veri.kovan_sayisi, null); assert.strictEqual(v.veri.notlar, null);
v = P.validateTalep({ ad_soyad: '', iletisim: 'abc', paket: '', kovan_sayisi: 'on' });
assert.ok(!v.ok);
['ad_soyad', 'iletisim', 'paket', 'kovan_sayisi'].forEach((k) => assert.ok(v.hatalar[k], 'hata bekleniyor: ' + k));
assert.ok(!P.validateTalep({ ad_soyad: 'Ali', iletisim: 'ali@example.com', paket: 'deneme' }).ok, 'talep paketi deneme olamaz');
assert.ok(!P.validateTalep({ ad_soyad: 'A', iletisim: 'ali@example.com', paket: 'yazilim' }).ok);
assert.ok(!P.validateTalep({ ad_soyad: 'Ali', iletisim: 'ali@example.com', paket: 'yazilim', notlar: 'x'.repeat(1001) }).ok);
assert.ok(!P.validateTalep({ ad_soyad: 'Ali', iletisim: 'ali@example.com', paket: 'yazilim', kovan_sayisi: '100001' }).ok);

assert.ok(P.tabloYok({ code: '42P01', message: 'relation "public.paket_talepleri" does not exist' }));
assert.ok(P.tabloYok({ code: 'PGRST205', message: "Could not find the table 'public.paket_talepleri' in the schema cache" }));
assert.ok(!P.tabloYok({ code: '42501', message: 'new row violates row-level security policy' }));
assert.ok(!P.tabloYok(null));
const paketJs = rd('paket.js');
assert.match(paketJs, /from\('kullanici_paketleri'\)/);
assert.match(paketJs, /from\('paket_talepleri'\)\.insert/);
assert.ok(paketJs.includes('Ön talep sistemi bu önizlemede henüz açılmadı'), 'migration yoksa anlaşılır ileti');

/* ---- paketler.html ---- */
const pk = rd('paketler.html');
['paket.js', 'bulut.js', 'id="pkRozet"', 'id="pkForm"', 'id="pkAd"', 'id="pkIletisim"', 'id="pkPaket"', 'id="pkKovan"', 'id="pkNot"', 'id="pkDurum"',
 'Ücretsiz Deneme', 'Yazılım Paketi', 'Yazılım + Donanım Paketi', 'Ön Talep / Aktivasyon Formu', 'Ön talep ile belirlenir', 'Talep üzerine paylaşılır',
 'Sensör, tartı ve ses donanımı entegrasyonu'].forEach((s) => assert.ok(pk.includes(s), 'paketler.html eksik: ' + s));
assert.ok(!/\d[\d.,]*\s*(TL|₺)|₺\s*\d/i.test(pk), 'paketler.html uydurma TL fiyatı içermemeli');
assert.match(pk, /\.pk-durum\{[^}]*(?<!min-)height:/, 'durum alanı sabit yükseklik (kayma yok)');
assert.match(pk, /\.pk-hata\{[^}]*min-height/, 'hata alanı sabit yükseklik');
const boyutlar = pk.match(/font-size:\s*(\d+)px/g) || [];
assert.ok(/input,\.pk-form select,\.pk-form textarea\{[^}]*font-size:16px/.test(pk), 'form alanları 16px (iOS zoom yok)');
assert.ok(boyutlar.length >= 1);

/* ---- bağlantılar ve sw.js ---- */
assert.match(rd('hesap.html'), /href="paketler\.html"[^>]*>[\s\S]*?Paketler ve Aktivasyon/);
assert.match(rd('ayarlar.html'), /href="paketler\.html"[^>]*>[\s\S]*?Paketler ve Aktivasyon/);
const sw = rd('sw.js');
assert.ok(sw.includes('"/paketler.html"'), 'sw: paketler.html');
assert.ok(sw.includes('"/paket.js"'), 'sw: paket.js');

/* ---- migration (canlıya uygulanmadı) ---- */
const sql = fs.readFileSync(R + 'supabase/migrations/20261227030000_satis_paket_talep.sql', 'utf8');
['create table if not exists public.kullanici_paketleri', 'create table if not exists public.paket_talepleri',
 "check (paket in ('deneme', 'yazilim', 'donanim'))", "check (paket in ('yazilim', 'donanim'))",
 'enable row level security', 'create policy kullanici_paketleri_kendi_oku', 'user_id = auth.uid()',
 'create or replace function public.sa_paket_ata(hedef_uid uuid, yeni_paket text', 'on conflict (user_id) do update',
 'char_length(btrim(ad_soyad)) between 2 and 120', 'UYGULANMADI'].forEach((s) => assert.ok(sql.includes(s), 'migration eksik: ' + s));
assert.ok((sql.match(/public\.sa_is_admin\(\)/g) || []).length >= 5, 'yönetici denetimi sa_is_admin()');
assert.match(sql, /if not public\.sa_is_admin\(\) then raise exception/);
assert.ok(!/\bdrop\s+(table|column|function|policy|schema)|\btruncate\b|\bdelete\s+from\b|alter\s+table[^;]*drop/i.test(sql.replace(/--[^\n]*/g, '')), 'yıkıcı DDL olmamalı');
assert.ok(!/fiyat\s+(numeric|int|decimal)/i.test(sql), 'fiyat sütunu yok');

console.log('satis-paket-yasal ok');
