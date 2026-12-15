// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRope, ropeStep } from '../../src/rope.js';

const pt = (r, i) => ({ x: r.pts[i * 3], y: r.pts[i * 3 + 1], z: r.pts[i * 3 + 2] });
const run = (r, a, b, length, seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) ropeStep(r, a(t), b(t), length, dt); return r; };

test('rope: sags when slack', () => {
  const a = { x: 0, y: 10, z: 0 }, b = { x: 6, y: 10, z: 0 };
  const r = run(makeRope(16, a), () => a, () => b, 10, 2);
  assert.ok(pt(r, 8).y <= 8.5, `midpoint at ${pt(r, 8).y}`);
  assert.deepEqual(pt(r, 0), a); assert.deepEqual(pt(r, 16), b);
});
test('rope: straight when taut', () => {
  const a = { x: 0, y: 10, z: 0 }, b = { x: 6, y: 2, z: 0 };
  const r = run(makeRope(16, a), () => a, () => b, 10, 2);
  const m = pt(r, 8); // on the line the midpoint is (3, 6)
  assert.ok(Math.hypot(m.x - 3, m.y - 6) < 0.15, `midpoint ${m.x}, ${m.y}`);
});
test('rope: stays finite at dt 0.05', () => {
  const r = makeRope(16, { x: 0, y: 5, z: 0 }), rest = 10 / 16;
  run(r, t => ({ x: 20 * t, y: 5, z: 0 }), t => ({ x: 20 * t + 6, y: 3 + Math.sin(t * 9), z: 0 }), 10, 30, 0.05);
  for (const v of r.pts) assert.ok(Number.isFinite(v));
  for (let i = 0; i < 16; i++) { const p = pt(r, i), q = pt(r, i + 1); assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) <= 2 * rest, `segment ${i}`); }
});
