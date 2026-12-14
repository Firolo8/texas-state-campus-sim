// water.js: is a point on the painted water? The river areas from the map (k: 'water'; holes are islands/land).
// Pure (geom.js only): tests/js/ride.test.mjs.
import { Grid, inside } from './geom.js';

export function makeWaterTest(areas) {
  const grid = new Grid(32);
  for (const a of areas) {
    if (a.k !== 'water') continue;
    const rings = a.rings.map(f => { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i], f[i + 1]]); return p; });
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of rings[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    grid.add(rings, x0, z0, x1, z1);
  }
  return (x, z) => grid.at(x, z).some(rings => inside(rings, x, z));
}

// Is a point on a mapped road, path or steps (within half its width plus `margin`)? Roads and paths are painted over
// water where they cross it (bridges), so bikes and scooters treat water under a path as land.
export function makePathTest(paths, margin = 0.3) {
  const grid = new Grid(32);
  for (const pa of paths) {
    const f = pa.p, r = (pa.w || 2) / 2 + margin;
    for (let i = 0; i + 3 < f.length; i += 2) {
      const s = { ax: f[i], az: f[i + 1], bx: f[i + 2], bz: f[i + 3], r };
      grid.add(s, Math.min(s.ax, s.bx) - r, Math.min(s.az, s.bz) - r, Math.max(s.ax, s.bx) + r, Math.max(s.az, s.bz) + r);
    }
  }
  return (x, z) => grid.at(x, z).some(s => {
    const dx = s.bx - s.ax, dz = s.bz - s.az, L = dx * dx + dz * dz;
    const t = L ? Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L)) : 0;
    return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) <= s.r;
  });
}
