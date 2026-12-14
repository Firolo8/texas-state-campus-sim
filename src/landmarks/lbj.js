// landmarks/lbj.js: the LBJ Student Center. Built from a reference photo: tan brick terraces, a dark curved drum,
// a tall dark-glass bay with a rounded top over the main entrance, and broad steps down to the plaza. The footprint
// is an irregular 15-sided outline, so the body is the real outline extruded; the glass bay faces the LBJ mall and
// the drum stands on the far side (an estimate from the photo: the author can say if it should move).
//
// World-aligned frame centred on the footprint's centroid, y up from the level pad.
export default function lbj({ THREE, building, places = {}, paint, mergeGeometries, material }) {
  const ring = building.rings[0];
  const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length, cz = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  const brick = '#d6b88c', trim = '#efe3cb', glass = '#2b3d52', drum = '#45403b', step = '#e2d8c6', dark = '#30363d';
  const H = Math.min(building.h, 17);
  const parts = [];
  const add = (g, col) => parts.push(paint(g, col));
  const box = (w, h, d, x, y, z, col, rot = 0) => add(new THREE.BoxGeometry(w, h, d).rotateY(rot).translate(x, y + h / 2, z), col);
  const local = ring.map(([x, z]) => [x - cx, z - cz]);

  // the body: the real outline, extruded (shape in x / -z, turned so the extrusion points up)
  const shape = new THREE.Shape(local.map(([x, z]) => new THREE.Vector2(x, -z)));
  add(new THREE.ExtrudeGeometry(shape, { depth: H + 0.6, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.6, 0), brick);
  // parapet band and two storeys of window bands on every wall longer than 8 m
  const ccw = local.reduce((a, p, i) => { const q = local[(i + 1) % local.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) > 0;
  for (let i = 0; i < local.length; i++) {
    const a = local[i], b = local[(i + 1) % local.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, nx = ccw ? uz : -uz, nz = ccw ? -ux : ux; // outward
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, rot = -Math.atan2(uz, ux);
    box(len + 0.2, 0.5, 0.3, mx + nx * 0.1, H - 0.5, mz + nz * 0.1, trim, rot);
    if (len < 8) continue;
    for (const y of [3.2, 8.4, 13]) if (y + 2 < H) box(len - 3, 1.8, 0.12, mx + nx * 0.07, y, mz + nz * 0.07, dark, rot);
  }

  // the glass bay over the entrance, on the wall point nearest the LBJ mall, with a rounded top
  const mall = places.lbjMall ? [places.lbjMall[0] - cx, places.lbjMall[1] - cz] : [1, 0];
  const near = local.reduce((best, p) => (Math.hypot(p[0] - mall[0], p[1] - mall[1]) < Math.hypot(best[0] - mall[0], best[1] - mall[1]) ? p : best));
  const toward = Math.atan2(mall[1] - near[1], mall[0] - near[0]), rot = -toward + Math.PI / 2; // local z of the bay faces the mall
  const [bx, bz] = [near[0] - Math.cos(toward) * 3, near[1] - Math.sin(toward) * 3];
  const bayH = H + 7, bw = 9;
  box(bw, bayH, 7, bx, 0, bz, glass, rot);
  for (const s of [-1, 1]) box(1.4, bayH + 0.6, 7.6, bx + Math.cos(rot) * s * (bw / 2 + 0.6), 0, bz - Math.sin(rot) * s * (bw / 2 + 0.6), brick, rot);
  add(new THREE.CylinderGeometry(bw / 2 + 1.3, bw / 2 + 1.3, 7.6, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(rot + Math.PI / 2).translate(bx, bayH, bz), brick);
  // broad steps down from the bay toward the mall
  for (let k = 0; k < 5; k++) {
    const d = 5 + k * 1.1;
    box(16, 1.0 - k * 0.2, 1.2, bx + Math.cos(toward) * d, -0.6, bz + Math.sin(toward) * d, step, rot);
  }

  // the dark drum, on the far side from the mall
  const far = local.reduce((best, p) => (Math.hypot(p[0] - mall[0], p[1] - mall[1]) > Math.hypot(best[0] - mall[0], best[1] - mall[1]) ? p : best));
  const dx = far[0] * 0.55, dz = far[1] * 0.55;
  const drumH = H + 4; // rises above the terraces, as in the photo
  add(new THREE.CylinderGeometry(13, 13, drumH, 24).translate(dx, drumH / 2, dz), drum);
  add(new THREE.CylinderGeometry(13.4, 13.4, 0.5, 24).translate(dx, drumH, dz), trim);

  const geo = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g).deleteAttribute('uv')));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(cx, building.base, cz);
  return mesh;
}
