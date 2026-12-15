// player.js: a simple character and a third-person camera.
//
// - WASD / arrows to walk (relative to where the camera looks), Shift to sprint, Space to jump, hold C to charge a
//   pounce and release to leap, hold Q to lasso the target the reticle marks (swing while held, release to let go).
//   Click the canvas for pointer lock, then the mouse turns the camera. Nothing needs the mouse.
// - Modes 'pounce' and 'fall' fly (air.js): walls stop you, you land on a roof or the ground, then you're on foot.
// - Collision is 2D against building footprints (cheap, exact enough), plus terrain height from heightAt(), so the
//   player walks on the same surface the GPU draws.
// - The step phase advances by distance walked, not by time, so the feet never slide whatever the speed.
// - The camera sits over the shoulder at ~4.5 m and pulls in when a building or the ground is in the way (a short
//   march along the view ray against the same footprints), snapping in fast and easing back out.
// Replace the capsule with your own character; keep the distance-driven phase.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { palette, solidMaterial, paint } from './look.js';
import { inside, closest } from './geom.js';
import { surfaceAt } from './surface.js';
import { createModes } from './modes.js';
import { nearest, edge } from './interact.js';
import { flyStep } from './air.js';
import { charge, launch, canPounce } from './pounce.js';
import { petWorld } from './pet-brain.js';
import { newLasso, lassoStep } from './lasso.js';
import { pickTarget, roofEdge, clearLine } from './lasso-aim.js';

const EMPTY_INDEX = { cell: 16, at: () => [] };
const R = 0.35, WALK = 4.2, SPRINT = 9, STRIDE = 1.5, DIST = 4.5, EYE = 1.55;

