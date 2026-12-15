// lasso-rig.js: what you see of the lasso. The rope (16 thin segments following rope.js, one InstancedMesh), the loop
// at its end (a torus) and the reticle: a ring drawn on top of everything at the target the lasso would grab, shown
// while you can throw. 3 draw calls.
import * as THREE from 'three';
import { palette, solidMaterial, paint } from './look.js';
import { makeRope, ropeStep } from './rope.js';

const N = 16;

export function createLassoRig() {
  const group = new THREE.Group(); group.name = 'lasso';
  const material = solidMaterial();
  const seg = paint(new THREE.CylinderGeometry(0.05, 0.05, 1, 5, 1, true).translate(0, 0.5, 0), palette.rope);
  const rope = new THREE.InstancedMesh(seg, material, N);
  rope.frustumCulled = false; // its instances move every frame; the bounding sphere would go stale
  const loop = new THREE.Mesh(paint(new THREE.TorusGeometry(0.4, 0.06, 6, 16), palette.rope), material);
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff4d6, transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide }));
  reticle.renderOrder = 10;
  group.add(rope, loop, reticle);
  rope.visible = loop.visible = reticle.visible = false;

  let sim = null;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  const pos = new THREE.Vector3(), scale = new THREE.Vector3();

  // lasso: lasso.js state; hand: { x, y, z }; target: the reticle's target (or null); camera: for the reticle to face
  function update(lasso, hand, target, camera, dt) {
    reticle.visible = !!target;
    if (target) {
      reticle.position.set(target.x, target.y, target.z);
      reticle.quaternion.copy(camera.quaternion);
      const s = Math.max(0.6, camera.position.distanceTo(reticle.position) * 0.05); // stays readable far away
      reticle.scale.set(s, s, s);
    }
    const out = lasso.loop;
    rope.visible = loop.visible = !!out;
    if (!out) { sim = null; return; }
    if (!sim) sim = makeRope(N, hand);
    const taut = lasso.state === 'swing' || lasso.state === 'pull';
    const gap = Math.hypot(out.x - hand.x, out.y - hand.y, out.z - hand.z);
    ropeStep(sim, hand, out, taut ? (lasso.length ?? gap) : gap * 1.15 + 0.5, Math.min(dt, 0.05)); // slack in flight
    const p = sim.pts;
    for (let i = 0; i < N; i++) {
      const a = i * 3, b = a + 3;
      d.set(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]);
      const len = d.length() || 1e-4;
      q.setFromUnitVectors(up, d.divideScalar(len));
      m4.compose(pos.set(p[a], p[a + 1], p[a + 2]), q, scale.set(1, len, 1));
      rope.setMatrixAt(i, m4);
    }
    rope.instanceMatrix.needsUpdate = true;
    loop.position.set(out.x, out.y, out.z);
    loop.rotation.set(Math.PI / 2, 0, 0);
  }
  return { group, update, stats: { drawCalls: 3 } };
}
