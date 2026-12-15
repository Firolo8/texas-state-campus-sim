# Pounce and Lasso Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two movement toys (spec milestone 7), shipped in two releases. **Release A:** hold C to charge a pounce and leap onto low roofs, with the bobcat leaping alongside. **Release B:** lamp posts along the footpaths, and a keyboard-only lasso (Q) that throws a loop, swings you from lamps and trees, and pulls you up onto roof edges.

**Architecture:** All physics is pure and Node-tested: `air.js` (ballistic flight shared by the pounce and letting go of the rope), `pounce.js` (charge and launch), `lamps.js` (lamp placement), `lasso-aim.js` (target choice), `rope.js` (verlet rope), `lasso.js` (throw, swing, pull-up, reel state machine). Thin three.js layers draw them: `lamps.js` builds the instanced posts, `lasso-rig.js` draws the rope, loop and reticle. `player.js` gains the `pounce`, `fall` and `swing` modes and routes C and Q.

**Tech Stack:** plain ES modules + three.js 0.170.0 (vendored), Node 22 `node --test`, `tools/check/snap.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-14-texas-state-campus-sim-design.md` (sections "Player movement modes", "Controls", "Lasso", "Bobcat pounce", "Bobcat pet", "Quality bar for the public site"; the Lasso section was updated 2026-12-15 for the Q key and generated lamp posts).

## Global Constraints

- **Keyboard only.** Every new action works without a mouse: pounce is C, lasso is Q. Neither needs pointer lock. The on-screen hint and README list both.
- Gravity is the player's existing 14 m/s². Heading convention: forward = (-sin h, -cos h), right = (cos h, -sin h).
- **Pounce:** hold C to charge for up to 0.8 s (crouch shows the charge), release to leap along the player's facing. A tap gives a hop (horizontal 4 m/s, up 6 m/s); a full charge gives horizontal 6.5 m/s, up 13 m/s (apex about 6 m, about 12 m forward on flat ground), linear between. On foot only, and only from the ground.
- **Lasso:** range 30 m. Targets are lamp tops, tree crowns and roof edges whose top is 1.5 to 25 m above the player. The reticle marks the best target within 30° of the camera's view direction with a clear line from the hand. Hold Q to throw; holding keeps you on the rope; releasing lets go with your velocity. Q with no target throws a miss that falls short and is reeled back. Usable on foot and in the air (pounce or falling), not while riding or canoeing.
- **Rope physics:** the loop flies under gravity and arrives in `clamp(distance / 28, 0.25, 0.8)` s. The swing is a pendulum on a fixed rope (length at attach, at least 3 m). W/A/S/D pump at 3 m/s² along the camera's horizontal axes. The rope is 16 verlet segments, sagging when slack and straight when taut. The pull-up reels in at 6 m/s, then lifts the player over the edge onto the roof (at least 0.5 m inside the footprint). It is never a teleport.
- **Lamp posts:** generated at load along `path` segments (not roads or steps) every 18 m, alternating sides 1.6 m from the centreline. Skipped where the spot is inside a building, on water, or within 6 m of another lamp. Height 4.6 m, rope anchor at 4.4 m. Original simple style (dark post, warm lamp head). One draw call.
- **Draw budget:** the lamps add 1 draw call; rope, loop and reticle add at most 3. Frame time stays within 0.3 ms of today's 1.0–1.1 ms (headed bench).
- **Modes:** `foot`, `bike`, `scooter`, `canoe`, `pounce` (flying from C), `fall` (flying after letting go of the rope), `swing` (on the rope, swinging or being pulled up). Entering one ends the last. Landing from `pounce` or `fall` returns to `foot`.
- Walls stop the player during a pounce, a fall and a swing: the player never ends inside a footprint.
- The bobcat leaps with the player's pounce: it flies a matching arc 1.2 m behind and lands beside the player, on a roof if the player lands on one. During a swing it waits and reappears by its existing rules.
- Each release ships only after the quality bar passes (no console errors; walking, riding and the bobcat not broken), after a fresh whole-branch review. KNOWN_ISSUES.md gets anything deferred.

## Review Focus

