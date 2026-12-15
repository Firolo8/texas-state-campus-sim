# Texas State Campus Sim: first version design

Date: 2026-12-14
Status: approved by the author, 2026-12-14

## Intent

An unofficial, walkable 3D simulator of Texas State University's San Marcos campus, built on this campus toolkit.
People walk around, get to know the campus, plan routes and find hidden spots. It has to be good enough for two
things: the author's portfolio, and a submission to the world map of campus simulators
(https://stanfordsimulator.com/world, submitted through the **+** button there, then reviewed by its creator).

Other schools' simulators stand out through detail and small extras (vehicles, MIT's grappling gun). This one should
stand out through the San Marcos River, things to ride, a pet bobcat, market days, and a few game features that only
make sense on this hilly, hot campus.

## Goals

- The real San Marcos campus: buildings, paths, trees, the hill (real elevation) and the San Marcos River at Sewell
  Park.
- The player spawns at the arch.
- Rideable bikes and scooters parked at racks, and a rideable canoe on the river.
- An original cartoon bobcat (unnamed) that follows the player.
- NPCs at specific spots, with scripted dialogue.
- Market days on the Quad and LBJ mall: vendor stands and NPCs you can talk to, always running.
- Two movement toys: a **lasso** and a **bobcat pounce**.
- Three game features: **Class Dash**, **Texas heat and shade**, and a **river field guide with hidden spots**.
- Runs from static files so it can be hosted free (GitHub Pages) and linked from the world map.
- Gets on the world map early, as soon as the campus looks right, then improves in place.

## Non-goals (for this version)

- AI-driven conversation. Dialogue is scripted. It lives in a data file so AI could be added later.
- A day/night cycle or golden hour.
- Multiplayer, accounts, or any server.
- Touch/mobile controls (desktop keyboard and mouse first).

## Anti-goals (would make it a failure even if it works)

- It looks like the toolkit's default clay model. The world map's creator explicitly asks for it to look like the
  campus.
- It uses Texas State logos, the official Boko mascot design, or anything that suggests it is official.
- It needs a server or a paid key to run.
- NPCs state wrong things about the school as fact.
- It runs badly: over the toolkit's frame budget (about 10 ms per frame on a recent laptop).

## Constraints

- Keep the toolkit's shape: plain ES modules, no build step, three.js from a pinned version (vendor a local copy
  before shipping).
- Keep the toolkit's budgets (README "Budgets"): one draw call per 250 m building chunk, instanced trees, any single
  addition at most ~0.5 ms, a landmark at most 20k triangles and 3 draw calls.
- Keep the "© OpenStreetMap contributors" credit visible. The baked campus JSON is ODbL.
- Title and page say it is unofficial and not affiliated with Texas State.
- Saved progress (field guide, Class Dash best times) is per-browser only, in `localStorage`, wrapped so the game works
  when storage is unavailable.

## Approaches considered

1. **Extend the toolkit in place (chosen).** Each feature gets its own module in `src/`. Campus content (NPCs,
   dialogue, stands, racks, spawn, Class Dash schedules, hidden spots) goes in one data file. Stays static, no build
   step, works on GitHub Pages, and keeps the toolkit's map pipeline and performance work.
2. **Rewrite in a framework** (React + three.js with a bundler). Rejected: it replaces working code and adds a build
   step for no benefit at this size.
3. **A game engine** (Godot, Unity). Rejected: it drops the toolkit's OpenStreetMap pipeline, and web exports are heavy
   and slow to load for people arriving from a link.

## Decided design

### Files

