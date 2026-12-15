// lasso.js: the lasso's light physics, as one state machine. Pure: tests/js/lasso.test.mjs.
//
//   idle  --Q pressed, target-->  throw  --loop arrives-->  swing (lamp, tree) | pull (roof edge)
//   idle  --Q pressed, no target-->  miss  --lands-->  reel  --loop back in hand-->  idle
//   swing --Q released-->  reel (mode 'fall': you fly on with your velocity); a fresh press while reeling throws again
//   pull  --over the edge-->  idle (mode 'foot', standing on the roof)
//
// The throw: the loop flies a ballistic arc that reaches the target in clamp(d / 28, 0.25, 0.8) s. The swing: a
// pendulum on a rope from your hand; the rope first reels in to 3/4 of the gap (a yank that lifts you off the ground),
// gravity and pumping (WASD) move you, the rope holds you on its sphere, the ground holds you up and walls stop you.
// The pull-up: the rope reels you to just under the edge, then you climb over onto the roof (it finishes even if you
// let go of Q, so a half-done climb never drops you).
//
// body: the player's feet { x, y, z, vx, vy, vz }; the rope leaves the hand, LASSO.hand above the feet.
// input: { held (Q), target ({ x, y, z, kind, building? } or null), pump ({ x, z }, camera-relative WASD), facing }
// world: { surface(x, z, y), blocked(x, z, y) } as for air.js
import { G } from './air.js';
import { inside } from './geom.js';

export const LASSO = { speed: 28, minT: 0.25, maxT: 0.8, minLen: 2.5, pump: 3, reel: 20, yank: 8, pullSpeed: 6, over: 0.35, hand: 1.4, missFly: 1.5, maxSpeed: 30 };

export const newLasso = () => ({ state: 'idle', wasHeld: false, loop: null });
export const swingFrom = (anchor, length) => ({ state: 'swing', wasHeld: true, loop: { ...anchor }, anchor, length, goal: length });

const handOf = b => ({ x: b.x, y: b.y + LASSO.hand, z: b.z });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function lassoStep(L, body, input, dt, world) {
  const pressed = input.held && !L.wasHeld, wasHeld = input.held;
  const hand = handOf(body);
  switch (L.state) {
    case 'idle': {
      if (!pressed) return { lasso: { ...L, wasHeld }, body, mode: null };
      const t = input.target;
      if (t) {
        const dx = t.x - hand.x, dy = t.y - hand.y, dz = t.z - hand.z, T = clamp(Math.hypot(dx, dy, dz) / LASSO.speed, LASSO.minT, LASSO.maxT);
        return { lasso: { state: 'throw', wasHeld, target: t, from: hand, v: { x: dx / T, y: dy / T + G * T / 2, z: dz / T }, t: 0, T, loop: hand }, body, mode: null };
      }
      // a miss: a lob ahead that falls short
      const f = input.facing;
      return { lasso: { state: 'miss', wasHeld, from: hand, v: { x: f.x * 14, y: 5, z: f.z * 14 }, t: 0, loop: hand }, body, mode: null };
    }
    case 'throw': case 'miss': {
      const t = L.t + dt, { from, v } = L;
      const at = s => ({ x: from.x + v.x * s, y: from.y + v.y * s - G * s * s / 2, z: from.z + v.z * s });
      if (L.state === 'throw' && t >= L.T) { // arrived
        const tg = L.target;
        if (tg.kind === 'roof') { const P = startPull(L, tg, body, wasHeld); return { lasso: P, body, mode: P.drop ? null : 'swing' }; }
        const gap = Math.hypot(tg.x - hand.x, tg.y - hand.y, tg.z - hand.z);
        // reel in to 3/4 of the gap, but short enough that your feet clear the ground under the anchor by 0.6 m
        const clearance = tg.y - world.surface(tg.x, tg.z, tg.y - 0.5) - LASSO.hand - 0.6;
        return { lasso: { state: 'swing', wasHeld, loop: { x: tg.x, y: tg.y, z: tg.z }, anchor: tg, length: gap, goal: Math.max(LASSO.minLen, Math.min(gap * 0.75, clearance)) }, body, mode: 'swing' };
      }
      if (L.state === 'throw' && !input.held) return { lasso: { state: 'reel', wasHeld, loop: at(t) }, body, mode: null }; // let go mid-throw
      const loop = at(t);
      if (L.state === 'miss') { // it falls short, lands on the ground, and gets reeled back
        const g = world.surface(loop.x, loop.z, loop.y);
        if (loop.y <= g || t >= LASSO.missFly) return { lasso: { state: 'reel', wasHeld, loop: { ...loop, y: Math.max(loop.y, g) } }, body, mode: null };
      }
      return { lasso: { ...L, wasHeld, t, loop }, body, mode: null };
    }
    case 'reel': {
      if (pressed) return lassoStep({ state: 'idle', wasHeld: false, loop: null }, body, input, dt, world); // chain: the loop snaps home and flies again
      const dx = hand.x - L.loop.x, dy = hand.y - L.loop.y, dz = hand.z - L.loop.z, d = Math.hypot(dx, dy, dz), s = LASSO.reel * dt;
      if (d <= Math.max(0.5, s)) return { lasso: { state: 'idle', wasHeld, loop: null }, body, mode: null };
      return { lasso: { ...L, wasHeld, loop: { x: L.loop.x + dx / d * s, y: L.loop.y + dy / d * s, z: L.loop.z + dz / d * s } }, body, mode: null };
    }
    case 'swing': return swingStep(L, body, input, dt, world, wasHeld);
    case 'pull': return pullStep(L, body, dt, world, wasHeld);
  }
  return { lasso: { ...L, wasHeld }, body, mode: null };
}

