# Bobcat Pet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An original, unnamed cartoon bobcat trots a few metres behind the player, sits when the player stops, keeps up on a bike or scooter, rides along in the canoe, and reappears beside the player if it falls far behind or gets stuck. (Spec milestone 6.)

**Architecture:** The pet's decisions and motion are one pure module (`pet-brain.js`, Node-tested), fed the player's position and velocity each frame. `pet.js` draws the bobcat (a merged body mesh plus four animated legs, one shared material) and wires the brain to the player, buildings, water and the canoe. The checker learns `pet*` expectations so following, sitting, riding, roofs and the canoe are proven in a real browser.

**Tech Stack:** plain ES modules + three.js 0.170.0 (vendored), Node 22 `node --test`, `tools/check/snap.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-14-texas-state-campus-sim-design.md` (sections "Bobcat pet", "Anti-goals", "Quality bar for the public site").

## Global Constraints

- An original cartoon bobcat in the toolkit's low-poly style: tawny coat with darker spots, cream belly and muzzle, tufted black-tipped ears, a short bobbed tail. No name. No resemblance to the official mascot costume (no clothing, no upright pose, no logo colours as a costume).
- Plain ES modules, no build step; one shared `solidMaterial()`; the pet adds at most 5 draw calls and 2,000 triangles, and at most ~0.5 ms per frame.
- The pet never stands inside a building footprint and never walks into water (in the canoe it sits in the canoe).
- Following distance about 2.5 m behind the player; sits when the player has been still for 0.6 s.
- Keeps up with a bike (13 m/s, faster downhill): pet top speed 18 m/s.
- Reappears beside the player when more than 25 m away, or when stuck (less than 0.5 m of progress in 1.5 s while more than 4 m away).
- The pounce leap is milestone 7's job; this plan leaves a `pet.leap` hook out (YAGNI) and milestone 7 adds it.
- Ships to the live site only after the quality bar passes (no console errors; walking and riding not broken).

## Review Focus

