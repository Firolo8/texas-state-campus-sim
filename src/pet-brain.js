// pet-brain.js: how the bobcat follows you. It trots to a spot a few metres behind you and to your right, sits when
// you stop, keeps up when you ride, and reappears beside you if it falls far behind or gets stuck behind a wall.
// Pure (no three.js): tests/js/pet-brain.test.mjs.
//
import { inside } from './geom.js';
import { surfaceAt } from './surface.js';

// Heading convention is the player's: forward = (-sin h, -cos h), right = (cos h, -sin h).
// world: { blocked(x, z, y) (a wall at that height), wet(x, z), surface(x, z, y) (roof or terrain height) }
export const PET = { behind: 2.5, side: 0.8, max: 18, accel: 30, sitAfter: 0.6, far: 25, stuckTime: 1.5, stuckMin: 0.5, stuckDist: 4, apartY: 2, apartTime: 0.5 };

// The pet's world from the campus: a wall is any building above the pet's height at that point; wet(x, z) is water
// the pet won't walk into; surface is the roof or terrain under it (as for the player).
export function petWorld(grid, heightAt, wet) {
  return {
    // no test against b.base: on a slope the ground beside a building can sit metres below its base, and it's still a wall
    blocked: (x, z, y) => grid.at(x, z).some(b => b.top > y + 0.6 && inside(b.rings, x, z)),
    wet,
    surface: (x, z, y) => surfaceAt(x, z, y, heightAt, grid),
  };
}

export function newPet(x, z, y) {
  return { x, z, y, heading: 0, speed: 0, state: 'follow', still: 0, stuck: 0, progressFrom: Infinity, apart: 0 };
}

const free = (world, x, z, y) => !world.blocked(x, z, y) && !world.wet(x, z);

export function reappear(pet, p, world) {
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  const spots = [[p.x - fx * PET.behind + rx * PET.side, p.z - fz * PET.behind + rz * PET.side],
    [p.x - rx * 1.2, p.z - rz * 1.2], [p.x + rx * 1.2, p.z + rz * 1.2], [p.x - fx * 1.2, p.z - fz * 1.2]];
  // a spot must be free and on the player's level (not in the air past a roof edge); else the player's own spot
  const level = (x, z) => Math.abs(world.surface(x, z, p.y) - p.y) < 0.6;
  const [x, z] = spots.find(([x, z]) => free(world, x, z, p.y) && level(x, z)) || [p.x, p.z];
  return { ...pet, x, z, y: p.y, heading: p.yaw, speed: 0, stuck: 0, progressFrom: Infinity, apart: 0 };
}

// Leaping with the player's pounce: fly the same arc 1.2 m behind (at the player's height), or right on the player's
// spot if a wall is there. When the pounce ends, petStep takes over (and its level rule fixes a bad landing).
export function petLeap(pet, p, world) {
  let x = p.x + Math.sin(p.yaw) * 1.2, z = p.z + Math.cos(p.yaw) * 1.2;
  if (world.blocked(x, z, p.y)) { x = p.x; z = p.z; }
  return { ...pet, x, z, y: p.y, heading: p.yaw, speed: 0, state: 'leap', still: 0, stuck: 0, progressFrom: Infinity, apart: 0 };
}

export function petStep(pet, p, dt, world) {
  const toPlayer = Math.hypot(p.x - pet.x, p.z - pet.z);
  if (toPlayer > PET.far) return reappear(pet, p, world);
  // on a different level (left on the ground below your roof, or up on a roof you jumped off): come to you
  const apart = Math.abs(pet.y - p.y) > PET.apartY ? pet.apart + dt : 0;
  if (apart >= PET.apartTime) return reappear(pet, p, world);

  // stuck: a whole stuckTime window without getting stuckMin closer while still far
  let { stuck, progressFrom } = pet;
  if (toPlayer > PET.stuckDist) {
    stuck += dt;
    if (stuck >= PET.stuckTime) {
      if (progressFrom - toPlayer < PET.stuckMin) return reappear(pet, p, world);
      stuck = 0; progressFrom = toPlayer;
    } else if (progressFrom === Infinity) progressFrom = toPlayer;
  } else { stuck = 0; progressFrom = Infinity; }

  // the goal: behind and to the right of the player
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  const gx = p.x - fx * PET.behind + rx * PET.side, gz = p.z - fz * PET.behind + rz * PET.side;
  const dx = gx - pet.x, dz = gz - pet.z, d = Math.hypot(dx, dz), playerSpeed = Math.hypot(p.vx, p.vz);

  let want = Math.min(PET.max, 3 * d);
  if (d > 1) want = Math.min(PET.max, Math.max(want, playerSpeed + 2));
  const dv = want - pet.speed, speed = Math.abs(dv) <= PET.accel * dt ? want : pet.speed + Math.sign(dv) * PET.accel * dt;

  // move, sliding along walls and water edges
  let x = pet.x, z = pet.z, heading = pet.heading;
  if (d > 1e-6 && speed > 0) {
    const s = Math.min(speed * dt, d), mx = dx / d * s, mz = dz / d * s;
    for (const [ax, az] of [[mx, mz], [mx, 0], [0, mz]]) {
      const nx = pet.x + ax, nz = pet.z + az; // no walking off ledges: a drop of more than 1.5 m is a wall too
      if ((ax || az) && free(world, nx, nz, pet.y) && world.surface(nx, nz, pet.y) > pet.y - 1.5) { x = nx; z = nz; break; }
    }
    if (x !== pet.x || z !== pet.z) heading = Math.atan2(-(x - pet.x), -(z - pet.z));
  }
  const y = world.surface(x, z, pet.y);

  // sit when the player has been still a moment and we've arrived
  const still = playerSpeed < 0.3 ? pet.still + dt : 0;
  const state = still >= PET.sitAfter && Math.hypot(gx - x, gz - z) <= 1 ? 'sit' : 'follow';
  if (state === 'sit') heading = Math.atan2(-(p.x - x), -(p.z - z)); // sit facing you
  return { ...pet, x, z, y, heading, speed: x === pet.x && z === pet.z ? 0 : speed, state, still, stuck, progressFrom, apart };
}