function swingStep(L, body, input, dt, world, wasHeld) {
  if (!input.held) return { lasso: { state: 'reel', wasHeld, loop: L.loop }, body, mode: 'fall' }; // let go: fly on
  let { x, y, z, vx, vy, vz } = body;
  const length = Math.max(L.goal, L.length - LASSO.yank * dt), reeling = length > L.goal;
  vy -= G * dt;
  vx += input.pump.x * LASSO.pump * dt; vz += input.pump.z * LASSO.pump * dt;
  const sp = Math.hypot(vx, vy, vz);
  if (sp > LASSO.maxSpeed) { vx *= LASSO.maxSpeed / sp; vy *= LASSO.maxSpeed / sp; vz *= LASSO.maxSpeed / sp; }
  let ny = y + vy * dt, nx = x + vx * dt, nz = z + vz * dt;
  // the rope: the hand stays within `length` of the anchor; outward speed along the rope is lost (and while it is
  // still reeling in, the rope pulls you in at the yank speed)
  const a = L.anchor, rx = nx - a.x, ry = ny + LASSO.hand - a.y, rz = nz - a.z, d = Math.hypot(rx, ry, rz);
  if (d > length) {
    const ux = rx / d, uy = ry / d, uz = rz / d;
    nx -= ux * (d - length); ny -= uy * (d - length); nz -= uz * (d - length);
    const out = vx * ux + vy * uy + vz * uz, want = reeling ? -LASSO.yank : 0;
    if (out > want) { vx -= ux * (out - want); vy -= uy * (out - want); vz -= uz * (out - want); }
  }
  // walls: slide along them, losing the speed into them
  if (world.blocked(nx, nz, ny)) {
    if (!world.blocked(nx, z, ny)) { nz = z; vz = 0; }
    else if (!world.blocked(x, nz, ny)) { nx = x; vx = 0; }
    else { nx = x; nz = z; vx = 0; vz = 0; }
  }
  // the ground (or a roof) holds you up; you skid a little
  const g = world.surface(nx, nz, ny);
  if (ny <= g) { ny = g; if (vy < 0) vy = 0; const k = Math.max(0, 1 - 3 * dt); vx *= k; vz *= k; }
  return { lasso: { ...L, wasHeld, length }, body: { x: nx, y: ny, z: nz, vx, vy, vz }, mode: null };
}

// The pull-up: reel the feet to a spot just outside the wall, 1 m under the edge, then climb over (rise, then step in).
function startPull(L, tg, body, wasHeld) {
  // inward: the way you aimed at the wall (roofEdge gives it); you may have moved since the throw
  let nx = tg.dir ? tg.dir.x : tg.x - body.x, nz = tg.dir ? tg.dir.z : tg.z - body.z;
  const h = Math.hypot(nx, nz) || 1; nx /= h; nz /= h;
  let k = 0.25;
  while (k <= 3 && !inside(tg.building.rings, tg.x + nx * k, tg.z + nz * k)) k += 0.25;
  k += 0.6; // at least half a metre past the wall
  const land = { x: tg.x + nx * k, y: tg.y, z: tg.z + nz * k };
  if (!inside(tg.building.rings, land.x, land.z)) return { state: 'reel', wasHeld, loop: { x: tg.x, y: tg.y, z: tg.z }, drop: true }; // no roof there
  return {
    state: 'pull', wasHeld, loop: { x: tg.x, y: tg.y, z: tg.z }, anchor: tg, phase: 'reel', t: 0,
    hang: { x: tg.x - nx * 0.5, y: tg.y - 1, z: tg.z - nz * 0.5 }, start: null, land,
  };
}

function pullStep(L, body, dt, world, wasHeld) {
  if (L.phase === 'reel') {
    const h = L.hang, dx = h.x - body.x, dy = h.y - body.y, dz = h.z - body.z, d = Math.hypot(dx, dy, dz), s = LASSO.pullSpeed * dt;
    if (d <= s) return { lasso: { ...L, wasHeld, phase: 'over', t: 0, start: { ...h } }, body: { ...h, vx: 0, vy: 0, vz: 0 }, mode: null };
    const next = { x: body.x + dx / d * s, y: body.y + dy / d * s, z: body.z + dz / d * s };
    if (world.blocked(next.x, next.z, next.y)) return { lasso: { state: 'reel', wasHeld, loop: L.loop }, body: { ...body, vx: 0, vy: 0, vz: 0 }, mode: 'fall' }; // snagged: drop
    return { lasso: { ...L, wasHeld }, body: { ...next, vx: dx / d * LASSO.pullSpeed, vy: dy / d * LASSO.pullSpeed, vz: dz / d * LASSO.pullSpeed }, mode: null };
  }
  // over the edge: rise to above the roof first, then step in and settle onto it
  const t = Math.min(1, L.t + dt / LASSO.over), { start, land } = L;
  const up = Math.min(1, t * 2), across = Math.max(0, t * 2 - 1);
  const y = t >= 1 ? land.y : start.y + (land.y + 0.25 - start.y) * up;
  const x = start.x + (land.x - start.x) * across, z = start.z + (land.z - start.z) * across;
  if (t >= 1) return { lasso: { state: 'idle', wasHeld, loop: null }, body: { x: land.x, y: land.y, z: land.z, vx: 0, vy: 0, vz: 0 }, mode: 'foot' };
  return { lasso: { ...L, wasHeld, t }, body: { x, y, z, vx: 0, vy: 0, vz: 0 }, mode: null };
}
