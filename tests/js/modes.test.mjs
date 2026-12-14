// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModes } from '../../src/modes.js';

test('starts on foot', () => assert.equal(createModes().current, 'foot'));
test('enter ends the previous mode and reports it', () => {
  const log = []; const m = createModes((f, t) => log.push(`${f}>${t}`));
  m.enter('bike', { id: 1 }); m.enter('canoe');
  assert.deepEqual(log, ['foot>bike', 'bike>canoe']); assert.equal(m.current, 'canoe');
});
test('exit returns to foot; entering the same mode is a no-op', () => {
  const log = []; const m = createModes((f, t) => log.push(t));
  m.enter('bike'); m.enter('bike'); m.exit();
  assert.deepEqual(log, ['bike', 'foot']);
});
test('mode data travels with the mode and clears on exit', () => {
  const m = createModes(); m.enter('bike', { id: 7 }); assert.deepEqual(m.data, { id: 7 }); m.exit(); assert.equal(m.data, null);
});