1. **Pounce or swing into a wall at speed:** the player stops against the wall and drops beside it, never inside the footprint or on top of a roof it didn't clear. Tests in Task 1 (`air: a wall stops the flight outside the footprint`) and Task 8 (`swing: never ends inside a footprint`), shots `pounce-wall` and `lasso-wall`.
2. **Swinging into the ground** (a long rope from a low anchor): the player slides along the ground and keeps swinging, never sinks below it. Test in Task 8 (`swing: ground holds the player up`).
3. **Q pressed while riding or in the canoe, or C pressed in the air:** nothing happens, and no mode changes. Test in Task 2 (`pounce: no launch in the air`) and Task 9 (shot `lasso-riding`).
4. **A frame-time spike** (dt up to 0.05 s after clamping): the rope and pendulum stay finite and don't explode. Test in Task 7 (`rope: stays finite at dt 0.05`) and Task 8 (`swing: stable at dt 0.05`).
5. **A target behind a building or a tree:** it is never offered (no rope through walls). Test in Task 6 (`aim: skips targets without a clear line`).

---

## File Structure

| File | Responsibility |
|---|---|
| `src/air.js` (create) | Pure ballistic flight with walls and landing |
| `src/pounce.js` (create) | Pure charge and launch velocity |
| `src/pet-brain.js` (modify) | `petLeap` |
| `src/lamps.js` (create) | Pure `placeLamps`, plus `buildLamps` (instanced mesh and anchors) |
| `src/trees.js` (modify) | Expose `anchors` |
| `src/lasso-aim.js` (create) | Pure target choice and roof-edge finding |
| `src/rope.js` (create) | Pure verlet rope |
| `src/lasso.js` (create) | Pure lasso state machine: throw, attach, swing, pull-up, reel |
| `src/lasso-rig.js` (create) | Rope, loop and reticle meshes |
| `src/player.js`, `src/pet.js`, `src/main.js`, `src/debug.js`, `src/look.js`, `index.html` (modify) | Wiring, modes, crouch and leap poses, palette, hint |
| `tools/check/snap.mjs`, `tools/check/shots.json` (modify) | New expectations and shots |
| `tests/js/{air,pounce,lamps,lasso-aim,rope,lasso}.test.mjs` (create), `tests/js/pet-brain.test.mjs` (modify) | Tests |
| `README.md`, `KNOWN_ISSUES.md` (modify) | Controls; deferred items |

---

## Release A: the pounce

### Task 1: Ballistic flight

**Files:** Create `src/air.js`, `tests/js/air.test.mjs`.

**Interfaces:**
- Produces `G = 14`.
- Produces `flyStep(body: { x, y, z, vx, vy, vz }, dt, world: { surface(x, z, y): number, blocked(x, z, y): boolean }): { x, y, z, vx, vy, vz, landed: boolean }`. It applies gravity, then moves. A horizontal step into a blocked point tries the x-only and z-only parts (slide), and zeroes the blocked velocity component. It lands when `y <= surface(x, z, y)`: y snaps to the surface, all velocity is zeroed, and `landed` is true.
- `blocked` for the campus is the pet's `petWorld(...).blocked` (a wall is a building whose top is above `y + 0.6`).

- [ ] **Step 1: Write the failing tests** in `tests/js/air.test.mjs`, using a flat world, a world with a 5.1 m-high box roof spanning z ∈ [-14, -7], and a world with a 20 m-high wall at z < -5:
  - `air: a full launch peaks near 6 m and lands about 12 m away` (vh 6.5 north, vy 13; apex 5.5–6.5, landing distance 11–13).
  - `air: lands on a low roof ahead` (same launch with the 5.1 m roof; landed y = 5.1, z within the roof).
  - `air: a wall stops the flight outside the footprint` (20 m wall; never blocked at any step; lands at z ≥ -5; vz is 0 after contact).
  - `air: slides along a wall` (launch north-east into the wall; x keeps increasing after contact).
