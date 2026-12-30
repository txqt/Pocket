const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const openHistory = require('../src/history.cjs');

test('history reads only local user chats and displays only user and agent text', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pocket-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const state = new DatabaseSync(path.join(dir, 'state_5.sqlite'));
  const history = new DatabaseSync(path.join(dir, 'thread_history_1.sqlite'));
  const id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  state.exec(
    `CREATE TABLE threads(id,name,title,cwd,source,archived,recency_at_ms,updated_at_ms,updated_at,thread_source,attached_thread_parent_id,creator_account_id,creator_user_id)`,
  );
  const add = state.prepare(
    "INSERT INTO threads VALUES(?,null,'A chat','project','vscode',0,100,100,1,?,null,?,null)",
  );
  add.run(id, 'user', null);
  add.run('other-account', 'user', 'account');
  add.run('helper', 'subagent', null);
  history.exec(`CREATE TABLE thread_turns(thread_id,turn_id,status,rollout_ordinal);
 CREATE TABLE thread_items(thread_id,item_type,item_json,rollout_ordinal,updated_at_ordinal)`);
  history.prepare("INSERT INTO thread_turns VALUES(?,'turn','inProgress',1)").run(id);
  const item = history.prepare('INSERT INTO thread_items VALUES(?,?,?,?,?)');
  item.run(
    id,
    'userMessage',
    JSON.stringify({
      content: [
        { type: 'text', text: 'Hello' },
        { type: 'image', url: 'private' },
      ],
    }),
    1,
    1,
  );
  item.run(id, 'commandExecution', JSON.stringify({ text: 'private' }), 2, 2);
  item.run(id, 'agentMessage', JSON.stringify({ phase: 'final_answer', text: 'Hi' }), 3, 3);
  state.close();
  history.close();
  const db = openHistory(dir);
  try {
    assert.deepEqual(
      db.chats().map((t) => t.id),
      [id],
    );
    assert.equal(db.active(id), true);
    assert.equal(db.find('../bad'), undefined);
    assert.deepEqual(db.read(id), [
      { role: 'user', text: 'Hello' },
      { role: 'assistant', text: 'Hi' },
    ]);
  } finally {
    db.close();
  }
});
