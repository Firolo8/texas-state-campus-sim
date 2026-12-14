// landmarks/arch.js: The Arch, the barrel-vaulted walkway through Trauth-Huffman Hall onto campus from N Guadalupe
// Street. Built from a ground-level photo (pale limestone, a deep ribbed vault, an inscribed band round the opening,
// a brick plaza running through). The hall either side is two ordinary buildings (src/passages.js splits it); this
// fills the gap between them: a facade with the big round opening at each end, the vault, the piers that line the
// walkway, and the building mass above. The band is a plain carved ring: no lettering, no logos.
//
// Local frame: x across the walkway, z along it, y up, origin on the walkway's centre at ground level.
export default function arch({ THREE, building, passage, palette, paint, mergeGeometries, material }) {
  const W = passage.width, [t0, t1] = passage.span, L = t1 - t0, H = building.h;
  const r = Math.min(W / 2 - 1.1, 4.6), s = Math.min(5.4, H - r - 2), face = 1.0; // opening radius, springing height
  const stone = '#e6dcca', vault = '#dcc8a8', rib = '#e9dfcd', band = '#d6c8ae', plaza = '#b3826c';
  const parts = [];
  const add = (g, col) => parts.push(paint(g, col));
  const box = (w, h, d, x, y, z, col) => add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), col);

  // a facade: W x H with a round-headed opening cut up from the ground, `face` metres deep
  function facade(z) {
    const sh = new THREE.Shape(); sh.moveTo(-W / 2, 0); sh.lineTo(-r, 0); sh.lineTo(-r, s);
    for (let i = 1; i <= 16; i++) { const a = Math.PI - (i / 16) * Math.PI; sh.lineTo(Math.cos(a) * r, s + Math.sin(a) * r); }
    sh.lineTo(r, 0); sh.lineTo(W / 2, 0); sh.lineTo(W / 2, H); sh.lineTo(-W / 2, H); sh.closePath();
    add(new THREE.ExtrudeGeometry(sh, { depth: face, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, z), stone);
    // the inscribed band round the opening and the impost blocks it springs from, a few cm proud of the face
    const out = z > 0 ? z + face + 0.06 : z - 0.06;
    for (let i = 0; i < 16; i++) {
      const a = (i + 0.5) / 16 * Math.PI, ch = 2 * (r + 0.6) * Math.sin(Math.PI / 32) + 0.05;
      add(new THREE.BoxGeometry(ch, 0.8, 0.12).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * (r + 0.6), s + Math.sin(a) * (r + 0.6), out), band);
    }
    for (const sx of [-1, 1]) box(1.6, 0.5, 0.2, sx * (r + 0.6), s - 0.5, out - 0.04, band);
  }
  facade(L / 2 - face);
  facade(-L / 2);

  // the vault: planks round a half-cylinder, with ribs every ~1.9 m standing proud underneath
  const inner = L - 2 * face, seg = 14;
  for (let i = 0; i < seg; i++) {
    const a = (i + 0.5) / seg * Math.PI, ch = 2 * (r + 0.2) * Math.sin(Math.PI / (2 * seg)) + 0.04;
    add(new THREE.BoxGeometry(ch, 0.4, inner).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * (r + 0.2), s + Math.sin(a) * (r + 0.2), 0), vault);
  }
  const ribs = Math.max(2, Math.round(inner / 1.9));
  for (let k = 0; k < ribs; k++) {
    const z = -inner / 2 + (k + 0.5) * inner / ribs;
    for (let i = 0; i < seg; i++) {
      const a = (i + 0.5) / seg * Math.PI, ch = 2 * (r - 0.05) * Math.sin(Math.PI / (2 * seg)) + 0.04;
      add(new THREE.BoxGeometry(ch, 0.3, 0.45).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * (r - 0.05), s + Math.sin(a) * (r - 0.05), z), rib);
    }
  }

  // piers lining the walkway up to the springing, the fill beside the vault, the mass above it, and the plaza
  const pw = W / 2 - r;
  for (const sx of [-1, 1]) {
    box(pw, s, inner, sx * (r + pw / 2), 0, 0, stone);
    box(pw + 0.4, r + 0.6, inner, sx * (r + pw / 2 + 0.2), s, 0, stone);
  }
  box(W, H - s - r - 0.5, inner, 0, s + r + 0.5, 0, stone);
  box(2 * r, 0.06, L + 6, 0, -0.02, 0, plaza);

  const geo = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g).deleteAttribute('uv')));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  const dx = Math.cos(passage.angle), dz = Math.sin(passage.angle), mid = (t0 + t1) / 2;
  mesh.position.set(passage.at[0] + dx * mid, building.base, passage.at[1] + dz * mid);
  mesh.rotation.y = Math.atan2(dx, dz); // local +z runs along the walkway
  return mesh;
}