- [ ] **Step 2: Run** `node --test tests/js/air.test.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `flyStep`.**
- [ ] **Step 4: Run** `node --test tests/js/air.test.mjs`. Expected: 4 pass.
- [ ] **Step 5: Commit** `feat: ballistic flight for pounce and letting go of the rope`.

### Task 2: Charge, launch and the player's pounce

**Files:** Create `src/pounce.js`, `tests/js/pounce.test.mjs`. Modify `src/player.js`, `src/modes.js` (comment only), `src/debug.js` if needed, `index.html`, `tools/check/snap.mjs`, `tools/check/shots.json`.

**Interfaces:**
- Consumes `flyStep`, `G` (Task 1).
- Produces `POUNCE = { charge: 0.8, hop: [4, 6], full: [6.5, 13] }` ([horizontal, up] m/s).
- Produces `charge(c: number, held: boolean, dt): number`, which rises by dt / 0.8, capped at 1, while held, and is 0 when not held.
- Produces `launch(c, yaw): { vx, vy, vz }`, interpolating linearly from hop to full along forward = (-sin yaw, -cos yaw).
- Produces `canPounce(mode, onGround): boolean`, true only for `'foot'` on the ground.
- Player: `st.charge` (0–1). While C is held and `canPounce`, the charge rises and the body crouches: body scale y = 1 − 0.3·charge, and walking slows to half speed. On C release with charge > 0: `modes.enter('pounce')`, with the velocity from `launch`. In `pounce` and `fall`, each frame runs `flyStep` with the player's own `collide()` after it, plus air control of 2 m/s² from WASD. On `landed`, mode returns to `foot`. `api.flight` holds `{ vx, vy, vz }` (read by the pet and the checker).
- Checker: a new `expect.landedOnRoof` (the player's y is within 0.1 of a building top whose footprint contains them). `mode` is already supported.

- [ ] **Step 1: Write the failing tests** in `tests/js/pounce.test.mjs`:
  - `pounce: charge fills in 0.8 s and resets on release`.
  - `pounce: a tap hops, a full charge leaps` (launch(0, 0) = {vx 0, vy 6, vz -4}; launch(1, 0) = {vx 0, vy 13, vz -6.5}; launch(0.5, π/2).vx = -5.25).
  - `pounce: no launch in the air or while riding` (canPounce('foot', false), canPounce('bike', true) and canPounce('swing', true) are all false).
- [ ] **Step 2: Run** `node --test tests/js/pounce.test.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `pounce.js`**, then wire the player (C key, crouch, the `pounce`/`fall` flight branch beside `walk()`). Update the hint to `Click or use arrows to look · WASD to walk · Shift sprint · Space jump · hold C to pounce · E to interact`. Ruling to record: the existing hint said "Click to look around". Keep that, but don't require a click for any new action.
- [ ] **Step 4: Run** `node --test 'tests/js/*.test.mjs'`. Expected: all pass.
- [ ] **Step 5: Add shots** to `shots.json`. Find the spots by script from the data: the lowest building (5.1 m) with open flat ground 8 m in front of a wall face, and a 12 m-plus building for the wall shot.
  - `pounce-hop`: tap C for 50 ms; expect mode `foot` after 90 frames, `movedAtLeast` 2.
  - `pounce-roof`: hold C for 900 ms facing the low roof; expect `landedOnRoof`, mode `foot`.
  - `pounce-wall`: full pounce into the tall building; expect `outsideFootprints`, `maxAboveGround` 0.2.
  - Run `node tools/check/snap.mjs --only pounce-hop,pounce-roof,pounce-wall,ride-bike,pet-follow` against `python3 tools/serve.py 5390`. Expected: no errors, every expect passes.
- [ ] **Step 6: Commit** `feat: hold C to pounce`.

### Task 3: The bobcat leaps with you

**Files:** Modify `src/pet-brain.js`, `src/pet.js`, `tests/js/pet-brain.test.mjs`, `tools/check/shots.json`, `KNOWN_ISSUES.md`.

**Interfaces:**
- Consumes `player.modes.current === 'pounce'` and `player.pos` (Task 2).
- Produces `petLeap(pet, p: { x, z, y, yaw }, world): pet` with `state: 'leap'`. The pet goes to the spot 1.2 m behind the player along their yaw, at the player's height, facing the yaw. If that spot is blocked at that height, it goes to the player's own x, z. While `pounce` is active, `pet.js` calls `petLeap` instead of `petStep`. On the first frame after, `petStep` resumes (its level rule brings the pet up if it isn't on the player's level).
- Leap pose: the body pitches up −0.25 rising and +0.25 falling (from `flight.vy`), the front legs reach forward (rotation −0.9) and the hind legs stretch back (+0.9).

- [ ] **Step 1: Write the failing tests:**
  - `leap: flies 1.2 m behind at the player's height`.
  - `leap: falls back to the player's spot when the spot behind is a wall`.
