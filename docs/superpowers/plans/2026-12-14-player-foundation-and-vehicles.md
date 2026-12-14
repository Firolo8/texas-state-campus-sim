# Player Foundation and Vehicles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player can stand on roofs, and can walk up to a bike, scooter or canoe, press E, ride it, and press E to get off: bikes and scooters at racks on land, canoes at a dock on the San Marcos River. (Spec milestones 4 and 5.)

**Architecture:** All motion and decision logic lives in small pure modules with Node tests (`surface.js`, `modes.js`, `interact.js`, `water.js`, `ride.js`); three.js code (`vehicles.js`, `player.js` changes) only draws and wires them. The player owns one movement mode at a time. Vehicles are content-file data (`racks`, `docks`), placed from an OpenStreetMap lookup of bike parking plus a hand-placed dock. A scripted-keys extension to the snapshot checker proves riding works in a real browser.

**Tech Stack:** plain ES modules + three.js 0.170.0 (vendored), Node 22 `node --test`, the existing `tools/check/snap.mjs` (puppeteer-core).

**Spec:** `docs/superpowers/specs/2026-12-14-texas-state-campus-sim-design.md` (sections "Player movement modes", "Controls", "Interactions", "Vehicles", "The San Marcos River").

## Global Constraints

- Plain ES modules, no build step; static hosting (GitHub Pages, served from `main`).
- Any single addition at most ~0.5 ms per frame; whole frame about 10 ms at the spawn view (measured with `toolkit.bench` headed).
- One shared material for vehicles (`solidMaterial()` from `look.js`); no new ShaderMaterial per object.
- The player is in exactly one mode at a time: `foot`, `bike`, `scooter`, `canoe` (later plans add `swing`, `pounce`). Entering a mode ends the previous one cleanly.
- Controls: walk/sprint/jump unchanged (WASD/arrows, hold Shift, Space); interact = **E**.
- Interaction prompt appears within **3 m**; one shared system for every interactable.
- Bikes faster than sprinting (sprint = 9 m/s); scooters between running and biking but turn sharper; slower uphill, faster downhill.
- A dismounted vehicle stays where it was left; reloading puts everything back at its rack.
- The canoe moves only on water; E at the bank gets out.
- Every push to the live site first passes the spec's "Quality bar for the public site" (no console errors; walking around not broken).

## Review Focus

