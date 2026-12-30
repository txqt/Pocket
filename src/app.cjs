const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const qrcode = require('qrcode-generator');
const runTurn = require('./codex.cjs');
const files = new Map(
  [
    ['/', 'index.html', 'text/html'],
    ['/style.css', 'style.css', 'text/css'],
    ['/app.js', 'app.js', 'text/javascript'],
  ].map(([url, file, type]) => [
    url,
    {
      type: type + '; charset=utf-8',
      data: fs.readFileSync(path.join(__dirname, '../public', file)),
    },
  ]),
);
function createHandler({ desktop, mobile, sameWifi, fingerprint, history, dir, codex }) {
  const secret = () => crypto.randomBytes(32).toString('base64url');
  let pin,
    token,
    expiry,
    attempts = [];
  function resetPairing() {
    pin = crypto.randomInt(1e9, 1e10).toString();
    token = null;
    expiry = 0;
    attempts = [];
  }
  resetPairing();

  function qr(text) {
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    return code.createSvgTag({ scalable: true, cellSize: 5, margin: 20 });
  }
  let thread = null,
    running = null,
    messages = [],
    revision = 0,
    view = secret(),
    cursor;
  function select(id) {
    thread = id;
    messages = [];
    cursor = undefined;
    view = secret();
    revision++;
  }
  function syncHistory() {
    if (!thread || (running && running.thread === thread)) return;
    const point = JSON.stringify(history.position.get(thread));
    if (cursor === point) return;
    messages = history.read(thread);
    cursor = point;
    revision++;
  }
  function add(role, text) {
    messages.push({ role, text });
    revision++;
  }

  function ask(text, row) {
    add('user', text);
    running = runTurn({
      codex,
      dir,
      history,
      text,
      row,
      onThread(id) {
        thread = id;
      },
      onClose(id, stopped, completed, writerBusy) {
        running = null;
        if (thread !== id) return;
        cursor = undefined;
        try {
          syncHistory();
        } catch {
          add('notice', 'Chưa đọc được lịch sử. Hãy tải lại cuộc chat.');
          return;
        }
        if (stopped) add('notice', 'Đã dừng trả lời.');
        else if (writerBusy)
          add(
            'notice',
            'Chưa gửi. Codex đang giữ quyền ghi cuộc chat này. Hãy đóng phiên đang mở trên máy tính rồi gửi lại, hoặc chọn cuộc chat khác.',
          );
        else if (!completed)
          add(
            'notice',
            'Chưa nhận được phản hồi. Kiểm tra cuộc chat trong Codex trên máy tính trước khi gửi lại.',
          );
      },
    });
  }
  async function handle(req, res) {
    const pc = req.socket.localAddress === '127.0.0.1';
    const origin = pc ? desktop : mobile;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    function reply(code, data = {}, type = 'application/json; charset=utf-8') {
      res.writeHead(code, { 'Content-Type': type });
      res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
    }
    if (
      req.headers.host !== new URL(origin).host ||
      (!pc && !sameWifi(req.socket.remoteAddress)) ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return reply(403);
    if (req.method === 'GET' && files.has(req.url)) {
      const file = files.get(req.url);
      return reply(200, file.data, file.type);
    }
    if (
      req.method !== 'POST' ||
      req.headers.origin !== origin ||
      req.headers['content-type'] !== 'application/json' ||
      !/^\d+$/.test(req.headers['content-length'] || '')
    )
      return reply(403);
    if (+req.headers['content-length'] > 40000) return reply(413);
    let body;
    try {
      const parts = [];
      for await (const buf of req) parts.push(buf);
      body = JSON.parse(Buffer.concat(parts));
      if (!body || typeof body !== 'object') return reply(400);
    } catch {
      return reply(400);
    }
    const now = Date.now();
    if (token && now >= expiry) resetPairing();
    if (!pc && req.url === '/pair') {
      if (token) return reply(409);
      attempts = attempts.filter((t) => now - t < 60000);
      if (attempts.length >= 6) return reply(429);
      if (body.pin !== pin) {
        attempts.push(now);
        return reply(401);
      }
      token = secret();
      expiry = now + 12 * 3600000;
      res.setHeader(
        'Set-Cookie',
        '__Host-pocket=' + token + '; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200',
      );
      return reply(200);
    }
    if (!pc && (!token || !req.headers.cookie?.split(/; */).includes('__Host-pocket=' + token)))
      return reply(401);
    switch (req.url) {
      case '/connection':
        if (!pc) return reply(403);
        return reply(200, {
          url: mobile,
          fingerprint,
          paired: !!token,
          ...(!token && {
            pin,
            qr:
              'data:image/svg+xml;base64,' +
              Buffer.from(qr(mobile + '/#' + pin)).toString('base64'),
          }),
        });
      case '/revoke':
        if (!pc) return reply(403);
        resetPairing();
        break;
      case '/chats':
        return reply(200, { chats: history.chats(), selected: thread });
      case '/select':
        if (running && !running.thread) return reply(409);
        if (!history.find(body.id)) return reply(404);
        if (thread !== body.id) select(body.id);
        break;
      case '/state': {
        const row = thread && history.find(thread);
        const busy = !!running && running.thread === thread;
        if (thread && !row && !busy) select(null);
        syncHistory();
        return reply(200, {
          view,
          revision,
          busy,
          paired: !!token,
          pc,
          id: thread,
          title: row?.title.slice(0, 160),
          active: !!thread && !busy && history.active(thread),
          other: !!running && !busy,
          archived: !!row?.archived,
          ...(body.revision !== revision || body.view !== view ? { messages } : {}),
        });
      }
      case '/send': {
        if (body.view !== view || running) return reply(409);
        if (typeof body.text !== 'string' || !body.text.trim() || body.text.length > 8000)
          return reply(400);
        const row = thread && history.find(thread);
        if (thread && (!row || row.archived || history.active(thread))) return reply(409);
        ask(body.text.trim(), row);
        break;
      }
      case '/cancel':
        if (body.view !== view || running?.thread !== thread) return reply(409);
        running?.cancel();
        break;
      case '/new':
        if (running && !running.thread) return reply(409);
        select(null);
        break;
      case '/stop':
        if (!pc) return reply(403);
        running?.cancel();
        setTimeout(() => process.exit(0), 250);
        break;
      default:
        return reply(404);
    }
    reply(200);
  }
  return function request(req, res) {
    handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  };
}
module.exports = createHandler;
