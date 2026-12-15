// pounce.js: hold C to crouch and charge (up to 0.8 s), release to leap along your facing. A tap hops, a full charge
// clears about 6 m up and 12 m forward, enough for the lowest roofs. Pure: tests/js/pounce.test.mjs.
export const POUNCE = { charge: 0.8, hop: [4, 6], full: [6.5, 13] }; // [horizontal, up] m/s

export const charge = (c, held, dt) => (held ? Math.min(1, c + dt / POUNCE.charge) : 0);

export function launch(c, yaw) {
  const [h0, y0] = POUNCE.hop, [h1, y1] = POUNCE.full, h = h0 + (h1 - h0) * c;
  return { vx: -Math.sin(yaw) * h, vy: y0 + (y1 - y0) * c, vz: -Math.cos(yaw) * h };
}

export const canPounce = (mode, onGround) => mode === 'foot' && onGround;
