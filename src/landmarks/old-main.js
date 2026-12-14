// landmarks/old-main.js: Old Main (1903), the red-brick Victorian building on top of the hill. Built from reference
// photos: red brick on a limestone base, three storeys of tall windows with cream lintels, a steep salmon-red hipped
// roof, cross gables with round windows, corner turrets with tall spires and a taller tower in the middle. It reads
// from the Quad and from across campus by its roofline, so the roofline gets the geometry; the rest is painted boxes.
//
// Local frame: x along the long axis of the footprint's minimum rectangle, z across, y up from the level pad.
export default function oldMain({ THREE, building, paint, mergeGeometries, material }) {
  const { cx, cz, angle, L, W } = rect(building.rings[0]);
  const brick = '#8c4434', stone = '#cdbb9c', trim = '#eadfca', glass = '#33373d', roof = '#c86e58', metal = '#4a4440';
  const wallH = 13, rise = 8;
  const parts = [];
  const add = (g, col) => parts.push(paint(g, col));
  const box = (w, h, d, x, y, z, col) => add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), col);

  // body: limestone base course, brick walls, cream string courses at each floor
  box(L + 0.4, 1.6, W + 0.4, 0, -1.0, 0, stone);
  box(L, wallH - 0.6, W, 0, 0.6, 0, brick);
  for (const y of [4.6, 8.6, wallH - 0.4]) box(L + 0.16, 0.3, W + 0.16, 0, y, 0, trim);

  // windows: three storeys of tall windows with cream lintels, a few centimetres proud of the brick
  const windows = (len, along, outN, depth) => {
    const n = Math.max(2, Math.floor(len / 3.4));
    for (let i = 0; i < n; i++) for (const [y, h] of [[1.6, 2.4], [5.4, 2.4], [9.4, 2.2]]) {
      const u = -len / 2 + (i + 0.5) * len / n;
      const [x, z] = along === 'x' ? [u, outN * (depth / 2 + 0.03)] : [outN * (depth / 2 + 0.03), u];
      const [w, d] = along === 'x' ? [1.1, 0.08] : [0.08, 1.1];
      box(w, h, d, x, y, z, glass);
      box(along === 'x' ? 1.5 : 0.12, 0.28, along === 'x' ? 0.12 : 1.5, x, y + h, z, trim);
    }
  };
  for (const sn of [-1, 1]) { windows(L - 3, 'x', sn, W); windows(W - 3, 'z', sn, L); }

  // the roof: a steep hipped roof over the body
  add(hipped(THREE, L + 1, W + 1, rise).translate(0, wallH, 0), roof);

  // cross gables on both long sides: brick gable wall with a round window, and its own little pitched roof
  for (const sn of [-1, 1]) for (const u of [-L * 0.3, 0, L * 0.3]) {
    const gw = u === 0 ? 7.5 : 5.5, gh = u === 0 ? 7 : 5.5, z = sn * (W / 2 - 1.2);
    const tri = new THREE.Shape([new THREE.Vector2(-gw / 2, 0), new THREE.Vector2(gw / 2, 0), new THREE.Vector2(0, gh)]);
    add(new THREE.ExtrudeGeometry(tri, { depth: 3.2, bevelEnabled: false }).translate(0, 0, -1.6).translate(u, wallH, z), brick);
    add(new THREE.CylinderGeometry(0.75, 0.75, 0.15, 12).rotateX(Math.PI / 2).translate(u, wallH + gh * 0.38, z + sn * 1.62), trim);
    add(new THREE.CylinderGeometry(0.55, 0.55, 0.2, 12).rotateX(Math.PI / 2).translate(u, wallH + gh * 0.38, z + sn * 1.66), glass);
    add(hipped(THREE, 3.6, gw + 0.6, gh, true).rotateY(Math.PI / 2).translate(u, wallH, z), roof); // ridge runs out from the wall
  }

  // turrets at the corners: octagonal brick shafts with tall spires; a taller tower in the middle
  const turret = (x, z, rad, top, spire) => {
    add(new THREE.CylinderGeometry(rad, rad, top, 8).translate(x, top / 2, z), brick);
    box(rad * 2 + 0.3, 0.35, rad * 2 + 0.3, x, top - 0.35, z, trim);
    add(new THREE.ConeGeometry(rad * 1.15, spire, 8).translate(x, top + spire / 2, z), roof);
    add(new THREE.CylinderGeometry(0.06, 0.1, 1.8, 6).translate(x, top + spire + 0.9, z), metal);
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) turret(sx * (L / 2 - 0.6), sz * (W / 2 - 0.6), 2.1, wallH + 4, 8);
  const tower = wallH + rise + 3; // clears the main ridge
  box(6, tower, 6, 0, 0, 0, brick);
  box(6.4, 0.4, 6.4, 0, tower - 0.4, 0, trim);
  add(new THREE.ConeGeometry(4.6, 12, 4).rotateY(Math.PI / 4).translate(0, tower + 6, 0), roof);
  add(new THREE.CylinderGeometry(0.08, 0.12, 2.4, 6).translate(0, tower + 12 + 1.2, 0), metal);

  const geo = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g).deleteAttribute('uv')));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(cx, building.base, cz);
  mesh.rotation.y = -angle; // local +x along the long axis
  return mesh;
}

// A hipped roof (or, with gable = true, a plain pitched roof) over an l x w rectangle, ridge along x.
function hipped(THREE, l, w, rise, gable = false) {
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
function rect(r) {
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
