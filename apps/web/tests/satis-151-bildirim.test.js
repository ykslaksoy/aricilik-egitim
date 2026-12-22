/* #151: Web Push — sunucu yapılandırması, abonelik, test bildirimi, süresi dolmuş abonelik temizliği, istemci akışı. */
const assert = require('assert'), fs = require('fs'), path = require('path'), Module = require('module');
const R = path.join(__dirname, '..', '..', '..');
const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');

const sent = [], queries = [];
let subs = [];
const fakeWp = { setVapidDetails() {}, sendNotification: async (s, p) => { sent.push({ ep: s.endpoint, p: JSON.parse(p) }); if (/gone/.test(s.endpoint)) { const e = new Error('gone'); e.statusCode = 410; throw e; } return { statusCode: 201 }; } };
class FakeClient { async connect() {} async end() {} async query(sql) { queries.push(sql); if (/select endpoint, keys, ua from public\.push_subscriptions/.test(sql)) return { rows: subs, rowCount: subs.length }; return { rows: [], rowCount: 1 }; } }
const orig = Module._load;
Module._load = function (req) { if (req === 'web-push') return fakeWp; if (req === 'pg') return { Client: FakeClient }; return orig.apply(this, arguments); };

const PUB = 'BPublicKeyForTestOnly_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
const PRIV = 'PrivateKeyForTestOnly_not_a_real_secret';
Object.assign(process.env, { VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: PRIV, POSTGRES_URL: 'postgres://x', SUPABASE_URL: 'https://mock.supabase.co', SUPABASE_ANON_KEY: 'a' });
const L = require(path.join(R, 'api/_push-lib.js'));
L.userFromToken = async (t) => (t === 'good' ? { id: 'u1' } : null);
const h = require(path.join(R, 'api/push-subscribe.js'));
function call(method, body, headers = {}, url = '/api/push-subscribe') {
  return new Promise((res) => { const req = { method, headers, url, query: {}, body }; const r = { statusCode: 200, setHeader() {}, end(b) { res({ code: r.statusCode, raw: b || '', body: JSON.parse(b || '{}') }); } }; h(req, r); });
}
(async () => {
  let r = await call('GET');
  assert.strictEqual(r.code, 200); assert.strictEqual(r.body.enabled, true); assert.strictEqual(r.body.publicKey, PUB);
  assert.ok(!r.raw.includes(PRIV), 'özel anahtar yanıta konmaz');
  r = await call('POST', { action: 'test' }); assert.strictEqual(r.code, 401, 'girişsiz test reddedilir');
  r = await call('POST', { action: 'test' }, { authorization: 'Bearer bad' }); assert.strictEqual(r.code, 401);
  subs = []; r = await call('POST', { action: 'test' }, { authorization: 'Bearer good' });
  assert.strictEqual(r.code, 200); assert.ok(!r.body.ok); assert.strictEqual(r.body.subs, 0);
  subs = [{ endpoint: 'https://push.example/a', keys: { p256dh: 'x', auth: 'y' }, ua: 'iPhone' }, { endpoint: 'https://push.example/gone', keys: { p256dh: 'x', auth: 'y' }, ua: 'iPhone' }];
  sent.length = 0; r = await call('POST', { action: 'test' }, { authorization: 'Bearer good' });
  assert.strictEqual(r.code, 200); assert.deepStrictEqual([!!r.body.ok, r.body.subs, r.body.gone], [true, 2, 1]);
  assert.strictEqual(sent.length, 2); assert.match(sent[0].p.title, /test bildirimi/); assert.ok(sent[0].p.lid, 'teslim takibi için lid');
  assert.ok(queries.some((q) => /delete from public\.push_subscriptions/.test(q)), '410 dönen abonelik silinir');
  r = await call('POST', { action: 'subscribe', subscription: { endpoint: 'http://bad', keys: {} } }, { authorization: 'Bearer good' }); assert.strictEqual(r.code, 400);
  r = await call('POST', { action: 'subscribe', subscription: { endpoint: 'https://push.example/b', keys: { p256dh: 'p', auth: 'q' } } }, { authorization: 'Bearer good' }); assert.strictEqual(r.code, 200);
  delete process.env.VAPID_PRIVATE_KEY;
  r = await call('GET'); assert.strictEqual(r.body.enabled, false); assert.strictEqual(r.body.publicKey, null);
  r = await call('POST', { action: 'test' }, { authorization: 'Bearer good' }); assert.strictEqual(r.code, 503);
  process.env.VAPID_PRIVATE_KEY = PRIV;

  /* istemci + SW + zamanlanmış gönderim bağlantıları */
  const push = rd('apps/web/push.js'), ay = rd('apps/web/ayarlar.html'), sw = rd('apps/web/sw.js');
  assert.match(push, /applicationServerKey/); assert.match(push, /function test\(\) \{ return api\(\{ action: 'test' \}\); \}/);
  assert.match(ay, /btnPbTest/); assert.match(ay, /SuperAriPush\.test\(\)/);
  assert.match(rd('apps/web/hesap.html'), /btnPushTest/);
  assert.match(sw, /addEventListener\("push"/); assert.match(sw, /notificationclick/);
  const vj = JSON.parse(rd('vercel.json')); assert.ok(vj.crons.some((c) => c.path.startsWith('/api/push-cron')));
  assert.ok(!/VAPID_PRIVATE_KEY\s*[:=]\s*['"][A-Za-z0-9_-]{20,}/.test(rd('api/_push-lib.js')), 'özel anahtar kodda yok');
  console.log('satis-151 bildirim ok');
})().catch((e) => { console.error(e); process.exit(1); });
