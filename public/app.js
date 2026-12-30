const $ = (id) => document.getElementById(id);
const pc = location.hostname === '127.0.0.1';
for (const name of ['welcome', 'pair'])
  $(name).prepend(document.querySelector('.mark').cloneNode(true));
let rev = -1,
  busy = false,
  paired,
  sending = false,
  authenticated = false,
  timer,
  stopped = false;
let view = null,
  locked = false,
  choices = [],
  selected = null;
const drafts = new Map();
function renderChats() {
  const query = $('filter').value.trim().toLocaleLowerCase('vi');
  const matches = choices.filter((c) =>
    (c.title + ' ' + c.project).toLocaleLowerCase('vi').includes(query),
  );
  $('pickTitle').textContent = 'Cuộc trò chuyện (' + matches.length + ')';
  const rows = matches.map((c) => {
    const row = document.createElement('button'),
      meta = document.createElement('small');
    row.textContent = c.title;
    row.setAttribute('aria-current', String(c.id === selected));
    meta.textContent =
      (c.archived ? 'Đã lưu trữ · ' : c.active ? '● Đang chạy · ' : '') +
      c.project +
      ' · ' +
      new Date(c.updated).toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    if (c.active) meta.className = 'live';
    row.append(meta);
    row.onclick = async () => {
      row.disabled = true;
      try {
        await api('select', { id: c.id });
        $('picker').close();
        $('side').classList.add('closed');
        await refresh();
      } catch (e) {
        $('pickError').textContent =
          e === 409 ? 'Chờ Codex mở xong cuộc chat.' : 'Chưa mở được cuộc chat. Hãy thử lại.';
        row.disabled = false;
      }
    };
    return row;
  });
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Không tìm thấy cuộc chat.';
    rows.push(empty);
  }
  $('results').replaceChildren(...rows);
}
$('choose').onclick = async () => {
  $('filter').value = '';
  $('pickError').textContent = '';
  $('results').textContent = 'Đang tải…';
  $('picker').showModal();
  try {
    const d = await api('chats');
    if (!authenticated || !$('picker').open) return;
    choices = d.chats;
    selected = d.selected;
    renderChats();
    $('results').scrollTop = 0;
  } catch {
    $('results').textContent = 'Không đọc được danh sách. Hãy đóng rồi mở lại.';
  }
};
$('filter').oninput = renderChats;
$('closePicker').onclick = () => $('picker').close();
const arrow = $('send').innerHTML;
const pin = location.hash.slice(1);
if (location.hash) history.replaceState(null, '', '/');
async function api(path, data = {}) {
  const r = await fetch('/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw r.status;
  return r.json();
}
function status(s, bad = false) {
  $('status').textContent = s;
  $('status').classList.toggle('bad', bad);
}
function showChat(on) {
  authenticated = on;
  $('pair').hidden = on;
  $('main').hidden = $('buttons').hidden = !on;
  $('devices').hidden = $('side').hidden = !pc;
  if (!on) {
    $('picker').close();
    choices = [];
    drafts.clear();
    $('results').replaceChildren();
    $('input').value = '';
    $('current').textContent = 'Chat mới';
    view = null;
  }
}
async function connection() {
  const d = await api('connection');
  $('unpaired').hidden = d.paired;
  $('paired').hidden = !d.paired;
  $('revoke').textContent = d.paired ? 'Ngắt kết nối điện thoại' : 'Đổi mã ghép nối';
  $('finger').textContent = d.fingerprint;
  if (!d.paired) {
    $('qr').src = d.qr;
    $('address').textContent = d.url;
    $('address').href = d.url;
    $('digits').textContent = d.pin.slice(0, 5) + ' ' + d.pin.slice(5);
  } else {
    $('qr').removeAttribute('src');
    $('digits').textContent = '';
  }
  paired = d.paired;
}
function syncButton() {
  $('send').disabled = sending || locked || (!busy && !$('input').value.trim());
  $('new').disabled = $('choose').disabled = sending;
  $('send').innerHTML = busy
    ? '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>'
    : arrow;
  $('send').setAttribute('aria-label', busy ? 'Dừng trả lời' : 'Gửi');
}
let cycle = 0;
async function refresh() {
  clearTimeout(timer);
  const n = ++cycle;
  try {
    const s = await api('state', { revision: rev, view });
    if (n !== cycle || stopped) return;
    if (!authenticated) showChat(true);
    status('Đã kết nối · Wi-Fi');
    if (view !== s.view) {
      if (view && $('input').value) drafts.set(selected || 'new', $('input').value);
      view = s.view;
      rev = -1;
      $('error').textContent = '';
      $('input').value = drafts.get(s.id || 'new') || '';
      drafts.delete(s.id || 'new');
      $('input').oninput();
    }
    selected = s.id;
    $('current').textContent = s.title || 'Chat mới';
    busy = s.busy;
    locked = s.active || s.other || s.archived;
    $('thinking').hidden = !busy && !locked;
    $('thinking').textContent = s.archived
      ? 'Đã lưu trữ. Khôi phục trên Codex để nhắn tiếp.'
      : s.active
        ? 'Đang chạy trên máy tính. Bạn có thể gửi khi lượt này kết thúc.'
        : s.other
          ? 'Pocket đang trả lời ở cuộc chat khác.'
          : 'Codex đang trả lời…';
    syncButton();
    if (s.messages) {
      const stream = $('stream'),
        end = rev < 0 || stream.scrollHeight - stream.scrollTop - stream.clientHeight < 120;
      rev = s.revision;
      $('welcome').hidden = !!s.messages.length;
      $('log').replaceChildren(
        ...s.messages.map((m) => {
          const row = document.createElement('div');
          row.className = 'msg ' + m.role;
          row.textContent = m.text;
          return row;
        }),
      );
      if (end || busy) stream.scrollTop = stream.scrollHeight;
    }
    if (pc && paired !== s.paired) await connection();
  } catch (e) {
    if (e === 401) {
      showChat(false);
      status('Chưa ghép nối', true);
      rev = -1;
      $('log').replaceChildren();
      return;
    }
    status('Đang kết nối lại…', true);
  }
  if (!stopped && n === cycle)
    timer = setTimeout(refresh, document.hidden ? 12000 : busy ? 850 : 2500);
}
async function pair(code) {
  try {
    await api('pair', { pin: code });
    $('pin').value = '';
    $('pairError').textContent = '';
    await refresh();
  } catch (e) {
    showChat(false);
    status('Chưa ghép nối', true);
    $('pairError').textContent =
      e === 409
        ? 'Đã có thiết bị ghép nối. Hãy ngắt kết nối cũ trên máy tính.'
        : e === 429
          ? 'Thử lại sau một phút.'
          : e === 401
            ? 'Mã không đúng hoặc đã hết hạn.'
            : 'Không kết nối được. Kiểm tra Wi-Fi và máy tính.';
  }
}
$('pair').onsubmit = (e) => {
  e.preventDefault();
  pair($('pin').value.trim());
};
$('input').oninput = () => {
  const t = $('input');
  t.style.height = 'auto';
  t.style.height = Math.min(t.scrollHeight, 150) + 'px';
  syncButton();
};
$('input').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) {
    e.preventDefault();
    if (!busy && !sending) $('composer').requestSubmit();
  }
};
$('composer').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('input').value;
  if (sending || locked || (!busy && !text.trim())) return;
  sending = true;
  syncButton();
  $('error').textContent = '';
  const cancel = busy;
  try {
    await api(cancel ? 'cancel' : 'send', { text, view });
    if (!cancel && $('input').value === text) {
      $('input').value = '';
      $('input').oninput();
    }
  } catch (e) {
    $('error').textContent =
      e === 409
        ? 'Chat đã đổi hoặc đang chạy. Kiểm tra lại trước khi gửi.'
        : 'Chưa xác nhận được. Kiểm tra cuộc chat trước khi gửi lại.';
  } finally {
    await refresh();
    sending = false;
    syncButton();
  }
};
$('devices').onclick = () => $('side').classList.toggle('closed');
for (const [id, question] of [
  ['new', 'Bắt đầu chat mới? Tin nhắn hiện tại sẽ rời màn hình Pocket.'],
  ['revoke', 'Hủy mã cũ và ngắt điện thoại đã ghép nối?'],
  ['stop', 'Tắt Pocket trên cả hai thiết bị?'],
]) {
  $(id).onclick = async () => {
    if (!confirm(question)) return;
    try {
      await api(id);
      if (id === 'stop') {
        stopped = true;
        clearTimeout(timer);
        $('main').hidden = $('buttons').hidden = true;
        status('Đã tắt máy chủ');
        return;
      }
      if (id === 'revoke') await connection();
      await refresh();
    } catch {
      status('Không thực hiện được', true);
    }
  };
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !stopped && authenticated) refresh();
});
if (!pc && /^\d{10}$/.test(pin)) pair(pin);
else refresh();
