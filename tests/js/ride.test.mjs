// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { step, KINDS } from '../../src/ride.js';
import { makeWaterTest } from '../../src/water.js';

const world = { heightAt: () => 0, blocked: () => false, onWater: () => false };
const run = (kind, input, seconds, w = world, v = { x: 0, z: 0, heading: 0, speed: 0 }) => {
  for (let t = 0; t < seconds; t += 1 / 60) v = step(v, input, 1 / 60, KINDS[kind], w);
  return v;
};
const W = { forward: 1, steer: 0 };

test('a bike tops out faster than sprinting', () => { const v = run('bike', W, 6); assert.ok(v.speed > 9 && v.speed <= 13); assert.ok(v.z < -40); });
test('scooters are slower than bikes but turn sharper', () => {
  assert.ok(run('scooter', W, 6).speed < run('bike', W, 6).speed);
  assert.ok(Math.abs(run('scooter', { forward: 1, steer: 1 }, 2).heading) > Math.abs(run('bike', { forward: 1, steer: 1 }, 2).heading));
});
test('uphill is slower, downhill faster', () => {
  const up = { ...world, heightAt: (x, z) => -z * 0.08 }, down = { ...world, heightAt: (x, z) => z * 0.08 };
  assert.ok(run('bike', W, 6, up).speed < 9);
  assert.ok(run('bike', W, 6, down).speed > 13);
});
test('coasts to a stop with no input', () => assert.equal(run('bike', { forward: 0, steer: 0 }, 8, world, { x: 0, z: 0, heading: 0, speed: 10 }).speed, 0));
test('braking is quicker than coasting; reverse is slow', () => {
  const v0 = { x: 0, z: 0, heading: 0, speed: 10 };
  assert.ok(run('bike', { forward: -1, steer: 0 }, 1, world, v0).speed < run('bike', { forward: 0, steer: 0 }, 1, world, v0).speed);
  assert.ok(run('bike', { forward: -1, steer: 0 }, 6).speed >= -2);
});
test('no turning on the spot', () => assert.equal(run('bike', { forward: 0, steer: 1 }, 1).heading, 0));
test('steer +1 turns left (heading increases)', () => assert.ok(run('bike', { forward: 1, steer: 1 }, 1).heading > 0));
test('a wall stops it', () => {
  const w = { ...world, blocked: (x, z) => z < -5 }, v = run('bike', W, 4, w);
  assert.ok(v.z >= -5);
});
test('a bike will not ride into the river', () => assert.ok(run('bike', W, 4, { ...world, onWater: (x, z) => z < -5 }).z >= -5));
test('a canoe stays on the water', () => {
  const w = { ...world, onWater: (x, z) => z > -20 }, v = run('canoe', W, 20, w);
  assert.ok(v.z > -20 && v.z < -15); assert.ok(v.speed <= 3.5);
});

test('water test: inside a water area, not in a hole, not elsewhere', () => {
  const ring = [0, 0, 10, 0, 10, 10, 0, 10], hole = [4, 4, 4, 6, 6, 6, 6, 4];
  const on = makeWaterTest([{ k: 'water', rings: [ring, hole] }, { k: 'grass', rings: [[20, 0, 30, 0, 30, 10, 20, 10]] }]);
  assert.deepEqual([on(2, 2), on(5, 5), on(25, 5), on(50, 50)], [true, false, false, false]);
});

// review finding: roads and paths are painted over water (bridges); land vehicles must be able to cross on them
import { makePathTest } from '../../src/water.js';
const strip = [{ k: 'water', rings: [[-100, -30, 100, -30, 100, -20, -100, -20]] }]; // a river 10 m wide across the way
const road = [{ k: 'road', w: 8, p: [0, 0, 0, -60] }]; // a road heading north over it
test('path test: on the road, not beside it', () => {
  const on = makePathTest(road);
  assert.deepEqual([on(0, -25), on(3.9, -25), on(5, -25), on(0, -70)], [true, true, false, false]);
});
test('a bike crosses the river on a bridge, but not off the road', () => {
  const water = makeWaterTest(strip), onPath = makePathTest(road);
  const land = { ...world, onWater: (x, z) => water(x, z) && !onPath(x, z) };
  assert.ok(run('bike', W, 5, land).z < -40); // over the bridge
  assert.ok(run('bike', W, 5, land, { x: 10, z: 0, heading: 0, speed: 0 }).z >= -20); // beside the bridge: stops at the bank
});
