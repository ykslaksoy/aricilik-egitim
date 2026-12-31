/**
 * SüperArı — Abonelik (önizleme: satis-abonelik-aktif).
 * Kurallar (Yüksel, 31 Aralık 2026):
 *   - Kendi arılıklarında toplam 10 kovana kadar süresiz ücretsiz (Demo modda asla sınır yok).
 *   - 10 kovan ilk kez aşılınca 30 günlük ücretsiz deneme sunucuda başlar (sa_paket_durum / kovan tetikleyicisi).
 *   - Deneme bitince ve aktif ücretli paket yoksa: veriler ve kayıt girişi açık kalır; yalnız 10'un üzerine yeni kovan eklemek engellenir.
 *   - Ekip üyesi, kovan eklediği arılığın sahibinin planına tabidir.
 * Migration uygulanmadıysa ya da sunucuya ulaşılamıyorsa: engel yok (ücretsiz gibi davranır), hata fırlatmaz.
 */
(function (global) {
  'use strict';

  /* Tek ayar noktası — deneme sonrası davranış Yüksel önizlemeden sonra değiştirebilir. */
  var AYAR = {
    ucretsizKovan: 10,
    denemeGun: 30,
    denemeSonrasi: 'yalniz_yeni_kovan_engelle', /* 'engelleme_yok' → hiçbir ekleme engellenmez */
    onbellekMs: 10 * 60 * 1000
  };
  var ONBELLEK = 'superari.abonelik.durum.v1';
  var GUN = 864e5;

  function sayi(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function zaman(x) { if (!x) return null; var t = new Date(x).getTime(); return isFinite(t) ? t : null; }

  function ucretliAktif(d, simdi) {
    if (!d) return false;
    if (d.ucretli_aktif === true) return true;
    var paket = String(d.plan || d.paket || '');
    if (paket !== 'yazilim' && paket !== 'donanim') return false;
    if (String(d.durum || 'aktif') !== 'aktif') return false;
    var b = zaman(d.paket_bitis != null ? d.paket_bitis : d.bitis);
    return b == null || b > simdi;
  }

  /**
   * Saf karar. g: { demo, kovanSayisi, eklenecek, durum (sunucu özeti | null), simdi }
   * durum null → sunucu bilgisi yok → engel yok.
   */
  function karar(g) {
    g = g || {};
    var lim = AYAR.ucretsizKovan, simdi = g.simdi || Date.now();
    var mevcut = Math.max(0, sayi(g.kovanSayisi));
    var ek = g.eklenecek == null ? 1 : Math.max(0, sayi(g.eklenecek));
    var sonra = mevcut + ek;
    var d = g.durum || null;
    var out = { engelle: false, asama: 'ucretsiz', limit: lim, kovanSayisi: mevcut, kalanGun: null, denemeBaslangic: null, denemeBitis: null, plan: d ? String(d.plan || 'deneme') : 'deneme' };
    if (g.demo) { out.asama = 'demo'; return out; }
    if (!d) { out.asama = 'bilinmiyor'; return out; }
    var ucretli = ucretliAktif(d, simdi);
    var bas = zaman(d.deneme_baslangic);
    var bit = bas == null ? null : bas + AYAR.denemeGun * GUN;
    out.denemeBaslangic = bas; out.denemeBitis = bit;
    if (ucretli) out.asama = 'paket';
    else if (Math.max(mevcut, sayi(d.kovan_sayisi)) <= lim && sonra <= lim) out.asama = 'ucretsiz';
    else if (bas == null || simdi < bit) {
      out.asama = 'deneme';
      out.kalanGun = bit == null ? AYAR.denemeGun : Math.max(0, Math.ceil((bit - simdi) / GUN));
    } else { out.asama = 'deneme_bitti'; out.kalanGun = 0; }
    if (AYAR.denemeSonrasi === 'yalniz_yeni_kovan_engelle' && out.asama === 'deneme_bitti' && sonra > lim) out.engelle = true;
    return out;
  }

  var MESAJ = 'Ücretsiz 30 günlük deneme süreniz doldu. 10 kovanın üzerine yeni kovan eklemek için paket gerekiyor. Mevcut kovanlarınız ve kayıtlarınız açık kalır. Paketler: Paketler ve Aktivasyon sayfası.';

  var api = { AYAR: AYAR, karar: karar, ucretliAktif: ucretliAktif, MESAJ: MESAJ };
  global.SuperAriAbonelik = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  var doc = global.document;
  if (!doc || typeof global.localStorage === 'undefined') return;

  function demo() { try { return global.localStorage.getItem('superari.workMode') !== 'live'; } catch (e) { return true; } }
  function bulutDurum() { try { return JSON.parse(global.localStorage.getItem('superari.bulut.state.v1') || 'null'); } catch (e) { return null; } }

  /** Yerel arılık, başka bir sahibin ekip arılığı mı? */
  function ekipAriligi(localApId) {
    var st = bulutDurum();
    if (!st || !st.links || !st.roles) return null;
    var u = st.links[String(localApId)];
    if (!u) return null;
    var r = st.roles[u];
    return r && r !== 'owner' ? u : null;
  }

  function hives() { try { var D = global.SuperAriDemo; return D && D.loadHives ? (D.loadHives() || []) : []; } catch (e) { return []; } }

  /** Kendi (ekip olunmayan) arılıklardaki kovan sayısı. */
  function kendiKovanSayisi() {
    return hives().filter(function (h) { return h && !ekipAriligi(h.apiaryId); }).length;
  }
  function arilikKovanSayisi(localApId) {
    return hives().filter(function (h) { return h && String(h.apiaryId) === String(localApId); }).length;
  }

  function onbellekOku() { try { return JSON.parse(global.localStorage.getItem(ONBELLEK) || 'null'); } catch (e) { return null; } }
  function onbellekYaz(d) { try { global.localStorage.setItem(ONBELLEK, JSON.stringify(d)); } catch (e) { /* */ } }

  var sonDurum = onbellekOku();

  function rpcYok(err) {
    if (!err) return false;
    var kod = String(err.code || ''), m = String(err.message || '').toLowerCase();
    return kod === 'PGRST202' || kod === '42883' || /could not find the function|does not exist/.test(m);
  }

  /** Sunucudan durumu alır; hata / migration yok → null (engel yok). */
  function durumYukle() {
    var B = global.SuperAriBulut;
    if (!B || !B.client) return Promise.resolve(sonDurum && sonDurum.veri ? sonDurum.veri : null);
    return B.client().then(function (c) {
      return c.auth.getSession().then(function (r) {
        var s = r && r.data && r.data.session;
        if (!s || !s.user) return null;
        return c.rpc('sa_paket_durum').then(function (res) {
          if (res.error || !res.data) { if (rpcYok(res.error)) { sonDurum = null; try { global.localStorage.removeItem(ONBELLEK); } catch (e) {} } return sonDurum && sonDurum.veri ? sonDurum.veri : null; }
          sonDurum = { at: Date.now(), uid: s.user.id, veri: res.data };
          onbellekYaz(sonDurum);
          return res.data;
        });
      });
    }).catch(function () { return sonDurum && sonDurum.veri ? sonDurum.veri : null; });
  }

  function onbellekVeri() { return sonDurum && sonDurum.veri ? sonDurum.veri : null; }

  /** Hedef arılık için geçerli plan özeti ve sayım. apiaryId verilmezse kendi planı. */
  function hedefDurum(apiaryId) {
    var veri = onbellekVeri();
    if (apiaryId != null && ekipAriligi(apiaryId)) {
      var u = ekipAriligi(apiaryId);
      var e = veri && Array.isArray(veri.ekipler) ? veri.ekipler.filter(function (x) { return x && String(x.apiary_id) === String(u); })[0] : null;
      return { durum: e || null, sayi: e ? sayi(e.kovan_sayisi) : 0, ekip: true };
    }
    return { durum: veri, sayi: kendiKovanSayisi(), ekip: false };
  }

  function kontrol(apiaryId, eklenecek) {
    var h = hedefDurum(apiaryId);
    return karar({ demo: demo(), kovanSayisi: h.sayi, eklenecek: eklenecek, durum: h.durum });
  }

  function engelGoster(k) {
    try {
      if (global.confirm(MESAJ + '\n\nPaketler sayfası açılsın mı?')) global.location.href = 'paketler.html';
    } catch (e) { /* */ }
    var err = new Error(MESAJ); err.abonelik = true; err.karar = k;
    return err;
  }

  function sar(obj, ad, hesapla) {
    if (!obj || typeof obj[ad] !== 'function' || obj[ad].__abonelik) return;
    var orig = obj[ad];
    var f = function () {
      var args = arguments, bilgi = null;
      try { bilgi = hesapla(args, this); } catch (e) { bilgi = null; }
      if (bilgi && bilgi.eklenecek > 0) {
        var k = null;
        try { k = kontrol(bilgi.apiaryId, bilgi.eklenecek); } catch (e2) { k = null; }
        if (k && k.engelle) throw engelGoster(k);
      }
      var r = orig.apply(this, args);
      if (bilgi && bilgi.eklenecek > 0 && !demo()) { try { durumYukle().then(tazele); } catch (e3) { /* */ } }
      return r;
    };
    f.__abonelik = true;
    obj[ad] = f;
  }

  function apiaryCount(id) {
    try { var a = global.SuperAriDemo.apiaryById ? global.SuperAriDemo.apiaryById(id) : null; return a ? Math.max(0, sayi(a.hiveCount)) : arilikKovanSayisi(id); } catch (e) { return arilikKovanSayisi(id); }
  }
  function hiveApiary(hid) {
    try { var hs = hives(); for (var i = 0; i < hs.length; i++) if (hs[i] && Number(hs[i].id) === Number(hid)) return hs[i].apiaryId; } catch (e) {}
    return null;
  }

  function sarHepsi() {
    var D = global.SuperAriDemo;
    if (!D) return false;
    sar(D, 'addApiary', function (a) { return { apiaryId: null, eklenecek: Math.max(0, sayi(a[0] && a[0].hiveCount)) }; });
    sar(D, 'updateApiary', function (a) {
      var p = a[1] || {};
      if (p.hiveCount == null || p.hiveCount === '') return null;
      return { apiaryId: a[0], eklenecek: Math.max(0, sayi(p.hiveCount)) - apiaryCount(a[0]) };
    });
    var C = D.colony, X = D.colonyExtra;
    sar(C, 'split', function (a) { var o = a[0] || {}; return { apiaryId: o.apiaryId || hiveApiary(o.sourceId), eklenecek: 1 }; });
    sar(C, 'recordSwarm', function (a) {
      var o = a[0] || {};
      if (o.outcome === 'kayip' || o.target === 'mevcut') return null;
      return { apiaryId: o.apiaryId || hiveApiary(o.sourceId), eklenecek: 1 };
    });
    sar(X, 'captureToHive', function (a) { var o = a[1] || {}; return { apiaryId: o.apiaryId || null, eklenecek: 1 }; });
    return true;
  }

  /* ---- Sabit yükseklikli durum kutusu (paketler / hesap): metin değişse de yükseklik sabit, ekran kaymaz. ---- */
  function durumMetni() {
    if (demo()) return { baslik: 'Demo mod', metin: 'Demo modda kovan sınırı yoktur.' };
    var veri = onbellekVeri();
    var n = kendiKovanSayisi();
    var k = karar({ demo: false, kovanSayisi: n, eklenecek: 0, durum: veri });
    var say = 'Kovan sayınız: ' + n + ' · Ücretsiz sınır: ' + AYAR.ucretsizKovan;
    if (!veri) return { baslik: '10 kovana kadar ücretsiz', metin: say + '. Paket bilgisi şu an alınamadı; kullanımınız etkilenmez.' };
    if (k.asama === 'paket') return { baslik: '10 kovana kadar ücretsiz', metin: say + '. Paketiniz aktif (' + (k.plan === 'donanim' ? 'Yazılım + Donanım' : 'Yazılım') + ').' };
    if (k.asama === 'deneme') return { baslik: '10 kovana kadar ücretsiz', metin: say + '. 10 kovan üzeri ücretsiz deneme: ' + (k.kalanGun == null ? AYAR.denemeGun : k.kalanGun) + ' gün kaldı.' };
    if (k.asama === 'deneme_bitti') return { baslik: '10 kovana kadar ücretsiz', metin: say + '. Deneme süresi doldu. Kayıtlarınız açık; 10 üzeri yeni kovan için paket gerekir.' };
    return { baslik: '10 kovana kadar ücretsiz', metin: say + '. 10 kovanı aşınca 30 günlük ücretsiz deneme başlar.' };
  }

  function kutuKur(hedef, once) {
    if ((!hedef && !once) || doc.getElementById('abDurumKutu')) return;
    var box = doc.createElement('section');
    box.id = 'abDurumKutu';
    box.className = 'card stack';
    box.setAttribute('aria-labelledby', 'abDurumBaslik');
    box.style.cssText = 'margin-top:1rem;height:7.2rem;box-sizing:border-box;overflow:hidden;';
    box.innerHTML = '<h2 id="abDurumBaslik" style="margin:0;font-size:1.05rem;">10 kovana kadar ücretsiz</h2>'
      + '<p id="abDurumMetin" aria-live="polite" style="margin:0;font-size:.86rem;line-height:1.4;height:3.6em;overflow:hidden;"></p>';
    if (once && once.parentNode) once.parentNode.insertBefore(box, once.nextSibling); else hedef.appendChild(box);
  }

  function tazele() {
    var b = doc.getElementById('abDurumBaslik'), m = doc.getElementById('abDurumMetin');
    if (!b || !m) return;
    var t = durumMetni();
    b.textContent = t.baslik; m.textContent = t.metin;
  }
  api.durumMetni = durumMetni;
  api.kendiKovanSayisi = kendiKovanSayisi;
  api.kontrol = kontrol;
  api.durumYukle = durumYukle;

  function baslat() {
    var yol = String(global.location && global.location.pathname || '');
    var paketler = doc.getElementById('pkPlanBaslik');
    var hesap = doc.getElementById('lnkPaketler');
    if (paketler) { var kart = paketler.closest ? paketler.closest('section') : null; if (kart) kutuKur(null, kart); }
    else if (hesap && /hesap\.html/.test(yol)) kutuKur(null, hesap);
    tazele();
    var n = 0, t = setInterval(function () { n++; if (sarHepsi() || n > 40) clearInterval(t); }, 150);
    if (!demo()) durumYukle().then(function () { tazele(); });
    global.addEventListener('superari-records-changed', tazele);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', baslat); else baslat();
})(typeof window !== 'undefined' ? window : globalThis);