// anchors: a lasso-aim.js index of lamp and tree anchors (optional)
export function createPlayer({ camera, dom, heightAt, buildings, anchors = null }) {
  const pos = new THREE.Vector3(0, heightAt(0, 0), 0);
  const st = { yaw: 0, camYaw: 0, camPitch: -0.18, vy: 0, ground: true, phase: 0, camDist: DIST, sprint: false, charge: 0, flight: null, lasso: newLasso(), target: null, aimIn: 0 };
  const clear = clearLine(buildings.grid), view = new THREE.Vector3();
  const air = petWorld(buildings.grid, heightAt, () => false); // walls and roofs for flying, as the bobcat sees them
  const keys = new Set();
  // movement modes and E: the world fills `interactables` ({ x, z, prompt, use(), enabled?() }); while riding, a
  // controller in st.ride moves the player ({ update(dt, input), getOff(), prompt() }), set by whoever entered the mode
  const modes = createModes(), pressE = edge(), interactables = [];

  // character: body + head + a pack on the back (shows facing) merged into one mesh; two feet animate with the phase
  const mat = solidMaterial();
  const body = new THREE.Mesh(mergeGeometries([
    paint(new THREE.CapsuleGeometry(0.3, 0.75, 4, 10).translate(0, 0.95, 0), palette.body),
    paint(new THREE.SphereGeometry(0.22, 12, 8).translate(0, 1.68, 0), palette.body),
    paint(new THREE.BoxGeometry(0.4, 0.45, 0.2).translate(0, 1.15, 0.3), palette.accent),
  ]), mat);
  const foot = () => new THREE.Mesh(paint(new THREE.BoxGeometry(0.16, 0.12, 0.3), palette.accent), mat);
  const feet = [foot(), foot()];
  const rig = new THREE.Group();
  rig.add(body, ...feet);

  // ---- input
  addEventListener('keydown', e => { keys.add(e.code); if (e.code === 'Space' && st.ground && modes.current === 'foot') { st.vy = 5; st.ground = false; } });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  dom.addEventListener('click', () => dom.requestPointerLock?.());
  addEventListener('mousemove', e => {
    if (document.pointerLockElement !== dom) return;
    st.camYaw -= e.movementX * 0.0025;
    st.camPitch = Math.min(0.9, Math.max(-1.2, st.camPitch - e.movementY * 0.0025));
  });

  // ---- collision: push the circle out of nearby footprint edges (only below the roof)
  const near = (x, z) => { const s = new Set(); for (const [a, b] of [[R, R], [-R, R], [R, -R], [-R, -R]]) for (const r of buildings.grid.at(x + a, z + b)) s.add(r); return s; };
  function collide() {
    for (const b of near(pos.x, pos.z)) {
      if (pos.y > b.top - 0.2 || pos.y + 1.8 < b.base - 2) continue;
      let best = null;
      for (const r of b.rings) for (let i = 0; i < r.length; i++) {
        const c = closest(pos.x, pos.z, ...r[i], ...r[(i + 1) % r.length]);
        if (!best || c[2] < best[2]) best = c;
      }
      if (!best) continue;
      const d = Math.sqrt(best[2]), into = inside(b.rings, pos.x, pos.z);
      if (!into && d >= R) continue;
      const nx = (pos.x - best[0]) / (d || 1), nz = (pos.z - best[1]) / (d || 1), s = into ? -1 : 1; // inside: out past the nearest edge
      pos.x = best[0] + nx * s * R; pos.z = best[1] + nz * s * R;
    }
  }
  const solid = (x, y, z) => y < heightAt(x, z) + 0.25 || [...buildings.grid.at(x, z)].some(b => y < b.top + 0.7 && y > b.base - 3 && inside(b.rings, x, z));

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();
  function update(dt) {
    dt = Math.min(dt, 0.05);
    fwd.set(-Math.sin(st.camYaw), 0, -Math.cos(st.camYaw)); right.set(-fwd.z, 0, fwd.x);
    move.set(0, 0, 0);
    const flying = modes.current === 'pounce' || modes.current === 'fall' || modes.current === 'swing';
    if (pressE(keys.has('KeyE')) && !flying) { if (st.ride) st.ride.getOff(); else nearest(interactables, pos.x, pos.z)?.use(); }
    const onFoot = modes.current === 'foot' || !st.ride; // after E: getting on or off changes it this frame
    api.prompt = flying ? '' : onFoot ? nearest(interactables, pos.x, pos.z)?.prompt || '' : st.ride.prompt();

    // pounce: hold C on the ground to crouch and charge, release to leap
    const holdC = keys.has('KeyC') && canPounce(modes.current, st.ground);
    if (!holdC && st.charge > 0 && canPounce(modes.current, st.ground)) {
      st.flight = launch(st.charge, st.camYaw); st.yaw = st.camYaw; // leap where the camera looks
      st.ground = false; st.vy = 0; modes.enter('pounce');
    }
    st.charge = charge(st.charge, holdC, dt);
    const x0 = pos.x, z0 = pos.z;

    // lasso: on foot or in the air (never riding). The target is re-chosen 10 times a second while the rope is home.
    const canLasso = !st.ride && ['foot', 'pounce', 'fall', 'swing'].includes(modes.current);
    if (!canLasso) { st.lasso = newLasso(); st.target = null; }
    else {
      const fresh = keys.has('KeyQ') && !st.lasso.wasHeld; // a new press always aims at what you see now
      const home = st.lasso.state === 'idle' || st.lasso.state === 'reel'; // free to throw (again)
      if (home && ((st.aimIn -= dt) <= 0 || fresh)) {
        st.aimIn = 0.1;
        const eye = { x: pos.x, y: pos.y + EYE, z: pos.z }, cp = Math.cos(st.camPitch); // where the camera looks (this frame's)
        view.set(-Math.sin(st.camYaw) * cp, Math.sin(st.camPitch), -Math.cos(st.camYaw) * cp);
        st.target = pickTarget(anchors || EMPTY_INDEX, eye, view, clear, roofEdge(buildings.grid, eye, view, pos.y));
      }
      const pump = { x: 0, z: 0 };
      if (keys.has('KeyW') || keys.has('ArrowUp')) { pump.x += fwd.x; pump.z += fwd.z; }
      if (keys.has('KeyS') || keys.has('ArrowDown')) { pump.x -= fwd.x; pump.z -= fwd.z; }
      if (keys.has('KeyD') || keys.has('ArrowRight')) { pump.x += right.x; pump.z += right.z; }
      if (keys.has('KeyA') || keys.has('ArrowLeft')) { pump.x -= right.x; pump.z -= right.z; }
      const pl = Math.hypot(pump.x, pump.z); if (pl) { pump.x /= pl; pump.z /= pl; }
      const v = st.flight || { vx: 0, vy: st.vy, vz: 0 };
      const r = lassoStep(st.lasso, { x: pos.x, y: pos.y, z: pos.z, ...v }, { held: keys.has('KeyQ'), target: st.target, pump, facing: { x: fwd.x, z: fwd.z } }, dt, air);
      st.lasso = r.lasso;
      if (st.lasso.state !== 'idle' && st.lasso.state !== 'reel') st.target = null; // the reticle hides while the rope is out
      if (r.mode === 'swing') { st.charge = 0; modes.enter('swing'); }
      if (modes.current === 'swing') {
        pos.set(r.body.x, r.body.y, r.body.z); collide();
        st.flight = { vx: r.body.vx, vy: r.body.vy, vz: r.body.vz }; st.ground = false;
        if (Math.hypot(r.body.vx, r.body.vz) > 0.5) st.yaw = Math.atan2(-r.body.vx, -r.body.vz); // face the way you swing
      }
      if (r.mode === 'fall') { st.flight = { vx: r.body.vx, vy: r.body.vy, vz: r.body.vz }; modes.enter('fall'); }
      if (r.mode === 'foot') { pos.set(r.body.x, r.body.y, r.body.z); st.flight = null; st.vy = 0; st.ground = true; modes.exit(); }
    }
    if (!onFoot) {
      const axis = (a, b) => (keys.has(a[0]) || keys.has(a[1]) ? 1 : 0) - (keys.has(b[0]) || keys.has(b[1]) ? 1 : 0);
      st.ride.update(dt, { forward: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), steer: axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) });
      st.sprint = false; st.ground = true; st.vy = 0;
    } else if (modes.current === 'swing') { /* the lasso moved you */ }
    else if (modes.current === 'pounce' || modes.current === 'fall') fly();
    else walk();
    function fly() { // in the air: a little steering from WASD, walls stop you, land on a roof or the ground
      const f = st.flight;
      if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(fwd);
      if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(fwd);
      if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);
      if (move.lengthSq() > 0) { move.normalize().multiplyScalar(2 * dt); f.vx += move.x; f.vz += move.z; }
      const b = flyStep({ x: pos.x, y: pos.y, z: pos.z, ...f }, dt, air);
      pos.set(b.x, b.y, b.z); collide();
      st.flight = { vx: b.vx, vy: b.vy, vz: b.vz }; st.sprint = false;
      if (b.landed) { st.flight = null; st.ground = true; st.vy = 0; modes.exit(); }
    }
    function walk() { // on foot: the original walking, collision and gravity
      if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(fwd);
      if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(fwd);
      if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);
      st.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar((st.sprint ? SPRINT : WALK) * (st.charge > 0 ? 0.5 : 1) * dt); // crouched: half speed
        pos.add(move);
        const want = Math.atan2(-move.x, -move.z); // turn toward where it walks
        st.yaw += Math.atan2(Math.sin(want - st.yaw), Math.cos(want - st.yaw)) * Math.min(1, dt * 12);
      }
      collide();
      const g = surfaceAt(pos.x, pos.z, pos.y, heightAt, buildings.grid); // a roof you are on, else the terrain
      st.vy -= 14 * dt; pos.y += st.vy * dt;
      if (pos.y <= g) { pos.y = g; st.vy = 0; st.ground = true; }
      else if (st.ground && pos.y - g < 0.4 && st.vy <= 0) pos.y = g; // stick to downhill slopes
      else st.ground = false; // off a ledge or falling: in the air (no jump, no pounce)
    }

    // step phase by distance: one full cycle per two strides
    const moved = Math.hypot(pos.x - x0, pos.z - z0);
    st.phase = (st.phase + moved / (STRIDE * (st.sprint ? 1.6 : 1) * 2)) % 1;
    const swing = onFoot && !flying && st.ground ? Math.sin(st.phase * Math.PI * 2) * Math.min(1, moved / dt / WALK) : 0; // riding: feet still
    rig.position.copy(pos);
    rig.rotation.y = st.yaw;
    body.position.y = st.ground && onFoot ? Math.abs(swing) * 0.05 : 0;
    body.scale.y = 1 - 0.3 * st.charge; // crouch while charging a pounce
    feet.forEach((f, i) => { const s = i ? swing : -swing; f.position.set(i ? 0.13 : -0.13, 0.06 + Math.max(0, s) * 0.12, -s * 0.32); });

    // camera: orbit the pivot, pull in when blocked
    const pivot = new THREE.Vector3(pos.x, pos.y + EYE, pos.z);
    const dir = new THREE.Vector3(Math.sin(st.camYaw) * Math.cos(st.camPitch), -Math.sin(st.camPitch), Math.cos(st.camYaw) * Math.cos(st.camPitch));
    const want = DIST * (st.sprint ? 1.12 : 1);
    let free = want;
    for (let t = 0.3; t <= want; t += 0.25) { const p = pivot.clone().addScaledVector(dir, t); if (solid(p.x, p.y, p.z)) { free = Math.max(0.3, t - 0.3); break; } }
    st.camDist = free < st.camDist ? free : st.camDist + (free - st.camDist) * Math.min(1, dt * 3);
    camera.position.copy(pivot).addScaledVector(dir, st.camDist);
    rig.visible = st.camDist > 1.2; // pressed against a wall: don't fill the screen with the back of the character
    camera.lookAt(pivot);
    const fov = (camera.aspect < 1 ? 75 : 55) + (st.sprint && moved > 0 ? 4 : 0);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
  }

  const api = {
    rig, pos, state: st, update, modes, interactables, prompt: '',
    get flight() { return st.flight; },
    get lasso() { return st.lasso; },
    get lassoTarget() { return st.target; },
    roofUnder: () => buildings.grid.at(pos.x, pos.z).find(b => Math.abs(b.top - pos.y) < 0.1 && inside(b.rings, pos.x, pos.z)) || null,
    reset() { st.charge = 0; st.flight = null; st.vy = 0; st.ground = true; st.lasso = newLasso(); st.target = null; st.aimIn = 0; if (!st.ride) modes.exit(); }, // back on foot (checker)
    go(x, z) { pos.set(x, heightAt(x, z), z); st.vy = 0; },
    look(yaw, pitch = st.camPitch) { st.camYaw = yaw; st.camPitch = pitch; },
  };
  return api;
}
