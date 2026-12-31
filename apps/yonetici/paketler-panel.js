/* Satış: Yönetici · Paketler ve Talepler — ön talepler (en yeni önce, durum güncelleme) ve kullanıcı paketi etkinleştirme/uzatma (sa_paket_ata). Önizleme: satis-abonelik-aktif. */
(function () {
  'use strict';
  var B = window.SuperAriBulut, host = document.getElementById('panel');
  if (!host || document.getElementById('s-paketler')) return;
  var nav = host.querySelector('nav.nav');
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function saat(t) { if (!t) return '—'; try { return new Date(t).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' TSİ'; } catch (e) { return esc(t); } }
  function gun(t) { if (!t) return '—'; try { return new Date(t).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' }); } catch (e) { return esc(t); } }
  var PAKET = { deneme: 'Deneme', yazilim: 'Yazılım', donanim: 'Yazılım + Donanım' };
  var TDURUM = { yeni: 'Yeni', iletisimde: 'İletişimde', onaylandi: 'Onaylandı', reddedildi: 'Reddedildi' };
  var KDURUM = { aktif: 'Aktif', suresi_doldu: 'Süresi doldu', iptal: 'İptal edildi' };

  var st = document.createElement('style');
  st.textContent = '.pk-yon{display:grid;gap:.6rem}.pk-yon .pk-it{border:1px solid var(--border,#e2d2b0);border-radius:14px;padding:.6rem .7rem;background:#fffaf0;min-width:0;display:grid;gap:.35rem}'
    + '.pk-yon .pk-it b{overflow-wrap:anywhere}.pk-yon .pk-m{font-size:.8rem;color:var(--muted,#6b7280);line-height:1.4;overflow-wrap:anywhere}'
    + '.pk-yon .pk-r{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.4rem;align-items:center}'
    + '.pk-yon select,.pk-yon input{width:100%;min-width:0;box-sizing:border-box;font:inherit;font-size:16px;min-height:44px;padding:.45rem .55rem;border-radius:10px;border:1px solid var(--border,#e2d2b0);background:#fff}'
    + '.pk-yon button{min-height:44px;font-size:.9rem}.pk-yon .pk-f{display:grid;gap:.45rem}'
    + '.pk-yon .pk-durum{margin:0;height:2.8em;overflow:auto;font-size:.84rem;font-weight:700;line-height:1.4}'
    + '.pk-yon h3{margin:.4rem 0 0;font-size:.98rem}.pk-yon .pk-ara{margin:.2rem 0}';
  document.head.appendChild(st);

  var s = document.createElement('section'); s.className = 'card fe pk-yon'; s.id = 's-paketler';
  s.innerHTML = '<h2>Paketler ve Talepler</h2>'
    + '<p class="fe-sub">Paket ön talepleri ve kullanıcı paketleri. 10 kovana kadar süresiz ücretsiz; 10 kovan üzeri 30 gün ücretsiz deneme. Paketi elle etkinleştirin veya uzatın.</p>'
    + '<p class="pk-durum" data-pk-durum role="status" aria-live="polite"></p>'
    + '<h3>Ön talepler</h3><div data-pk-talepler style="min-height:4rem"><p class="fe-meta">Yükleniyor…</p></div>'
    + '<h3>Paket etkinleştir / uzat</h3>'
    + '<div class="pk-f"><label>Kullanıcı<select data-pk-user><option value="">Kullanıcı seçin</option></select></label>'
    + '<label>Paket<select data-pk-paket><option value="yazilim">Yazılım Paketi</option><option value="donanim">Yazılım + Donanım Paketi</option><option value="deneme">Deneme</option></select></label>'
    + '<label>Bitiş tarihi <span class="pk-m">(isteğe bağlı, boş = süresiz)</span><input type="date" data-pk-bitis></label>'
    + '<label>Not <span class="pk-m">(isteğe bağlı)</span><input type="text" maxlength="1000" data-pk-not placeholder="Örn. ön talep onaylandı"></label>'
    + '<button type="button" class="btn" data-pk-ata>Paketi kaydet</button></div>'
    + '<h3>Kullanıcı paketleri</h3><input class="pk-ara" type="search" data-pk-ara placeholder="E-posta ara" aria-label="E-posta ara">'
    + '<div data-pk-liste style="min-height:4rem"><p class="fe-meta">Yükleniyor…</p></div>';
  host.appendChild(s);
  if (nav) nav.insertAdjacentHTML('beforeend', '<a class="chip" href="#s-paketler">Paketler ve Talepler</a>');

  var veri = { talepler: [], paketler: [] };
  function durum(t, hata) { var e = s.querySelector('[data-pk-durum]'); e.textContent = t || ''; e.style.color = hata ? '#b42318' : '#1f5a2c'; }
  function eksik(e) { var m = String((e && (e.message || e.code)) || ''); return /PGRST202|42883|42P01|does not exist|could not find/i.test(m); }
  function hataMetni(e) { return eksik(e) ? 'Abonelik veritabanı güncellemesi henüz uygulanmadı.' : ('Yüklenemedi: ' + ((e && e.message) || 'hata')); }

  function talepHtml(L) {
    if (!L.length) return '<p class="fe-meta">Henüz ön talep yok.</p>';
    return L.map(function (r) {
      var opts = Object.keys(TDURUM).map(function (k) { return '<option value="' + k + '"' + (r.durum === k ? ' selected' : '') + '>' + TDURUM[k] + '</option>'; }).join('');
      return '<div class="pk-it" data-id="' + esc(r.id) + '"><b>' + esc(r.ad_soyad) + ' · ' + esc(PAKET[r.paket] || r.paket) + '</b>'
        + '<span class="pk-m">' + saat(r.olusturuldu) + ' · ' + esc(r.iletisim) + (r.email && r.email !== r.iletisim ? ' · hesap: ' + esc(r.email) : '') + (r.kovan_sayisi != null ? ' · ' + esc(r.kovan_sayisi) + ' kovan' : '') + '</span>'
        + (r.notlar ? '<span class="pk-m">Not: ' + esc(r.notlar) + '</span>' : '')
        + '<div class="pk-r"><select data-pk-tdurum aria-label="Talep durumu">' + opts + '</select><button type="button" class="btn secondary" data-pk-tkaydet>Kaydet</button></div>'
        + (r.user_id ? '<button type="button" class="btn secondary" data-pk-sec data-uid="' + esc(r.user_id) + '" data-paket="' + esc(r.paket) + '">Bu kullanıcıya paket ata</button>' : '<span class="pk-m">Giriş yapmadan gönderilmiş talep; kullanıcıyı aşağıdan e-posta ile seçin.</span>')
        + '</div>';
    }).join('');
  }

  function denemeMetni(p) {
    if (!p.deneme_baslangic) return (Number(p.kovan_sayisi) || 0) > 10 ? 'deneme başlamadı' : '10 kovana kadar ücretsiz';
    var bit = new Date(p.deneme_baslangic).getTime() + 30 * 864e5;
    return 'deneme bitişi ' + gun(bit);
  }

  function listeHtml(L) {
    if (!L.length) return '<p class="fe-meta">Kullanıcı yok.</p>';
    return L.map(function (p) {
      var paket = p.paket ? (PAKET[p.paket] || p.paket) + ' · ' + (KDURUM[p.durum] || p.durum || '') : 'Paket satırı yok';
      return '<div class="pk-it"><b>' + esc(p.email || p.user_id) + '</b><span class="pk-m">' + esc(paket) + (p.bitis ? ' · bitiş ' + gun(p.bitis) : '') + ' · ' + (Number(p.kovan_sayisi) || 0) + ' kovan · ' + esc(denemeMetni(p)) + '</span>'
        + '<button type="button" class="btn secondary" data-pk-sec data-uid="' + esc(p.user_id) + '">Seç</button></div>';
    }).join('');
  }

  function listeCiz() {
    var q = String(s.querySelector('[data-pk-ara]').value || '').toLocaleLowerCase('tr-TR').trim();
    var L = veri.paketler.filter(function (p) { return !q || String(p.email || '').toLocaleLowerCase('tr-TR').indexOf(q) >= 0; });
    s.querySelector('[data-pk-liste]').innerHTML = listeHtml(L);
  }

  function kullaniciSecenek() {
    var sel = s.querySelector('[data-pk-user]'), cur = sel.value;
    sel.innerHTML = '<option value="">Kullanıcı seçin</option>' + veri.paketler.map(function (p) { return '<option value="' + esc(p.user_id) + '">' + esc(p.email || p.user_id) + ' (' + (Number(p.kovan_sayisi) || 0) + ' kovan)</option>'; }).join('');
    sel.value = cur;
  }

  function yukle() {
    if (!B || !B.client) { durum('Bulut bağlantısı yok.', true); return Promise.resolve(); }
    return B.client().then(function (c) { return c.rpc('sa_admin_paket_listesi'); }).then(function (r) {
      if (r.error) throw r.error;
      veri = { talepler: (r.data && r.data.talepler) || [], paketler: (r.data && r.data.paketler) || [] };
      s.querySelector('[data-pk-talepler]').innerHTML = talepHtml(veri.talepler);
      kullaniciSecenek(); listeCiz();
    }).catch(function (e) {
      durum(hataMetni(e), true);
      s.querySelector('[data-pk-talepler]').innerHTML = '<p class="fe-meta">—</p>';
      s.querySelector('[data-pk-liste]').innerHTML = '<p class="fe-meta">—</p>';
    });
  }

  s.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-pk-tkaydet')) {
      var it = b.closest('[data-id]'), id = it.getAttribute('data-id'), d = it.querySelector('[data-pk-tdurum]').value;
      b.disabled = true;
      B.client().then(function (c) { return c.rpc('sa_admin_talep_durum', { talep_id: id, yeni_durum: d }); }).then(function (r) {
        b.disabled = false;
        if (r.error) { durum(hataMetni(r.error), true); return; }
        durum('Talep durumu güncellendi: ' + (TDURUM[d] || d)); yukle();
      }).catch(function (e) { b.disabled = false; durum(hataMetni(e), true); });
    } else if (b.hasAttribute('data-pk-sec')) {
      s.querySelector('[data-pk-user]').value = b.getAttribute('data-uid');
      if (b.getAttribute('data-paket')) s.querySelector('[data-pk-paket]').value = b.getAttribute('data-paket');
      s.querySelector('[data-pk-user]').scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else if (b.hasAttribute('data-pk-ata')) {
      var uid = s.querySelector('[data-pk-user]').value, paket = s.querySelector('[data-pk-paket]').value;
      var bit = s.querySelector('[data-pk-bitis]').value, not = s.querySelector('[data-pk-not]').value.trim();
      if (!uid) { durum('Önce kullanıcı seçin.', true); return; }
      var bitis = bit ? new Date(bit + 'T23:59:59+03:00').toISOString() : null;
      b.disabled = true;
      B.client().then(function (c) { return c.rpc('sa_paket_ata', { hedef_uid: uid, yeni_paket: paket, bitis_tarih: bitis, aciklama: not || null }); }).then(function (r) {
        b.disabled = false;
        if (r.error) { durum(hataMetni(r.error), true); return; }
        durum('Paket kaydedildi: ' + (PAKET[paket] || paket) + (bit ? ' · bitiş ' + bit : ' · süresiz')); yukle();
      }).catch(function (e) { b.disabled = false; durum(hataMetni(e), true); });
    }
  });
  s.querySelector('[data-pk-ara]').addEventListener('input', listeCiz);
  yukle();
})();
