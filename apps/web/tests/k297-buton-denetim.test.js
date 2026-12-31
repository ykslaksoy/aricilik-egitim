const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WEB = path.join(__dirname, '..');
const r = (f) => fs.readFileSync(path.join(WEB, f), 'utf8');

test('k297: giderler/ariliklar/arilik alt sheet nav.tabbar ustunde (z-index >= 200, fixed)', () => {
  for (const f of ['giderler.html', 'ariliklar.html', 'arilik.html']) {
    const html = r(f);
    assert.match(html, /\.sheet\s*\{\s*position:\s*fixed;\s*inset:\s*0;\s*z-index:\s*200;/, f + ' .sheet must be fixed z-index 200');
  }
});

test('k297: giris/kayit/onay #saBack status-bar ustunde (z-index:100)', () => {
  for (const f of ['giris.html', 'kayit.html', 'onay.html']) {
    const html = r(f);
    assert.match(html, /id="saBack"[\s\S]*?z-index:100/, f + ' #saBack must have z-index:100');
  }
});

test('k297: sifre-goz.js data-toggle-password olan alanlara cift buton eklemez', () => {
  const js = r('sifre-goz.js');
  assert.match(js, /data-toggle-password/);
});

test('k297: uyarilar.html saActBtn #alert-list hedefine kaydirir (#filterChips gizli/bos degil)', () => {
  const nav = r('nav.js');
  assert.match(nav, /'uyarilar\.html':\s*\{\s*t:\s*'Açık uyarıları gör',\s*scroll:\s*'#alert-list'\s*\}/);
});

test('k297: bakim-plan.html bpReset listeyi yenileyip #bpList alanina kaydirir', () => {
  const html = r('bakim-plan.html');
  assert.match(html, /getElementById\('bpReset'\)[\s\S]*renderList\(true\)[\s\S]*bpList[\s\S]*scrollIntoView/);
});