- [ ] **Step 2: Run** `node --test tests/js/pet-brain.test.mjs`. Expected: the 2 new tests FAIL (`petLeap` not exported).
- [ ] **Step 3: Implement `petLeap` and the pet.js branch and pose.**
- [ ] **Step 4: Run** `node --test 'tests/js/*.test.mjs'`. Expected: all pass.
- [ ] **Step 5: Add shot `pet-pounce`** (the `pounce-roof` setup plus `petCam`). Expect `landedOnRoof`, `petWithin` 3, `petAboveGround` 4. Add a mid-leap `pet-pounce-air` snapshot at 25 frames with `petCam` so the pose can be looked at. Run it. Expected: passes, and the bobcat is visibly in the air beside the player. Update KNOWN_ISSUES "doesn't leap down" to say it now leaps on a pounce but still reappears after a plain jump.
- [ ] **Step 6: Commit** `feat: the bobcat leaps with your pounce`.

### Task 4: Ship release A

- [ ] **Step 1:** Update README controls (C), and add anything deferred to KNOWN_ISSUES.
- [ ] **Step 2:** Full suite. Run `node tools/check/snap.mjs` (all shots), `--url 'http://127.0.0.1:5390/?data=sample' --only spawn`, and `--headed --bench --only none`. Expected: no errors; bench within 0.3 ms of 1.0–1.1 ms.
- [ ] **Step 3:** Fresh whole-branch review on opus (requesting-code-review), with this plan's Review Focus items 1 and 3. Fix Critical/Important red→green.
- [ ] **Step 4:** Ship: fast-forward main, push, wait for Pages, then live `--only none` plus the pounce and pet shots with `noSnap`. Expected: no errors.

## Release B: lamp posts and the lasso

### Task 5: Lamp posts

**Files:** Create `src/lamps.js`, `tests/js/lamps.test.mjs`. Modify `src/look.js` (palette `lampPost: '#2e3a33'`, `lampHead: '#f3d79a'`), `src/main.js`, `src/debug.js`.

**Interfaces:**
- Produces `LAMPS = { spacing: 18, side: 1.6, gap: 6, height: 4.6, anchor: 4.4 }`.
- Produces `placeLamps(paths: [{ k, w, p }], isFree(x, z): boolean): [x, z][]` (pure). It walks each `k === 'path'` polyline. `p` is a flat [x, z, x, z, …] list (check the data and follow it). It places a lamp every `spacing` metres of cumulative length, starting half a spacing in, alternating left and right, `side` metres off the centreline. A spot is dropped when `!isFree` or another lamp is within `gap`.
- Produces `buildLamps(points, heightAt): { group, anchors: [{ x, y, z, kind: 'lamp' }], stats: { lamps, drawCalls: 1, triangles } }`. One InstancedMesh of one merged geometry: post, arm and lamp head, vertex-coloured, with the shared `solidMaterial()`.
- main.js: `isFree = (x, z) => !inBuilding(x, z) && !(onWater(x, z) && !onPath(x, z))`. `info.lamps = lamps.stats`.

- [ ] **Step 1: Write the failing tests:**
  - `lamps: one every 18 m along a straight path, alternating sides` (a 100 m path gives 5 or 6 lamps, at ±1.6 m, alternating).
  - `lamps: roads and steps get none`.
  - `lamps: skips spots that are not free`.
  - `lamps: never two within 6 m` (two crossing paths).
- [ ] **Step 2: Run** `node --test tests/js/lamps.test.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement**, then wire into main.js.
- [ ] **Step 4: Run** the suite. Expected: all pass. Run the checker with `--only spawn,quad`. Expected: no errors, and lamps visible along the walkways in the snapshots. Note the lamp count from `info` in the ledger. Expected: roughly 1,000–2,000.
- [ ] **Step 5: Commit** `feat: lamp posts along the footpaths`.

### Task 6: Lasso targets

**Files:** Create `src/lasso-aim.js`, `tests/js/lasso-aim.test.mjs`. Modify `src/trees.js`.

**Interfaces:**
- trees.js produces `anchors: [{ x, y, z, kind: 'tree' }]`, one per tree. y = ground + 5.5 × the tree's height scale for oaks, + 3.5 × the scale for conifers (where the crown starts). Use the same random draws, so the trees themselves don't move.
- Produces `AIM = { range: 30, cone: Math.PI / 6, minUp: 1.5, maxUp: 25 }`.
- Produces `indexAnchors(anchors): Grid` (geom `Grid`, cell 16).
- Produces `pickTarget(index, eye: {x,y,z}, dir: {x,y,z} (unit, camera view), clear(a, b): boolean, roof: target|null): { x, y, z, kind } | null`. Candidates are anchors within `range` of the eye and within `cone` of `dir`, with `clear(eye, anchor)`, plus `roof`. The score is angle + 0.3 · distance / range, and the lowest wins.
- Produces `roofEdge(grid, eye, dir, playerY): { x, y, z, kind: 'roof', building } | null`. It walks the horizontal part of `dir` from the eye in 0.5 m steps to `range`. The first footprint met with `minUp ≤ top − playerY ≤ maxUp` gives the edge point: the last outside step, at y = top. A building taller than that range blocks the walk and gives null.
- Produces `clearLine(grid)(a, b): boolean`. It samples every 1 m, excluding the last 0.5 m, and fails if a point is inside a footprint below its top.

- [ ] **Step 1: Write the failing tests:**
  - `aim: picks the target nearest the view direction` (two lamps; the one at 5° beats the one at 20°, even if farther).
  - `aim: ignores targets beyond 30 m or outside 30°`.
  - `aim: skips targets without a clear line` (a box building between eye and lamp).
  - `aim: finds a roof edge ahead at the building's top`.
  - `aim: no roof edge for a building over 25 m up or under 1.5 m up`.
