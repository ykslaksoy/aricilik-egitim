/**
 * SüperArı · #156 Stok–finans birleşik rapor (yalnız okur; hiçbir kaydı değiştirmez).
 * Stok hareketleri (kalem günlüğü) + stok alım taleplerinin ödenen alımları + giderler + gelirler (satışlar dahil)
 * tek raporda: özet, kategori / ay kırılımı, hareketler, CSV.
 * Canlı: superari.stok.v1, superari.giderler.v1, superari.rapor.gelir.live.v1, superari.satislar.v1, superari.stok.talep.v1
 * Demo : .demo.v1 karşılıkları (+ superari.rapor.gelir.v1). İki mod birbirine karışmaz.
 */
(function (global) {
  'use strict';
  var YOK = 'Veri yok';
  var AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var GIDER_KAT = { yem: 'Yem', ilac: 'İlaç', ekipman: 'Ekipman', iscilik: 'İşçilik', ambalaj: 'Ambalaj', nakliye: 'Nakliye', fuel: 'Yakıt', yakit: 'Yakıt', yayla_kira: 'Yayla/kira', diger: 'Diğer' };
  var GELIR_KAYNAK = { bal: 'Bal', balmumu: 'Balmumu', polen: 'Polen', propolis: 'Propolis', ogul: 'Oğul / paket arı', ana: 'Ana arı', diger: 'Diğer' };
  var SATIS_KAYNAK = { bal: 'bal', petek: 'bal', polen: 'polen', propolis: 'propolis', balmumu: 'balmumu', ana_ari: 'ana', ogul: 'ogul', diger: 'diger' };
  var SATIS_AD = { bal: 'Bal', petek: 'Petek bal', polen: 'Polen', propolis: 'Propolis', balmumu: 'Balmumu', ana_ari: 'Ana arı', ogul: 'Oğul / paket arı', diger: 'Diğer' };
  var STOK_KAT = { surup: 'Şurup', seker: 'Şeker', kek: 'Kek', polen: 'Polen / katkı', ilac: 'İlaç', cerceve: 'Çerçeve', temelPetek: 'Temel petek', kovan: 'Kovan / kat', ekipman: 'Ekipman', anaari: 'Ana arı', ariKoloni: 'Arı / koloni', diger: 'Diğer' };

  function ls() { return global.localStorage; }
  function isLive() { try { return ls().getItem('superari.workMode') === 'live'; } catch (e) { return false; } }
  function modeKey(k) { return isLive() ? k : k.replace(/\.v(\d+)$/, '.demo.v$1'); }
  function readArr(k) { try { var a = JSON.parse(ls().getItem(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function readRaw(k) { try { return JSON.parse(ls().getItem(k) || 'null'); } catch (e) { return null; } }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function iso(d) { var s = String(d || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function todayLocal() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function seasonYearOf(d) { d = iso(d); var y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); if (!y) return null; return m >= 1 && m <= 4 ? y - 1 : y; }
  function currentSeasonYear() { return seasonYearOf(todayLocal()); }
  function trDate(d) { d = iso(d); return d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : ''; }
  function fmtNum(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('tr-TR'); }
  function fmtMoney(n) { return n == null ? YOK : fmtNum(n) + ' ₺'; }

  /* ---------------- Dönem ---------------- */
  /** p: { kind:'all'|'season'|'month'|'range', year, month:'YYYY-MM', from, to } → { from, to, label } (sınırlar dahil; boş = sınırsız) */
  function resolvePeriod(p) {
    p = p || {};
    var kind = p.kind || 'season';
    if (kind === 'all') return { kind: kind, from: '', to: '', label: 'Tüm zamanlar' };
    if (kind === 'month') {
      var m = /^\d{4}-\d{2}$/.test(String(p.month || '')) ? p.month : todayLocal().slice(0, 7);
      var y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7));
      var last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      return { kind: kind, from: m + '-01', to: m + '-' + pad(last), label: AY[mo - 1] + ' ' + y };
    }
    if (kind === 'range') {
      var f = iso(p.from), t = iso(p.to);
      if (f && t && f > t) { var x = f; f = t; t = x; }
      var lbl = f && t ? trDate(f) + ' – ' + trDate(t) : f ? trDate(f) + ' ve sonrası' : t ? trDate(t) + ' ve öncesi' : 'Tüm zamanlar';
      return { kind: kind, from: f, to: t, label: lbl };
    }
    var sy = Number(p.year) || currentSeasonYear();
    return { kind: 'season', year: sy, from: sy + '-05-01', to: (sy + 1) + '-04-30', label: sy + ' sezonu (' + sy + ' Mayıs – ' + (sy + 1) + ' Nisan)' };
  }
  function inPeriod(d, per) {
    d = iso(d);
    if (!per.from && !per.to) return true;
    if (!d) return false;
    return (!per.from || d >= per.from) && (!per.to || d <= per.to);
  }

  /* ---------------- Kaynaklar ---------------- */
  function stockItems() {
    var D = global.SuperAriDemo;
    if (D && D.stock && typeof D.stock.list === 'function') { try { return D.stock.list() || []; } catch (e) { /* yedek: doğrudan oku */ } }
    return readArr(isLive() ? 'superari.stok.v1' : 'superari.stok.demo.v1');
  }
  function stockCatLabel(k, it) {
    if (STOK_KAT[k] && k !== 'diger') return STOK_KAT[k];
    if (it && it.catLabel) return String(it.catLabel);
    var c = readArr(isLive() ? 'superari.stok.kategoriler.v1' : 'superari.stok.kategoriler.demo.v1').filter(function (x) { return x && x.id === k; })[0];
    return c && c.label ? String(c.label) : 'Diğer';
  }
  function giderCatLabel(k) {
    k = k === 'fuel' ? 'yakit' : String(k || 'diger');
    var G = global.SuperAriGider;
    if (G && typeof G.catById === 'function') { try { var c = G.catById(k); if (c && c.id === k && (c.label || c.name)) return c.label || c.name; } catch (e) { /* yedek */ } }
    return GIDER_KAT[k] || k;
  }
  function expenses() {
    var G = global.SuperAriGider;
    if (G && typeof G.loadExpenses === 'function') { try { return G.loadExpenses() || []; } catch (e) { /* yedek */ } }
    return readArr(modeKey('superari.giderler.v1'));
  }
  function incomes() {
    var live = isLive(), out = [];
    var stored = readRaw(live ? 'superari.rapor.gelir.live.v1' : 'superari.rapor.gelir.v1');
    (Array.isArray(stored) ? stored : []).forEach(function (x) {
      if (!x || !(Number(x.amount) > 0)) return;
      out.push({ id: String(x.id || ''), date: iso(x.date), amount: Number(x.amount) || 0, cat: GELIR_KAYNAK[x.source] || 'Diğer', note: String(x.note || ''), fromSale: false });
    });
    readArr(live ? 'superari.satislar.v1' : 'superari.satislar.demo.v1').forEach(function (x) {
      if (!x || !x.id || !(Number(x.total) > 0)) return;
      var q = fmtNum(x.qty) + ' ' + (x.unit || '');
      out.push({ id: 'sale:' + x.id, date: iso(x.date), amount: Number(x.total) || 0, cat: GELIR_KAYNAK[SATIS_KAYNAK[x.product] || 'diger'], fromSale: true,
        note: 'Satış · ' + (x.customerName || 'Perakende') + ' · ' + (SATIS_AD[x.product] || 'Ürün') + ' ' + q.trim() });
    });
    return out;
  }
  function talepler() { return readArr(isLive() ? 'superari.stok.talep.v1' : 'superari.stok.talep.demo.v1'); }

  /** Stok kalemi için bilinen birim fiyat (stok birimi başına): yalnız kullanıcının kendi girdiği / ödediği fiyat. Referans (piyasa) fiyatı kullanılmaz. */
  function knownPrices() {
    var byId = {}, user = readRaw('superari.stok.fiyat.v1');
    user = user && typeof user === 'object' ? user : {};
    talepler().forEach(function (t) {
      if (!t || t.status === 'iptal') return;
      (t.lines || []).forEach(function (l) {
        if (!l || !l.stk || !l.stk.id || !l.got || !(Number(l.got.p) > 0)) return;
        var f = Number(l.stk.f) > 0 ? Number(l.stk.f) : 1;
        var d = iso(l.got.d) || iso(t.date);
        var prev = byId[l.stk.id];
        if (!prev || String(d) >= String(prev.date)) byId[l.stk.id] = { v: Number(l.got.p) / f, date: d, src: 'alım' };
      });
    });
    Object.keys(user).forEach(function (k) {
      if (k.indexOf('stok:') !== 0) return;
      var p = user[k], v = typeof p === 'number' ? p : (p && Number(p.v));
      if (!(v > 0)) return;
      byId[k.slice(5)] = { v: v, date: (p && p.d) || '', src: 'sizin fiyatınız' };
    });
    return byId;
  }

  /* ---------------- Rapor ---------------- */
  function build(period) {
    var per = resolvePeriod(period), live = isLive();
    var inc = incomes().filter(function (x) { return inPeriod(x.date, per); });
    var exp = expenses().filter(function (e) { return e && inPeriod(e.date, per); }).map(function (e) {
      return { id: String(e.id || ''), date: iso(e.date), amount: Math.max(0, Number(e.amount) || 0), cat: giderCatLabel(e.category), title: String(e.title || 'Gider'), apiaryName: String(e.apiaryName || '') };
    });
    var incTotal = inc.length ? r2(inc.reduce(function (a, x) { return a + x.amount; }, 0)) : null;
    var expTotal = exp.length ? r2(exp.reduce(function (a, x) { return a + x.amount; }, 0)) : null;
    var net = (inc.length || exp.length) ? r2((incTotal || 0) - (expTotal || 0)) : null;

    function groupSum(list, keyFn) {
      var m = {}, order = [];
      list.forEach(function (x) { var k = keyFn(x); if (!m[k]) { m[k] = { label: k, amount: 0, count: 0 }; order.push(k); } m[k].amount += x.amount; m[k].count++; });
      return order.map(function (k) { m[k].amount = r2(m[k].amount); return m[k]; }).sort(function (a, b) { return b.amount - a.amount || a.label.localeCompare(b.label, 'tr'); });
    }

    /* stok */
    var items = stockItems().filter(Boolean), prices = knownPrices();
    var stock = { itemCount: items.length, lowCount: 0, value: null, valuedCount: 0, unvaluedCount: 0, byCategory: [] };
    var catMap = {}, catOrder = [];
    items.forEach(function (it) {
      var low = Number(it.threshold) > 0 && Number(it.qty) <= Number(it.threshold);
      if (low) stock.lowCount++;
      var ck = stockCatLabel(it.category, it);
      if (!catMap[ck]) { catMap[ck] = { label: ck, count: 0, low: 0, value: null }; catOrder.push(ck); }
      catMap[ck].count++; if (low) catMap[ck].low++;
      var pr = prices[it.id];
      if (pr && Number(it.qty) > 0) { var v = pr.v * Number(it.qty); stock.value = (stock.value || 0) + v; stock.valuedCount++; catMap[ck].value = (catMap[ck].value || 0) + v; }
      else if (Number(it.qty) > 0) stock.unvaluedCount++;
    });
    if (stock.value != null) stock.value = r2(stock.value);
    stock.byCategory = catOrder.map(function (k) { var c = catMap[k]; if (c.value != null) c.value = r2(c.value); return c; }).sort(function (a, b) { return a.label.localeCompare(b.label, 'tr'); });

    /* hareketler (kalem günlüğü) */
    var moves = [];
    items.forEach(function (it) {
      (Array.isArray(it.log) ? it.log : []).forEach(function (l) {
        if (!l || !inPeriod(l.date, per)) return;
        var d = Number(l.delta) || 0; if (!d) return;
        moves.push({ date: iso(l.date), at: l.at || '', itemId: it.id, name: String(it.name || 'Kalem'), unit: String(it.unit || ''), cat: stockCatLabel(it.category, it), delta: d, dir: d > 0 ? 'giris' : 'cikis', reason: String(l.reason || (d > 0 ? 'Giriş' : 'Kullanım')) });
      });
    });
    moves.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.at).localeCompare(String(a.at)); });
    var moveSummary = { count: moves.length, inCount: moves.filter(function (m) { return m.dir === 'giris'; }).length, outCount: moves.filter(function (m) { return m.dir === 'cikis'; }).length, byUnit: [] };
    var um = {};
    moves.forEach(function (m) { var u = um[m.unit] = um[m.unit] || { unit: m.unit, in: 0, out: 0 }; if (m.delta > 0) u.in += m.delta; else u.out += -m.delta; });
    moveSummary.byUnit = Object.keys(um).sort().map(function (k) { um[k].in = r2(um[k].in); um[k].out = r2(um[k].out); return um[k]; });

    /* alım taleplerinden ödenen alımlar (mali etki) */
    var buys = [];
    talepler().forEach(function (t) {
      if (!t || t.status === 'iptal') return;
      (t.lines || []).forEach(function (l) {
        if (!l || !l.got || !(Number(l.got.q) > 0)) return;
        var d = iso(l.got.d) || iso(t.date);
        if (!inPeriod(d, per)) return;
        var p = Number(l.got.p) > 0 ? Number(l.got.p) : null;
        buys.push({ date: d, name: String(l.name || 'Kalem'), qty: Number(l.got.q), unit: String(l.unit || ''), unitPrice: p, cost: p != null ? r2(p * Number(l.got.q)) : null, talepDate: iso(t.date) });
      });
    });
    buys.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var paidBuys = buys.filter(function (b) { return b.cost != null; });
    var buySummary = { count: buys.length, paidCount: paidBuys.length, unpricedCount: buys.length - paidBuys.length, total: paidBuys.length ? r2(paidBuys.reduce(function (a, b) { return a + b.cost; }, 0)) : null };

    /* aylık kırılım */
    var months = {};
    function mon(k) { return months[k] = months[k] || { key: k, label: AY[Number(k.slice(5, 7)) - 1] + ' ' + k.slice(0, 4), income: null, expense: null, moves: 0, buyCost: null }; }
    inc.forEach(function (x) { if (x.date) { var mi = mon(x.date.slice(0, 7)); mi.income = (mi.income || 0) + x.amount; } });
    exp.forEach(function (x) { if (x.date) { var me = mon(x.date.slice(0, 7)); me.expense = (me.expense || 0) + x.amount; } });
    moves.forEach(function (m) { if (m.date) mon(m.date.slice(0, 7)).moves++; });
    paidBuys.forEach(function (b) { if (b.date) { var mm = mon(b.date.slice(0, 7)); mm.buyCost = (mm.buyCost || 0) + b.cost; } });
    var byMonth = Object.keys(months).sort().map(function (k) { var m = months[k]; if (m.income != null) m.income = r2(m.income); if (m.expense != null) m.expense = r2(m.expense); m.net = (m.income == null && m.expense == null) ? null : r2((m.income || 0) - (m.expense || 0)); if (m.buyCost != null) m.buyCost = r2(m.buyCost); return m; });

    return {
      mode: live ? 'Canlı' : 'Demo', live: live, period: per,
      finance: { income: incTotal, expense: expTotal, net: net, incomeCount: inc.length, expenseCount: exp.length,
        incomeByCategory: groupSum(inc, function (x) { return x.cat; }), expenseByCategory: groupSum(exp, function (x) { return x.cat; }),
        incomes: inc.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }), expenses: exp.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }) },
      stock: stock, moves: moves, moveSummary: moveSummary, buys: buys, buySummary: buySummary, byMonth: byMonth,
      empty: !inc.length && !exp.length && !moves.length && !buys.length && !items.length
    };
  }

  /* ---------------- CSV ---------------- */
  function csvEscape(v) {
    var s = (typeof v === 'number' && isFinite(v)) ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v == null ? '' : v);
    if (/^[=+@]/.test(s) || /^-\D/.test(s)) s = "'" + s; /* tablo formül enjeksiyonuna karşı */
    if (/[";\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function money(n) { return n == null ? YOK : r2(n); }
  function csvRows(rep) {
    var rows = [], F = rep.finance;
    rows.push(['Bölüm', 'Kalem', 'Değer', 'Birim / not']);
    rows.push(['Bilgi', 'Mod', rep.mode, '']);
    rows.push(['Bilgi', 'Dönem', rep.period.label, '']);
    rows.push(['Özet', 'Toplam gelir', money(F.income), (F.incomeCount ? F.incomeCount + ' kayıt' : '')]);
    rows.push(['Özet', 'Toplam gider', money(F.expense), (F.expenseCount ? F.expenseCount + ' kayıt' : '')]);
    rows.push(['Özet', 'Net kâr / zarar', money(F.net), '']);
    rows.push(['Özet', 'Stok kalemi', rep.stock.itemCount || YOK, 'şu anki durum']);
    rows.push(['Özet', 'Azalan stok kalemi', rep.stock.itemCount ? rep.stock.lowCount : YOK, 'şu anki durum']);
    rows.push(['Özet', 'Bilinen stok değeri', money(rep.stock.value), rep.stock.valuedCount + ' kalem fiyatlı · ' + rep.stock.unvaluedCount + ' kalem fiyatsız']);
    rows.push(['Özet', 'Stok hareketi', rep.moveSummary.count || YOK, rep.moveSummary.count ? rep.moveSummary.inCount + ' giriş · ' + rep.moveSummary.outCount + ' çıkış' : '']);
    rows.push(['Özet', 'Alım talebiyle ödenen', money(rep.buySummary.total), rep.buySummary.count ? rep.buySummary.paidCount + ' fiyatlı · ' + rep.buySummary.unpricedCount + ' fiyatsız alım' : '']);
    F.incomeByCategory.forEach(function (c) { rows.push(['Gelir kategorisi', c.label, c.amount, c.count + ' kayıt']); });
    F.expenseByCategory.forEach(function (c) { rows.push(['Gider kategorisi', c.label, c.amount, c.count + ' kayıt']); });
    rep.byMonth.forEach(function (m) { rows.push(['Ay', m.label, m.net, 'gelir ' + (m.income == null ? YOK : fmtNum(m.income)) + ' · gider ' + (m.expense == null ? YOK : fmtNum(m.expense)) + ' · hareket ' + m.moves + (m.buyCost != null ? ' · alım ' + fmtNum(m.buyCost) : '')]); });
    rep.stock.byCategory.forEach(function (c) { rows.push(['Stok kategorisi', c.label, c.count, 'kalem · azalan ' + c.low + ' · değer ' + (c.value == null ? YOK : fmtNum(c.value) + ' ₺')]); });
    rep.moves.forEach(function (m) { rows.push(['Stok hareketi', trDate(m.date) + ' · ' + m.name, m.delta, m.unit + ' · ' + (m.dir === 'giris' ? 'Giriş' : 'Çıkış') + ' · ' + m.reason]); });
    rep.buys.forEach(function (b) { rows.push(['Stok alımı', trDate(b.date) + ' · ' + b.name, b.cost == null ? YOK : b.cost, fmtNum(b.qty) + ' ' + b.unit + (b.unitPrice != null ? ' · birim ' + fmtNum(b.unitPrice) + ' ₺' : ' · fiyat girilmedi')]); });
    F.incomes.forEach(function (x) { rows.push(['Gelir', trDate(x.date) + ' · ' + x.cat, x.amount, x.note]); });
    F.expenses.forEach(function (x) { rows.push(['Gider', trDate(x.date) + ' · ' + x.title, x.amount, x.cat + (x.apiaryName ? ' · ' + x.apiaryName : '')]); });
    return rows;
  }
  function toCsv(rep) { return '\uFEFF' + csvRows(rep).map(function (r) { return r.map(csvEscape).join(';'); }).join('\r\n'); }
  function filename(rep) {
    var p = rep.period, tag = p.kind === 'season' ? p.year + '-sezon' : p.kind === 'month' ? p.label.replace(' ', '-') : p.kind === 'range' ? (p.from || 'bas') + '_' + (p.to || 'son') : 'tum';
    return 'superari-stok-mali-' + (rep.live ? 'canli' : 'demo') + '-' + tag.toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü_-]+/gi, '-') + '.csv';
  }
  function downloadCsv(rep) {
    var blob = new Blob([toCsv(rep)], { type: 'text/csv;charset=utf-8' });
    var a = global.document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename(rep);
    global.document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  global.SuperAriStokMali = {
    YOK: YOK, isLive: isLive, resolvePeriod: resolvePeriod, inPeriod: inPeriod, seasonYearOf: seasonYearOf, currentSeasonYear: currentSeasonYear,
    build: build, csvRows: csvRows, toCsv: toCsv, filename: filename, downloadCsv: downloadCsv, fmtMoney: fmtMoney, fmtNum: fmtNum, trDate: trDate
  };
})(typeof window !== 'undefined' ? window : globalThis);
