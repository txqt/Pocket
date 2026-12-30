const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const childProcess = require('node:child_process');

test('an existing writer prevents turn submission and surfaces a conflict', async (t) => {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
  });
  t.mock.method(childProcess, 'spawn', () => child);
  const runTurn = require('../src/codex.cjs');
  const calls = [];
  child.stdin.on('data', (data) => calls.push(JSON.parse(data).method));
  const result = new Promise((resolve) => {
    runTurn({
      history: { active: () => false },
      row: { id: 'sample' },
      text: 'example',
      onClose: (id, stopped, done, writerBusy) => resolve({ id, stopped, done, writerBusy }),
    });
  });
  child.stdout.write(JSON.stringify({ id: 1, result: {} }) + '\n');
  child.stdout.end(
    JSON.stringify({
      id: 2,
      error: { code: -32600, message: 'thread sample already has an active writer' },
    }) + '\n',
  );
  await new Promise((resolve) => child.stdout.once('end', resolve));
  child.emit('close', 0);
  assert.deepEqual(calls, ['initialize', 'initialized', 'thread/resume']);
  assert.deepEqual(await result, { id: 'sample', stopped: false, done: false, writerBusy: true });
});