- [ ] **Step 2: Run** `node --test tests/js/lasso-aim.test.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `lasso-aim.js` and the tree anchors.
- [ ] **Step 4: Run** the suite. Expected: all pass.
- [ ] **Step 5: Commit** `feat: lasso targets from lamps, trees and roof edges`.

### Task 7: The rope

**Files:** Create `src/rope.js`, `tests/js/rope.test.mjs`.

**Interfaces:**
- Produces `makeRope(n = 16, at: {x,y,z}): { pts: Float64Array(3(n+1)), prev: Float64Array }`.
- Produces `ropeStep(rope, a, b, length, dt)`. It pins point 0 to `a` and point n to `b`. Verlet runs with gravity G and 0.98 damping, then 8 distance-constraint passes with segment rest length `max(length, |b − a|) / n`. It mutates in place.

- [ ] **Step 1: Write the failing tests:**
  - `rope: sags when slack` (ends 6 m apart, length 10; after 2 s the midpoint is ≥ 1.5 m below the line).
  - `rope: straight when taut` (length = distance; midpoint within 0.15 m of the line).
  - `rope: stays finite at dt 0.05` (600 steps with the ends moving 20 m/s; every coordinate finite, every segment ≤ 2 × rest).
- [ ] **Step 2: Run** `node --test tests/js/rope.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it. Expected: 3 pass.
- [ ] **Step 5: Commit** `feat: verlet rope`.

### Task 8: Throw, swing, pull-up, reel

**Files:** Create `src/lasso.js`, `tests/js/lasso.test.mjs`.

**Interfaces:**
- Consumes `G`, `flyStep` world shape (Task 1), and targets from Task 6.
- Produces `LASSO = { speed: 28, minT: 0.25, maxT: 0.8, minLen: 3, pump: 3, reel: 20, pullSpeed: 6, over: 0.35 }`.
- Produces `newLasso(): { state: 'idle' }`.
- Produces `lassoStep(L, body: {x,y,z,vx,vy,vz}, input: { held, target, pump: {x, z} }, dt, world): { lasso, body, mode: 'foot'|'swing'|'fall'|null }`. `mode` null means no change. States:
  - **idle:** `held` and not already held last frame. If there's a target, the state becomes `throw`. The loop starts at the hand (body + 1.4 m up) with the ballistic velocity that reaches the target in T = clamp(d / speed, minT, maxT): v = (target − hand) / T − ½ g T. With no target, it throws a miss 14 m along the pump/facing direction with an upward lob, and the state becomes `miss`.
  - **throw:** the loop flies. At time T it attaches. A roof target gives `pull`; a lamp or tree gives `swing` with rope length = max(minLen, distance). Releasing `held` mid-throw turns it into `miss`.
  - **swing:** gravity plus pump, then the position is constrained to the sphere (beyond the length, project back and remove the outward radial velocity). The ground (`surface`) holds the player up. Walls use the same slide as flyStep. Releasing gives `fall` with the current velocity. Returns mode `swing` on entry.
  - **pull:** the rope shortens at `pullSpeed`, moving the player toward the edge point. Within 0.6 m below the edge, the player rises to the top and moves inward along the edge's inward normal, taking `over` seconds, until 0.5 m inside, then stands (mode `foot`). Ruling to record: the pull-up finishes even if Q is released, so a half-done climb never drops you.
  - **miss:** the loop falls under gravity for 0.6 s, then **reel:** it returns to the hand at `reel` m/s and goes to idle on arrival.
