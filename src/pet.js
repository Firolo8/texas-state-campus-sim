// pet.js: the bobcat. An original cartoon bobcat on all fours (no name, nothing like the mascot costume): tawny coat
// with dark spots, cream belly and muzzle, black-tipped ear tufts, a short bobbed tail. It follows you (pet-brain.js),
// sits when you stop, keeps up when you ride, and rides at the bow of your canoe.
//
// One merged mesh for the body (head, ears, tail, spots) and one shared leg geometry drawn four times: 5 draw calls.
// Legs swing by distance travelled, like the player's feet, so they never slide.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { solidMaterial, paint, palette } from './look.js';
import { newPet, petStep, reappear, petLeap, petWorld } from './pet-brain.js';

const HIP = new THREE.Vector3(0, 0.3, 0.3); // the body pivots here (sitting tips it up about the hips)
const LEG = 0.3, STRIDE = 0.45;
const merge = parts => mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g).deleteAttribute('uv')));
const ball = (r, [x, y, z], col, s = [1, 1, 1]) => paint(new THREE.IcosahedronGeometry(r, 1).scale(...s).translate(x, y, z), col);
const cone = (r, h, [x, y, z], col, rz = 0, rx = 0) => paint(new THREE.ConeGeometry(r, h, 6).rotateX(rx).rotateZ(rz).translate(x, y, z), col);

export function bobcatModel() {
  const { petCoat: coat, petSpots: spot, petCream: cream, petDark: dark } = palette;
  const parts = [
    ball(1, [0, 0.42, 0.05], coat, [0.2, 0.19, 0.38]), // body
    ball(1, [0, 0.37, 0.05], cream, [0.17, 0.15, 0.33]), // belly showing underneath
    ball(0.12, [0, 0.45, -0.28], cream), // chest
    ball(0.17, [0, 0.63, -0.38], coat), // head (big: cartoon)
    ball(1, [0, 0.575, -0.53], cream, [0.095, 0.07, 0.08]), // muzzle
    ball(0.028, [0, 0.61, -0.6], dark), // nose
    ball(0.026, [0.07, 0.68, -0.525], dark), ball(0.026, [-0.07, 0.68, -0.525], dark), // eyes
    cone(0.06, 0.15, [0.1, 0.79, -0.36], coat, -0.25), cone(0.06, 0.15, [-0.1, 0.79, -0.36], coat, 0.25), // ears
    cone(0.016, 0.1, [0.125, 0.89, -0.36], dark, -0.25), cone(0.016, 0.1, [-0.125, 0.89, -0.36], dark, 0.25), // tufts
    cone(0.05, 0.13, [0.16, 0.55, -0.4], cream, -Math.PI / 2 - 0.5), cone(0.05, 0.13, [-0.16, 0.55, -0.4], cream, Math.PI / 2 + 0.5), // cheek ruffs
    paint(new THREE.IcosahedronGeometry(1, 1).scale(0.05, 0.05, 0.12).rotateX(-0.7).translate(0, 0.55, 0.45), coat), // bobbed tail, cocked up
    ball(0.036, [0, 0.62, 0.535], dark), // its black tip
  ];
  // spots: small dark dots on the back and flanks, set on the body's surface
  for (const [a, b] of [[0.3, 0.6], [-0.3, 0.6], [0.9, 0.2], [-0.9, 0.2], [0.6, -0.2], [-0.6, -0.2], [1.2, 0.5], [-1.2, 0.5]]) {
    const n = new THREE.Vector3(Math.sin(a), Math.cos(a), b).normalize();
    parts.push(ball(0.032, [n.x * 0.2, 0.42 + n.y * 0.19, 0.05 + n.z * 0.38], spot, [1, 0.6, 1]));
  }
  const body = merge(parts).translate(-HIP.x, -HIP.y, -HIP.z);
  const leg = merge([
    paint(new THREE.CylinderGeometry(0.04, 0.045, LEG, 6).translate(0, -LEG / 2, 0), coat),
    ball(1, [0, -LEG, -0.02], coat, [0.06, 0.045, 0.075]), // big paws
  ]);
  return { body, leg };
}

