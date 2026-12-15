// air.js: flying through the air after a pounce or after letting go of the lasso. Gravity, then a move that slides
// along walls (a blocked step tries its x part and its z part alone, and the blocked part of the velocity is lost),
// then landing on whatever surface is under you (a roof or the terrain). Pure: tests/js/air.test.mjs.
//
// world: { surface(x, z, y) (roof or terrain height under you), blocked(x, z, y) (a wall at that height) }
export const G = 14; // the player's gravity, m/s²

export function flyStep(body, dt, world) {
  let { x, z, vx, vz } = body;
  const vy = body.vy - G * dt, y = body.y + vy * dt;
  const mx = vx * dt, mz = vz * dt;
  if (mx || mz) {
    if (!world.blocked(x + mx, z + mz, y)) { x += mx; z += mz; }
    else if (mx && !world.blocked(x + mx, z, y)) { x += mx; vz = 0; }
    else if (mz && !world.blocked(x, z + mz, y)) { z += mz; vx = 0; }
    else { vx = 0; vz = 0; }
  }
  const g = world.surface(x, z, Math.max(y, body.y)); // the surface under where you were: a fast fall still meets the roof
  if (y <= g && vy <= 0) return { x, y: g, z, vx: 0, vy: 0, vz: 0, landed: true };
  return { x, y: Math.max(y, g), z, vx, vy, vz, landed: false };
}
