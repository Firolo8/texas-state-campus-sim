// surface.js: the walkable height under a point: a roof if you are on or above one, else the terrain. You can step
// up at most STEP metres, so a roof is only reachable from above (a jump, a pounce, a lasso), never by walking into
// a wall. Pure (geom.js only): tests/js/surface.test.mjs.
import { inside } from './geom.js';

const STEP = 0.6;

export function surfaceAt(x, z, y, heightAt, grid) {
  let h = heightAt(x, z);
  for (const b of grid.at(x, z)) if (b.top <= y + STEP && b.top > h && inside(b.rings, x, z)) h = b.top;
  return h;
}
