// lamp-places.js: where the lamp posts go. The campus data has no mapped street lamps, so the game places its own along
// the footpaths (not roads or steps): one every 18 m of path, alternating sides 1.6 m off the centreline, with the arm
// reaching back over the path. A spot is skipped inside a building, on water (isFree says), or within 6 m of another
// lamp (where paths cross or run side by side). Close enough that a lasso target is almost always in reach.
// Pure: tests/js/lamps.test.mjs.
export const LAMPS = { spacing: 18, side: 1.6, gap: 6, height: 4.6, anchor: 4.4 };

// paths: [{ k, w, p: [x, z, x, z, ...] }] -> [[x, z, yaw]] (the arm reaches along (-sin yaw, -cos yaw))
export function placeLamps(paths, isFree) {
  const out = [], cells = new Map(), C = LAMPS.gap, key = (i, j) => i * 65536 + j;
  const crowded = (x, z) => {
    const i = Math.floor(x / C), j = Math.floor(z / C);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++)
      for (const [px, pz] of cells.get(key(i + a, j + b)) || []) if (Math.hypot(px - x, pz - z) < C) return true;
    return false;
  };
  for (const path of paths) {
    if (path.k !== 'path') continue;
    const p = path.p;
    let next = LAMPS.spacing / 2, walked = 0, side = 1;
    for (let s = 0; s + 3 < p.length; s += 2) {
      const ax = p[s], az = p[s + 1], dx = p[s + 2] - ax, dz = p[s + 3] - az, L = Math.hypot(dx, dz);
      if (!L) continue;
      const ux = dx / L, uz = dz / L;
      for (; next <= walked + L; next += LAMPS.spacing) {
        const t = next - walked, rx = -uz * side, rz = ux * side; // this side's offset (right, then left, ...)
        const x = ax + ux * t + rx * LAMPS.side, z = az + uz * t + rz * LAMPS.side;
        side = -side;
        if (!isFree(x, z) || crowded(x, z)) continue;
        out.push([x, z, Math.atan2(rx, rz)]); // arm toward the path: (-sin yaw, -cos yaw) = -(rx, rz)
        const k = key(Math.floor(x / C), Math.floor(z / C));
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push([x, z]);
      }
      walked += L;
    }
  }
  return out;
}
