const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
function runTurn({ codex, dir, history, text, row, onThread, onClose }) {
  const args = ['app-server', '--stdio', '-c', 'web_search="disabled"'];
  for (const flag of ['plugins', 'apps', 'computer_use', 'shell_tool', 'unified_exec'])
    args.push('--disable', flag);
  for (const name of ['node_repl', 'playwright', 'blender'])
    args.push('-c', 'mcp_servers.' + name + '.enabled=false');
  const env = { ...process.env };
  delete env.CODEX_THREAD_ID;
  const child = spawn(codex, args, {
    cwd: dir,
    windowsHide: true,
    env,
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  child.thread = row?.id ?? null;
  const stopChild = () => child.kill();
  process.once('exit', stopChild);
  let completed = false,
    stopped = false,
    writerBusy = false,
    turnId;
  const timer = setTimeout(() => child.cancel(), 240000);
  function send(id, method, params) {
    if (!child.stdin.destroyed && !child.stdin.writableEnded)
      child.stdin.write(JSON.stringify({ id, method, params }) + '\n');
  }
  child.cancel = () => {
    stopped = true;
    if (!turnId) return child.kill();
    send(4, 'turn/interrupt', { threadId: child.thread, turnId });
    setTimeout(() => child.kill(), 3000).unref();
  };
  child.on('error', () => {});
  child.stdin.on('error', () => {});
  createInterface({ input: child.stdout }).on('line', (line) => {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      return;
    }
    if (event.error) {
      writerBusy = event.id === 2 && /already has an active writer/i.test(event.error.message);
      return child.stdin.end();
    }
    if (event.method && event.id != null) {
      // Only replies to our own requests may advance the turn.
      child.stdin.write(
        JSON.stringify({
          id: event.id,
          error: { code: -32601, message: 'Not available in Pocket' },
        }) + '\n',
      );
      return;
    }
    if (event.id === 1) {
      send(undefined, 'initialized', {});
      const options = { sandbox: 'read-only', approvalPolicy: 'never' };
      if (row) {
        if (history.active(row.id)) return child.stdin.end();
        send(2, 'thread/resume', { ...options, threadId: row.id, excludeTurns: true });
      } else {
        const cwd = path.join(process.env.LOCALAPPDATA, 'Pocket', 'Chats');
        fs.mkdirSync(cwd, { recursive: true });
        send(2, 'thread/start', {
          ...options,
          cwd,
          historyMode: 'paginated',
          threadSource: 'user',
        });
      }
    } else if (event.id === 2) {
      const id = event.result?.thread?.id;
      if (!id || (row && id !== row.id) || history.active(id)) return child.stdin.end();
      if (!row) {
        child.thread = id;
        onThread(id);
      }
      send(3, 'turn/start', {
        threadId: id,
        input: [{ type: 'text', text, text_elements: [] }],
        ...(!row && { effort: 'low' }),
      });
    } else if (event.id === 3) {
      turnId = event.result?.turn?.id;
    } else if (event.method === 'turn/completed' && event.params.threadId === child.thread) {
      completed = event.params.turn.status === 'completed';
      child.stdin.end();
    }
  });

  child.once('close', () => {
    process.off('exit', stopChild);
    clearTimeout(timer);
    onClose(child.thread, stopped, completed, writerBusy);
  });
  send(1, 'initialize', {
    clientInfo: { name: 'pocket_local', title: 'Pocket', version: '1.0' },
    capabilities: { experimentalApi: true },
  });
  return child;
}
module.exports = runTurn;
