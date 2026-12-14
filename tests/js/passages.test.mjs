// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitForPassage } from '../../src/passages.js';

const area = r => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const xs = r => r.map(p => p[0]);
const RECT = [[0, 0], [40, 0], [40, 20], [0, 20]]; // 40 x 20, passage runs along z through x = 20

test('splits a building into two parts either side of the passage', () => {
  const { parts } = splitForPassage([RECT], [20, 10], Math.PI / 2, 8);
  assert.equal(parts.length, 2);
  const sorted = parts.map(p => p[0]).sort((a, b) => Math.min(...xs(a)) - Math.min(...xs(b)));
  assert.deepEqual([Math.min(...xs(sorted[0])), Math.max(...xs(sorted[0]))], [0, 16]);
  assert.deepEqual([Math.min(...xs(sorted[1])), Math.max(...xs(sorted[1]))], [24, 40]);
  for (const r of sorted) assert.ok(Math.abs(Math.abs(area(r)) - 320) < 1e-6);
});

test('parts keep the outer ring orientation', () => {
  const { parts } = splitForPassage([RECT], [20, 10], Math.PI / 2, 8);
  for (const p of parts) assert.equal(Math.sign(area(p[0])), Math.sign(area(RECT)));
});

test('span is where the passage centreline enters and leaves the footprint', () => {
  assert.deepEqual(splitForPassage([RECT], [20, 10], Math.PI / 2, 8).span, [-10, 10]);
  assert.deepEqual(splitForPassage([RECT], [20, 15], Math.PI / 2, 8).span, [-15, 5]);
});

test('works for a passage at an angle', () => {
  const { parts, span } = splitForPassage([RECT], [20, 10], Math.PI / 2 + 0.2, 6);
  assert.equal(parts.length, 2);
  assert.ok(span[0] < 0 && span[1] > 0);
  const total = parts.reduce((a, p) => a + Math.abs(area(p[0])), 0);
  assert.ok(total < 800 && total > 800 - 6 * 22, `total ${total}`);
});

test('a passage outside the building leaves it whole', () => {
  const r = splitForPassage([RECT], [100, 100], 0, 8);
  assert.deepEqual(r.parts, [[RECT]]); assert.equal(r.span, null);
});

import { applyPassages } from '../../src/passages.js';
const flat = r => r.flat();

test('applyPassages replaces the building with its two parts and reports the passage', () => {
  const buildings = [{ id: 'w1', h: 16, name: 'Hall', rings: [flat(RECT)] }, { id: 'w2', h: 9, rings: [flat(RECT)] }];
  const { buildings: out, placed } = applyPassages(buildings, [{ building: 'w1', at: [20, 10], angle: Math.PI / 2, width: 8, landmark: 'arch' }]);
  assert.deepEqual(out.map(b => b.id), ['w2', 'w1:a', 'w1:b']);
  assert.ok(out.slice(1).every(b => b.h === 16 && b.name === 'Hall' && b.rings[0].length >= 6));
  assert.deepEqual(placed, [{ landmark: 'arch', building: 'w1', name: 'Hall', at: [20, 10], angle: Math.PI / 2, width: 8, span: [-10, 10], h: 16 }]);
});

test('applyPassages leaves everything alone when the building or the crossing is missing', () => {
  const buildings = [{ id: 'w2', h: 9, rings: [flat(RECT)] }];
  const r = applyPassages(buildings, [{ building: 'w9', at: [0, 0], angle: 0, width: 8, landmark: 'arch' }, { building: 'w2', at: [99, 99], angle: 0, width: 8, landmark: null }]);
  assert.deepEqual(r.buildings, buildings); assert.deepEqual(r.placed, []); assert.equal(r.warnings.length, 2);
});
