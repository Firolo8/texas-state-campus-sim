// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LASSO, newLasso, lassoStep, swingFrom } from '../../src/lasso.js';
import { G } from '../../src/air.js';

const DT = 1 / 60;
const flat = { surface: () => 0, blocked: () => false };
const boxWorld = (x0, x1, z0, z1, top) => {
  const inB = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  return { surface: (x, z, y) => (inB(x, z) && top <= y + 0.6 ? top : 0), blocked: (x, z, y) => inB(x, z) && top > y + 0.6, inB };
};
const still = (x = 0, y = 0, z = 0) => ({ x, y, z, vx: 0, vy: 0, vz: 0 });
const input = (held, target = null, pump = { x: 0, z: 0 }) => ({ held, target, pump, facing: { x: 0, z: -1 } });
function run(L, body, seconds, inp, world = flat, each = () => {}, dt = DT) {
  let mode = null;
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    const r = lassoStep(L, body, typeof inp === 'function' ? inp(t) : inp, dt, world);
    L = r.lasso; body = r.body; if (r.mode) mode = r.mode;
    each(L, body, r.mode);
  }
  return { L, body, mode };
}
// a swing from anchor (0, 10, 0) on a rope of `len`, the hand `deg` off vertical toward +x
const swingAt = (len, deg) => {
  const a = deg * Math.PI / 180, anchor = { x: 0, y: 10, z: 0, kind: 'lamp' };
  return { L: swingFrom(anchor, len), body: still(Math.sin(a) * len, 10 - Math.cos(a) * len - LASSO.hand, 0) };
};

