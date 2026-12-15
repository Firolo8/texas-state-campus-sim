// lasso-aim.js: what the lasso can grab. Lamp tops and tree crowns (anchors), and roof edges: the edge of the first
// building ahead whose roof is 1.5–25 m above you. The best target is the one closest to where the camera looks
// (within 30° and 30 m, with a clear line from you), nearer ones winning ties. Keyboard only: no pointer needed.
// Pure: tests/js/lasso-aim.test.mjs.
import { Grid, inside } from './geom.js';

export const AIM = { range: 30, cone: Math.PI / 6, minUp: 1.5, maxUp: 25 };

export function indexAnchors(anchors) {
  const g = new Grid(16);
  for (const a of anchors) g.add(a, a.x, a.z, a.x, a.z);
  return g;
}

// eye: the camera's pivot (head height); dir: the camera's unit view direction; clear(a, b): nothing solid between
export function pickTarget(index, eye, dir, clear, roof) {
  const c = index.cell, R = AIM.range, found = [];
  const score = t => {
    const dx = t.x - eye.x, dy = t.y - eye.y, dz = t.z - eye.z, d = Math.hypot(dx, dy, dz);
    if (!d || d > R) return null;
    const angle = Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dy * dir.y + dz * dir.z) / d)));
    return angle > AIM.cone ? null : angle + 0.3 * d / R;
  };
  for (let i = Math.floor((eye.x - R) / c); i <= Math.floor((eye.x + R) / c); i++)
    for (let j = Math.floor((eye.z - R) / c); j <= Math.floor((eye.z + R) / c); j++)
      for (const a of index.at(i * c, j * c)) {
        if (a.y < eye.y - 0.5) continue; // below your feet (eye minus ~1 m): nothing to hang from
        const s = score(a);
        if (s !== null) found.push([s, a]);
      }
  if (roof) { const s = score(roof); if (s !== null) found.push([s, roof]); }
  found.sort((a, b) => a[0] - b[0]);
  const t = found.find(([, t]) => clear(eye, t))?.[1] || null; // test the line only for the best few, in order
  return t?.kind === 'tree' ? branch(t, eye) : t;
}

// a tree is grabbed by a branch 2 m out from the trunk on your side, so you swing beside it rather than into it
function branch(t, eye) {
  const dx = eye.x - t.x, dz = eye.z - t.z, d = Math.hypot(dx, dz) || 1;
  return { ...t, x: t.x + dx / d * 2, z: t.z + dz / d * 2, trunk: t };
}

// The edge of the first building ahead (along the view's horizontal direction) whose roof is a reachable climb.
// The building you're standing on doesn't count; lower ones are seen over; one too tall to climb blocks the view.
export function roofEdge(grid, eye, dir, playerY) {
  const h = Math.hypot(dir.x, dir.z);
  if (!h) return null;
  const ux = dir.x / h, uz = dir.z / h, own = grid.at(eye.x, eye.z).filter(b => inside(b.rings, eye.x, eye.z));
  let lx = eye.x, lz = eye.z;
  for (let d = 0.5; d <= AIM.range; d += 0.5) {
    const x = eye.x + ux * d, z = eye.z + uz * d;
    const b = grid.at(x, z).find(b => !own.includes(b) && inside(b.rings, x, z));
    const up = b ? b.top - playerY : 0;
    if (up > AIM.maxUp) return null;
    if (b && up >= AIM.minUp) return { x: lx, y: b.top, z: lz, kind: 'roof', building: b, dir: { x: ux, z: uz } }; // dir: inward, for the pull-up
    lx = x; lz = z; // outside, or over a lower building
  }
  return null;
}

// A line from a to b that doesn't pass through a building below its roof (the last 0.5 m, at the target, is free).
export function clearLine(grid) {
  return (a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz);
    for (let t = 1; t < L - 0.5; t += 1) {
      const x = a.x + dx * t / L, y = a.y + dy * t / L, z = a.z + dz * t / L;
      if (grid.at(x, z).some(g => y < g.top && y > g.base - 3 && inside(g.rings, x, z))) return false;
    }
    return true;
  };
}
