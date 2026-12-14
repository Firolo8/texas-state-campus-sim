// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearest, edge, dismountSpot } from '../../src/interact.js';

const item = (x, z, p, en = true) => ({ x, z, prompt: p, use() {}, enabled: () => en });
test('nearest within 3 m', () => assert.equal(nearest([item(2, 0, 'a'), item(1, 0, 'b')], 0, 0).prompt, 'b'));
test('nothing beyond 3 m', () => assert.equal(nearest([item(3.5, 0, 'a')], 0, 0), null));
test('disabled items are skipped', () => assert.equal(nearest([item(1, 0, 'a', false)], 0, 0), null));
test('items without enabled() count as enabled', () => assert.equal(nearest([{ x: 1, z: 0, prompt: 'c', use() {} }], 0, 0).prompt, 'c'));
test('a held key fires once', () => { const p = edge(); assert.deepEqual([p(true), p(true), p(false), p(true)], [true, false, false, true]); });
test('dismount prefers the right side, then left', () => {
  assert.deepEqual(dismountSpot(0, 0, 0, () => true).map(v => +v.toFixed(2)), [1.5, 0]);
  assert.deepEqual(dismountSpot(0, 0, 0, x => x < 0).map(v => +v.toFixed(2)), [-1.5, 0]);
});
test('dismount turns with the heading (facing east, right is south)', () => {
  assert.deepEqual(dismountSpot(0, 0, -Math.PI / 2, () => true).map(v => +v.toFixed(2) + 0), [0, 1.5]);
});
test('dismount falls back to 3 m, and gives null when boxed in', () => {
  assert.deepEqual(dismountSpot(0, 0, 0, x => Math.abs(x) > 2).map(v => +v.toFixed(2)), [3, 0]);
  assert.equal(dismountSpot(0, 0, 0, () => false), null);
});
