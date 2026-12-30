const http = require('node:http');
const https = require('node:https');
const crypto = require('node:crypto');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const createHandler = require('./app.cjs');
const history = require('./history.cjs')();
const port = 3791;
const wifi = os
  .networkInterfaces()
  [process.env.POCKET_INTERFACE || 'Wi-Fi']?.find((a) => a.family === 'IPv4');
if (!wifi || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(wifi.address)) {
  throw Error('Cần kết nối Wi-Fi nội bộ trước khi mở Pocket.');
}
const ip = wifi.address;
const mobile = 'https://' + ip + ':' + port;
const desktop = 'http://127.0.0.1:' + port;
const dir = path.join(os.tmpdir(), 'CodexPocket-' + crypto.randomUUID());
fs.mkdirSync(dir);
const keyPath = path.join(dir, 'local.key');
const cert = execFileSync(
  process.env.POCKET_OPENSSL || path.join(process.env.ProgramFiles, 'Git/usr/bin/openssl.exe'),
  [
    'req',
    '-x509',
    '-newkey',
    'ec',
    '-pkeyopt',
    'ec_paramgen_curve:prime256v1',
    '-nodes',
    '-keyout',
    keyPath,
    '-days',
    '30',
    '-subj',
    '/CN=Codex Pocket',
    '-addext',
    'subjectAltName=IP:' + ip,
  ],
  { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
);
const key = fs.readFileSync(keyPath);
fs.unlinkSync(keyPath);
const fingerprint = new crypto.X509Certificate(cert).fingerprint256;
const codex =
  process.env.POCKET_CODEX ||
  path.join(process.env.LOCALAPPDATA, 'Programs/OpenAI/Codex/bin/codex.exe');
fs.accessSync(codex);
const number = (addr) => addr.split('.').reduce((n, b) => (n << 8) | Number(b), 0);
const sameWifi = (addr) => ((number(addr) ^ number(ip)) & number(wifi.netmask)) === 0;

const request = createHandler({ desktop, mobile, sameWifi, fingerprint, history, dir, codex });
const lan = https.createServer({ cert, key, minVersion: 'TLSv1.2' }, request);
const local = http.createServer(request);
for (const server of [lan, local]) {
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.maxConnections = 32;
  server.on('error', (e) => {
    console.error(e.code);
    process.exit(1);
  });
}
process.once('exit', () => {
  history.close();
  try {
    fs.rmdirSync(dir);
  } catch {}
});
local.listen(port, '127.0.0.1', () =>
  lan.listen(port, ip, () => {
    console.log('Pocket ready', desktop, mobile);
  }),
);
