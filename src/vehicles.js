// vehicles.js: bikes and scooters at racks, canoes at the Sewell Park dock (content "racks" and "docks"). Walk up,
// press E to ride, E to get off. Motion is ride.js; this file draws the vehicles and hands the player a riding
// controller (player.state.ride). A vehicle you leave stays where you left it; a reload puts them all back.
//
// One merged geometry per kind, one Mesh per vehicle, one shared material. Models face -z (heading 0 = north).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { solidMaterial, paint, palette } from './look.js';
import { inside } from './geom.js';
import { step, KINDS } from './ride.js';
import { dismountSpot } from './interact.js';

const SEAT = { bike: 0.45, scooter: 0.14, canoe: -0.15 }; // how high the player's feet sit above the ground/water
const NAMES = { bike: 'bike', scooter: 'scooter', canoe: 'canoe' };

const merge = parts => mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g).deleteAttribute('uv')));
// a round bar from a to b
function bar(a, b, r, col) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
  const g = new THREE.CylinderGeometry(r, r, len, 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return paint(g, col);
}
const wheel = (z, y, r, col) => paint(new THREE.TorusGeometry(r, r * 0.13, 6, 16).rotateY(Math.PI / 2).translate(0, y, z), col);
const box = (w, h, d, x, y, z, col) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col);

export function vehicleModels() {
  const c = palette, tyre = '#262626', dark = '#3a3a3a', steel = '#b9bcc0';
  const bike = merge([
    wheel(-0.55, 0.34, 0.33, tyre), wheel(0.55, 0.34, 0.33, tyre),
    bar([0, 0.34, 0.55], [0, 0.42, 0.05], 0.025, c.bike), bar([0, 0.42, 0.05], [0, 0.92, 0.22], 0.03, c.bike), // chainstay, seat tube
    bar([0, 0.42, 0.05], [0, 0.88, -0.42], 0.03, c.bike), bar([0, 0.88, 0.2], [0, 0.88, -0.42], 0.028, c.bike), // down tube, top tube
    bar([0, 0.34, -0.55], [0, 1.02, -0.45], 0.025, steel), bar([-0.26, 1.04, -0.43], [0.26, 1.04, -0.43], 0.022, dark), // fork, handlebar
    box(0.14, 0.05, 0.26, 0, 0.97, 0.24, dark), // seat
  ]);
  const scooter = merge([
    wheel(-0.36, 0.1, 0.1, tyre), wheel(0.36, 0.1, 0.1, tyre),
    box(0.17, 0.05, 0.78, 0, 0.15, 0, c.scooter), bar([0, 0.15, -0.38], [0, 1.0, -0.44], 0.025, steel),
    bar([-0.24, 1.0, -0.44], [0.24, 1.0, -0.44], 0.022, dark),
  ]);
  // canoe: the lower half of a long, squashed sphere (outside), an inside skin facing up, a rim and two seats
  const hull = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.42, 0.34, 2.3);
  const inner = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.38, 0.3, 2.22).toNonIndexed();
  const p = inner.attributes.position, n = inner.attributes.normal; // flip it so its faces show from above
  for (let i = 0; i < p.count; i += 3) for (const a of [p, n]) for (let k = 0; k < a.itemSize; k++) { const t = a.getComponent(i, k); a.setComponent(i, k, a.getComponent(i + 2, k)); a.setComponent(i + 2, k, t); }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  const canoe = merge([
    paint(hull.translate(0, 0.3, 0), c.canoe), paint(inner.translate(0, 0.31, 0), '#9c6a2c'),
    paint(new THREE.TorusGeometry(1, 0.03, 4, 32).rotateX(Math.PI / 2).scale(0.42, 1, 2.3).translate(0, 0.31, 0), '#7a5326'),
    box(0.74, 0.04, 0.2, 0, 0.22, 0.85, '#7a5326'), box(0.74, 0.04, 0.2, 0, 0.22, -0.85, '#7a5326'),
  ]);
  return { bike, scooter, canoe };
}

