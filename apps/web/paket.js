/**
 * SüperArı — Paketler ve Aktivasyon (önizleme: satis-paket-yasal).
 * Model: Ücretsiz Deneme + ön talep / manuel aktivasyon (uygulama içi ödeme yok, fiyat gösterilmez).
 * Paket: public.kullanici_paketleri (giriş yapılmışsa). Satır yoksa, tablo yoksa ya da hata olursa «Deneme» gösterilir.
 * Ön talep: public.paket_talepleri tablosuna eklenir. Migration uygulanmadıysa anlaşılır bilgi verilir.
 * Hiçbir özellik kilitlenmez.
 */
(function (global) {
  'use strict';
  var PAKETLER = {
    deneme: { ad: 'Ücretsiz Deneme', rozet: 'Deneme' },
    yazilim: { ad: 'Yazılım Paketi', rozet: 'Yazılım' },
    donanim: { ad: 'Yazılım + Donanım Paketi', rozet: 'Yazılım + Donanım' }
  };
  var DURUM = { aktif: 'Aktif', suresi_doldu: 'Süresi doldu', iptal: 'İptal edildi' };

  function temiz(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  /** Satırı güvenli biçimde pakete çevirir; bilinmeyen / eksik her şey «deneme». */
  function normalizePlan(row) {
    var r = row && typeof row === 'object' ? row : null;
    var paket = r ? String(r.paket || '').toLowerCase() : '';
    if (!PAKETLER[paket]) return { paket: 'deneme', ad: PAKETLER.deneme.ad, rozet: 'Deneme', durum: 'aktif', durumAd: DURUM.aktif, bitis: null, varsayilan: true };
    var durum = String(r.durum || 'aktif');
    if (!DURUM[durum]) durum = 'aktif';
    var rozet = PAKETLER[paket].rozet;
    if (durum !== 'aktif' && paket !== 'deneme') rozet = rozet + ' · ' + DURUM[durum];
    return { paket: paket, ad: PAKETLER[paket].ad, rozet: rozet, durum: durum, durumAd: DURUM[durum], bitis: r.bitis || null, varsayilan: false };
  }

  function gecerliIletisim(s) {
    var v = temiz(s);
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return true;
    var rakam = v.replace(/\D/g, '');
    return /^[+\d\s()\-]+$/.test(v) && rakam.length >= 10 && rakam.length <= 15;
  }

  /** Formu doğrular. { ok, hatalar: {alan: ileti}, veri } döner. */
  function validateTalep(f) {
    f = f || {};
    var hatalar = {};
    var ad = temiz(f.ad_soyad), iletisim = temiz(f.iletisim), paket = temiz(f.paket).toLowerCase();
    var notlar = String(f.notlar == null ? '' : f.notlar).trim();
    var kovanHam = temiz(f.kovan_sayisi), kovan = null;
    if (ad.length < 2) hatalar.ad_soyad = 'Ad soyad girin.';
    else if (ad.length > 120) hatalar.ad_soyad = 'Ad soyad en çok 120 karakter olabilir.';
    if (!iletisim) hatalar.iletisim = 'E-posta veya telefon girin.';
    else if (iletisim.length > 160 || !gecerliIletisim(iletisim)) hatalar.iletisim = 'Geçerli bir e-posta veya telefon girin.';
    if (paket !== 'yazilim' && paket !== 'donanim') hatalar.paket = 'Yazılım ya da Yazılım + Donanım paketini seçin.';
    if (kovanHam) {
      if (!/^\d{1,6}$/.test(kovanHam) || Number(kovanHam) > 100000) hatalar.kovan_sayisi = 'Kovan sayısını yalnız rakamla girin.';
      else kovan = Number(kovanHam);
    }
    if (notlar.length > 1000) hatalar.notlar = 'Not en çok 1000 karakter olabilir.';
    var ok = Object.keys(hatalar).length === 0;
    return { ok: ok, hatalar: hatalar, veri: ok ? { ad_soyad: ad, iletisim: iletisim, paket: paket, kovan_sayisi: kovan, notlar: notlar || null } : null };
  }

  /** Tablo / fonksiyon henüz yoksa (migration uygulanmadıysa) true. */
  function tabloYok(err) {
    if (!err) return false;
    var kod = String(err.code || ''), msg = String(err.message || err.msg || err.details || '').toLowerCase();
    if (kod === '42P01' || kod === 'PGRST205' || kod === 'PGRST202') return true;
    return /does not exist|could not find the table|schema cache|bulunamadı/.test(msg) && /paket|relation|table/.test(msg);
  }

  var api = { PAKETLER: PAKETLER, normalizePlan: normalizePlan, validateTalep: validateTalep, tabloYok: tabloYok, gecerliIletisim: gecerliIletisim };
  global.SuperAriPaket = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  var doc = global.document;
  if (!doc || !doc.getElementById || !doc.getElementById('pkForm')) return;

  function $(id) { return doc.getElementById(id); }
  function durumYaz(metin, tur) {
    var el = $('pkDurum');
    el.textContent = metin || '';
    el.className = 'pk-durum' + (tur ? ' ' + tur : '');
  }

  function bulut() { return global.SuperAriBulut && global.SuperAriBulut.client ? global.SuperAriBulut : null; }

  function oturumVeIstemci() {
    var B = bulut();
    if (!B) return Promise.resolve({ c: null, uid: null });
    return B.client().then(function (c) {
      return c.auth.getSession().then(function (r) {
        var s = r && r.data && r.data.session;
        return { c: c, uid: s && s.user ? s.user.id : null, email: s && s.user ? s.user.email : null };
      });
    }).catch(function () { return { c: null, uid: null }; });
  }

  function rozetYaz(plan, ek) {
    $('pkRozet').textContent = plan.rozet;
    $('pkRozet').setAttribute('data-paket', plan.paket);
    $('pkPlanNot').textContent = ek || '';
  }

  var mevcut = { c: null, uid: null };

  function planYukle() {
    rozetYaz(normalizePlan(null), 'Paket bilgisi kontrol ediliyor…');
    return oturumVeIstemci().then(function (o) {
      mevcut = o;
      if (o.email && !$('pkIletisim').value) $('pkIletisim').value = o.email;
      if (!o.c) { rozetYaz(normalizePlan(null), 'Tüm temel özellikler kullanılabilir.'); return; }
      if (!o.uid) { rozetYaz(normalizePlan(null), 'Giriş yapmadınız; deneme olarak gösteriliyor.'); return; }
      return o.c.from('kullanici_paketleri').select('paket,durum,bitis').eq('user_id', o.uid).maybeSingle().then(function (res) {
        if (res && res.error) { rozetYaz(normalizePlan(null), 'Tüm temel özellikler kullanılabilir.'); return; }
        var p = normalizePlan(res && res.data);
        var ek = p.varsayilan ? 'Tüm temel özellikler kullanılabilir.' : (p.durumAd + (p.bitis ? ' · Bitiş: ' + tarih(p.bitis) : ''));
        rozetYaz(p, ek);
      });
    }).catch(function () { rozetYaz(normalizePlan(null), 'Tüm temel özellikler kullanılabilir.'); });
  }

  function tarih(iso) {
    try { return new Date(iso).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return ''; }
  }

  function hataGoster(hatalar) {
    ['ad_soyad', 'iletisim', 'paket', 'kovan_sayisi', 'notlar'].forEach(function (k) {
      var el = $('pkH_' + k);
      if (el) el.textContent = hatalar[k] || '';
    });
  }

  function kartSec(paket) {
    var sel = $('pkPaket');
    if (paket === 'yazilim' || paket === 'donanim') sel.value = paket;
    var f = $('pkForm');
    try { f.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { f.scrollIntoView(); }
    setTimeout(function () { try { $('pkAd').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 350);
  }

  function bagla() {
    Array.prototype.forEach.call(doc.querySelectorAll('[data-talep]'), function (b) {
      b.addEventListener('click', function () { kartSec(b.getAttribute('data-talep')); });
    });
    $('pkForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = {
        ad_soyad: $('pkAd').value, iletisim: $('pkIletisim').value, paket: $('pkPaket').value,
        kovan_sayisi: $('pkKovan').value, notlar: $('pkNot').value
      };
      var v = validateTalep(f);
      hataGoster(v.hatalar);
      if (!v.ok) { durumYaz('Lütfen işaretli alanları kontrol edin.', 'hata'); return; }
      var btn = $('pkGonder');
      btn.disabled = true;
      durumYaz('Gönderiliyor…', '');
      oturumVeIstemci().then(function (o) {
        if (!o.c) return { yok: true };
        var satir = { ad_soyad: v.veri.ad_soyad, iletisim: v.veri.iletisim, paket: v.veri.paket, kovan_sayisi: v.veri.kovan_sayisi, notlar: v.veri.notlar };
        if (o.uid) satir.user_id = o.uid;
        return o.c.from('paket_talepleri').insert(satir).then(function (res) { return { res: res }; });
      }).then(function (r) {
        btn.disabled = false;
        if (r.yok) { durumYaz('Bulut bağlantısı kurulamadı. Talebinizi ykslaksoy@gmail.com adresine e-posta ile iletebilirsiniz.', 'hata'); return; }
        var err = r.res && r.res.error;
        if (!err) {
          durumYaz('✓ Ön talebiniz alındı. Değerlendirip sizinle iletişime geçeceğiz; ödeme alınmadı.', 'ok');
          $('pkForm').reset(); hataGoster({});
          return;
        }
        if (tabloYok(err)) { durumYaz('Ön talep sistemi bu önizlemede henüz açılmadı. Talebinizi ykslaksoy@gmail.com adresine iletebilirsiniz.', 'bilgi'); return; }
        durumYaz('Talep gönderilemedi. Bağlantınızı kontrol edip tekrar deneyin.', 'hata');
      }).catch(function () {
        btn.disabled = false;
        durumYaz('Talep gönderilemedi. Bağlantınızı kontrol edip tekrar deneyin.', 'hata');
      });
    });
  }

  function baslat() { bagla(); planYukle(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', baslat); else baslat();
})(typeof window !== 'undefined' ? window : globalThis);