- `data/texstate.json`: the baked campus, from `tools/fetch_campus.py`.
- `data/texstate-content.json`: hand-authored content: spawn point, racks and their vehicles, canoe dock, NPCs and
  their dialogue, market stands, Class Dash schedules, field guide entries and hidden spots. All positions in local
  metres (the toolkit's coordinate system). The author edits this file to change content without touching code.
- New modules in `src/` (one per feature): `interact.js`, `vehicles.js`, `pet.js`, `lasso.js`, `pounce.js`,
  `npcs.js`, `dialogue.js`, `market.js`, `classdash.js`, `heat.js`, `journal.js`. Exact split is the builder's call.
- The page opens the Texas State campus by default (`?data=sample` still loads the sample).

### Player movement modes

The player is in exactly one mode at a time: on foot, riding (bike or scooter), canoeing, swinging (lasso), or
pouncing. Entering a mode ends the previous one cleanly. The existing player code is extended rather than replaced.

The player must be able to stand and walk on building roofs, because both the lasso and the pounce can land there.
Today the player only stands on terrain, so this is a required change to `player.js`.

### Controls

| Action | Input |
|---|---|
| Walk, sprint (hold), jump | WASD / arrows, hold Shift, Space (already in the toolkit) |
| Interact (talk, mount, dismount, board canoe) | E |
| Lasso | A reticle marks the best target ahead; hold Q to throw and swing, release Q to let go (keyboard only, so it works without a mouse) |
| Bobcat pounce | Hold C to charge, release to leap |
| Field guide | J |
| Class Dash menu | Tab |
| Close a panel | Esc |

### Interactions

Walking near something you can use (within about 3 m) shows a small prompt, such as "E: ride bike" or "E: talk". One
shared system handles prompts for every kind of interactable.

### Vehicles

- **Bikes and scooters** stand at racks. Rack positions come from OpenStreetMap bicycle parking where it exists in
  the campus area, otherwise they are placed by hand in the content file. A handful of racks, a few vehicles each.
- E mounts and dismounts. Riding uses the same controls as walking. Bikes are faster than sprinting. Scooters are
  between running and biking but turn sharper. The hill matters: slower uphill, faster downhill.
- A dismounted vehicle stays where it was left. Reloading the page puts everything back at its rack.
- **Canoe**: one or more at a dock on the river. It moves only on water and paddles with WASD. E at the bank gets out.

### The San Marcos River

The river at Sewell Park must be in the world as water. `fetch_campus.py` currently fetches only water *areas*
(`natural=water`), not river centerlines (`waterway=river`). The campus area must extend east far enough to include
the river. If the river is not mapped as an area there, the fetch script is extended to turn the river line into a
water area of a sensible width. The canoe and the field guide depend on this.

### Bobcat pet

An original cartoon bobcat in the toolkit's style, with no name and no resemblance to the official mascot costume. It
trots a few metres behind the player, sits when the player stops, and keeps up while riding. If it falls far behind
or gets stuck, it reappears next to the player. It leaps along with the player's pounce.

### Lasso

Aim at a lamp post, tree or roof edge within range. The rope attaches and the player either swings (from posts and
trees) or is pulled up (to roof edges). Releasing lets go with momentum. Trees and roof edges come from the existing
campus data.

Aiming is keyboard only, because some players have no mouse (a trackpad or keys only): while on foot, a reticle marks
the best target ahead of the camera within range, and holding Q throws at it. Holding Q keeps you on the rope;
releasing Q lets go. Q with no target throws a miss.

Lamp posts (changed 2026-12-15): the campus data has no mapped street lamps, so the game places its own along the
footpaths, close together (about every 18 m, alternating sides), so a lasso target is almost always in range. They
are generated from the paths at load, so they need no new data and appear on any campus.

Light physics so it looks real:
- **The throw:** the loop flies out along an arc under gravity and takes a moment to reach the target. A miss falls
  short and is reeled back.
- **The swing:** the player moves as a pendulum on a rope of fixed length, with gravity and momentum. Pumping with
  WASD adds a little speed at the bottom of the swing. Releasing keeps the velocity, so a well-timed release flings
  you forward.
- **The rope:** drawn as a chain of short segments (simple verlet rope). It goes taut under load and sags and wiggles
  when slack, while being thrown or reeled in.
- **The pull-up:** the rope shortens, and the player is pulled up and over onto the roof edge, not teleported.
- Collisions with buildings during a swing stop the player against the wall rather than passing through.

### Bobcat pounce

Hold C to crouch and charge. Release to leap forward and up, further with a longer charge, far enough to clear hedges
and reach low roofs. The bobcat leaps with you. It is a fast way to take shortcuts in Class Dash.

### NPCs and market days

- NPCs stand at fixed spots set in the content file, each with a look (a few body and colour variations built from
  shared geometry, kept within budget) and a facing direction. They idle in place and turn toward the player when
  talked to.
- **Dialogue**: E opens a panel with the NPC's line and two or three replies. Replies can lead to more lines. Esc
  closes it. Dialogue trees live in the content file.
- Some NPCs share **Texas State history**: short, true facts about the school and the places they stand near (for
  example, a student by the LBJ statue talks about Lyndon B. Johnson studying here). Each fact in the content file
  carries the source it came from. The builder drafts them from reliable sources (the university's own history
  pages, reputable references). The author checks them before they ship. Other lines can be playful.
- **Market days** on the Quad and LBJ mall, running all the time in this version: vendor stands (awnings, tables,
  goods as simple painted shapes, merged per area to keep draw calls low) with vendor NPCs who have their own lines.

### Class Dash

A short schedule (three to five classes) in named campus buildings, such as "Chemistry in 9 minutes, across the
hill". The next building is marked in the world and on screen, with a countdown. Arriving at its entrance or footprint
in time counts. The schedule's time limits are set so a careful walker makes it and shortcuts (stairs, cut-throughs,
pounces, a bike) feel rewarding. Results show time per class. The best time is saved in the browser. Schedules are in
the content file.

### Texas heat and shade: the sweat meter

A **sweat meter** on screen shows how hot the player is. It rises in direct sun and from effort: sprinting, biking
uphill, climbing, pouncing. It falls in shade, standing still, and inside buildings (stepping into a doorway counts).
Shade is real: it is tested against buildings and trees along the sun direction already defined in `look.js`. The
water cools you instantly. As it fills, the character visibly sweats. When it is full, the player slows to a tired
walk until it drops. It is active during Class Dash and can be turned on in free roam.