// world: { heightAt, buildings (grid of { rings, top }), onWater(x, z) }
export function buildVehicles({ content, heightAt, buildings, onWater, onPath = () => false, player }) {
  const material = solidMaterial(), models = vehicleModels(), group = new THREE.Group(), list = [], warnings = [];
  group.name = 'vehicles';
  const inFootprint = (x, z) => buildings.grid.at(x, z).some(b => inside(b.rings, x, z));
  const blocked = (x, z, r) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => inFootprint(x + a, z + b));
  // bikes and scooters: water under a road or path is a bridge, so it counts as land; canoes use the plain water test
  const wet = (x, z) => onWater(x, z) && !onPath(x, z);
  const landWorld = { heightAt, blocked, onWater: wet }, waterWorld = { heightAt, blocked, onWater };

  const add = (kind, x, z, heading) => {
    const mesh = new THREE.Mesh(models[kind], material);
    mesh.name = `vehicle:${kind}`;
    const v = { id: list.length, kind, x, z, heading, speed: 0, mesh };
    list.push(v); group.add(mesh); place(v);
  };
  const place = v => {
    v.mesh.position.set(v.x, heightAt(v.x, v.z) + (v.kind === 'canoe' ? 0.05 : 0), v.z);
    v.mesh.rotation.y = v.heading;
  };
  // facing `angle` (atan2(dz, dx)) as a heading: forward = (-sin h, -cos h) = (cos a, sin a)
  const headingOf = a => Math.atan2(-Math.cos(a), -Math.sin(a));

  for (const r of content.racks || []) {
    const kinds = [...Array(r.bikes).fill('bike'), ...Array(r.scooters).fill('scooter')], h = headingOf(r.angle);
    const sx = -Math.sin(r.angle), sz = Math.cos(r.angle); // along the rack, across the vehicles
    kinds.forEach((k, i) => { const o = (i - (kinds.length - 1) / 2) * 1.0; add(k, r.at[0] + sx * o, r.at[1] + sz * o, h); });
  }
  const dockParts = [];
  for (const d of content.docks || []) {
    const h = headingOf(d.angle), sx = -Math.sin(d.angle), sz = Math.cos(d.angle), dx = Math.cos(d.angle), dz = Math.sin(d.angle);
    for (let i = 0; i < d.canoes; i++) {
      const o = (i - (d.canoes - 1) / 2) * 3, x = d.at[0] + sx * o, z = d.at[1] + sz * o;
      if (onWater(x, z)) add('canoe', x, z, h); else warnings.push(`dock canoe ${i} at ${x.toFixed(1)},${z.toFixed(1)} is not on water; skipped`);
    }
    // a small wooden landing from the bank out to the canoes
    const L = 6, cx = d.at[0] - dx * (L / 2 + 0.5), cz = d.at[1] - dz * (L / 2 + 0.5), y = Math.max(heightAt(cx, cz), heightAt(d.at[0], d.at[1])) + 0.25;
    dockParts.push(paint(new THREE.BoxGeometry(2.4, 0.2, L).rotateY(-d.angle - Math.PI / 2).translate(cx, y, cz), '#8a6a48'));
  }
  if (dockParts.length) group.add(new THREE.Mesh(merge(dockParts), material));

  // ---- riding
  let riding = null;
  const st = player.state;
  const landFree = (x, z) => !wet(x, z) && !blocked(x, z, 0.4);
  const spotFor = v => dismountSpot(v.x, v.z, v.heading, landFree);
  const seat = v => { player.pos.set(v.x, heightAt(v.x, v.z) + SEAT[v.kind], v.z); st.yaw = v.heading; };
  const controller = v => ({
    update(dt, input) {
      const n = step(v, input, dt, KINDS[v.kind], v.kind === 'canoe' ? waterWorld : landWorld);
      v.x = n.x; v.z = n.z; v.heading = n.heading; v.speed = n.speed;
      place(v); seat(v);
      // the camera swings round behind the vehicle while it moves
      const d = Math.atan2(Math.sin(v.heading - st.camYaw), Math.cos(v.heading - st.camYaw));
      st.camYaw += d * Math.min(1, dt * 2.5 * Math.min(1, Math.abs(v.speed) / 3));
    },
    getOff() {
      const s = spotFor(v);
      if (!s) return; // nowhere safe (boxed in, or mid-river in a canoe): stay on
      v.speed = 0; riding = null; st.ride = null; player.modes.exit(); player.go(s[0], s[1]);
    },
    prompt() {
      if (spotFor(v)) return v.kind === 'canoe' ? 'E: get out of canoe' : 'E: get off';
      return v.kind === 'canoe' ? 'Paddle to the bank to get out' : '';
    },
  });
  for (const v of list) {
    player.interactables.push({
      get x() { return v.x; }, get z() { return v.z; },
      prompt: v.kind === 'canoe' ? 'E: get in canoe' : `E: ride ${NAMES[v.kind]}`,
      enabled: () => riding === null,
      use() { riding = v; st.ride = controller(v); player.modes.enter(v.kind, { id: v.id }); seat(v); },
    });
  }

  let triangles = 0;
  group.traverse(o => { if (o.isMesh) { const g = o.geometry; triangles += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  return {
    group, list, warnings, onWater, inFootprint,
    get riding() { return riding; },
    // debug/checker: get off wherever the vehicle is (no safety checks), and move a vehicle nobody rides
    reset() { if (!riding) return; riding.speed = 0; riding = null; st.ride = null; player.modes.exit(); },
    put(id, x, z, heading) { const v = list[id]; if (!v || v === riding) return false; Object.assign(v, { x, z, heading, speed: 0 }); place(v); return true; },
    stats: { vehicles: list.length, drawCalls: group.children.length, triangles: Math.round(triangles) },
  };
}
