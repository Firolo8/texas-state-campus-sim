# Texas State Campus Sim: Base, Look and Ship Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A recognisable, walkable Texas State (San Marcos) campus with the river, spawning at the arch, with the new loading screen, a Texas State palette, the arch and Old Main as landmarks, hosted on GitHub Pages and ready for the author to submit to the world map. (Spec milestones 1–3.)

**Architecture:** Extend the toolkit in place. Pure logic (river buffering, content loading, the loading bar's motion) goes in small modules with unit tests (Python `unittest`, Node's built-in `node --test`). Anything visual is checked with a headless-Chrome snapshot script that drives the page's existing `window.toolkit` and fails on console errors. Hand-authored content (spawn, named places) lives in `data/texstate-content.json`.

**Tech Stack:** Python 3 standard library (fetch script), plain ES modules + three.js 0.170.0 (no build step), Node 22 for tests and a dev-only check script (`puppeteer-core` driving the installed Google Chrome), GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-14-texas-state-campus-sim-design.md`

## Global Constraints

- Plain ES modules, no build step; the shipped site needs only static hosting.
- three.js pinned at 0.170.0; shipped from a local `vendor/` copy, not a CDN.
- Budgets: whole frame about 10 ms at the spawn view on a recent laptop; one landmark at most 20k triangles and 3 draw calls; one draw call per 250 m building chunk; no new ShaderMaterial per object.
- The "© OpenStreetMap contributors" credit stays visible on the page.
- Title and page state the site is unofficial and not affiliated with Texas State. No Texas State logos and no official mascot likeness.
- Campus area: main campus and Sewell Park only (not the stadium/athletics area, not Spring Lake). Fixed once fetched.
- `localStorage` use, if any, is wrapped in try/catch.
- Dev-only tooling (`tools/check/`, `tests/`, `node_modules/`) is never loaded by the page.
- The loading bar never shows 100% before the campus is ready; shape: quick jump at the start, steady middle, fast finish.
- Every push to the live site first passes the spec's "Quality bar for the public site".

## Review Focus

1. **Overpass busy or down during the fetch** (both public servers were overloaded during planning): the fetch should be retryable against a mirror with `--overpass URL`, and a failed fetch must not leave a partial `data/texstate.json`. Test in Task 1.
2. **Content file missing or malformed** (`data/<name>-content.json` absent, bad JSON, or `spawn` missing): the page should still load, spawn at the toolkit's default, and log one warning. Test in Task 3.
3. **River line edge cases** (duplicate consecutive points, a two-point line, a line crossing the bbox edge): buffering should still give one valid, non-self-overlapping ring or be skipped. Tests in Task 1.
4. **Loading failures** (data 404, no WebGL 2, an exception mid-build): the caption is replaced by a plain error message and the bar never reaches 100%. Test in Task 4.
5. **Hosted under a subpath** (GitHub Pages serves `https://<user>.github.io/<repo>/`): every URL the page loads must be relative so it works there. Checked in Task 8 by serving the parent folder locally and loading `/campus-toolkit/`.

---

## File Structure

| File | Responsibility |
|---|---|
| `tools/fetch_campus.py` (modify) | Add river lines to the query, buffer them into water areas when no water area covers them, `--overpass` mirror option, write output atomically |
| `tests/test_fetch_campus.py` (create) | Unit tests for the fetch script's new functions |
| `data/texstate.json` (create, generated) | Baked campus |
| `data/texstate-content.json` (create) | Spawn point and named places (later plans add NPCs, racks, etc.) |
| `src/content.js` (create) | Load and validate a campus's content file; pure helpers, no three.js import |
| `src/loading.js` (create) | Loading bar motion and caption picking; pure, no DOM |
| `src/loading-captions.js` (create) | Caption text per loading stage |
| `src/main.js` (modify) | Default campus `texstate`, content file, spawn, wire the new loading bar |
| `index.html` (modify) | Title, unofficial notice, controls, percentage and caption elements, local import map |
| `src/look.js` (modify) | Texas State palette |
| `src/landmarks/arch.js`, `src/landmarks/old-main.js` (create) | Hand-built landmarks |
| `src/landmarks/index.js` (modify) | Register them; support landmarks placed at a point (for an arch that is not a building) |
| `tools/check/snap.mjs`, `tools/check/package.json`, `tools/check/shots.json` (create) | Dev-only headless snapshot and console-error check |
| `tests/js/*.test.mjs` (create) | Unit tests for `content.js` and `loading.js` |
| `vendor/three/` (create) | Local three.js 0.170.0 files |
| `README.md` (modify) | Short Texas State section at the top: what it is, unofficial notice, how to run |

