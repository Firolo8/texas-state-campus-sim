// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grid, firstAlong } from '../../src/geom.js';

const rec = (name, x0, z0, x1, z1) => ({ name, rings: [[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]], box: [x0, z0, x1, z1] });
const grid = recs => { const g = new Grid(16); for (const r of recs) g.add(r, ...r.box); return g; };

test('finds the first building along the view direction', () => {
  const near = rec('Near', 20, -5, 30, 5), far = rec('Far', 60, -5, 70, 5);
  assert.equal(firstAlong(grid([far, near]), 0, 0, 1, 0)?.name, 'Near');
});

test('an unnamed building in front still blocks the one behind it', () => {
  const g = grid([rec(undefined, 20, -5, 30, 5), rec('Behind', 60, -5, 70, 5)]);
  assert.equal(firstAlong(g, 0, 0, 1, 0)?.name, undefined);
  assert.ok(firstAlong(g, 0, 0, 1, 0));
});

test('nothing in range gives null', () => {
  assert.equal(firstAlong(grid([rec('Far', 300, -5, 310, 5)]), 0, 0, 1, 0, 160), null);
  assert.equal(firstAlong(grid([rec('Side', 20, 20, 30, 30)]), 0, 0, 1, 0), null);
});

test('direction need not be normalised; a zero direction gives null', () => {
  assert.equal(firstAlong(grid([rec('A', 20, -5, 30, 5)]), 0, 0, 5, 0)?.name, 'A');
  assert.equal(firstAlong(grid([rec('A', 20, -5, 30, 5)]), 0, 0, 0, 0), null);
});
