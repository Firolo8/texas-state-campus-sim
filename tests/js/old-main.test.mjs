// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../vendor/three/build/three.module.js';
import oldMain from '../../src/landmarks/old-main.js';

// Build Old Main on a 47 x 24 m footprint, recording each painted part and its colour.
function build() {
  const parts = [];
  const paint = (geo, hex) => { parts.push({ geo, hex }); return geo; };
  const rings = [[[-23.5, -12], [23.5, -12], [23.5, 12], [-23.5, 12]]];
  oldMain({ THREE, building: { rings, base: 0, h: 15 }, paint, mergeGeometries: g => g[0], material: undefined });
  return parts;
}

test('no roof surface is vertical: gable ends are brick walls with round windows, not roof-coloured triangles', () => {
  const roofParts = build().filter(p => p.hex === '#c86e58');
  assert.ok(roofParts.length > 5);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const { geo } of roofParts) {
    const g = geo.index ? geo.toNonIndexed() : geo, pos = g.attributes.position;
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      if (n.length() < 1e-9) continue; // degenerate
      assert.ok(Math.abs(n.normalize().y) > 0.05, `vertical roof face at ${a.toArray().map(v => v.toFixed(1))}`);
    }
  }
});