---

### Task 1: Repository setup and river support in the fetch script

**Files:**
- Create: `tests/test_fetch_campus.py`
- Modify: `tools/fetch_campus.py` (`overpass()` at lines ~349-370, `bake()` at ~416-502, `main()` at ~556-587), `.gitignore`

**Interfaces:**
- Produces:
  - `buffer_line(pts: list[tuple[float, float]], width: float) -> list[tuple[float, float]]`: a closed ring (not repeating the first point) around the polyline, `width` metres across, outer-ring orientation (positive `signed_area`). Returns `[]` if the line has fewer than 2 distinct points.
  - `point_in_rings(rings: list[list[tuple]], x: float, z: float) -> bool`: even-odd test, same rule as `src/geom.js` `inside`.
  - `bake()` output: river lines whose midpoint is not inside any baked `water` area become `{'k': 'water', 'name': <river name if any>, 'rings': [...]}` areas, width from the `width` tag via `num()`, else `RIVER_W = 20`.
  - CLI: `--overpass URL` (default `OVERPASS`). Output written to `data/<name>.json.tmp` then `os.replace`d into place.

- [ ] **Step 1: Initialise the repository**

Run: `cd /Users/Fidel/Downloads/campus-toolkit && git init && printf 'node_modules/\n*.tmp\n' >> .gitignore && git add -A && git commit -m "chore: import campus toolkit and Texas State spec"`
Expected: a first commit containing the toolkit and `docs/`.

- [ ] **Step 2: Write the failing tests** in `tests/test_fetch_campus.py`. Load the module by path: `importlib.util.spec_from_file_location('fc', <repo>/tools/fetch_campus.py)`.

```python
class BufferLine(unittest.TestCase):
    def test_straight_line_gives_rectangle_of_width(self):
        r = fc.buffer_line([(0, 0), (100, 0)], 20)
        self.assertGreater(fc.signed_area(r), 0)
        self.assertAlmostEqual(abs(fc.signed_area(r)), 2000, delta=1)
    def test_duplicate_points_ignored(self):
        self.assertAlmostEqual(abs(fc.signed_area(fc.buffer_line([(0, 0), (0, 0), (50, 0), (50, 0)], 10))), 500, delta=1)
    def test_single_point_returns_empty(self):
        self.assertEqual(fc.buffer_line([(5, 5), (5, 5)], 10), [])
    def test_bend_keeps_positive_area_and_contains_centreline(self):
        r = fc.buffer_line([(0, 0), (50, 0), (50, 50)], 10)
        self.assertGreater(fc.signed_area(r), 0)
        self.assertTrue(fc.point_in_rings([r], 25, 0) and fc.point_in_rings([r], 50, 25))

class BakeRiver(unittest.TestCase):
    # minimal OSM: a river way of 3 nodes across a 200 m bbox around (0,0); heights_fn returns None (flat)
    def test_river_line_becomes_water_area(self):
        areas = bake_small(river=True, water_area=False)['areas']
        self.assertEqual([a['k'] for a in areas], ['water'])
    def test_river_already_covered_by_water_area_is_not_duplicated(self):
        areas = bake_small(river=True, water_area=True)['areas']
        self.assertEqual(len([a for a in areas if a['k'] == 'water']), 1)

class AtomicWrite(unittest.TestCase):
    def test_failed_overpass_leaves_no_output(self):
        # patch fc.overpass to raise; run fc.main() with --name t --bbox ... and OUT pointed at a temp dir
        # assert SystemExit or exception, and no t.json in the temp dir
```