test('throw: reaches the target in T and attaches', () => {
  const target = { x: 0, y: 6, z: -14, kind: 'lamp' }, T = 14.2 / LASSO.speed;
  let attachedAt = null;
  const { L, mode } = run(newLasso(), still(), 1, input(true, target), flat, (L, b, m, t) => { if (attachedAt === null && L.state === 'swing') attachedAt = L.loop; });
  assert.equal(mode, 'swing'); assert.equal(L.state, 'swing');
  assert.ok(Math.hypot(attachedAt.x - target.x, attachedAt.y - target.y, attachedAt.z - target.z) < 0.05, 'loop at the target');
  assert.ok(T > LASSO.minT && T < LASSO.maxT);
});
test('throw: the loop flies an arc, above the straight line', () => {
  const target = { x: 0, y: 1.4, z: -20, kind: 'lamp' };
  let high = 0;
  run(newLasso(), still(), 0.4, input(true, target), flat, L => { if (L.state === 'throw') high = Math.max(high, L.loop.y); });
  assert.ok(high > 2, `peak ${high}`);
});
test('swing: period close to a pendulum\'s', () => {
  let { L, body } = swingAt(6, 20);
  const xs = [];
  run(L, body, 6, input(true), flat, (L, b) => xs.push(b.x));
  const crossings = []; // downward crossings of x = 0, by time
  for (let i = 1; i < xs.length; i++) if (xs[i - 1] > 0 && xs[i] <= 0) crossings.push(i * DT);
  const period = (crossings.at(-1) - crossings[0]) / (crossings.length - 1), ideal = 2 * Math.PI * Math.sqrt(6 / G);
  assert.ok(Math.abs(period - ideal) / ideal < 0.1, `period ${period} vs ${ideal}`);
});
test('swing: doesn\'t gain energy without pumping', () => {
  const { L, body } = swingAt(6, 30), y0 = body.y;
  let peak = -Infinity;
  run(L, body, 5, input(true), flat, (L, b) => { peak = Math.max(peak, b.y); });
  assert.ok(peak <= y0 + 0.05, `peak ${peak} vs start ${y0}`);
});
test('swing: pumping gains height', () => {
  const { L, body } = swingAt(6, 15), y0 = body.y; // pump along the motion
  let peak = -Infinity;
  run(L, body, 6, t => input(true, null, { x: -Math.sign(Math.sin(t * Math.sqrt(G / 6))) || -1, z: 0 }), flat, (L, b) => { peak = Math.max(peak, b.y); });
  assert.ok(peak > y0 + 0.3, `peak ${peak} vs ${y0}`);
});
test('swing: letting go keeps the velocity and enters fall', () => {
  let { L, body } = swingAt(6, 30);
  ({ L, body } = run(L, body, 0.3, input(true)));
  const v = [body.vx, body.vy, body.vz], r = lassoStep(L, body, input(false), DT, flat);
  assert.equal(r.mode, 'fall'); assert.notEqual(r.lasso.state, 'swing');
  assert.ok(Math.hypot(r.body.vx - v[0], r.body.vz - v[2]) < 0.5 && Math.hypot(r.body.vx, r.body.vz) > 1);
});
test('swing: ground holds the player up', () => {
  const { L, body } = swingAt(12, 40);
  run(L, body, 6, input(true), flat, (L, b) => assert.ok(b.y >= 0, `y ${b.y}`));
});
test('swing: never ends inside a footprint', () => {
  const w = boxWorld(2, 40, -20, 20, 30), { L, body } = swingAt(6, -45);
  run(L, body, 6, input(true, null, { x: 1, z: 0 }), w, (L, b) => assert.ok(!w.inB(b.x, b.z), `inside at ${b.x}`));
});
test('swing: stable at dt 0.05', () => {
  const { L, body } = swingAt(4, 60);
  const end = run(L, body, 20, input(true, null, { x: 1, z: 0 }), flat, () => {}, 0.05).body;
  for (const v of Object.values(end)) assert.ok(Number.isFinite(v));
  assert.ok(Math.hypot(end.vx, end.vy, end.vz) < 40);
});
test('swing: attaching from the ground reels in and lifts you off', () => {
  const target = { x: 0, y: 4.4, z: -9, kind: 'lamp' };
  let high = 0;
  run(newLasso(), still(), 2, input(true, target), flat, (L, b) => { high = Math.max(high, b.y); });
  assert.ok(high > 0.5, `highest ${high}`);
});
test('pull: ends standing on the roof at least 0.5 m inside', () => {
  const w = boxWorld(-10, 10, -30, -10, 8), b = { rings: [[[-10, -30], [10, -30], [10, -10], [-10, -10]]], top: 8, base: 0 };
  const target = { x: 0, y: 8, z: -9.5, kind: 'roof', building: b };
  let blockedEver = false;
  const { L, body, mode } = run(newLasso(), still(0, 0, -2), 4, t => input(t < 0.6, target), w, (L, bd) => { if (w.blocked(bd.x, bd.z, bd.y)) blockedEver = true; });
  assert.equal(mode, 'foot'); assert.equal(L.state, 'idle'); assert.equal(body.y, 8);
  assert.ok(body.z <= -10.5, `z ${body.z}`); assert.ok(!blockedEver, 'went through the wall');
});
test('miss: falls short and reels back to idle', () => {
  let low = Infinity, states = new Set();
  const { L } = run(newLasso(), still(), 3, t => input(t < 0.1), flat, L => { states.add(L.state); if (L.loop) low = Math.min(low, L.loop.y); });
  assert.ok(states.has('miss') && states.has('reel'), [...states].join());
  assert.equal(L.state, 'idle'); assert.ok(low < 1, `loop low point ${low}`);
});
test('miss: holding Q after a miss does not throw again', () => {
  const { L } = run(newLasso(), still(), 3, input(true), flat);
  assert.equal(L.state, 'idle');
});
test('pull: still climbs over when you ran up to the wall during the throw', () => {
  const w = boxWorld(-10, 10, -30, -10, 8), b = { rings: [[[-10, -30], [10, -30], [10, -10], [-10, -10]]], top: 8, base: 0 };
  const target = { x: 0, y: 8, z: -9.5, kind: 'roof', building: b, dir: { x: 0, z: -1 } };
  let L = newLasso(), body = still(0, 0, -2), mode = null;
  for (let t = 0; t < 4; t += DT) {
    if (L.state === 'throw') body = { ...body, z: -9.65 }; // ran up against the wall (collide keeps you 0.35 m out)
    const r = lassoStep(L, body, input(true, target), DT, w);
    L = r.lasso; body = r.body; if (r.mode) mode = r.mode;
    assert.ok(!w.blocked(body.x, body.z, body.y), `inside the wall at ${body.z}`);
  }
  assert.equal(mode, 'foot'); assert.equal(body.y, 8); assert.ok(body.z <= -10.5, `z ${body.z}`);
});
test('pull: drops you rather than landing off the roof', () => {
  // a thin wall: 0.4 m deep, so there is no roof to stand on past it
  const w = boxWorld(-10, 10, -10.4, -10, 8), b = { rings: [[[-10, -10.4], [10, -10.4], [10, -10], [-10, -10]]], top: 8, base: 0 };
  const target = { x: 0, y: 8, z: -9.5, kind: 'roof', building: b, dir: { x: 0, z: -1 } };
  const { mode, body } = run(newLasso(), still(0, 0, -2), 4, input(true, target), w);
  const { L } = run(newLasso(), still(0, 0, -2), 4, input(true, target), w);
  assert.notEqual(body.y, 8, 'stood on air past the wall');
  assert.ok(mode !== 'swing', `mode ${mode}`); assert.equal(L.state, 'idle');
});
test('chain: a fresh press while the rope reels in throws again at once', () => {
  let { L, body } = swingAt(6, 30);
  ({ L, body } = run(L, body, 0.3, input(true)));
  let r = lassoStep(L, body, input(false), DT, flat); // let go
  assert.equal(r.lasso.state, 'reel');
  const next = { x: 8, y: 12, z: -6, kind: 'lamp' };
  r = lassoStep(r.lasso, r.body, input(true, next), DT, flat); // press again straight away
  assert.equal(r.lasso.state, 'throw'); assert.equal(r.lasso.target, next);
});
