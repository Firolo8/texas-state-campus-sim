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
