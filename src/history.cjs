const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const os = require('node:os');
function openHistory(home = process.env.CODEX_HOME || path.join(os.homedir(), '.codex')) {
  // shortcut: this Codex release stores paginated chats in these two local databases; revisit on schema changes.
  function open(name) {
    const db = new DatabaseSync(path.join(home, name), { readOnly: true });
    db.exec('PRAGMA busy_timeout=1200; PRAGMA query_only=ON');
    return db;
  }
  const state = open('state_5.sqlite'),
    history = open('thread_history_1.sqlite');
  const visible = `SELECT id,coalesce(nullif(name,''),nullif(title,''),'Cuộc chat chưa đặt tên') AS title,
  cwd,source,archived,coalesce(recency_at_ms,updated_at_ms,updated_at*1000) AS updated
  FROM threads WHERE (thread_source='user' OR thread_source IS NULL) AND attached_thread_parent_id IS NULL
  AND creator_account_id IS NULL AND creator_user_id IS NULL
  AND source IN ('vscode','cli','appServer','exec')`;
  const list = state.prepare(visible + ' ORDER BY updated DESC');
  const lookup = state.prepare(visible + ' AND id=?');
  const last = history.prepare(
    'SELECT status,turn_id FROM thread_turns WHERE thread_id=? ORDER BY rollout_ordinal DESC LIMIT 1',
  );
  const transcript = history.prepare(`SELECT item_type,
  CASE WHEN item_type='agentMessage' THEN json_extract(item_json,'$.phase') END AS phase,
  CASE WHEN item_type='agentMessage' THEN json_extract(item_json,'$.text')
       ELSE (SELECT group_concat(json_extract(value,'$.text'),char(10))
         FROM json_each(item_json,'$.content') WHERE json_extract(value,'$.type')='text')
  END AS text FROM thread_items WHERE thread_id=?
  AND item_type IN ('userMessage','agentMessage') ORDER BY rollout_ordinal`);
  const position =
    history.prepare(`SELECT rollout_ordinal,updated_at_ordinal FROM thread_items WHERE thread_id=?
  AND item_type IN ('userMessage','agentMessage') ORDER BY rollout_ordinal DESC LIMIT 1`);
  const active = (id) => last.get(id)?.status === 'inProgress';
  function find(id) {
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) return;
    return lookup.get(id);
  }
  function chats() {
    return list
      .all()
      .map((t) => ({
        id: t.id,
        title: t.title.replace(/\s+/g, ' ').slice(0, 160),
        updated: t.updated,
        archived: !!t.archived,
        project: path.basename(t.cwd).startsWith('CodexPocket-') ? 'Pocket' : path.basename(t.cwd),
        active: active(t.id),
      }))
      .sort((a, b) => a.archived - b.archived || b.active - a.active || b.updated - a.updated);
  }
  function read(id) {
    return transcript.all(id).flatMap((item) => {
      if (item.item_type === 'userMessage')
        return [{ role: 'user', text: item.text || '[Tệp đính kèm]' }];
      if (!item.text) return [];
      return [{ role: item.phase === 'commentary' ? 'progress' : 'assistant', text: item.text }];
    });
  }
  return {
    chats,
    find,
    active,
    read,
    position,
    close() {
      history.close();
      state.close();
    },
  };
}
module.exports = openHistory;
