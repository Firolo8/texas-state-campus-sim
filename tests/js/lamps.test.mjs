// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeLamps, LAMPS } from '../../src/lamp-places.js';

const yes = () => true;
const line = (k = 'path', x0 = 0, x1 = 100, z = 0) => ({ k, w: 2.4, p: [x0, z, x1, z] });

test('lamps: one every 18 m along a straight path, alternating sides', () => {
  const ls = placeLamps([line()], yes);
  assert.ok(ls.length >= 5 && ls.length <= 6, `${ls.length} lamps`);
  ls.forEach(([x, z], i) => {
    assert.ok(Math.abs(Math.abs(z) - LAMPS.side) < 1e-9, `lamp ${i} at z ${z}`);
    if (i) { assert.ok(Math.abs(x - ls[i - 1][0] - LAMPS.spacing) < 1e-9); assert.ok(Math.sign(z) !== Math.sign(ls[i - 1][1])); }
  });
});
test('lamps: each arm points back over the path', () => {
  for (const [x, z, yaw] of placeLamps([line()], yes)) { // the arm reaches along (-sin yaw, -cos yaw)
    const tipZ = z - Math.cos(yaw);
    assert.ok(Math.abs(tipZ) < Math.abs(z), `arm at ${z} points away`);
  }
});
test('lamps: roads and steps get none', () => {
  assert.equal(placeLamps([line('road'), line('steps')], yes).length, 0);
});
test('lamps: skips spots that are not free', () => {
  const ls = placeLamps([line()], x => x > 50);
  assert.ok(ls.length >= 2 && ls.every(([x]) => x > 50));
});
test('lamps: never two within 6 m', () => {
  const one = placeLamps([line()], yes), two = placeLamps([line(), line(), { k: 'path', w: 2, p: [40, -50, 40, 50] }], yes);
  for (let i = 0; i < two.length; i++) for (let j = i + 1; j < two.length; j++)
    assert.ok(Math.hypot(two[i][0] - two[j][0], two[i][1] - two[j][1]) >= LAMPS.gap, `lamps ${i} and ${j} too close`);
  assert.ok(two.length > one.length, 'the crossing path still gets lamps');
});
test('lamps: a path made of several segments keeps the spacing across corners', () => {
  const ls = placeLamps([{ k: 'path', w: 2.4, p: [0, 0, 10, 0, 10, 60] }], yes);
  assert.equal(ls.length, 4); // 70 m long: lamps at 9, 27, 45 and 63 m along it
});