`bake_small` is a test helper building the minimal OSM dict (`elements` with nodes at lat/lon around 0,0 and a way tagged `waterway=river`, plus optionally a closed `natural=water` way around it), calling `fc.bake(osm, fc.Proj(0, 0), [-0.001, -0.001, 0.001, 0.001], 't', 8, lambda *a: None)`.

- [ ] **Step 3: Run tests to verify they fail**

Run: `python3 -m unittest tests/test_fetch_campus.py -v`
Expected: FAIL / ERROR, `module 'fc' has no attribute 'buffer_line'`.

- [ ] **Step 4: Implement** `buffer_line`, `point_in_rings`, `RIVER_W = 20`; add `way["waterway"="river"]({b});` to the Overpass query; in `bake()`, collect `waterway=river` ways separately (they have no area tags, so today they are dropped), and after all areas are built, buffer each one whose midpoint is not inside an existing `water` area. Offset each segment by `width/2` on both sides with a miter join capped at `2 * width` (cap prevents spikes at sharp bends); simplify the result with `simplify_ring(r, 0.5)`. Add `--overpass`; pass it to `overpass()`; write via `.tmp` + `os.replace`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `python3 -m unittest tests/test_fetch_campus.py -v`
Expected: all PASS.

- [ ] **Step 6: Regenerate the sample and check nothing else changed**

Run: `python3 tools/fetch_campus.py --demo && git diff --stat data/sample.json`
Expected: no diff in `data/sample.json` (the sample has no river lines).

- [ ] **Step 7: Commit**

```bash
git add tools/fetch_campus.py tests/test_fetch_campus.py .gitignore
git commit -m "feat(fetch): turn river lines into water areas, add --overpass mirror, write atomically"
```

---

### Task 2: Locate the places, fetch the campus, confirm the arch

**Files:**
- Create: `data/texstate.json` (generated), `data/texstate-content.json`

**Interfaces:**
- Produces `data/texstate-content.json`:
```json
{ "v": 1,
  "spawn": { "x": 0, "z": 0, "yaw": 0 },
  "places": { "arch": [0, 0], "quad": [0, 0], "oldMain": [0, 0], "lbjMall": [0, 0], "alkek": [0, 0], "sewellPark": [0, 0], "river": [0, 0] },
  "landmarks": { "oldMain": "w<osm id>", "arch": "w<osm id> or null" } }
```
All positions in local metres of `data/texstate.json` (use `Proj` from the fetch script with the baked `center`). `yaw` in radians, toolkit convention (0 looks north).

- [ ] **Step 1: Look up the places in OpenStreetMap.** Query Overpass (try `https://overpass-api.de/api/interpreter`, then `https://overpass.kumi.systems/api/interpreter`, waiting 60 s between attempts) around 29.8885, -97.9405 for: names matching `arch|Quad|LBJ|Old Main|Alkek|Sewell`, `waterway=river` and `natural=water` within 1.5 km, `man_made=arch`/`historic` features. Record each candidate's OSM id and lat/lon.

