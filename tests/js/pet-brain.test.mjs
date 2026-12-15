// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newPet, petStep, petLeap, PET } from '../../src/pet-brain.js';

const open = { blocked: () => false, wet: () => false, surface: () => 0 };
const DT = 1 / 60;
// run the pet for `seconds` while the player moves north at `speed`; calls each(pet, player) after every step
function run(pet, player, seconds, { world = open, speed = 0, each = () => {} } = {}) {
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    player = { ...player, z: player.z - speed * DT, vx: 0, vz: -speed };
    pet = petStep(pet, player, DT, world);
    each(pet, player);
  }
  return { pet, player };
}
const still = (x = 0, z = 0, y = 0) => ({ x, z, y, yaw: 0, vx: 0, vz: 0 });
const dist = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

test('follows to a few metres behind', () => {
  const { pet, player } = run(newPet(0, 10, 0), still(), 3);
  const d = dist(pet, player);
  assert.ok(d >= 1.5 && d <= 3.5, `distance ${d}`); assert.ok(pet.z > 0);
});
test('sits once the player stops, and gets up when the player moves', () => {
  let { pet, player } = run(newPet(0, 10, 0), still(), 4);
  assert.equal(pet.state, 'sit');
  ({ pet } = run(pet, player, 0.2, { speed: 4 }));
  assert.equal(pet.state, 'follow');
});
test('keeps up with a bike (and downhill)', () => {
  for (const speed of [13, 17]) {
    let worst = 0;
    run(newPet(0, 3, 0), still(), 6, { speed, each: (p, pl) => { worst = Math.max(worst, dist(p, pl)); } });
    assert.ok(worst <= PET.far, `${speed} m/s: fell ${worst} m behind`);
  }
});
test('reappears when far', () => {
  const pet = petStep(newPet(100, 0, 0), still(), DT, open);
  assert.ok(dist(pet, still()) <= 3);
});
test('slides along a wall and never enters it', () => {
  const blocked = (x, z) => x > -5 && x < 5 && z > 3 && z < 4, world = { ...open, blocked };
  let inWall = false;
  const { pet, player } = run(newPet(0, 20, 0), still(), 5, { world, each: p => { if (blocked(p.x, p.z)) inWall = true; } });
  assert.ok(!inWall); assert.ok(dist(pet, player) <= 4, `ended ${dist(pet, player)} m away`);
});
test("reappears on the player's roof", () => {
  const surface = (x, z, y) => (Math.abs(x) <= 10 && Math.abs(z) <= 10 && y >= 11.4 ? 12 : 0);
  const pet = petStep(newPet(60, 0, 0), still(0, 0, 12), DT, { ...open, surface });
  assert.equal(pet.y, 12);
});
test("blocked reappear spots fall back to the player's spot", () => {
  const blocked = (x, z) => Math.hypot(x, z) > 0.1;
  const pet = petStep(newPet(100, 0, 0), still(), DT, { ...open, blocked });
  assert.deepEqual([pet.x, pet.z], [0, 0]);
});
test('never reappears in water', () => {
  const wet = x => x > 0;
  const pet = petStep(newPet(100, 0, 0), still(), DT, { ...open, wet });
  assert.ok(!wet(pet.x, pet.z));
});

// review findings: real heights. A building on a slope (its base, the median ground along its outline, is above the
// ground on its downhill side), and a player standing at a roof edge.
import { petWorld } from '../../src/pet-brain.js';
import { Grid } from '../../src/geom.js';
const hall = { rings: [[[-10, 0], [10, 0], [10, 10], [-10, 10]]], base: 5, top: 15 };
const grid = recs => { const g = new Grid(16); for (const r of recs) g.add(r, -10, 0, 10, 10); return g; };
test('a downhill wall still blocks the pet', () => {
  const world = petWorld(grid([hall]), () => 0, () => false);
  assert.equal(world.blocked(0, 5, 0), true); // ground 0 here, base 5: still a wall
  assert.equal(world.blocked(0, 5, 15), false); // on the roof
  let inside = false;
  run(newPet(0, 14, 0), still(0, -3), 5, { world, each: p => { if (world.blocked(p.x, p.z, 0)) inside = true; } });
  assert.ok(!inside);
});
test("at a roof edge the pet stays on the player's roof", () => {
  const roof = { rings: [[[-10, -10], [10, -10], [10, 10], [-10, 10]]], base: 0, top: 12 };
  const g = new Grid(16); g.add(roof, -10, -10, 10, 10);
  const world = petWorld(g, () => 0, () => false);
  // player 0.5 m from the south edge, facing north (into the roof): the spot behind is past the edge, in the air
  const { pet } = run(newPet(60, 0, 0), still(0, 9.5, 12), 10, { world });
  assert.equal(pet.y, 12);
});
test('a pet left below the player comes back up', () => {
  const roof = { rings: [[[-10, -10], [10, -10], [10, 10], [-10, 10]]], base: 0, top: 12 };
  const g = new Grid(16); g.add(roof, -10, -10, 10, 10);
  const world = petWorld(g, () => 0, () => false);
  const { pet } = run(newPet(0, 12, 0), still(0, 9.5, 12), 2, { world }); // pet on the ground just below the edge
  assert.equal(pet.y, 12);
});

test('leap: flies 1.2 m behind at the player\'s height', () => {
  const pet = petLeap(newPet(5, 5, 0), { x: 0, z: 0, y: 3.2, yaw: 0 }, open);
  assert.equal(pet.state, 'leap'); assert.equal(pet.y, 3.2); assert.equal(pet.heading, 0);
  assert.ok(Math.abs(pet.x) < 1e-9 && Math.abs(pet.z - 1.2) < 1e-9, `at ${pet.x},${pet.z}`);
});
test('leap: falls back to the player\'s spot when the spot behind is a wall', () => {
  const wall = { ...open, blocked: (x, z) => z > 0.5 };
  const pet = petLeap(newPet(5, 5, 0), { x: 0, z: 0, y: 2, yaw: 0 }, wall);
  assert.equal(pet.x, 0); assert.equal(pet.z, 0); assert.equal(pet.y, 2);
});
