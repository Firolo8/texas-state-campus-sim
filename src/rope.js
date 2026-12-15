// rope.js: the lasso's rope as a chain of short segments (verlet). Both ends are pinned (your hand, the loop or the
// anchor). Each step: carry each point's motion on (a little damped), add gravity, then pull neighbours back to their
// rest spacing a few times. Slack rope sags and wiggles; a taut rope (length = the gap) lies straight.
// Pure: tests/js/rope.test.mjs.
import { G } from './air.js';

export function makeRope(n = 16, at = { x: 0, y: 0, z: 0 }) {
  const pts = new Float64Array(3 * (n + 1));
  for (let i = 0; i <= n; i++) pts.set([at.x, at.y, at.z], i * 3);
  return { n, pts, prev: pts.slice() };
}

export function ropeStep(rope, a, b, length, dt) {
  const { n, pts, prev } = rope;
  for (let i = 3; i < n * 3; i += 3) {
    for (let k = 0; k < 3; k++) { const p = pts[i + k], v = (p - prev[i + k]) * 0.98; prev[i + k] = p; pts[i + k] = p + v; }
    pts[i + 1] -= G * dt * dt;
  }
  const pin = () => { pts.set([a.x, a.y, a.z], 0); pts.set([b.x, b.y, b.z], n * 3); };
  pin(); prev.set([a.x, a.y, a.z], 0); prev.set([b.x, b.y, b.z], n * 3);
  // taut (the gap has reached the rope's length): a touch of tension so it pulls straight rather than hanging
  const gap = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), rest = (gap >= length * 0.99 ? gap * 0.97 : length) / n;
  for (let pass = 0; pass < 30; pass++) {
    for (let i = 0; i < n; i++) {
      const p = i * 3, q = p + 3, dx = pts[q] - pts[p], dy = pts[q + 1] - pts[p + 1], dz = pts[q + 2] - pts[p + 2];
      const d = Math.hypot(dx, dy, dz) || 1e-9, f = (d - rest) / d;
      // the ends are pinned: an end segment moves only its free point
      const wp = i === 0 ? 0 : i === n - 1 ? 1 : 0.5, wq = i === 0 ? 1 : i === n - 1 ? 0 : 0.5;
      pts[p] += dx * f * wp; pts[p + 1] += dy * f * wp; pts[p + 2] += dz * f * wp;
      pts[q] -= dx * f * wq; pts[q + 1] -= dy * f * wq; pts[q + 2] -= dz * f * wq;
    }
    pin();
  }
}
