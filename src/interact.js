// interact.js: walk up to something, see "E: ride bike", press E. Pure helpers: tests/js/interact.test.mjs.
//
// Heading convention is the player's: forward = (-sin h, -cos h), right = (cos h, -sin h); heading 0 faces north (-z).

export const REACH = 3; // metres

// The closest enabled item within `max` of (x, z), or null. Items: { x, z, prompt, use(), enabled?() }.
export function nearest(items, x, z, max = REACH) {
  let best = null, bd = max;
  for (const it of items) {
    if (it.enabled && !it.enabled()) continue;
    const d = Math.hypot(it.x - x, it.z - z);
    if (d <= bd) { best = it; bd = d; }
  }
  return best;
}

// A key that fires once per press: press(down) is true only on the up -> down change, so holding E does not get on
// a bike and straight back off.
export function edge() {
  let was = false;
  return down => { const fire = down && !was; was = down; return fire; };
}

// Where to put the player down beside a vehicle: right, left, behind, in front at 1.5 m, then the same at 3 m.
export function dismountSpot(x, z, h, isFree) {
  const fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
  for (const d of [1.5, 3]) for (const [ax, az] of [[rx, rz], [-rx, -rz], [-fx, -fz], [fx, fz]]) {
    const px = x + ax * d, pz = z + az * d;
    if (isFree(px, pz)) return [px, pz];
  }
  return null;
}
