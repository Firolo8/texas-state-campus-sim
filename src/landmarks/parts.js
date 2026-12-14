// landmarks/parts.js: shapes shared by the hand-built landmarks.

// A hipped roof (or, with gable = true, a plain pitched roof) over an l x w rectangle, ridge along x.
export function hipped(THREE, l, w, rise, gable = false) {
  const hx = gable ? l / 2 : Math.max(0, l / 2 - w / 2), y = rise;
  const P = [[-l / 2, 0, -w / 2], [l / 2, 0, -w / 2], [l / 2, 0, w / 2], [-l / 2, 0, w / 2], [-hx, y, 0], [hx, y, 0]];
  // long slopes, then the sloped hip ends; wound to face outward. A gable roof has no end faces: its ends are the
  // brick gable walls (with their round windows), which a roof-coloured triangle would cover up.
  const F = [[0, 4, 5], [0, 5, 1], [2, 5, 4], [2, 4, 3]];
  if (!gable) F.push([1, 5, 2], [3, 4, 0]);
  const pos = [];
  for (const f of F) for (const i of f) pos.push(...P[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// Minimum-area rectangle of a ring: centre, angle of the long axis (radians, in x/z), length and width.
export function rect(r) {
  let best = null;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.5) continue;
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (const p of r) { const s = p[0] * ux + p[1] * uz, t = -p[0] * uz + p[1] * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const A = (s1 - s0) * (t1 - t0);
    if (!best || A < best.A) best = { A, ux, uz, s: (s0 + s1) / 2, t: (t0 + t1) / 2, L: s1 - s0, W: t1 - t0 };
  }
  let { ux, uz, s, t, L, W } = best;
  const cx = s * ux - t * uz, cz = s * uz + t * ux;
  if (W > L) { [L, W] = [W, L]; [ux, uz] = [-uz, ux]; }
  return { cx, cz, angle: Math.atan2(uz, ux), L, W };
}
