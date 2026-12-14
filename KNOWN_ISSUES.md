# Known issues

Small problems we know about and plan to fix later. None of them stops you from walking, riding or exploring. When
one is fixed, move it to **Fixed** with the date.

## Open

### Movement and riding
- **Mid-air jump after walking off a roof.** You can press Space once while falling off a roof edge.
- **Mounting from a low roof.** Standing on a low roof within 3 m of a parked bike shows "E: ride bike", and E drops
  you straight onto it.
- **No hint when you can't get off.** If a bike or scooter is boxed in with no free spot beside it, E does nothing and
  no message says why.
- **Vehicles overhang the riverbank.** A bike's front wheel or the end of a canoe can hang over the bank, because
  only the vehicle's centre is checked against the water.
- **Canoe rider sits low.** The rider's feet sit slightly below the canoe's hull.
- **Dock planks aren't walkable.** Your feet sink about 0.25 m into the wooden landing at the Sewell Park dock.
- **You can walk into the river on foot.**

### The bobcat
- **No path-finding.** The bobcat heads straight for you and slides along walls; if a building is in the way it gets
  stuck and reappears beside you after about 1.5 s instead of walking around.
- **It doesn't jump down from roofs.** Walking off a roof edge, it drops to the ground instantly instead of leaping.
- **Its hind legs show a little while it sits.**
- **It walks through trees, bikes and people** (nothing but buildings and water stops it).

### Campus map
- **Bike racks are estimated.** They sit beside the nearest walkway to each landmark, not at Texas State's real bike
  parking (the OpenStreetMap lookup was down). Replace them with real spots.
- **Arch piers have no collision.** You can walk through the side piers of The Arch.
- **Culverts show as water.** Where Sessom Creek runs under a road it still shows as open water.
- **Sharp river bends.** Where a mapped river or creek line bends sharply, the water drawn around it can fold over
  itself.
- **U-shaped buildings and passages.** Cutting a walk-through passage only works on simple footprints; a U-shaped
  building would cut wrongly. (Only The Arch uses one today, and it works.)

### Loading and data
- **Extra console error on a failed load.** When the map fails to load, one extra error line appears in the browser
  console besides the message on screen.
- **Elevation outage gives flat ground.** If the USGS elevation service is down while the map data is rebuilt, the
  ground comes out flat but is still credited to USGS.
- **A stray `.DS_Store` file is committed** (a macOS folder file). Remove it.

### Test checker (developer tools)
- Expectations are checked before the screenshot's extra frames, so a saved image can show a slightly later moment
  than the one checked.
- A "continue" shot passes trivially if run on its own with `--only`.
- `outsideFootprints` checks only the player's centre point.
- The ride-into-wall check doesn't assert that the bike's speed reached zero.
- No check boards the canoe by walking up from the bank.

## Fixed

_Nothing yet._
