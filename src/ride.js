// ride.js: how bikes, scooters and canoes move. Pure (no three.js): tests/js/ride.test.mjs.
//
// Heading convention is the player's: forward = (-sin h, -cos h); heading 0 faces north (-z); steer +1 turns left.
// Speeds m/s, accel m/s², turn rad/s, radius m. Sprinting on foot is 9 m/s: bikes beat it, scooters sit between
// running and biking but turn sharper, a canoe is a paddle.
export const KINDS = {
  bike: { max: 13, accel: 5, turn: 1.7, radius: 0.6, water: false },
  scooter: { max: 11, accel: 7, turn: 2.6, radius: 0.5, water: false },
  canoe: { max: 3.5, accel: 1.6, turn: 1.1, radius: 1.2, water: true },
};
const REVERSE = 2;

export function step(v, input, dt, kind, world) {
  const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
  // hills: grade = height gained per metre ahead; uphill lowers the top speed, downhill raises it
  let slope = 1;
  if (!kind.water) {
    const grade = world.heightAt(v.x + fx, v.z + fz) - world.heightAt(v.x, v.z);
    slope = Math.min(1.4, Math.max(0.35, 1 - 4 * grade));
  }
  let target, rate;
  if (input.forward > 0) { target = kind.max * slope; rate = v.speed < 0 ? 2 * kind.accel : kind.accel; }
  else if (input.forward < 0) { target = -REVERSE; rate = v.speed > 0 ? 2 * kind.accel : kind.accel; }
  else { target = 0; rate = kind.accel / 2; }
  const dv = target - v.speed, speed = Math.abs(dv) <= rate * dt ? target : v.speed + Math.sign(dv) * rate * dt;

  // steering needs rolling: no turning on the spot; reversing turns the way a real bike does
  const heading = v.heading + input.steer * kind.turn * dt * Math.min(1, Math.abs(speed) / 2) * (speed < 0 ? -1 : 1);
  const nx = v.x - Math.sin(heading) * speed * dt, nz = v.z - Math.cos(heading) * speed * dt;
  if (speed !== 0 && (world.blocked(nx, nz, kind.radius) || world.onWater(nx, nz) !== kind.water)) {
    return { x: v.x, z: v.z, heading, speed: 0 }; // a wall, the bank, or the river's edge: stop
  }
  return { x: nx, z: nz, heading, speed };
}