- [ ] **Step 2: Choose the bbox.** The smallest box containing the Quad, Old Main, LBJ Student Center and mall, Alkek Library, the arch and Sewell Park with the river, plus 150 m margin on each side. Check it is at most 0.003 square degrees (the fetch script's warning threshold). If it is larger, shrink the margin to 75 m before dropping anything; report to the author if it still does not fit.

- [ ] **Step 3: Fetch**

Run: `python3 tools/fetch_campus.py --name texstate --bbox <s,w,n,e>` (add `--overpass https://overpass.kumi.systems/api/interpreter` if the main server is busy)
Expected: `wrote data/texstate.json: <N> buildings, ...` with N in the hundreds, and at least one `water` area whose rings cover the Sewell Park river position (check with `point_in_rings`).

- [ ] **Step 4: Write `data/texstate-content.json`** with the places converted to local metres. Spawn: the arch's position, offset 6 m away from it along the path, facing it.

- [ ] **Step 5: Author checkpoint: which arch.** After Task 3 makes the spawn work, snapshot the spawn view (`tools/check/snap.mjs`, Task 3 Step 7) and show it to the author. If they name a different arch, update `places.arch`, `spawn` and `landmarks.arch`, and re-run Task 3 Step 7. Do not start Task 6 until the author confirms.

- [ ] **Step 6: Commit**

```bash
git add data/texstate.json data/texstate-content.json
git commit -m "feat(data): bake Texas State main campus and Sewell Park"
```

---

### Task 3: Open Texas State by default, spawn from the content file, snapshot checker

**Files:**
- Create: `src/content.js`, `tests/js/content.test.mjs`, `tools/check/package.json`, `tools/check/snap.mjs`, `tools/check/shots.json`
- Modify: `src/main.js` (`main()` name default at line ~39, spawn loop at ~67-71)

**Interfaces:**
- Produces:
  - `src/content.js`: `export function parseContent(json: unknown): { spawn: {x:number, z:number, yaw:number} | null, places: Record<string, [number, number]>, landmarks: Record<string, string|null>, warnings: string[] }` (never throws; bad or missing fields become `null`/`{}` with a warning) and `export async function loadContent(name: string, fetchFn = fetch): Promise<ReturnType<typeof parseContent>>` (a 404 or bad JSON gives the empty result plus a warning).
  - `src/content.js`: `export const DEFAULT_CAMPUS = 'texstate'`.
  - `main.js`: `info.content` exposes the parsed content on `window.toolkit.info`.
  - `tools/check/snap.mjs`: `node tools/check/snap.mjs [--url URL] [--shots FILE] [--bench] [--headed] [--block HOST]...` (`--block` aborts every request to that host, repeatable). Opens URL (default `http://127.0.0.1:5390/`), waits for `window.toolkit`, for each shot runs `toolkit.go(x, z)` + `toolkit.look(yaw, pitch)` or sets `toolkit.freeCam`, then `await toolkit.snap(name, 30)`; prints `toolkit.info` and, with `--bench`, `toolkit.bench(60)`; exits 1 if any console error or page error occurred, listing them.
  - `tools/check/shots.json`: `[{ "name": "spawn" }, { "name": "quad", "place": "quad", "yaw": 0, "pitch": -0.1 }, ...]`; `place` looks up `toolkit.info.content.places`, `name: "spawn"` uses the spawn as loaded. Initial shots: `spawn`, `quad`, `old-main`, `lbj-mall`, `river`.

- [ ] **Step 1: Write the failing tests** in `tests/js/content.test.mjs`:

```js
test('valid content parses', () => {
  const c = parseContent({ v: 1, spawn: { x: 1, z: 2, yaw: 3 }, places: { quad: [4, 5] }, landmarks: { oldMain: 'w1' } });
  assert.deepEqual(c.spawn, { x: 1, z: 2, yaw: 3 }); assert.deepEqual(c.places.quad, [4, 5]); assert.equal(c.warnings.length, 0);
});
test('missing spawn gives null and a warning', () => { const c = parseContent({ v: 1 }); assert.equal(c.spawn, null); assert.equal(c.warnings.length, 1); });
test('non-numeric spawn rejected', () => assert.equal(parseContent({ spawn: { x: 'a', z: 0, yaw: 0 } }).spawn, null));
test('bad place entries dropped', () => assert.deepEqual(parseContent({ spawn: null, places: { a: [1], b: [1, 2] } }).places, { b: [1, 2] }));
test('404 gives empty content with warning', async () => {
  const c = await loadContent('x', async () => ({ ok: false, status: 404 }));
  assert.equal(c.spawn, null); assert.match(c.warnings[0], /404/);
});
test('bad JSON gives empty content with warning', async () => {
  const c = await loadContent('x', async () => ({ ok: true, json: async () => { throw new SyntaxError('bad'); } }));
  assert.equal(c.spawn, null); assert.equal(c.warnings.length, 1);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `node --test tests/js/`
Expected: FAIL, cannot find module `src/content.js`.

- [ ] **Step 3: Implement `src/content.js`** (no three.js import, so Node can load it). `loadContent` fetches `data/${encodeURIComponent(name)}-content.json`.

- [ ] **Step 4: Run to verify pass**

Run: `node --test tests/js/`
Expected: all PASS.

- [ ] **Step 5: Wire into `main.js`.** Default name `DEFAULT_CAMPUS`. Load content in parallel with the campus data; `console.warn` each warning. If `content.spawn` exists, `player.go(spawn.x, spawn.z)` and `player.look(spawn.yaw)`; else keep today's spiral search. Add `content` to `info`.

- [ ] **Step 6: Create the checker.** `tools/check/package.json` with `"private": true`, `"type": "module"`, dependency `puppeteer-core@23.10.4`; run `npm install --prefix tools/check`. Launch `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, headless unless `--headed`, args `--enable-unsafe-swiftshader --use-angle=swiftshader` when headless.

- [ ] **Step 7: Verify in the browser**

Run: `python3 tools/serve.py 5390 &` then `node tools/check/snap.mjs`
Expected: exit 0; `.snaps/spawn.png` shows the arch from the spawn; `.snaps/quad.png`, `old-main.png`, `river.png` exist; `toolkit.info.content.warnings` empty. Then `open 'http://127.0.0.1:5390/?data=sample'` loads the sample with no console errors (the sample has no content file: one warning, spiral spawn).

- [ ] **Step 8: Commit**

```bash
git add src/content.js src/main.js tests/js/content.test.mjs tools/check/package.json tools/check/package-lock.json tools/check/snap.mjs tools/check/shots.json
git commit -m "feat: open Texas State by default and spawn from the content file; add snapshot checker"
```

---

### Task 4: The loading screen

**Files:**
- Create: `src/loading.js`, `src/loading-captions.js`, `tests/js/loading.test.mjs`
- Modify: `index.html` (the `#loading` markup and styles, the `<title>`), `src/main.js` (replace `bar()` and `fail()`)

**Interfaces:**
- Produces:
  - `src/loading.js`: `export class LoadingBar { constructor(captions: Record<string, string[]>, opts?: { jump?: number, cruise?: number, finishMs?: number }); stage(name: string, real: number): void; finish(): void; fail(message: string): void; tick(dtMs: number): { shown: number, percent: number, caption: string, done: boolean, error: string|null } }`. Defaults: `jump = 0.08`, `cruise = 0.25` (fraction per second), `finishMs = 250`.
  - `src/loading-captions.js`: `export const CAPTIONS = { download: [...], terrain: [...], buildings: [...], trees: [...], world: [...] }`, each with at least 3 captions. River captions go under `terrain`, because water is painted in the ground stage.
  - Stage order used by `main.js`: `download` (real 0 → 0.4, by bytes), `terrain` (0.45), `buildings` (0.6), `trees` (0.8), `world` (0.95).

Motion rule: on the first `tick`, `shown` jumps to `jump`. While loading, `shown` moves toward a ceiling at `cruise` per second, where the ceiling is just under the start of the next stage (`real` of the current stage plus up to 90% of the gap to the next stage's start, never above 0.99). It never decreases. After `finish()`, it reaches 1 within `finishMs` and `done` becomes true. After `fail()`, it freezes, and `error` holds the message. The caption changes every 1100 ms within the current stage's list and switches immediately when the stage changes.

- [ ] **Step 1: Write the failing tests** in `tests/js/loading.test.mjs`:

```js
const run = (bar, ms, step = 16) => { let s; for (let t = 0; t < ms; t += step) s = bar.tick(step); return s; };
test('jumps at the start', () => { const b = new LoadingBar(CAPS); b.stage('download', 0); assert.ok(b.tick(16).shown >= 0.08); });
test('never goes backwards', () => {
  const b = new LoadingBar(CAPS); b.stage('download', 0); let last = 0;
  for (const [s, r] of [['download', 0.3], ['terrain', 0.45], ['buildings', 0.6]]) { b.stage(s, r); const v = run(b, 2000).shown; assert.ok(v >= last); last = v; }
});
test('never reaches 1 before finish, even if loading stalls', () => { const b = new LoadingBar(CAPS); b.stage('world', 0.95); assert.ok(run(b, 60000).shown < 1); });
test('fast finish', () => { const b = new LoadingBar(CAPS); b.stage('terrain', 0.45); run(b, 500); b.finish(); const s = run(b, 260); assert.equal(s.shown, 1); assert.equal(s.done, true); assert.equal(s.percent, 100); });
test('fail freezes and reports', () => { const b = new LoadingBar(CAPS); b.stage('terrain', 0.45); const v = run(b, 500).shown; b.fail('Could not load'); const s = run(b, 2000); assert.equal(s.shown, v); assert.equal(s.error, 'Could not load'); assert.ok(s.percent < 100); });
test('caption comes from the current stage and rotates', () => {
  const b = new LoadingBar({ terrain: ['a', 'b'], buildings: ['c'] }); b.stage('terrain', 0.45);
  const first = b.tick(16).caption; assert.ok(['a', 'b'].includes(first)); assert.notEqual(run(b, 1200).caption, first);
  b.stage('buildings', 0.6); assert.equal(b.tick(16).caption, 'c');
});
```

- [ ] **Step 2: Run to verify failure**

Run: `node --test tests/js/`
Expected: FAIL, cannot find `src/loading.js`.

- [ ] **Step 3: Implement `src/loading.js`** (pure, no DOM) per the motion rule above, and `src/loading-captions.js`. Captions are funny, local and kind (never mocking the school). Include the author's: "Loading the hills", "Building Alkek stairs", "Filling the river". More in that voice, e.g. "Finding parking (this may take a while)", "Telling the squirrels you're coming", "Waxing the canoes" (river), "Counting the stairs. Then recounting".

- [ ] **Step 4: Run to verify pass**

Run: `node --test tests/js/`
Expected: all PASS.

- [ ] **Step 5: Update `index.html` and `main.js`.** Loading screen shows, top to bottom: the title "Texas State Campus Sim", the line "Unofficial fan project. Not affiliated with Texas State University.", the bar with the percentage beside it (`#pct`), the caption (`#status`), and the controls line. `<title>`: `Texas State Campus Sim (unofficial)`. Keep the screen plain HTML/CSS so it paints before JavaScript. In `main.js`, a `requestAnimationFrame` loop calls `bar.tick(dt)` and writes `transform: scaleX(shown)`, `${percent}%` and the caption; stop it when `done` or `error`. Remove the CSS `transition` on `#bar` (the motion now comes from `tick`). `fail(msg)` calls `bar.fail(msg)` and adds the `error` class.

- [ ] **Step 6: Verify in the browser**

Run: `node tools/check/snap.mjs`, then open `http://127.0.0.1:5390/` in Chrome with DevTools network throttling set to "Fast 4G" and watch the load; then open `http://127.0.0.1:5390/?data=nope`.
Expected: checker exits 0. Throttled load: bar jumps, moves steadily, captions change, finishes quickly, never sits at 100%. `?data=nope`: plain error message in place of the caption, bar stopped below 100%.

- [ ] **Step 7: Commit**

```bash
git add index.html src/main.js src/loading.js src/loading-captions.js tests/js/loading.test.mjs
git commit -m "feat: loading screen with percentage, stage captions and eased motion"
```

---

### Task 5: Check the hill and the river against reality

**Files:**
- Modify: `tools/check/shots.json` (add `hill-from-quad`, `sewell-park-bank`, `overview`)

- [ ] **Step 1: Snapshot the slopes.** Add shots looking up the hill from the Quad, down to Sewell Park from the bank above it, and a free-camera overview from 300 m up. Run `node tools/check/snap.mjs`.

- [ ] **Step 2: Compare** with reference photos of the same spots (Wikimedia Commons, Mapillary) and with spot heights: `toolkit.heightAt(x, z)` at the Quad, Old Main and the river should show the river well below the Quad (expected drop on the order of 20–30 m; record the measured values).
Expected: the hill reads as a hill, the river sits in a valley, no buildings float or sink at the spawn, the Quad, Old Main or the river.

- [ ] **Step 3: Decide.** If it passes, note the measured heights in the commit message and continue. If the slope is visibly wrong (flat where there should be a climb, or bumps from building roofs), stop and tell the author. Switching to USGS 3DEP is a separate small plan, done before Task 6.

- [ ] **Step 4: Commit**

```bash
git add tools/check/shots.json
git commit -m "test: snapshot views for hill and river check (Quad <h> m, river <h> m)"
```

---

### Task 6: Texas State palette

**Files:**
- Modify: `src/look.js` (`palette`, lines 13-35)

- [ ] **Step 1: Collect reference photos** of the spawn view, the Quad, Old Main, Alkek and the river (Wikimedia Commons first). Use them only as references, never as textures. Note the dominant wall colours (limestone, brick), roof colours, grass in late summer, the river's colour, the sky and the light.

- [ ] **Step 2: Set `palette`** from those notes: `wall`, `roof`, `roofPitched`, `trim`, `base`, `glass`, ground colours, `water`, `crowns`, sky colours, `sunElevation`/`sunAzimuth`. Keep keys and structure unchanged.

- [ ] **Step 3: Verify**

Run: `node tools/check/snap.mjs`
Expected: exit 0. Each snapshot next to its reference photo reads as the same place in colour and mood. Iterate on the three biggest differences, at most three rounds.

- [ ] **Step 4: Author checkpoint.** Show the spawn, Quad and river snapshots to the author. Apply their corrections.

- [ ] **Step 5: Commit**

```bash
git add src/look.js
git commit -m "feat(look): Texas State palette from reference photos"
```

---

### Task 7: The arch and Old Main as landmarks

**Files:**
- Create: `src/landmarks/arch.js`, `src/landmarks/old-main.js`
- Modify: `src/landmarks/index.js`, `src/main.js` (pass `content` and `buildings.grid` to `buildLandmarks`), `tools/check/shots.json` (add `old-main-front`, `arch-front`)

**Interfaces:**
- Consumes: `content.landmarks`, `content.places.arch` (Task 3), builder context from `src/landmarks/README.md`.
- Produces: `buildLandmarks(records, heightAt, { placed = [], grid } = {})`. `placed: { build, at: [x, z], yaw, footprint: [x,z][][] }[]` for landmarks that are not an OSM building. Each placed landmark gets a synthetic record `{ id, rings: footprint, base: heightAt(...at), h, top, box }` passed as `building`. Its footprint is added to `grid` with `grid.add(record, ...box)` so pillars block the player. Existing `LANDMARKS` (keyed by building id) unchanged. Landmark ids are read from `content.landmarks` at startup, not hard-coded, so `LANDMARKS` is built as `{ [content.landmarks.oldMain]: oldMain }` plus `arch` if it is a building id.

- [ ] **Step 1: Research each building** from ground-level photos: proportions, materials, the features that read at 20–60 m (Old Main: towers, roof pitch and colour, window rhythm; the arch: span, height, piers, lettering band as plain shape only, no logos or official lettering).

- [ ] **Step 2: Build `old-main.js`** following `example.js`: parts painted with `paint()`, merged into one geometry, the shared `material`, standing on `building.base`, fitting the footprint.

- [ ] **Step 3: Build `arch.js`** the same way. If the arch is an OSM building, register it by id. Otherwise register it as placed, with a footprint of its two piers.

- [ ] **Step 4: Verify budgets and looks**

Run: `node tools/check/snap.mjs` with shots `old-main-front`, `arch-front`, `spawn`
Expected: exit 0; `toolkit.info.landmarks.landmarks` includes both ids; `toolkit.info.landmarks.triangles` < 40000 and `drawCalls` <= 6 in total; snapshots next to photos read as the same buildings. Walking into an arch pier stops the player (`toolkit.go` to a pier's centre then `toolkit.step(10)` moves the player out of it).

- [ ] **Step 5: Author checkpoint.** Show the two landmark snapshots to the author and apply corrections.

- [ ] **Step 6: Commit**

```bash
git add src/landmarks/ src/main.js tools/check/shots.json
git commit -m "feat(landmarks): the arch and Old Main"
```

---

### Task 8: Ship to GitHub Pages and prepare the submission

**Files:**
- Create: `vendor/three/build/three.module.js`, `vendor/three/examples/jsm/utils/BufferGeometryUtils.js`, `vendor/three/LICENSE`, `.nojekyll`
- Modify: `index.html` (import map), `README.md`

- [ ] **Step 1: Vendor three.js 0.170.0** from the npm registry (integrity-checked by npm):

Run: `cd /private/tmp && npm pack three@0.170.0 && tar xzf three-0.170.0.tgz` then copy `package/build/three.module.js`, `package/examples/jsm/utils/BufferGeometryUtils.js` and `package/LICENSE` into `vendor/three/` at the same relative paths.
Point the import map at `./vendor/three/build/three.module.js` and `./vendor/three/examples/jsm/`. Check that no other addon is imported: `grep -rn "three/addons" src` lists only `utils/BufferGeometryUtils.js`.

- [ ] **Step 2: Verify under a subpath**

Run: `cd /Users/Fidel/Downloads && python3 -m http.server 5391 --bind 127.0.0.1 &` then `node campus-toolkit/tools/check/snap.mjs --url http://127.0.0.1:5391/campus-toolkit/`
Expected: exit 0 with the browser offline from unpkg (checker blocks requests to `unpkg.com`: add `--block unpkg.com`, which aborts matching requests). Snapshots download instead of posting (no snap server), so check exit code and `toolkit.info` only.

- [ ] **Step 3: Quality bar.** Run `node tools/check/snap.mjs --headed --bench` against `http://127.0.0.1:5390/`. Go through every line of the spec's "Quality bar for the public site" and record pass/fail for each in the commit message. Bench `ms` at the spawn must be ≤ 10.

- [ ] **Step 4: README.** Add a short section at the top: "Texas State Campus Sim (unofficial)": one paragraph on what it is, the not-affiliated line, how to run it locally (point to the existing Quick start), and credit to the original toolkit (stanfordsimulator.com). Keep the rest of the README.

- [ ] **Step 5: Commit**

```bash
git add vendor/ .nojekyll index.html README.md
git commit -m "chore: vendor three.js and prepare for GitHub Pages"
```

- [ ] **Step 6: Author checkpoint: publish.** This creates a public repository under the author's GitHub account. Ask the author to confirm the repository name (suggested: `texas-state-campus-sim`) and that it may be public. Only after they confirm:

Run: `gh repo create <name> --public --source . --push` then `gh api -X POST repos/{owner}/<name>/pages -f 'source[branch]=main' -f 'source[path]=/'`
Expected: Pages URL `https://<user>.github.io/<name>/`.

- [ ] **Step 7: Verify the live site**

Run: `node tools/check/snap.mjs --url https://<user>.github.io/<name>/` (after Pages reports `built`: `gh api repos/{owner}/<name>/pages --jq .status`)
Expected: exit 0, campus loads, no console errors.

- [ ] **Step 8: Hand over.** Give the author the live link and the steps to submit: open https://stanfordsimulator.com/world, press **+**, fill in the form with the link. The author submits it themselves.
