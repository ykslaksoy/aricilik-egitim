/* #129: Kışlık hazırlık eşiği = Tartı kış stoğu (balHedef.kisStokKg, yoksa 20 kg NBU Fact 19) */
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');
function load() {
  const st = {}; const ls = { getItem: k => k in st ? st[k] : null, setItem: (k, v) => { st[k] = String(v) }, removeItem: k => { delete st[k] } };
  const w = { localStorage: ls, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, CustomEvent: function () {}, Event: function () {}, console };
  w.window = w; w.self = w; vm.createContext(w);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'demo-data.js'), 'utf8'), w);
  return w.SuperAriDemo;
}
let D = load(), R = D.records, C = D.colony;
assert.strictEqual(R.WINTER_MIN_KG, 20, 'varsayılan 20');
C.ogulSkorSet(Object.assign({}, C.ogulSkor(), { balHedef: { kisStokKg: 22 } }));
assert.strictEqual(R.WINTER_MIN_KG, 22, 'yönetici balHedef.kisStokKg izlenir');
D = load(); R = D.records;
const hives = D.loadHives ? D.loadHives() : [];
console.log('k129qw ok', 'kovan', hives.length);
