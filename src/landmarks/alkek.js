// landmarks/alkek.js: the Albert B. Alkek Library, the big block on the hill west of the Quad. Built from reference
// photos: a buff-brick base with a regular grid of punched windows, then a white concrete top that overhangs it, cut
// by a long ribbon of dark glass, and a tall dark glass entrance bay with slim white piers on the long side. It reads
// by its silhouette (the overhang) and the dark ribbon, so those get geometry; windows are thin dark boxes.
//
// Local frame: x along the long axis of the footprint's minimum rectangle, z across, y up from the level pad.
import { rect } from './parts.js';

export default function alkek({ THREE, building, places = {}, paint, mergeGeometries, material }) {
  const { cx, cz, angle, L, W } = rect(building.rings[0]);
  // the entrance bay goes on the long side that faces the Quad (local +z points to world (-sin a, cos a))
  const q = places.quad || [cx, cz + 1], side = (q[0] - cx) * -Math.sin(angle) + (q[1] - cz) * Math.cos(angle) >= 0 ? 1 : -1;
  const brick = '#d8c29c', concrete = '#ece9e2', glass = '#2f3740', pier = '#f3f1ec';
  const baseH = 16.5, H = Math.max(building.h, baseH + 9), over = 1.4;
  const parts = [];
  const add = (g, col) => parts.push(paint(g, col));
  const box = (w, h, d, x, y, z, col) => add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), col);

  // brick base with four storeys of punched windows on every side
  box(L, baseH + 0.6, W, 0, -0.6, 0, brick);
  const punched = (len, along, sn, depth) => {
    const n = Math.max(2, Math.floor(len / 4.2));
    for (let i = 0; i < n; i++) for (let f = 0; f < 4; f++) {
      const u = -len / 2 + (i + 0.5) * len / n, y = 1.4 + f * 3.9;
      if (along === 'x') box(1.8, 1.7, 0.08, u, y, sn * (depth / 2 + 0.03), glass);
      else box(0.08, 1.7, 1.8, sn * (depth / 2 + 0.03), y, u, glass);
    }
  };
  for (const sn of [-1, 1]) { punched(L - 4, 'x', sn, W); punched(W - 4, 'z', sn, L); }

  // white concrete top overhanging the base, with the dark glass ribbon round all four sides
  const topH = H - baseH;
  box(L + 2 * over, topH, W + 2 * over, 0, baseH, 0, concrete);
  box(L + 2 * over + 0.1, topH * 0.42, W + 2 * over + 0.1, 0, baseH + topH * 0.18, 0, glass);
  box(L + 2 * over + 0.12, 0.25, W + 2 * over + 0.12, 0, baseH + topH * 0.38, 0, concrete); // mullion line in the ribbon

  // the entrance bay: dark glass from the ground to the ribbon, slim white piers in front of it
  const bayW = Math.min(14, W * 0.35), bayZ = side * (W / 2 + 0.9);
  box(bayW, baseH + topH * 0.6, 1.8, 0, 0, bayZ - side * 0.9, glass);
  for (const k of [-1, -1 / 3, 1 / 3, 1]) box(0.7, baseH + topH * 0.6, 0.7, k * bayW / 2, 0, bayZ + side * 0.2, pier);
  box(bayW + 1.2, 0.8, 2.4, 0, baseH + topH * 0.6, bayZ - side * 0.6, pier);

  const geo = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g).deleteAttribute('uv')));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(cx, building.base, cz);
  mesh.rotation.y = -angle;
  return mesh;
}
