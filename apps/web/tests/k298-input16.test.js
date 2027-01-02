
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const WEB = path.join(__dirname, '..');
const r = f => fs.readFileSync(path.join(WEB, f), 'utf8');
const norm = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();

function rules(f, cssOnly) {
  const s = r(f);
  const css = cssOnly || f.endsWith('.css') ? s : [...s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({sel:norm(m[1]),body:m[2]}));
}
function check(f, selectors, cssOnly) {
  const list = rules(f, cssOnly);
  for (const sel of selectors) {
    const found = list.filter(x => x.sel === sel);
    assert.ok(found.length, f + ': ' + sel);
    for (const x of found) {
      const m = x.body.match(/font-size:\s*([\d.]+)(px|rem)/);
      assert.ok(m, f + ': ' + sel + ' font-size');
      const px = Number(m[1]) * (m[2] === 'rem' ? 16 : 1);
      assert.ok(px >= 16, f + ': ' + sel + ' = ' + px + 'px (iPhone Safari zoom)');
    }
  }
}

test('k298: hesap giriş alanları ve dinamik alanlar en az 16px', () => {
  check('hesap.html', ['.hb-form input', '.hb-form select,[data-linkout] input', 'select.hb-small']);
  const s = r('hesap.html');
  assert.match(s, /html body input[^{]*html body select, html body textarea\s*\{font-size:16px!important;\}/);
  for (const m of s.matchAll(/<(input|select|textarea)\b[^>]*\bstyle=\\?["']([^"']*)/g)) {
    const f = m[2].match(/font-size:\s*([\d.]+)(px|rem)/);
    if (f) assert.ok(Number(f[1]) * (f[2] === 'rem' ? 16 : 1) >= 16, 'hesap.html inline: ' + m[0]);
  }
  assert.match(s, /aria-label="Davet bağlantısı" style="font-size:16px;"/);
  assert.doesNotMatch(s, /<meta name="viewport"[^>]*(user-scalable=no|maximum-scale=1)/);
  for (const m of s.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
});

test('k298: diğer sayfalardaki benzer form alanları en az 16px', () => {
  check('arilik.html', [
    '.sheet-card input, .sheet-card textarea', '.map-search-row input', '.map-paste input',
    '.water-dist-row select, .water-expand-panel select, .water-dist-inputs input, .water-dist-row input[type="text"], .water-dist-row input[type="number"], .water-expand-panel input[type="text"], .water-expand-panel input[type="number"]',
    '.water-update-ask select, .water-update-ask input'
  ]);
  check('ariliklar.html', ['.sheet-card input', '.map-search-row input', '.map-paste input']);
  check('giderler.html', ['.sheet-card input, .sheet-card select, .sheet-card textarea', '.material-add-row input']);
  check('cihaz-gecmis.html', ['.cg-filtre select, .cg-filtre input']);
  for (const f of ['hava-gecmis.html', 'hava-raporu.html']) check(f, ['.filters select, .filters input']);
  check('qr-etiket.html', ['.qe-ctrl select']);
  check('bakim-plan.html', ['.bp-row select', '.bp-find input']);
  assert.match(r('bakim-plan.html'), /id="bpStratHives"[^>]*font-size:16px/);
  check('rapor-common.css', ['.filters select, .filters input', '.form-grid input, .form-grid select, .form-grid textarea']);
  check('admin.html', ['.admin-auth input', '.admin-filter-row select']);
});

test('k298: ortak rapor stilleri eski PWA önbelleğinde de 16px uygulanır', () => {
  const pages = fs.readdirSync(WEB).filter(f => f.endsWith('.html') && /<link\b[^>]*href="\/?rapor-common\.css/.test(r(f)));
  assert.ok(pages.length > 0);
  for (const f of pages) {
    const m = r(f).match(/<link\b[^>]*href="\/?rapor-common\.css[^"]*"[^>]*>\s*<style id="input16-rapor">([\s\S]*?)<\/style>/);
    assert.ok(m, f + ': güncel stil ortak CSS dosyasının hemen ardından gelmeli');
    const sizes = [...m[1].matchAll(/font-size:\s*([\d.]+)px/g)].map(x => Number(x[1]));
    assert.deepEqual(sizes, [16, 16], f);
  }
});