1. **Player on a roof** (dropped there, later pounced/lassoed): the pet reappears on the same roof beside the player, not on the ground below or inside the building. Test in Task 1 (`reappears on the player's roof`) and Task 3 (`pet-roof` shot).
2. **Pet behind a wall** (player walks round a long building): the pet slides along the wall, then reappears if stuck; it never ends inside a footprint. Test in Task 1.
3. **Reappear spot blocked** (player boxed in or standing at the river's edge): the pet tries the next spot; if none is free it reappears on the player's own spot rather than in a wall or the water. Test in Task 1.
4. **Fast riding downhill** (bike above 13 m/s): the pet keeps up or reappears; it never trails off and stays lost. Test in Task 1.
5. **Getting into and out of the canoe:** the pet hops into the canoe with the player and back onto land when the player gets out. Test in Task 3 (`pet-canoe`, `pet-canoe-out`).

---

## File Structure

| File | Responsibility |
|---|---|
| `src/pet-brain.js` (create) | Pure follow / sit / reappear logic |
| `src/pet.js` (create) | Bobcat model, leg and sit animation, wiring to player, world and canoe |
| `src/main.js`, `src/debug.js` (modify) | Build the pet, update it each frame, expose `toolkit.pet` |
| `tools/check/snap.mjs`, `tools/check/shots.json` (modify) | `pet*` expectations and shots |
| `tests/js/pet-brain.test.mjs` (create) | Brain tests |
| `README.md`, `KNOWN_ISSUES.md` (modify) | Mention the pet; add anything found and deferred |

---

### Task 1: The pet's brain

**Files:** Create `src/pet-brain.js`, `tests/js/pet-brain.test.mjs`.

**Interfaces:**
- Produces `PET = { behind: 2.5, side: 0.8, max: 18, sitAfter: 0.6, far: 25, stuckTime: 1.5, stuckMin: 0.5, stuckDist: 4 }`.
- Produces `newPet(x, z, y): { x, z, y, heading, speed, state: 'follow' | 'sit', still: number, stuck: number, progressFrom: [x, z] }`.
- Produces `petStep(pet, player: { x, z, y, yaw, vx, vz }, dt, world: { blocked(x, z): boolean, wet(x, z): boolean, surface(x, z, y): number }): pet` (a new object). Rules:
  - **Goal:** `behind` metres behind the player (opposite the player's facing, forward = (-sin yaw, -cos yaw)) and `side` metres to its right.
  - **Speed:** toward `min(max, 3 × distance-to-goal, ≥ player speed + 2 when the goal is more than 1 m away)`; it accelerates at 30 m/s² (snappy, cartoon).
  - **Walls and water:** a step into a blocked or wet point tries the x-only and z-only parts of the step (slides along the wall); if both fail it stays put.
  - **Height:** `y = world.surface(x, z, y)` (roofs as for the player).
  - **Sit:** when the player's speed has been under 0.3 m/s for `sitAfter` seconds and the pet is within 1 m of its goal, `state = 'sit'`; any player movement returns it to `'follow'`.
  - **Reappear:** if farther than `far` from the player, or stuck (`stuckTime` seconds with less than `stuckMin` progress toward the player while farther than `stuckDist`), it reappears at the first free spot among: the goal, 1.2 m left of the player, 1.2 m right, 1.2 m behind; free = not blocked and not wet at that point. If none is free, it reappears on the player's own spot. After reappearing `y = player.y` (so it lands on the player's roof), heading = player yaw.

- [ ] **Step 1: Failing tests** (`world = { blocked: () => false, wet: () => false, surface: () => 0 }`, 60 steps per second):
  - `follows to a few metres behind`: player still at (0, 0) facing north, pet at (0, 10). After 3 s the pet is between 1.5 and 3.5 m from the player and south of it (z > 0).
  - `sits once the player stops`: same, after 4 s `state === 'sit'`; then the player moves at 4 m/s for 0.2 s and `state === 'follow'`.
  - `keeps up with a bike`: the player moves north at 13 m/s for 6 s (and at 17 m/s for 6 s, downhill); the pet is never more than 25 m behind at the end of any step, i.e. it keeps up or reappears.
  - `reappears when far`: pet at (100, 0); after one step it is within 3 m of the player.
  - `slides along a wall and never enters it`: a wall `blocked = x > -5 && x < 5 && z > 3 && z < 4` between pet at (0, 20) and player at (0, 0); over 5 s no pet position is blocked, and at the end the pet is within 4 m of the player.
  - `reappears on the player's roof`: `surface` is 12 inside the square (-10..10, -10..10) when y ≥ 11.4, else 0; player at (0, 0, y 12); pet at (60, 0, 0). After one step `pet.y === 12`.
  - `blocked reappear spots fall back to the player's spot`: everything blocked except within 0.1 m of the player; pet at (100, 0) → after one step at the player's (x, z).
  - `never reappears in water`: `wet = x > 0`; player at (0, 0) facing north (so its right side is wet); pet at (100, 0) → after one step `!wet(pet.x, pet.z)`.
- [ ] **Step 2: Run** `node --test 'tests/js/*.test.mjs'`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `src/pet-brain.js`.
- [ ] **Step 4: Run.** Expected: PASS (all suites).
- [ ] **Step 5: Commit** `feat(pet): follow, sit and reappear logic`.

---

### Task 2: The bobcat

**Files:** Create `src/pet.js`. Modify `src/main.js` (build after vehicles, `pet.update(dt)` after `player.update(dt)` in `frame`), `src/debug.js` (`toolkit.pet`).

**Interfaces:**
- Consumes: `newPet`, `petStep`, `PET` (Task 1); `surfaceAt` (`surface.js`); `player.pos`, `player.state.yaw`, `player.modes.current`; `vehicles.riding`, `vehicles.inFootprint`, `vehicles.onWater` (vehicles.js); water under paths counts as land for the pet as for bikes (`makePathTest`).
- Produces: `createPet({ player, vehicles, heightAt, buildings, onWater, onPath }) → { group, update(dt), get state(), get pos(), stats: { drawCalls, triangles } }`.
- Player velocity is derived each frame from the change in `player.pos` (no player changes).
- **In the canoe** (`player.modes.current === 'canoe'`): the pet sits at the canoe's bow (1.4 m forward of its centre, on the hull floor) facing forward; when the player gets out, it reappears beside the player (Task 1 rules) and follows again.
- **Model** (faces -z; about 0.45 m tall at the shoulder, 0.9 m long, a little cartoonish: big head, big paws): body (stretched icosahedron), chest and belly patch (cream), head (sphere) with cream muzzle, nose, eyes, two ears (cones) with black tufts, cheek ruffs, a short bobbed tail with a white underside, 6–8 dark spots on the back and flanks. Body, head, ears and tail merge into one mesh; four legs are separate meshes swung by a distance-driven phase (like the player's feet), so legs never slide. **Sit pose:** body pitched up about 35°, hind legs folded under, front legs straight. Colours: coat `#b8875a`, spots `#6e4b2e`, cream `#efe3cb`, tufts and nose `#2b2420`. Add these to `palette` in `look.js` as `petCoat`, `petSpots`, `petCream`, `petDark`.

- [ ] **Step 1: Build** the model and wiring.
- [ ] **Step 2: Snapshot** shots `pet-close` (stand still 2 s at the spawn, then a free camera 3 m from the pet at its height) and `pet-walk` (walk 2 s, snapshot from behind). Look at both: a bobcat a stranger would call a bobcat, readable spots and ear tufts, legs moving while walking, sitting when still. Iterate until it reads.
- [ ] **Step 3: Run** `node tools/check/snap.mjs --only spawn,pet-close,pet-walk` and the sample campus. Expected: exit 0.
- [ ] **Step 4: Commit** `feat(pet): the bobcat`.

---

### Task 3: Proof in the browser, then ship

**Files:** Modify `tools/check/snap.mjs`, `tools/check/shots.json`, `README.md`, `KNOWN_ISSUES.md`.

**Interfaces:**
- `expect` gains `petWithin: number` (pet-to-player distance ≤), `petState: 'follow' | 'sit'`, `petAboveGround: number` (pet y − terrain ≥), `petOutsideFootprints: true` (unless `petAboveGround` is also set), `petOnWater: boolean`.
- `keys` already supports holding any key; an idle wait is `["KeyX", ms]` (an unused key).

- [ ] **Step 1: Shots:**
  - `pet-follow`: spawn, `KeyW` 3000 ms → `{ petWithin: 6, petOutsideFootprints: true }`.
  - `pet-sit`: continue, idle 2000 ms → `{ petState: 'sit', petWithin: 4 }`.
  - `pet-bike`: beside a bike at the arch rack, E, `KeyW` 5000 ms → `{ mode: 'bike', petWithin: 25, petOutsideFootprints: true }`.
  - `pet-roof`: drop 40 m onto Alkek, idle 3000 ms → `{ petAboveGround: 20, petWithin: 4 }`.
  - `pet-canoe`: beside a canoe, E, `KeyW` 3000 ms → `{ mode: 'canoe', petOnWater: true, petWithin: 2.5 }`.
  - `pet-canoe-out`: put a canoe 1 m off the Sewell Park bank, board it, E → `{ mode: 'foot', petOnWater: false, petWithin: 4 }`.
- [ ] **Step 2: Run** `node tools/check/snap.mjs`. Expected: exit 0. Watch at least one shot fail first by temporarily breaking a rule (e.g. comment out the reappear) to prove the expectation bites; restore.
- [ ] **Step 3: Measure** `node tools/check/snap.mjs --headed --bench --only spawn`. Expected: `ms` ≤ previous 1.0 ms + 0.5.
- [ ] **Step 4:** README: the pet in the opening paragraph. KNOWN_ISSUES: add anything found and deferred. Both test suites pass; sample campus exit 0.
- [ ] **Step 5: Commit** `test(pet): browser checks; docs`.
- [ ] **Step 6: Final review, then ship:** whole-branch review by a fresh reviewer; fix Critical/Important with tests first; merge `pet-bobcat` into `main` (fast-forward), push, wait for Pages `built`, then `node tools/check/snap.mjs --url https://firolo8.github.io/texas-state-campus-sim/ --only none --block unpkg.com`. Expected: exit 0.
