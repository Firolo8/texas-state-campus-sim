// passages.js: walkways that run through a building, such as Texas State's Arch through Trauth-Huffman Hall.
// OpenStreetMap draws the hall as one solid footprint, so the player could never walk through. A passage splits the
// footprint into the two parts either side of the walkway (they stay ordinary extruded buildings and still collide),
// and tells the landmark builder how long the passage is. Pure 2D, no three.js: tests/js/passages.test.mjs.

// Keep the part of ring r on the side where (p - o) . n >= 0 (Sutherland-Hodgman against one half-plane).
function clip(r, ox, oz, nx, nz) {
  const side = p => (p[0] - ox) * nx + (p[1] - oz) * nz, out = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], sa = side(a), sb = side(b);
    if (sa >= 0) out.push(a);
    if ((sa >= 0) !== (sb >= 0)) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}

const area = r => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

// Where the line at + t * dir crosses the ring: the nearest crossing behind (t <= 0) and ahead (t >= 0).
function span(r, [ax, az], dx, dz) {
  let t0 = -Infinity, t1 = Infinity;
  for (let i = 0; i < r.length; i++) {
    const [px, pz] = r[i], [qx, qz] = r[(i + 1) % r.length], ex = qx - px, ez = qz - pz;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((px - ax) * ez - (pz - az) * ex) / den, u = ((px - ax) * dz - (pz - az) * dx) / den;
    if (u < 0 || u > 1) continue;
    if (t <= 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
  }
  return Number.isFinite(t0) && Number.isFinite(t1) ? [+t0.toFixed(6), +t1.toFixed(6)] : null;
}

// rings: [outer, ...holes] as [x, z] points; at: a point on the walkway inside the building; angle: the walkway's
// direction in x/z (radians, atan2(dz, dx)); width: the gap left between the two parts.
// Returns { parts: [[outer], [outer]], span: [t0, t1] } or, if `at` is not inside, { parts: [rings], span: null }.
// Holes are dropped from the parts (no campus building with a courtyard has an arch through it).
export function splitForPassage(rings, at, angle, width) {
  const dx = Math.cos(angle), dz = Math.sin(angle), nx = -dz, nz = dx, h = width / 2;
  const s = span(rings[0], at, dx, dz);
  if (!s) return { parts: [rings], span: null };
  const parts = [
    clip(rings[0], at[0] + nx * h, at[1] + nz * h, nx, nz),
    clip(rings[0], at[0] - nx * h, at[1] - nz * h, -nx, -nz),
  ].filter(r => r.length >= 3 && Math.abs(area(r)) > 1).map(r => [r]);
  return { parts, span: s };
}

// Apply the content file's passages to the baked building list (flat [x0, z0, x1, z1, ...] rings). The building is
// replaced by its two parts (ids "<id>:a" and "<id>:b", same height and name); `placed` tells landmarks/index.js
// where to build each passage's landmark. A passage whose building or crossing is missing changes nothing and warns.
export function applyPassages(buildings, passages) {
  let out = buildings;
  const placed = [], warnings = [];
  const toPts = f => { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i], f[i + 1]]); return p; };
  for (const p of passages) {
    const b = out.find(x => x.id === p.building);
    const split = b && splitForPassage(b.rings.map(toPts), p.at, p.angle, p.width);
    if (!split?.span || split.parts.length !== 2) { warnings.push(`passage: ${p.building} not found or not crossed at ${p.at}`); continue; }
    const parts = split.parts.map((rings, i) => ({ ...b, id: `${b.id}:${'ab'[i]}`, rings: rings.map(r => r.flat()) }));
    out = [...out.filter(x => x !== b), ...parts];
    placed.push({ landmark: p.landmark, building: b.id, name: b.name, at: p.at, angle: p.angle, width: p.width, span: split.span, h: b.h });
  }
  return { buildings: out, placed, warnings };
}
