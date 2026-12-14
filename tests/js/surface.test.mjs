// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../src/geom.js';
import { surfaceAt } from '../../src/surface.js';

const flat = () => 0;
const hall = { rings: [[[0, 0], [10, 0], [10, 10], [0, 10]]], base: 0, top: 12 };
const grid = recs => { const g = new Grid(16); for (const r of recs) g.add(r, 0, 0, 10, 10); return g; };

test('terrain outside any footprint', () => assert.equal(surfaceAt(20, 20, 5, flat, grid([hall])), 0));
test('roof when standing on it', () => assert.equal(surfaceAt(5, 5, 12, flat, grid([hall])), 12));
test('landing on a roof from above', () => assert.equal(surfaceAt(5, 5, 15, flat, grid([hall])), 12));
test('cannot step up a whole storey from the ground', () => assert.equal(surfaceAt(5, 5, 0, flat, grid([hall])), 0));
test('walking off the roof edge drops to the ground', () => assert.equal(surfaceAt(10.5, 5, 12, flat, grid([hall])), 0));
test('highest qualifying roof wins when footprints overlap', () => {
  const low = { ...hall, top: 4 };
  assert.equal(surfaceAt(5, 5, 12, flat, grid([low, hall])), 12);
});
test('terrain above a sunken roof wins (a building set into a slope)', () => {
  assert.equal(surfaceAt(5, 5, 12, () => 13, grid([hall])), 13);
});
