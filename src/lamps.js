// lamps.js: the lamp posts (placed by lamp-places.js), all in one InstancedMesh: a dark tapered post, an arm
// reaching over the path and a warm lamp head. Each post's top is a lasso anchor.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { palette, solidMaterial, paint } from './look.js';
import { placeLamps, LAMPS } from './lamp-places.js';

function lampGeometry() {
  const H = LAMPS.height, post = palette.lampPost;
  const geos = [ // about 40 triangles: there are well over a thousand of these
    paint(new THREE.CylinderGeometry(0.06, 0.1, H, 5, 1, true).translate(0, H / 2, 0), post),
    paint(new THREE.BoxGeometry(0.06, 0.06, 0.75).translate(0, H - 0.12, -0.36), post), // arm, toward -z (forward)
    paint(new THREE.ConeGeometry(0.2, 0.22, 6, 1, true).translate(0, H - 0.26, -0.7), post), // shade
    paint(new THREE.OctahedronGeometry(0.13).translate(0, H - 0.42, -0.7), palette.lampHead), // glow
  ].map(g => (g.index ? g.toNonIndexed() : g));
  for (const g of geos) g.deleteAttribute('uv');
  return mergeGeometries(geos);
}

// paths, isFree(x, z) -> { group, anchors: [{ x, y, z, kind: 'lamp' }], stats }
export function buildLamps(paths, isFree, heightAt) {
  const pts = placeLamps(paths, isFree), geo = lampGeometry(), group = new THREE.Group(), anchors = [];
  group.name = 'lamps';
  if (pts.length) {
    const mesh = new THREE.InstancedMesh(geo, solidMaterial(), pts.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    pts.forEach(([x, z, yaw], i) => {
      const y = heightAt(x, z);
      m4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, yaw), one);
      mesh.setMatrixAt(i, m4);
      anchors.push({ x, y: y + LAMPS.anchor, z, kind: 'lamp' });
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  const triangles = pts.length * geo.attributes.position.count / 3;
  return { group, anchors, stats: { lamps: pts.length, drawCalls: group.children.length, triangles } };
}
