const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const createHandler = require('../src/app.cjs');

function client() {
  const desktop = 'http://127.0.0.1:3791',
    mobile = 'https://phone.test:3791';
  const history = {
    chats: () => [{ id: 'demo', title: 'A demo chat' }],
    find: (id) => (id === 'demo' ? { id, title: 'A demo chat' } : undefined),
    active: () => true,
    read: () => [{ role: 'user', text: 'Hello' }],
    position: { get: () => ({ rollout_ordinal: 1 }) },
  };
  const handle = createHandler({ desktop, mobile, history, sameWifi: (ip) => ip === 'client' });
  return (device, route, body = {}, overrides = {}) =>
    new Promise((resolve) => {
      const pc = device === 'pc';
      const origin = pc ? desktop : mobile;
      const bytes = Buffer.from(JSON.stringify(body));
      const req = Readable.from([bytes]);
      req.socket = { localAddress: pc ? '127.0.0.1' : 'lan', remoteAddress: 'client' };
      req.method = 'POST';
      req.url = route;
      req.headers = {
        host: new URL(origin).host,
        origin,
        'content-length': String(bytes.length),
        'content-type': 'application/json',
        ...overrides,
      };
      const result = { headers: {} };
      handle(req, {
        setHeader(k, v) {
          result.headers[k] = v;
        },
        writeHead(code) {
          result.status = code;
        },
        end(data) {
          result.data = JSON.parse(data || '{}');
          resolve(result);
        },
      });
    });
}

test('pairing grants one phone access and desktop revocation invalidates the cookie', async () => {
  const post = client();
  assert.equal((await post('phone', '/chats')).status, 401);
  const { data } = await post('pc', '/connection');
  assert.match(data.pin, /^\d{10}$/);
  assert.match(data.qr, /^data:image\/svg\+xml;base64,/);
  const paired = await post('phone', '/pair', { pin: data.pin });
  assert.equal(paired.status, 200);
  const setCookie = paired.headers['Set-Cookie'];
  assert.match(setCookie, /HttpOnly; Secure; SameSite=Strict/);
  const auth = { cookie: setCookie.split(';')[0] };
  assert.equal((await post('phone', '/pair', { pin: data.pin })).status, 409);
  assert.equal((await post('phone', '/chats', {}, auth)).data.chats.length, 1);
  for (const route of ['/connection', '/revoke', '/stop']) {
    assert.equal((await post('phone', route, {}, auth)).status, 403);
  }
  await post('pc', '/revoke');
  assert.equal((await post('phone', '/state', {}, auth)).status, 401);
});
test('rejects external origins, invalid hosts and repeated pairing failures', async () => {
  const post = client();
  assert.equal((await post('pc', '/state', {}, { origin: 'https://untrusted.test' })).status, 403);
  assert.equal((await post('pc', '/state', {}, { host: 'untrusted.test' })).status, 403);
  for (let i = 0; i < 6; i++)
    assert.equal((await post('phone', '/pair', { pin: 'bad' })).status, 401);
  assert.equal((await post('phone', '/pair', { pin: 'bad' })).status, 429);
});
test('selection blocks stale, unknown and already running chat submissions', async () => {
  const post = client();
  const initial = (await post('pc', '/state')).data;
  assert.equal((await post('pc', '/select', { id: 'unknown' })).status, 404);
  await post('pc', '/select', { id: 'demo' });
  const current = (await post('pc', '/state')).data;
  assert.equal(current.messages[0].text, 'Hello');
  assert.notEqual(current.view, initial.view);
  assert.equal(
    (await post('pc', '/state', { revision: current.revision, view: current.view })).data.messages,
    undefined,
  );
  for (const view of [initial.view, current.view])
    assert.equal((await post('pc', '/send', { view, text: 'test' })).status, 409);
});
