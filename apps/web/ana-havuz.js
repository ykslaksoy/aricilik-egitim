/* #153 / #146 — Ana arı havuzu ve çiftleştirme kutusu takibi.
 * Larva takvimi ekranına (koloni-ek.html?ek=larva) eklenir; mevcut larva takvimi ve üretim partilerine dokunmaz.
 * Depo: superari.anaHavuz.v1 (canlı) / superari.anaHavuz.demo.v1 (demo) — superari.workMode ile ayrılır.
 * Kovana verme mevcut ana arı işlemlerini kullanır (colonyOps.moveQueen / assignBatchQueen / colony.bulkQueenReplace).
 * Biyolojik gün/eşik değeri içermez; çiftleşme uçuşu penceresi mevcut ciftlesme-ucus.js bölümüdür.
 */
(function (global) {
  'use strict';
  var KEY_LIVE = 'superari.anaHavuz.v1', KEY_DEMO = 'superari.anaHavuz.demo.v1';
  var BOX_ST = [['beklemede', 'Beklemede'], ['ciftlesme', 'Çiftleşme uçuşunda'], ['yumurtladi', 'Yumurtladı'], ['basarisiz', 'Başarısız'], ['verildi', 'Verildi']];
  var POOL_ST = [['hazir', 'Havuzda hazır'], ['verildi', 'Kovana verildi'], ['satildi', 'Satıldı'], ['kayip', 'Kayıp']];
  var BOX_NEXT = { beklemede: ['ciftlesme', 'basarisiz'], ciftlesme: ['yumurtladi', 'basarisiz'], yumurtladi: ['verildi', 'basarisiz'], basarisiz: ['beklemede'], verildi: [] };
  var AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

  function D() { return global.SuperAriDemo; }
  function mode() { try { return global.localStorage.getItem('superari.workMode') === 'live' ? 'live' : 'demo'; } catch (e) { return 'demo'; } }
  function key() { return mode() === 'live' ? KEY_LIVE : KEY_DEMO; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function iso(d) { d = String(d || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; }
  function fmt(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? Number(m[3]) + ' ' + AY[Number(m[2]) - 1] + (m[1] !== today().slice(0, 4) ? ' ' + m[1] : '') : ''; }
  function txt(v, n) { return v == null ? '' : String(v).trim().replace(/\s+/g, ' ').slice(0, n || 120); }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function label(list, k) { for (var i = 0; i < list.length; i++) if (list[i][0] === k) return list[i][1]; return k; }
  function has(list, k) { return list.some(function (x) { return x[0] === k; }); }

  function read() {
    try { var o = JSON.parse(global.localStorage.getItem(key()) || '{}'); return { boxes: Array.isArray(o.boxes) ? o.boxes : [], pool: Array.isArray(o.pool) ? o.pool : [] }; }
    catch (e) { return { boxes: [], pool: [] }; }
  }
  function write(o) {
    try { global.localStorage.setItem(key(), JSON.stringify(o)); } catch (e) { throw new Error('Kaydedilemedi (cihaz deposu dolu olabilir)'); }
    try { global.dispatchEvent(new Event('superari-records-changed')); } catch (e2) { /* ignore */ }
  }
  function inAp(x, ap) { return !ap || ap === 'all' || String(x.apiaryId) === String(ap); }
  function hiveOf(id) { try { return id != null && id !== '' ? D().hiveById(id) : null; } catch (e) { return null; } }
  function hiveName(id) { var h = hiveOf(id); return h ? h.name : (id != null ? 'Kovan ' + id : ''); }
  function batchOf(id) { if (!id) return null; try { return (D().colonyOps.batches() || []).filter(function (b) { return String(b.id) === String(id); })[0] || null; } catch (e) { return null; } }
  function batchLabel(b) { if (!b) return ''; var s = b.sourceHiveId != null ? hiveName(b.sourceHiveId) : ''; return fmt(b.date) + ' aşılama' + (s ? ' · ' + s : '') + (b.sourceBreed ? ' · ' + b.sourceBreed : ''); }
  function resolveAp(o, fallbackHive) {
    if (o.apiaryId != null && o.apiaryId !== '' && o.apiaryId !== 'all') return String(o.apiaryId);
    if (fallbackHive && fallbackHive.apiaryId != null) return String(fallbackHive.apiaryId);
    var b = batchOf(o.batchId); var bh = b && b.sourceHiveId != null ? hiveOf(b.sourceHiveId) : null;
    if (bh && bh.apiaryId != null) return String(bh.apiaryId);
    return '';
  }

  /* ---------- Çiftleştirme kutuları ---------- */
  function boxes(ap) { return read().boxes.filter(function (x) { return x && x.id && inAp(x, ap); }).sort(function (a, b) { return String(a.no).localeCompare(String(b.no), 'tr', { numeric: true }); }); }
  function boxById(id) { return read().boxes.filter(function (x) { return String(x.id) === String(id); })[0] || null; }
  function addBox(o) {
    o = o || {};
    var no = txt(o.no, 40); if (!no) throw new Error('Kutu no / adı girin');
    var ap = resolveAp(o); if (!ap) throw new Error('Arılık seçin');
    var st = read();
    if (st.boxes.some(function (x) { return String(x.apiaryId) === ap && String(x.no).toLocaleLowerCase('tr') === no.toLocaleLowerCase('tr'); })) throw new Error('Bu kutu no / adı bu arılıkta zaten var');
    var row = { id: uid('ck'), no: no, apiaryId: ap, batchId: o.batchId ? String(o.batchId) : null, source: txt(o.source, 80), date: iso(o.date) || today(),
      status: has(BOX_ST, o.status) ? o.status : 'beklemede', note: txt(o.note, 300), createdAt: new Date().toISOString(), log: [] };
    row.log.push({ date: row.date, status: row.status });
    if (mode() === 'demo') row.demo = true;
    st.boxes.push(row); write(st); return row;
  }
  function setBoxStatus(id, status, date) {
    if (!has(BOX_ST, status)) throw new Error('Geçersiz durum');
    var st = read(), out = null;
    st.boxes = st.boxes.map(function (x) {
      if (String(x.id) !== String(id)) return x;
      out = JSON.parse(JSON.stringify(x)); out.status = status; out.updatedAt = new Date().toISOString();
      out.log = (Array.isArray(out.log) ? out.log : []).concat([{ date: iso(date) || today(), status: status }]);
      return out;
    });
    if (!out) throw new Error('Kutu bulunamadı');
    write(st); return out;
  }
  function removeBox(id) { var st = read(); st.boxes = st.boxes.filter(function (x) { return String(x.id) !== String(id); }); write(st); }

  /* ---------- Ana arı havuzu ---------- */
  function pool(ap) { return read().pool.filter(function (x) { return x && x.id && inAp(x, ap); }).sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')); }); }
  function poolById(id) { return read().pool.filter(function (x) { return String(x.id) === String(id); })[0] || null; }
  function queenById(id) { try { return id ? D().colony.queenById(id) : null; } catch (e) { return null; } }
  function addQueen(o) {
    o = o || {};
    var box = o.boxId ? boxById(o.boxId) : null;
    var batchId = o.batchId ? String(o.batchId) : (box && box.batchId ? String(box.batchId) : null);
    var ap = resolveAp({ apiaryId: o.apiaryId, batchId: batchId }) || (box ? String(box.apiaryId) : '');
    if (!ap) throw new Error('Arılık seçin');
    var qid = txt(o.queenId, 32);
    if (qid && !queenById(qid)) throw new Error('Ana arı kaydı bulunamadı');
    var st = read();
    if (box && st.pool.some(function (p) { return String(p.boxId) === String(box.id) && p.status === 'hazir'; })) throw new Error('Bu kutunun anası zaten havuzda');
    if (qid && st.pool.some(function (p) { return p.queenId === qid && p.status === 'hazir'; })) throw new Error('Bu ana zaten havuzda');
    var b = batchOf(batchId);
    var row = { id: uid('ah'), apiaryId: ap, breed: txt(o.breed, 60) || (b && b.sourceBreed) || '', line: txt(o.line, 80), date: iso(o.date) || today(),
      batchId: batchId, boxId: box ? box.id : null, mark: txt(o.mark, 30), queenId: qid || null, status: 'hazir', hiveId: null, note: txt(o.note, 300), createdAt: new Date().toISOString() };
    if (!row.breed && !row.line && !row.mark && !box && !batchId && !qid) throw new Error('Irk / soy, işaret veya kaynak kutudan en az birini girin');
    if (mode() === 'demo') row.demo = true;
    st.pool.push(row); write(st); return row;
  }
  function setQueenStatus(id, status, date) {
    if (['satildi', 'kayip', 'hazir'].indexOf(status) < 0) throw new Error('Geçersiz durum');
    var st = read(), out = null;
    st.pool = st.pool.map(function (x) {
      if (String(x.id) !== String(id)) return x;
      if (x.status === 'verildi') throw new Error('Kovana verilmiş ana havuz durumuna alınamaz');
      out = JSON.parse(JSON.stringify(x)); out.status = status; out.statusDate = iso(date) || today(); out.updatedAt = new Date().toISOString();
      return out;
    });
    if (!out) throw new Error('Havuz kaydı bulunamadı');
    write(st); return out;
  }
  function removeQueen(id) { var st = read(); st.pool = st.pool.filter(function (x) { return String(x.id) !== String(id); }); write(st); }

  /** Havuzdaki anayı mevcut kovana ver (tek adım). Kovan ana kaydı ve geçmişi mevcut ana arı işlemleriyle güncellenir. */
  function assignToHive(id, hiveId, date) {
    var p = poolById(id); if (!p) throw new Error('Havuz kaydı bulunamadı');
    if (p.status !== 'hazir') throw new Error('Yalnız havuzda hazır ana kovana verilebilir');
    var h = hiveOf(hiveId); if (!h) throw new Error('Kovan seçin');
    if (h.colonyState === 'birlestirildi' || h.colonyState === 'sonuk') throw new Error('Bu kovana ana verilemez');
    date = iso(date) || today();
    var O = D().colonyOps, queenId = null;
    if (p.queenId && queenById(p.queenId)) {
      O.moveQueen({ queenId: p.queenId, toHiveId: h.id, date: date, note: 'Ana arı havuzundan verildi' });
      queenId = p.queenId;
    } else {
      var b = batchOf(p.batchId), done = false;
      if (b) {
        var limit = b.accepted != null ? b.accepted : b.cups;
        if ((b.results || []).length < limit) {
          queenId = O.assignBatchQueen(b.id, { hiveId: h.id, date: date, marked: !!p.mark }).queenId; done = true;
        }
      }
      if (!done) {
        var year = Number(String(p.date || date).slice(0, 4)) || new Date().getFullYear();
        var upd = D().colony.bulkQueenReplace([h.id], { date: date, queenYear: year, breed: p.breed || h.breed || '', queenSource: 'Ana arı havuzu' + (p.boxId && boxById(p.boxId) ? ' · kutu ' + boxById(p.boxId).no : ''), queenMarked: !!p.mark });
        queenId = upd && upd[0] ? upd[0].newQueenId : null;
      }
    }
    var st = read();
    st.pool = st.pool.map(function (x) { if (String(x.id) !== String(id)) return x; var c = JSON.parse(JSON.stringify(x)); c.status = 'verildi'; c.hiveId = h.id; c.queenId = queenId || c.queenId; c.statusDate = date; c.updatedAt = new Date().toISOString(); return c; });
    if (p.boxId) st.boxes = st.boxes.map(function (x) { if (String(x.id) !== String(p.boxId) || x.status === 'verildi') return x; var c = JSON.parse(JSON.stringify(x)); c.status = 'verildi'; c.log = (c.log || []).concat([{ date: date, status: 'verildi' }]); return c; });
    write(st);
    return { queenId: queenId, hiveId: h.id };
  }

  /** Kayıtlı boştaki ana kayıtları (üretimde «boşta» kaydedilenler) — havuza eklenmemiş olanlar. */
  function freeQueensNotInPool(ap) {
    var free = []; try { free = D().colonyOps.freeQueens() || []; } catch (e) { free = []; }
    var inPool = {}; read().pool.forEach(function (p) { if (p.queenId && p.status === 'hazir') inPool[p.queenId] = true; });
    return free.filter(function (q) { return !inPool[q.id]; });
  }

  function summary(ap) {
    var pl = pool(ap), bx = boxes(ap);
    return { hazir: pl.filter(function (p) { return p.status === 'hazir'; }).length,
      ciftlesmede: bx.filter(function (b) { return b.status === 'ciftlesme'; }).length,
      yumurtladi: bx.filter(function (b) { return b.status === 'yumurtladi'; }).length,
      kutu: bx.length, havuz: pl.length };
  }
  function summaryText(n) { return n ? String(n) : 'Veri yok'; }

  /* ---------- Görünüm ---------- */
  var CSS = '.ah-sum{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;}.ah-s{border:1px solid #eadfcd;border-radius:12px;padding:8px 6px;background:#fffdf9;text-align:center;min-height:64px;display:grid;align-content:center;gap:2px;}' +
    '.ah-s b{font-size:20px;color:#3d2616;}.ah-s b.none{font-size:13px;color:#8a7560;font-weight:700;}.ah-s span{font-size:12px;color:#6b5a48;font-weight:700;}' +
    '.ah-acts{display:grid;grid-template-columns:1fr 1fr;gap:8px;}.ah-acts .ke-btn{min-height:48px;font-size:15px;}' +
    '.ah-give{display:grid;grid-template-columns:1fr;gap:8px;}.ah-give select{font:inherit;font-size:17px;min-height:52px;padding:8px 10px;border-radius:12px;border:1px solid #d8c7aa;background:#fff;width:100%;box-sizing:border-box;}' +
    '.ah-msg{margin:0;min-height:20px;font-size:14px;font-weight:700;color:#2b8a3e;}.ah-msg.err{color:#c92a2a;}.ah-chip-ciftlesme{background:#fff3bf;color:#e67700;}.ah-chip-yumurtladi{background:#d8f3dc;color:#2b8a3e;}.ah-chip-basarisiz,.ah-chip-kayip{background:#ffe3e3;color:#c92a2a;}.ah-chip-verildi,.ah-chip-satildi{background:#efe2cb;color:#7a5a32;}' +
    'details.ah-add>summary{cursor:pointer;font-weight:800;font-size:16px;color:#3d2616;min-height:44px;display:flex;align-items:center;}';
  function ensureCss() { if (!global.document || document.getElementById('ahCss')) return; var s = document.createElement('style'); s.id = 'ahCss'; s.textContent = CSS; document.head.appendChild(s); }

  function hivesFor(ap) {
    var hs = []; try { hs = D().loadHives() || []; } catch (e) { hs = []; }
    return hs.filter(function (h) { return h && h.colonyState !== 'sonuk' && h.colonyState !== 'birlestirildi' && (!ap || ap === 'all' || String(h.apiaryId) === String(ap)); });
  }
  function batchesFor(ap) {
    var ids = {}; try { (D().loadHives() || []).forEach(function (h) { if (!ap || ap === 'all' || String(h.apiaryId) === String(ap)) ids[String(h.id)] = true; }); } catch (e) { /* */ }
    try { return (D().colonyOps.batches() || []).filter(function (b) { return b.sourceHiveId == null || ids[String(b.sourceHiveId)]; }); } catch (e) { return []; }
  }
  function apOpts() { var a = []; try { a = D().loadApiaries() || []; } catch (e) { a = []; } return '<option value="">Arılık seçin</option>' + a.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name || x.place) + '</option>'; }).join(''); }
  function apField(ap) { return ap && ap !== 'all' ? '<input type="hidden" name="apiaryId" value="' + esc(ap) + '">' : '<label class="f">Arılık<select name="apiaryId">' + apOpts() + '</select></label>'; }
  function batchOpts(ap) { return '<option value="">Parti yok / bilinmiyor</option>' + batchesFor(ap).map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(batchLabel(b)) + '</option>'; }).join(''); }
  function chip(st) { return '<span class="ke-chip ah-chip-' + esc(st) + '">' + esc(label(BOX_ST.concat(POOL_ST), st)) + '</span>'; }

  function render(root, ap) {
    ensureCss();
    var s = summary(ap), bx = boxes(ap), pl = pool(ap);
    var sumCell = function (n, l) { return '<div class="ah-s"><b' + (n ? '' : ' class="none"') + '>' + esc(summaryText(n)) + '</b><span>' + l + '</span></div>'; };
    var html = '<section class="ke-card" id="ahOzet"><h2>Ana arı havuzu ve çiftleştirme kutuları' + (mode() === 'demo' ? ' · Demo' : '') + '</h2>' +
      '<div class="ah-sum">' + sumCell(s.hazir, 'Havuzda hazır') + sumCell(s.ciftlesmede, 'Çiftleşmede') + sumCell(s.yumurtladi, 'Yumurtladı') + '</div>' +
      '<p class="ke-mut">Çiftleşme uçuşu için uygun saatler yukarıdaki «Çiftleşme uçuşu saat penceresi» bölümündedir. <a href="#keCiftlesme">Pencereye git ›</a></p><p class="ah-msg" data-msg aria-live="polite"></p></section>';

    html += '<section class="ke-card" id="ahKutu"><h2>Çiftleştirme kutuları (' + bx.length + ')</h2>' + (bx.length ? bx.map(function (b) {
      var bt = batchOf(b.batchId);
      var next = BOX_NEXT[b.status] || [];
      var inPool = pl.some(function (p) { return String(p.boxId) === String(b.id) && p.status === 'hazir'; });
      return '<div class="ke-item" data-box="' + esc(b.id) + '"><h3>📦 ' + esc(b.no) + ' ' + chip(b.status) + '</h3>' +
        '<p class="m">' + esc(['Yerleştirme ' + fmt(b.date), bt ? 'Parti: ' + batchLabel(bt) : '', b.source ? 'Kaynak: ' + b.source : ''].filter(Boolean).join(' · ')) + '</p>' +
        (b.note ? '<p class="m">' + esc(b.note) + '</p>' : '') +
        (b.status === 'ciftlesme' ? '<p class="m"><a href="#keCiftlesme">Çiftleşme uçuşu penceresine bak ›</a></p>' : '') +
        (next.length || (b.status === 'yumurtladi' && !inPool) ? '<div class="ah-acts">' +
          (b.status === 'yumurtladi' && !inPool ? '<button type="button" class="ke-btn ok" data-topool="' + esc(b.id) + '">Havuza ekle</button>' : '') +
          next.map(function (n) { return '<button type="button" class="ke-btn sec" data-bst="' + esc(n) + '">' + esc(label(BOX_ST, n)) + '</button>'; }).join('') + '</div>' : '') +
        '<button type="button" class="ke-btn warn" data-brm="' + esc(b.id) + '">Kutuyu sil</button></div>';
    }).join('') : '<p class="ke-empty">Veri yok — kayıtlı çiftleştirme kutusu yok.</p>') +
      '<details class="ah-add" id="ahKutuForm"><summary>＋ Çiftleştirme kutusu ekle</summary><form class="ke-form" autocomplete="off">' + apField(ap) +
      '<div class="ke-two"><label class="f">Kutu no / adı<input name="no" maxlength="40" placeholder="ör. ÇK-1" required></label><label class="f">Yerleştirme tarihi<input type="date" name="date" value="' + today() + '"></label></div>' +
      '<label class="f">Bağlı parti<select name="batchId">' + batchOpts(ap) + '</select></label>' +
      '<label class="f">Ana kaynağı (isteğe bağlı)<input name="source" maxlength="80" placeholder="ör. satın alınan yüksük"></label>' +
      '<label class="f">Durum<select name="status">' + BOX_ST.filter(function (x) { return x[0] !== 'verildi'; }).map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="f">Not (isteğe bağlı)<input name="note" maxlength="300"></label>' +
      '<button type="submit" class="ke-btn ok">Kutuyu kaydet</button></form></details></section>';

    html += '<section class="ke-card" id="ahHavuz"><h2>Ana arı havuzu (' + pl.length + ')</h2>' + (pl.length ? pl.map(function (p) {
      var bt = batchOf(p.batchId), bxr = p.boxId ? boxById(p.boxId) : null;
      var title = [p.queenId || '', p.breed, p.line].filter(Boolean).join(' · ') || (p.mark ? 'İşaret ' + p.mark : 'Ana');
      var meta = ['Tarih ' + fmt(p.date), p.mark ? 'İşaret: ' + p.mark : '', bxr ? 'Kutu: ' + bxr.no : '', bt ? 'Parti: ' + batchLabel(bt) : '', p.status === 'verildi' && p.hiveId != null ? 'Kovan: ' + hiveName(p.hiveId) : '', p.statusDate && p.status !== 'hazir' ? label(POOL_ST, p.status) + ' ' + fmt(p.statusDate) : ''].filter(Boolean).join(' · ');
      var body = '<div class="ke-item" data-pool="' + esc(p.id) + '"><h3>👑 ' + esc(title) + ' ' + chip(p.status) + '</h3><p class="m">' + esc(meta) + '</p>' + (p.note ? '<p class="m">' + esc(p.note) + '</p>' : '');
      if (p.status === 'hazir') {
        var hs = hivesFor(ap);
        body += '<div class="ah-give"><select data-hive aria-label="Verilecek kovan">' + (hs.length ? '<option value="">Kovan seçin</option>' + hs.map(function (h) { return '<option value="' + h.id + '">' + esc(h.name + (h.queenless ? ' · anasız' : (h.currentQueenId ? ' · mevcut ana ' + h.currentQueenId : ''))) + '</option>'; }).join('') : '<option value="">Kovan yok</option>') + '</select>' +
          '<button type="button" class="ke-btn ok" data-give="' + esc(p.id) + '">Kovana ver</button></div>' +
          '<div class="ah-acts"><button type="button" class="ke-btn sec" data-pst="satildi">Satıldı</button><button type="button" class="ke-btn sec" data-pst="kayip">Kayıp</button></div>';
      } else if (p.status === 'satildi' || p.status === 'kayip') {
        body += '<button type="button" class="ke-btn sec" data-pst="hazir">Havuza geri al</button>';
      }
      return body + '</div>';
    }).join('') : '<p class="ke-empty">Veri yok — havuzda kayıtlı ana yok.</p>');
    var free = freeQueensNotInPool(ap);
    if (free.length) html += '<details class="ah-add"><summary>Kayıtlı boştaki analar (' + free.length + ')</summary><div class="ke-form">' + free.map(function (q) {
      return '<div class="ke-item"><h3>👑 ' + esc(q.id) + '</h3><p class="m">' + esc([q.year, q.breed, q.source].filter(Boolean).join(' · ')) + '</p><button type="button" class="ke-btn sec" data-free="' + esc(q.id) + '">Havuza ekle</button></div>';
    }).join('') + '</div></details>';
    html += '<details class="ah-add" id="ahHavuzForm"><summary>＋ Havuza ana ekle</summary><form class="ke-form" autocomplete="off">' + apField(ap) +
      '<div class="ke-two"><label class="f">Irk / soy<input name="breed" maxlength="60" placeholder="ör. Anadolu"></label><label class="f">Doğum / yumurtlama tarihi<input type="date" name="date" value="' + today() + '"></label></div>' +
      '<label class="f">Hat (isteğe bağlı)<input name="line" maxlength="80"></label>' +
      '<div class="ke-two"><label class="f">Kaynak kutu<select name="boxId"><option value="">Kutu yok</option>' + bx.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.no) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f">Renk / işaret kodu<input name="mark" maxlength="30" placeholder="ör. mavi"></label></div>' +
      '<label class="f">Kaynak parti<select name="batchId">' + batchOpts(ap) + '</select></label>' +
      '<label class="f">Not (isteğe bağlı)<input name="note" maxlength="300"></label>' +
      '<button type="submit" class="ke-btn ok">Havuza kaydet</button></form></details></section>';
    root.innerHTML = html;
    if (root.querySelector && root.querySelector('#ahKutuForm form')) bind(root, ap);
  }

  function bind(root, ap) {
    var msgEl = root.querySelector('[data-msg]');
    function say(ok, t) { if (!msgEl) return; msgEl.className = 'ah-msg' + (ok ? '' : ' err'); msgEl.textContent = t; }
    function refresh(ok, t) { render(root, ap); say(ok, t); }
    function guard(fn) { try { fn(); } catch (e) { say(false, (e && e.message) || 'Kaydedilemedi'); } }
    var bf = root.querySelector('#ahKutuForm form');
    bf.addEventListener('submit', function (e) {
      e.preventDefault();
      guard(function () { var r = addBox({ apiaryId: bf.elements.apiaryId.value, no: bf.elements.no.value, date: bf.elements.date.value, batchId: bf.elements.batchId.value, source: bf.elements.source.value, status: bf.elements.status.value, note: bf.elements.note.value }); refresh(true, 'Kutu kaydedildi · ' + r.no); });
    });
    var pf = root.querySelector('#ahHavuzForm form');
    pf.addEventListener('submit', function (e) {
      e.preventDefault();
      guard(function () { addQueen({ apiaryId: pf.elements.apiaryId.value, breed: pf.elements.breed.value, line: pf.elements.line.value, date: pf.elements.date.value, boxId: pf.elements.boxId.value, mark: pf.elements.mark.value, batchId: pf.elements.batchId.value, note: pf.elements.note.value }); refresh(true, 'Ana havuza eklendi'); });
    });
    root.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('button'); if (!t || !root.contains(t)) return;
      var boxEl = t.closest('[data-box]'), poolEl = t.closest('[data-pool]');
      if (t.hasAttribute('data-bst') && boxEl) guard(function () { var b = setBoxStatus(boxEl.getAttribute('data-box'), t.getAttribute('data-bst')); refresh(true, b.no + ' · ' + label(BOX_ST, b.status)); });
      else if (t.hasAttribute('data-topool') && boxEl) guard(function () { var b = boxById(boxEl.getAttribute('data-box')); var bt = b && batchOf(b.batchId); addQueen({ boxId: b.id, apiaryId: b.apiaryId, batchId: b.batchId, breed: bt ? bt.sourceBreed : '' }); refresh(true, b.no + ' anası havuza eklendi'); });
      else if (t.hasAttribute('data-brm')) { if (!confirm('Bu çiftleştirme kutusu silinsin mi?')) return; removeBox(t.getAttribute('data-brm')); refresh(true, 'Kutu silindi'); }
      else if (t.hasAttribute('data-pst') && poolEl) guard(function () { setQueenStatus(poolEl.getAttribute('data-pool'), t.getAttribute('data-pst')); refresh(true, 'Durum güncellendi'); });
      else if (t.hasAttribute('data-give') && poolEl) {
        var sel = poolEl.querySelector('[data-hive]'), hid = sel && sel.value;
        if (!hid) { say(false, 'Kovan seçin'); return; }
        var h = hiveOf(hid);
        if (h && h.currentQueenId && !confirm(h.name + ': mevcut ana (' + h.currentQueenId + ') değiştirilecek. Devam edilsin mi?')) return;
        guard(function () { var r = assignToHive(t.getAttribute('data-give'), hid); refresh(true, 'Ana kovana verildi' + (r.queenId ? ' · ' + r.queenId : '') + ' → ' + (h ? h.name : '')); });
      } else if (t.hasAttribute('data-free')) guard(function () {
        var q = queenById(t.getAttribute('data-free')); if (!q) throw new Error('Ana arı kaydı bulunamadı');
        var a = ap && ap !== 'all' ? ap : '';
        if (!a) { var aps = D().loadApiaries() || []; a = aps[0] ? String(aps[0].id) : ''; }
        addQueen({ queenId: q.id, apiaryId: a, breed: q.breed, line: q.line, mark: q.marked ? 'işaretli' : '' }); refresh(true, q.id + ' havuza eklendi');
      });
    });
  }

  function mount(root, ap) { if (!root) return; render(root, ap || 'all'); }

  global.SuperAriAnaHavuz = { KEY_LIVE: KEY_LIVE, KEY_DEMO: KEY_DEMO, BOX_ST: BOX_ST, POOL_ST: POOL_ST, BOX_NEXT: BOX_NEXT, key: key, mode: mode,
    boxes: boxes, boxById: boxById, addBox: addBox, setBoxStatus: setBoxStatus, removeBox: removeBox,
    pool: pool, poolById: poolById, addQueen: addQueen, setQueenStatus: setQueenStatus, removeQueen: removeQueen, assignToHive: assignToHive,
    freeQueensNotInPool: freeQueensNotInPool, summary: summary, summaryText: summaryText, render: render, mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
