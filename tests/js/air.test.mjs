// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flyStep, G } from '../../src/air.js';

const DT = 1 / 60;
const flat = { surface: () => 0, blocked: () => false };
// a box building from x -5..5, z -14..-7 with its roof at h; a wall is the box above y + 0.6
const box = (h, x0 = -5, x1 = 5, z0 = -14, z1 = -7) => {
  const inBox = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  return { surface: (x, z, y) => (inBox(x, z) && h <= y + 0.6 ? h : 0), blocked: (x, z, y) => inBox(x, z) && h > y + 0.6, inBox };
};
function fly(body, world, each = () => {}) {
  for (let i = 0; i < 1000; i++) { body = flyStep(body, DT, world); each(body); if (body.landed) return body; }
  throw new Error('never landed');
}
const full = (vx = 0, vz = -6.5) => ({ x: 0, y: 0, z: 0, vx, vy: 13, vz });

test('air: gravity is the player\'s', () => assert.equal(G, 14));
test('air: a full launch peaks near 6 m and lands about 12 m away', () => {
  let top = 0;
  const b = fly(full(), flat, b => { top = Math.max(top, b.y); });
  assert.ok(top >= 5.5 && top <= 6.5, `apex ${top}`);
  assert.ok(-b.z >= 11 && -b.z <= 13, `landed at ${b.z}`);
  assert.equal(b.y, 0); assert.equal(b.vx, 0); assert.equal(b.vy, 0); assert.equal(b.vz, 0);
});
test('air: lands on a low roof ahead', () => {
  const w = box(5.1), b = fly(full(), w);
  assert.equal(b.y, 5.1); assert.ok(w.inBox(b.x, b.z), `landed at ${b.z}`);
});
test('air: a wall stops the flight outside the footprint', () => {
  const w = box(20, -50, 50, -60, -5);
  let touched = false;
  const b = fly(full(), w, b => { assert.ok(!w.blocked(b.x, b.z, b.y), `inside at ${b.z}`); if (b.z > -5.2 && b.z < -4.5 && !b.landed && b.vz === 0) touched = true; });
  assert.ok(b.z >= -5, `landed at ${b.z}`); assert.ok(touched, 'vz zeroed at the wall');
});
test('air: slides along a wall', () => {
  const w = box(20, -50, 50, -60, -5);
  let atWall = null;
  const b = fly(full(4, -4), w, b => { if (atWall === null && b.vz === 0 && !b.landed) atWall = b.x; });
  assert.ok(atWall !== null); assert.ok(b.x > atWall + 0.5, `x ${b.x} vs ${atWall}`);
});
test('air: a fast fall lands on the roof, not through it (dt 0.05)', () => {
  const w = box(5); // the real rule: a roof counts only once you are within 0.6 m above it
  let b = { x: 0, y: 30, z: -10, vx: 0, vy: 0, vz: 0 };
  for (let i = 0; i < 200 && !b.landed; i++) b = flyStep(b, 0.05, w);
  assert.equal(b.y, 5);
});