- The lasso exposes `loop: {x,y,z}`, `anchor`, `length` for drawing.

- [ ] **Step 1: Write the failing tests** (anchor at (0, 10, 0), flat ground at 0):
  - `throw: reaches the target in T and attaches`.
  - `swing: period close to a pendulum's` (length 6, start at 20°; measured period within 10% of 2π√(6/14)).
  - `swing: doesn't gain energy without pumping` (the peak height after 5 s ≤ the starting height + 0.05).
  - `swing: pumping gains height`.
  - `swing: letting go keeps the velocity and enters fall`.
  - `swing: ground holds the player up` (length 12; y never below 0).
  - `swing: never ends inside a footprint` (a wall world; position never blocked).
  - `swing: stable at dt 0.05`.
  - `pull: ends standing on the roof at least 0.5 m inside` (box roof 8 m high; mode `foot`, y = 8).
  - `miss: falls short and reels back to idle`.
- [ ] **Step 2: Run** `node --test tests/js/lasso.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the suite. Expected: all pass.
- [ ] **Step 5: Commit** `feat: lasso throw, swing, pull-up and reel`.

### Task 9: The lasso in the game

**Files:** Create `src/lasso-rig.js`. Modify `src/player.js`, `src/main.js`, `src/debug.js`, `index.html`, `tools/check/snap.mjs`, `tools/check/shots.json`, `src/modes.js` (comment).

**Interfaces:**
- Consumes everything above.
- `createLassoRig()`: `{ group, update(lasso, hand, rope, target) }`. The rope is an InstancedMesh of 16 thin cylinders (r 0.02, `palette.rope = '#c8a46a'`), the loop is a torus (r 0.35), and the reticle is a ring sprite at the target that is always on top (depthTest off), shown only when the player can throw. 3 draw calls.
- Player: Q is read each frame (held state). Can throw in `foot`, `pounce` and `fall`; ignored in `bike`, `scooter` and `canoe`. Each frame on foot or in the air, the player finds the target: `roofEdge` plus `pickTarget` from the camera's eye and view direction, at most 10 times a second (cached between). It runs `lassoStep`, enters the mode it returns, and in `swing` lets the lasso move the body (the player's `collide()` runs after it). `api.lasso` holds the state.
- Checker: `expect.lassoState` (string) and `expect.minAboveGround`. A `target: "lamp" | "tree" | "roof"` shot field turns the camera toward the nearest such target first (via a debug `toolkit.aimAt(kind)`).

- [ ] **Step 1: Write the failing check first.** Add the shots, then run them. Expected: FAIL (no lasso yet).
  - `lasso-lamp`: aim at a lamp, hold Q for 1500 ms; snapshot mid-swing; expect `lassoState: 'swing'`.
  - `lasso-fling`: hold Q for 1200 ms, then release; after 60 frames expect `movedAtLeast` 8.
  - `lasso-tree`: same as `lasso-lamp`, on a tree.
  - `lasso-roof`: aim at a roof edge, hold Q for 4000 ms; expect `landedOnRoof`, mode `foot`.
  - `lasso-miss`: face open sky over a lawn, tap Q; after 90 frames expect `lassoState: 'idle'`, mode `foot`.
  - `lasso-wall`: swing toward a building; expect `outsideFootprints`.
  - `lasso-riding`: on a bike, hold Q; expect mode `bike`, `lassoState: 'idle'`.
- [ ] **Step 2: Implement** `lasso-rig.js` and the player and main wiring. Update the hint to add `hold Q to lasso`.
- [ ] **Step 3: Run** the suite and all shots. Expected: all pass, and the rope visibly sags in flight and is taut while swinging. Look at the snapshots.
- [ ] **Step 4: Commit** `feat: keyboard lasso: aim reticle, rope, swing and pull-up`.

### Task 10: Ship release B

- [ ] **Step 1:** README controls (Q, lamps), KNOWN_ISSUES additions (lamp posts and trees aren't solid, if not done), and the `deferred` items.
- [ ] **Step 2:** Full suite, all shots, the sample campus, and the headed bench. Expected: no errors; bench within 0.3 ms of today.
- [ ] **Step 3:** Fresh whole-branch review on opus, with the Review Focus. Fix Critical/Important red→green.
- [ ] **Step 4:** Ship and verify live, as in Task 4.
