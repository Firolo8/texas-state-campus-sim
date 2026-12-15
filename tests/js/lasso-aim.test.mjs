// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/geom.js';
import { AIM, indexAnchors, pickTarget, roofEdge, clearLine } from '../../src/lasso-aim.js';

const eye = { x: 0, y: 1.55, z: 0 }, north = { x: 0, y: 0, z: -1 };
const unit = v => { const l = Math.hypot(v.x, v.y, v.z); return { x: v.x / l, y: v.y / l, z: v.z / l }; };
const lamp = (deg, d, y = 4.4) => ({ x: Math.sin(deg * Math.PI / 180) * d, y, z: -Math.cos(deg * Math.PI / 180) * d, kind: 'lamp' });
const always = () => true;
// a box building x0..x1, z0..z1 standing on flat ground at 0 with its roof at top
const boxB = (x0, x1, z0, z1, top) => ({ rings: [[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]], base: 0, top });
const gridOf = (...bs) => { const g = new Grid(16); for (const b of bs) { const xs = b.rings[0].map(p => p[0]), zs = b.rings[0].map(p => p[1]); g.add(b, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)); } return g; };

test('aim: picks the target nearest the view direction', () => {
  const a = lamp(5, 25), b = lamp(20, 10);
  const t = pickTarget(indexAnchors([b, a]), eye, unit({ x: 0, y: 0.1, z: -1 }), always, null);
  assert.equal(t, a);
});
test('aim: ignores targets beyond 30 m or outside 30°', () => {
  assert.equal(pickTarget(indexAnchors([lamp(0, 31), lamp(40, 10)]), eye, north, always, null), null);
  assert.equal(AIM.range, 30);
});
test('aim: ignores anchors below your feet', () => {
  assert.equal(pickTarget(indexAnchors([lamp(0, 10, 0.2)]), { x: 0, y: 6, z: 0 }, unit({ x: 0, y: -0.3, z: -1 }), always, null), null);
});
test('aim: skips targets without a clear line', () => {
  const g = gridOf(boxB(-2, 2, -12, -8, 10)), far = lamp(0, 20), side = lamp(25, 15);
  const t = pickTarget(indexAnchors([far, side]), eye, unit({ x: 0, y: 0.1, z: -1 }), clearLine(g), null);
  assert.equal(t, side);
});
test('aim: finds a roof edge ahead at the building\'s top', () => {
  const g = gridOf(boxB(-10, 10, -30, -12, 8));
  const r = roofEdge(g, eye, north, 0);
  assert.equal(r.kind, 'roof'); assert.equal(r.y, 8);
  assert.ok(r.z >= -12.05 && r.z <= -11.4, `edge at ${r.z}`); assert.ok(Math.abs(r.x) < 1e-9);
  assert.equal(pickTarget(indexAnchors([]), eye, unit({ x: 0, y: 0.5, z: -1 }), clearLine(g), r), r);
});
test('aim: no roof edge for a building over 25 m up or under 1.5 m up', () => {
  assert.equal(roofEdge(gridOf(boxB(-10, 10, -30, -12, 26)), eye, north, 0), null);
  assert.equal(roofEdge(gridOf(boxB(-10, 10, -30, -12, 1)), eye, north, 0), null);
});
test('aim: the roof you stand on is not a target, the next one is', () => {
  const g = gridOf(boxB(-10, 10, -5, 5, 6), boxB(-10, 10, -30, -15, 14));
  const r = roofEdge(g, { x: 0, y: 7.55, z: 0 }, north, 6);
  assert.equal(r?.y, 14);
});
test('aim: a tree is grabbed by a branch 2 m out on your side, not at the trunk', () => {
  const tree = { x: 0, y: 6, z: -12, kind: 'tree' };
  const t = pickTarget(indexAnchors([tree]), eye, unit({ x: 0, y: 0.3, z: -1 }), always, null);
  assert.equal(t.kind, 'tree'); assert.ok(Math.abs(t.z - -10) < 1e-9 && Math.abs(t.x) < 1e-9 && t.y === 6, `at ${t.x},${t.z}`);
});
