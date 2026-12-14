// landmarks/sewell-park.js: the San Marcos River at Sewell Park. Not a building: a stretch of bank, placed at a point
// (content "scenery"). Built from reference photos of the park and the river: tall bald cypresses with flared trunks
// and feathery crowns along the water's edge, and broad limestone steps down the grassy bank into the clear water,
// where people get in. The water itself is the river area the map already paints.
//
// World frame: the mesh sits at the origin; every part is placed at its own world position.
export default function sewellPark({ THREE, at, areas = [], heightAt, paint, mergeGeometries, material }) {
  const R = 110, bark = '#6e5b48', crown = '#4e6e3b', crown2 = '#5d7f45', stone = '#ddd2bd';
  const parts = [];
  const add = (g, col) => parts.push(paint(g, col));
  const toPts = f => { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i], f[i + 1]]); return p; };

  // the river's edge near the park: every water ring edge with a point within R of `at`
  const edges = [];
  for (const a of areas) if (a.k === 'water') for (const f of a.rings) {
    const r = toPts(f), ccw = r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0;
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 0.5 || Math.hypot(p[0] - at[0], p[1] - at[1]) > R) continue;
      const ux = (q[0] - p[0]) / len, uz = (q[1] - p[1]) / len;
      edges.push({ p, ux, uz, len, nx: ccw ? uz : -uz, nz: ccw ? -ux : ux }); // n points out of the water, onto the bank
    }
  }
  if (!edges.length) throw new Error('no river edge near the Sewell Park point');

  // bald cypresses every ~18 m along the bank, set back 3 m from the edge
  const cypress = (x, z, s, col) => {
    const y = heightAt(x, z) - 0.3;
    add(new THREE.CylinderGeometry(0.35 * s, 1.0 * s, 2.2 * s, 7).translate(x, y + 1.1 * s, z), bark);  // flared base
    add(new THREE.CylinderGeometry(0.22 * s, 0.35 * s, 9 * s, 6).translate(x, y + 6.7 * s, z), bark);
    // feathery, irregular crown: soft clumps hung off the upper trunk rather than one cone
    for (const [r, ox, yy, oz] of [[3.4, 0, 12.5, 0], [2.6, 2.2, 10.2, 0.8], [2.4, -2.0, 10.8, -1.1], [2.2, 0.6, 14.6, -1.4], [1.8, -0.9, 15.6, 1.2]]) {
      add(new THREE.IcosahedronGeometry(r * s, 0).scale(1, 1.25, 1).translate(x + ox * s, y + yy * s, z + oz * s), col);
    }
  };
  let carry = 0, n = 0;
  for (const e of edges) {
    for (let t = carry; t < e.len; t += 18) {
      const x = e.p[0] + e.ux * t + e.nx * 3, z = e.p[1] + e.uz * t + e.nz * 3;
      const k = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453, j = k - Math.floor(k); // stable 0..1 per spot
      cypress(x, z, 0.9 + j * 0.35, j < 0.5 ? crown : crown2); n++;
    }
    carry = Math.max(0, 18 - (e.len % 18));
  }

  // limestone steps down the bank at the edge nearest the park point
  const e = edges.reduce((b, c) => (Math.hypot(c.p[0] - at[0], c.p[1] - at[1]) < Math.hypot(b.p[0] - at[0], b.p[1] - at[1]) ? c : b));
  const rot = -Math.atan2(e.uz, e.ux);
  for (let k = 0; k < 6; k++) {
    const d = 4.5 - k * 1.4, x = e.p[0] + e.nx * d, z = e.p[1] + e.nz * d, y = heightAt(x, z);
    add(new THREE.BoxGeometry(14, 0.9, 1.5).rotateY(rot).translate(x, y - 0.25, z), stone);
  }

  const geo = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g).deleteAttribute('uv')));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.userData.cypresses = n;
  return mesh;
}