### River field guide and hidden spots

A journal (J) of entries to discover. River entries are spotted from the canoe or along the bank. Land entries are
hidden spots placed by hand around campus. Getting close to an undiscovered entry reveals it with a short note.
Progress is saved in the browser. Entries are in the content file. Wildlife entries should be real species of the
river, checked by the author.

### Loading screen

Building the campus takes a few seconds, so the loading screen is the first impression. The toolkit already has a
plain HTML bar that paints before any JavaScript runs. It is extended:

- **A percentage** next to or under the bar.
- **Captions** under the bar that change as loading moves through its real stages: downloading the map, terrain,
  buildings, trees, the river, NPCs. They are funny and local, for example "Loading the hills", "Building Alkek
  stairs", "Filling the river", "Telling the squirrels you're coming", "Finding parking (this may take a while)".
  Several per stage, so they change about every second, and never more than one stage ahead of the real work.
- **Motion that feels fast:** the bar reflects real progress, smoothed so it never jumps back or freezes. Shape
  (decided): a quick jump at the start so it feels responsive, steady through the middle, and a fast finish, with no
  crawl near the end. Research on progress bars (Harrison et al., 2007) found bars that speed up toward the end feel
  faster than ones that slow down.
- It never shows 100% until the campus is ready, and a real error replaces the caption with a plain message.
- The title, the unofficial notice and the controls show on this screen, so it is useful while it waits.

### Look and landmarks

Before the world map submission, the campus must look like itself: a palette in `look.js` taken from photos of the
real campus, and hand-built landmarks (following `src/landmarks/README.md`) for the arch and Old Main at minimum, then
others the author picks. Spawn view, the Quad and the river are the first places to make convincing.

## Milestones, in order

Each milestone ends working and checked with `toolkit.snap` screenshots and `toolkit.bench`.

1. **Campus base.** Identify the arch, the Quad, LBJ mall, Sewell Park and the river in OpenStreetMap. Fetch the
   campus area (below) with the river included, check the elevation, open it by default, spawn at the arch,
   unofficial title, the new loading screen.
2. **Look and first landmarks.** Palette from photos, the arch and Old Main as landmarks.
3. **Ship and submit.** Vendor three.js locally, host on GitHub Pages, check it loads from the hosted link and meets
   the quality bar (below), then the author submits to the world map.
4. **Player foundation.** Standing on roofs, the movement modes, the shared interact prompt.
5. **Vehicles.** Bikes and scooters at racks, the canoe on the river.
6. **Bobcat pet.**
7. **Lasso and pounce.**
8. **NPCs, dialogue and market days.**
9. **Class Dash.**
10. **Heat and shade.**
11. **Field guide and hidden spots.**

From milestone 4 on, every milestone ships to the live site. Each one is checked locally against the quality bar
before it is pushed, so the live site never breaks or gets worse.

### Campus area

The main campus and Sewell Park: the hill, the Quad, Old Main, LBJ Student Center and mall, Alkek Library, and the
San Marcos River along Sewell Park. Not the stadium and athletics area to the south, and not Spring Lake to the north.
This should fit within the toolkit's comfortable 1–2 km size in one fetch. The area is fixed in milestone 1 and not
moved afterwards, because every hand-placed position depends on it.

### Quality bar for the public site

The author's standard: it doesn't have to be perfect, but it must be good enough that it doesn't embarrass Texas State.
Concretely, before the first submission and before every later push:

- The spawn view at the arch, the Quad, Old Main and the river look recognisable next to real photos of the same
  spots.
- No obvious breakage in those places: floating or sunken buildings, holes in the ground, missing major buildings,
  wrong building names.
- The arch and Old Main are hand-built landmarks. Nothing uses the default clay look.
- It loads from the hosted link with a working loading bar, and stays within the frame budget at the spawn view.
- The page says it is unofficial and not affiliated with Texas State, and the OpenStreetMap credit is visible.
- New features work without errors in the browser console and don't break walking around.

## Open: needs the author

- **Which arch?** The author confirms from a screenshot of the candidate in milestone 1.

## Builder's calls (settled during review, author can override)

- **Elevation source:** start with the toolkit's default (Open-Meteo, filtered). In milestone 1, compare the hill
  against photos and known spots (the climb from the Quad, the drop to Sewell Park). If it is visibly wrong, switch to
  USGS 3DEP bare-earth data within milestone 1, before anything is tuned against the slope.
- **Hosting and submission:** a GitHub repository and Pages site under the author's own account. The builder prepares
  the repo and the hosting setup. The author pushes or approves the push, and submits the world map form themselves,
  since it carries their name.

## Left to the builder

- Speeds, ranges, charge times, meter rates and other tuning numbers, tuned by playing.
- Exact module boundaries and the content file's schema.
- Models for vehicles, NPCs, stands and the bobcat, within budget.
- First-draft dialogue, Class Dash schedules and field guide text, for the author to edit and fact-check.
- How the river line becomes a water area, if it is needed.

Note: this folder is not a git repository, so this document is saved but not committed.