1. **Getting off in a bad spot** (next to a wall, on a slope, mid-river from a bike that was blocked at the bank): the player must land on walkable ground outside every footprint, never inside a building or in the water. Test in Task 2 (`dismountSpot`).
2. **Riding into a building or the river**: the bike stops at the wall or bank (speed to 0), never tunnels through or drives onto water. Test in Task 4.
3. **Falling off a roof edge**: walking off a roof drops the player to the ground below (no hovering at roof height outside the footprint). Test in Task 1.
4. **Pressing E with nothing near, or holding E**: nothing happens; a held key does not mount and immediately dismount. Test in Task 2.
5. **Content file without racks or docks** (the sample campus): the page still loads with no vehicles and no errors. Test in Task 3.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/surface.js` (create) | `surfaceAt`: the walkable height under a point (roof or terrain) |
| `src/modes.js` (create) | The one-mode-at-a-time state machine |
| `src/interact.js` (create) | Nearest interactable within 3 m, its prompt, edge-triggered E, safe dismount spot |
| `src/water.js` (create) | `makeWaterTest(areas)`: is (x, z) on painted water |
| `src/ride.js` (create) | Vehicle motion per kind: speed, steering, slope, blocking |
| `src/vehicles.js` (create) | Vehicle meshes (bike, scooter, canoe), placement from content, per-frame update |
| `src/player.js` (modify) | Use `surfaceAt`; delegate to the vehicle while riding; expose `mode` |
| `src/content.js` (modify) | Parse `racks` and `docks` |
| `src/main.js`, `index.html` (modify) | Prompt HUD element, wiring, controls hint |
| `data/texstate-content.json` (modify) | Racks and the canoe dock |
| `tools/check/snap.mjs`, `tools/check/shots.json` (modify) | Scripted keys and `expect` checks in shots |
| `tests/js/*.test.mjs` (create) | Tests for each pure module |

---

### Task 1: Standing on roofs

**Files:** Create `src/surface.js`, `tests/js/surface.test.mjs`. Modify `src/player.js` (line ~83, `const g = heightAt(pos.x, pos.z)`).

**Interfaces:**
- Produces: `surfaceAt(x: number, z: number, y: number, heightAt: (x, z) => number, grid: Grid): number` — the top of the highest building whose footprint contains (x, z) and whose `top` is at most `y + 0.6` (so you can step up 0.6 m, and land on a roof from above), else `heightAt(x, z)`. Building records are `{ rings, base, top }` as `buildings.js` makes them.

- [ ] **Step 1: Failing tests** in `tests/js/surface.test.mjs`:

```js
const flat = () => 0;
const hall = { rings: [[[0, 0], [10, 0], [10, 10], [0, 10]]], base: 0, top: 12 };
test('terrain outside any footprint', () => assert.equal(surfaceAt(20, 20, 5, flat, grid([hall])), 0));
test('roof when standing on it', () => assert.equal(surfaceAt(5, 5, 12, flat, grid([hall])), 12));
test('landing on a roof from above', () => assert.equal(surfaceAt(5, 5, 15, flat, grid([hall])), 12));
test('cannot step up a whole storey from the ground', () => assert.equal(surfaceAt(5, 5, 0, flat, grid([hall])), 0));
test('walking off the roof edge drops to the ground', () => assert.equal(surfaceAt(10.5, 5, 12, flat, grid([hall])), 0));
test('highest qualifying roof wins when footprints overlap', () => {
  const low = { ...hall, top: 4 };
  assert.equal(surfaceAt(5, 5, 12, flat, grid([low, hall])), 12);
});
```

- [ ] **Step 2: Run** `node --test 'tests/js/*.test.mjs'`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `src/surface.js` (imports `inside` from `geom.js`).
- [ ] **Step 4: Run** the same. Expected: all PASS.
- [ ] **Step 5: Use it in `player.js`**: replace the ground lookup in `update` with `surfaceAt(pos.x, pos.z, pos.y, heightAt, buildings.grid)`. The existing collision already skips footprints the player is above (`pos.y > b.top - 0.2`), so standing on a roof does not push the player off.
- [ ] **Step 6: Verify in browser.** Add shot `{ "name": "roof", "at": [<Alkek centre>], "drop": 40, "expect": { "aboveGround": 20 } }`: `drop` sets the player `drop` metres above the ground there before stepping 60 frames; `expect.aboveGround` asserts `player.pos.y - heightAt(x, z) >= 20` (on Alkek's 26.7 m roof). Implement `drop` and `expect` in `snap.mjs` now (Task 2 extends `expect`). Run `node tools/check/snap.mjs --only roof,spawn`. Expected: exit 0.
- [ ] **Step 7: Commit** `feat(player): stand on roofs (surfaceAt)`.

---

### Task 2: Modes, the interaction prompt and E

**Files:** Create `src/modes.js`, `src/interact.js`, `tests/js/modes.test.mjs`, `tests/js/interact.test.mjs`. Modify `src/player.js`, `src/main.js`, `index.html` (add `<div id="prompt" class="hud"></div>`, bottom centre; hint line gains "E to interact").

**Interfaces:**
- Produces `src/modes.js`: `createModes(onChange?: (from, to, data) => void)` returning `{ get current(): string, data: any, enter(mode: string, data?: any): void, exit(): void }`. `exit()` returns to `'foot'`. `enter` of the current mode is a no-op.
- Produces `src/interact.js`:
  - `nearest(items: { x, z, prompt: string, use: () => void, enabled?: () => boolean }[], x, z, max = 3)`: closest enabled item within `max`, or null.
  - `edge()`: returns `press(down: boolean): boolean`, true only on the transition up→down (a held key fires once).
  - `dismountSpot(x, z, heading, isFree: (x, z) => boolean)`: the first free spot among 1.5 m to the right, left, behind, front, then 3 m in the same order; null if none.
- Produces in `player.js`: `player.mode` (the `createModes` object), `player.interactables` (array the world fills), and `player.prompt` (string, '' if none) recomputed each frame. Keyboard `E` goes through `edge()`; on a fire: if the current mode is not `foot` and the vehicle allows getting off, get off; else use `nearest(...)`.

- [ ] **Step 1: Failing tests**:

```js
// modes
test('starts on foot', () => assert.equal(createModes().current, 'foot'));
test('enter ends the previous mode and reports it', () => { const log = []; const m = createModes((f, t) => log.push(`${f}>${t}`)); m.enter('bike', { id: 1 }); m.enter('canoe'); assert.deepEqual(log, ['foot>bike', 'bike>canoe']); assert.equal(m.current, 'canoe'); });
test('exit returns to foot; entering the same mode is a no-op', () => { const log = []; const m = createModes((f, t) => log.push(t)); m.enter('bike'); m.enter('bike'); m.exit(); assert.deepEqual(log, ['bike', 'foot']); });
// interact
const item = (x, z, p, en = true) => ({ x, z, prompt: p, use() {}, enabled: () => en });
test('nearest within 3 m', () => assert.equal(nearest([item(2, 0, 'a'), item(1, 0, 'b')], 0, 0).prompt, 'b'));
test('nothing beyond 3 m', () => assert.equal(nearest([item(3.5, 0, 'a')], 0, 0), null));
test('disabled items are skipped', () => assert.equal(nearest([item(1, 0, 'a', false)], 0, 0), null));
test('a held key fires once', () => { const p = edge(); assert.deepEqual([p(true), p(true), p(false), p(true)], [true, false, false, true]); });
test('dismount prefers the right side, then left', () => {
  assert.deepEqual(dismountSpot(0, 0, 0, () => true).map(v => +v.toFixed(2)), [1.5, 0]);
  assert.deepEqual(dismountSpot(0, 0, 0, (x) => x < 0).map(v => +v.toFixed(2)), [-1.5, 0]);
});
test('dismount gives null when boxed in', () => assert.equal(dismountSpot(0, 0, 0, () => false), null));
```

Heading convention (the player's existing frame, `player.js`): forward = (-sin h, -cos h), right = (cos h, -sin h); heading 0 faces -z (north), so right = (1, 0) as the test expects.

- [ ] **Step 2: Run** `node --test 'tests/js/*.test.mjs'`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement** both modules.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Wire** into `player.js` and `main.js`: `#prompt` shows `player.prompt` (hidden when empty). Movement in `foot` mode is unchanged.
- [ ] **Step 6: Verify**: `node tools/check/snap.mjs --only spawn` exit 0; sample campus exit 0.
- [ ] **Step 7: Commit** `feat(player): movement modes and the E interaction prompt`.

---

### Task 3: Racks and docks in the content file

**Files:** Modify `src/content.js`, `tests/js/content.test.mjs`, `data/texstate-content.json`.

**Interfaces:**
- Produces in `parseContent` result: `racks: { at: [x, z], angle: number, bikes: number, scooters: number }[]` and `docks: { at: [x, z], angle: number, canoes: number }[]` (counts are integers 0–8; `angle` is the direction the vehicles face, radians, atan2(dz, dx)). Malformed entries are dropped with a warning; both default to `[]`.

- [ ] **Step 1: Failing tests**: valid rack and dock parse; a rack with `bikes: 20` or a non-numeric `at` is dropped with a warning; missing keys give `[]`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Author the data.** Query Overpass (`amenity=bicycle_parking` in the campus bbox, mirrors and retries as before). Keep at most 6 racks spread across campus, always including the ones nearest the arch, the Quad, LBJ and Alkek; if fewer than 4 exist, hand-place the rest beside main walkways near those places. Each rack: 3 bikes, 2 scooters. One dock on the Sewell Park bank nearest `places.river`, `angle` pointing into the water, 2 canoes. Convert to local metres with `Proj` as before.
- [ ] **Step 6: Commit** `feat(content): bike racks and the canoe dock`.

---

### Task 4: How vehicles move

**Files:** Create `src/water.js`, `src/ride.js`, `tests/js/water.test.mjs`, `tests/js/ride.test.mjs`.

**Interfaces:**
- Produces `src/water.js`: `makeWaterTest(areas): (x, z) => boolean` — true inside any `k: 'water'` area (holes are land), using a `Grid` for speed.
- Produces `src/ride.js`:
  - `KINDS = { bike: { max: 13, accel: 5, turn: 1.7, radius: 0.6, water: false }, scooter: { max: 11, accel: 7, turn: 2.6, radius: 0.5, water: false }, canoe: { max: 3.5, accel: 1.6, turn: 1.1, radius: 1.2, water: true } }` (m/s, m/s², rad/s, m).
  - `step(v: { x, z, heading, speed }, input: { forward: -1|0|1, steer: -1|0|1 }, dt: number, kind: KINDS[k], world: { heightAt, blocked: (x, z, radius) => boolean, onWater: (x, z) => boolean }): { x, z, heading, speed }` — pure, returns a new state.
  - Rules: speed moves toward `forward * max * slopeFactor` at `accel` (braking at 2 × accel; reverse limited to 2 m/s); with no input it coasts down at `accel / 2`. `slopeFactor = clamp(1 - 4 * grade, 0.35, 1.4)` where grade is the height change per metre along the heading (land vehicles only). Steering turns `heading` by `steer * turn * dt * min(1, |speed| / 2)` (no turning on the spot). Heading convention as the player: forward = (-sin h, -cos h). The new position is rejected (speed → 0, position unchanged) if `blocked(x, z, radius)` or if `onWater(x, z) !== kind.water`.

- [ ] **Step 1: Failing tests** (flat world unless stated; `world = { heightAt: () => 0, blocked: () => false, onWater: () => false }`):

```js
const run = (kind, input, seconds, w = world, v = { x: 0, z: 0, heading: 0, speed: 0 }) => { for (let t = 0; t < seconds; t += 1 / 60) v = step(v, input, 1 / 60, KINDS[kind], w); return v; };
test('a bike tops out faster than sprinting', () => { const v = run('bike', { forward: 1, steer: 0 }, 6); assert.ok(v.speed > 9 && v.speed <= 13); assert.ok(v.z < -40); });
test('scooters are slower than bikes but turn sharper', () => {
  assert.ok(run('scooter', { forward: 1, steer: 0 }, 6).speed < run('bike', { forward: 1, steer: 0 }, 6).speed);
  assert.ok(Math.abs(run('scooter', { forward: 1, steer: 1 }, 2).heading) > Math.abs(run('bike', { forward: 1, steer: 1 }, 2).heading));
});
test('uphill is slower, downhill faster', () => {
  const up = { ...world, heightAt: (x, z) => -z * 0.08 }, down = { ...world, heightAt: (x, z) => z * 0.08 };
  assert.ok(run('bike', { forward: 1, steer: 0 }, 6, up).speed < 9 && run('bike', { forward: 1, steer: 0 }, 6, down).speed > 13);
});
test('coasts to a stop with no input', () => { const v = run('bike', { forward: 0, steer: 0 }, 8, world, { x: 0, z: 0, heading: 0, speed: 10 }); assert.equal(v.speed, 0); });
test('no turning on the spot', () => assert.equal(run('bike', { forward: 0, steer: 1 }, 1).heading, 0));
test('a wall stops it', () => { const w = { ...world, blocked: (x, z) => z < -5 }; const v = run('bike', { forward: 1, steer: 0 }, 4, w); assert.ok(v.z >= -5); });
test('a bike will not ride into the river', () => { const w = { ...world, onWater: (x, z) => z < -5 }; assert.ok(run('bike', { forward: 1, steer: 0 }, 4, w).z >= -5); });
test('a canoe stays on the water', () => {
  const w = { ...world, onWater: (x, z) => z > -20 };
  const v = run('canoe', { forward: 1, steer: 0 }, 20, w); assert.ok(v.z > -20 && v.z < -15); assert.ok(v.speed <= 3.5);
});
// water.js
test('water test: inside a water area, not in a hole, not elsewhere', () => {
  const ring = [0, 0, 10, 0, 10, 10, 0, 10], hole = [4, 4, 4, 6, 6, 6, 6, 4];
  const on = makeWaterTest([{ k: 'water', rings: [ring, hole] }, { k: 'grass', rings: [[20, 0, 30, 0, 30, 10, 20, 10]] }]);
  assert.deepEqual([on(2, 2), on(5, 5), on(25, 5), on(50, 50)], [true, false, false, false]);
});
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** both modules (no three.js import).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: vehicle motion model and water test`.

---

### Task 5: Vehicles in the world

**Files:** Create `src/vehicles.js`. Modify `src/player.js`, `src/main.js`, `src/debug.js` (expose `toolkit.vehicles`), `tools/check/snap.mjs` (`keys` in shots), `tools/check/shots.json`.

**Interfaces:**
- Consumes: `racks`, `docks` (Task 3); `step`, `KINDS` (Task 4); `makeWaterTest` (Task 4); `player.mode`, `player.interactables`, `dismountSpot` (Task 2); `surfaceAt` (Task 1).
- Produces: `buildVehicles({ THREE, content, heightAt, buildings, onWater, material, paint, mergeGeometries }) → { group, list: { id, kind, x, z, heading, speed, mesh }[], update(dt, input, riding: id|null) }`. One merged geometry per kind (built once), one `Mesh` per vehicle sharing it and the one material. Racked vehicles stand side by side 1 m apart, perpendicular to the rack's `angle`; canoes lie on the water at the dock 3 m apart.
- `world.blocked(x, z, r)` for land vehicles: inside any building footprint whose `top` is above the vehicle (ground-level riding only), sampled at the centre and 4 points at radius r.
- While riding: WASD becomes `{ forward, steer }`; the player rig sits on the vehicle (seated on a bike/scooter at the vehicle's position, in the canoe at its centre), feet animation off; the camera follows as today. E: on a bike/scooter, get off at `dismountSpot`; in a canoe, get out only if `dismountSpot` finds land within 3 m (`isFree = !onWater && no footprint`), else the prompt reads "Paddle to the bank to get out".
- Prompts: "E: ride bike", "E: ride scooter", "E: get in canoe", "E: get off", "E: get out of canoe", "Paddle to the bank to get out".
- `snap.mjs` shots gain `keys: [[code, ms], ...]` (keydown, step frames for `ms` at 1/30 s per frame, keyup) and `expect: { mode?: string, movedAtLeast?: number, aboveGround?: number, onWater?: boolean, outsideFootprints?: true }` checked after the keys; a failed expectation is an error (exit 1).

- [ ] **Step 1: Models.** Bike: two thin wheels (tori), frame, handlebar, seat. Scooter: deck, two small wheels, stem and bar. Canoe: a long narrow hull (a stretched, flattened lathe or scaled half-capsule) with two seats. Colours from `look.js` palette additions: `bike: '#2f5d8a'`, `scooter: '#c4473a'`, `canoe: '#c98a3c'`. Each kind well under 1000 triangles.
- [ ] **Step 2: Wire** riding and dismounting as above.
- [ ] **Step 3: Scripted checks** in `shots.json`:
  - `ride-bike`: at the arch rack's first bike, keys `[["KeyE",100],["KeyW",3000],["KeyE",100]]`, expect after the W block `{ mode: 'bike', movedAtLeast: 20 }` and after the final E `{ mode: 'foot' }` (two shots chained by `"continue": true`, which skips the reset to `at`).
  - `ride-into-wall`: from a bike 6 m from a building wall, facing it, `KeyW` for 3000 ms, expect `{ outsideFootprints: true }`.
  - `canoe`: at the dock, `[["KeyE",100],["KeyW",4000]]`, expect `{ mode: 'canoe', onWater: true, movedAtLeast: 5 }`, then `KeyE` mid-river expects `{ mode: 'canoe' }` (cannot get out).
- [ ] **Step 4: Run** `node tools/check/snap.mjs`. Expected: exit 0; snapshots `ride-bike.png`, `canoe.png` show the player riding.
- [ ] **Step 5: Measure**: `node tools/check/snap.mjs --headed --bench --only spawn`. Expected: `ms` at most 0.5 above the previous 1.0 ms baseline.
- [ ] **Step 6: Commit** `feat: rideable bikes, scooters and canoes`.

---

### Task 6: Ship to the live site

- [ ] **Step 1:** Update `README.md`'s controls line (E to ride / get off). Run both test suites, `node tools/check/snap.mjs` (Texas State) and the sample campus. Expected: all pass, exit 0.
- [ ] **Step 2:** Walk the spec's quality bar; record pass/fail per line in the merge commit message.
- [ ] **Step 3:** Merge `gameplay-vehicles` into `main` (fast-forward) and push. Wait for Pages `built`, then `node tools/check/snap.mjs --url https://firolo8.github.io/texas-state-campus-sim/ --only none --block unpkg.com`. Expected: exit 0.