// world parts: heightAt, buildings (grid of { rings, base, top }), onWater, onPath
export function createPet({ player, vehicles, heightAt, buildings, onWater, onPath = () => false }) {
  const material = solidMaterial(), { body: bodyGeo, leg: legGeo } = bobcatModel();
  const group = new THREE.Group(), body = new THREE.Mesh(bodyGeo, material);
  group.name = 'pet'; body.position.copy(HIP); group.add(body);
  const LEGS = [[0.1, -0.22], [-0.1, -0.22], [0.1, 0.28], [-0.1, 0.28]]; // [x, z] where each leg meets the body
  const legs = LEGS.map(() => { const m = new THREE.Mesh(legGeo, material); group.add(m); return m; });

  const world = petWorld(buildings.grid, heightAt, (x, z) => onWater(x, z) && !onPath(x, z));
  const p = player.pos;
  let pet = newPet(p.x, p.z + 2.5, p.y), prev = [p.x, p.z], phase = 0, wasCanoe = false, wasLeap = false, sit = 0;
  const attach = new THREE.Vector3();

  function update(dt) {
    dt = Math.min(dt, 0.05);
    const vx = (p.x - prev[0]) / dt, vz = (p.z - prev[1]) / dt; prev = [p.x, p.z];
    // swinging on the lasso or flying after letting go: the bobcat runs along the ground (or roof) under you rather
    // than coming up into the air to you
    const aloft = player.modes.current === 'swing' || player.modes.current === 'fall';
    const me = { x: p.x, z: p.z, y: aloft ? world.surface(p.x, p.z, p.y) : p.y, yaw: player.state.yaw, vx, vz };
    const x0 = pet.x, z0 = pet.z;
    const canoe = player.modes.current === 'canoe' && vehicles.riding;
    if (canoe) { // ride at the bow, sitting, facing forward
      const v = vehicles.riding;
      pet = { ...pet, x: v.x - Math.sin(v.heading) * 1.35, z: v.z - Math.cos(v.heading) * 1.35, y: v.mesh.position.y + 0.12, heading: v.heading, speed: 0, state: 'sit' };
    } else if (wasCanoe) pet = reappear(pet, me, world); // hop out with you
    else if (player.modes.current === 'pounce') pet = petLeap(pet, me, world); // leap with you
    else if (wasLeap) pet = reappear(pet, me, world); // land beside you: dry, on your level
    else pet = petStep(pet, me, dt, world);
    wasCanoe = !!canoe; wasLeap = player.modes.current === 'pounce';

    // pose: sitting eases in and out; legs swing by distance travelled
    sit += ((pet.state === 'sit' ? 1 : 0) - sit) * Math.min(1, dt * 8);
    const moved = canoe ? 0 : Math.hypot(pet.x - x0, pet.z - z0);
    phase = (phase + moved / (STRIDE * 2)) % 1;
    const swing = Math.sin(phase * Math.PI * 2) * Math.min(1, moved / dt / 2) * (1 - sit);
    group.position.set(pet.x, pet.y, pet.z);
    group.rotation.y = pet.heading;
    const leap = pet.state === 'leap' ? 1 : 0, rising = leap && (player.flight?.vy ?? 0) > 0;
    body.rotation.x = sit * 0.42 + leap * (rising ? -0.25 : 0.25); // nose up on the way up, down on the way down
    body.position.set(0, HIP.y - sit * 0.1 + Math.abs(swing) * 0.03, HIP.z);
    body.updateMatrix();
    legs.forEach((leg, i) => {
      const [lx, lz] = LEGS[i], front = i < 2;
      attach.set(lx, 0.32 - HIP.y, lz - HIP.z).applyMatrix4(body.matrix); // where the leg meets the (posed) body
      leg.position.copy(attach);
      if (leap) { leg.rotation.x = front ? 0.9 : -0.9; leg.scale.y = 1; return; } // stretched out: front reach, hind push
      if (front) { leg.rotation.x = swing * (i % 2 ? 0.5 : -0.5); leg.scale.y = Math.max(0.3, attach.y / LEG); }
      else { leg.rotation.x = swing * (i % 2 ? -0.5 : 0.5) + sit * 1.5; leg.scale.y = 1 - sit * 0.45; } // hind legs tuck under to sit
    });
  }

  let triangles = 0;
  for (const g of [bodyGeo, legGeo, legGeo, legGeo, legGeo]) triangles += g.attributes.position.count / 3;
  return {
    group, update,
    get state() { return pet.state; },
    get pos() { return { x: pet.x, y: pet.y, z: pet.z }; },
    stats: { drawCalls: 5, triangles: Math.round(triangles) },
  };
}
