// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POUNCE, charge, launch, canPounce } from '../../src/pounce.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} != ${b}`);

test('pounce: charge fills in 0.8 s and resets on release', () => {
  let c = 0;
  for (let i = 0; i < 24; i++) c = charge(c, true, 1 / 60);
  near(c, 0.5, 'half way');
  for (let i = 0; i < 60; i++) c = charge(c, true, 1 / 60);
  assert.equal(c, 1);
  assert.equal(charge(c, false, 1 / 60), 0);
  assert.equal(POUNCE.charge, 0.8);
});
test('pounce: a tap hops, a full charge leaps', () => {
  const tap = launch(0, 0), full = launch(1, 0), side = launch(0.5, Math.PI / 2);
  near(tap.vx, 0, 'tap vx'); near(tap.vy, 6, 'tap vy'); near(tap.vz, -4, 'tap vz');
  near(full.vx, 0, 'full vx'); near(full.vy, 13, 'full vy'); near(full.vz, -6.5, 'full vz');
  near(side.vx, -5.25, 'west');
});
test('pounce: no launch in the air or while riding', () => {
  assert.equal(canPounce('foot', true), true);
  assert.equal(canPounce('foot', false), false);
  assert.equal(canPounce('bike', true), false);
  assert.equal(canPounce('swing', true), false);
});
