# Known issues

Small problems we know about and plan to fix later. None of them stops you from walking, riding or exploring. When
one is fixed, move it to **Fixed** with the date.

## Open

### Movement and riding
- **Mounting from a low roof.** Standing on a low roof within 3 m of a parked bike shows "E: ride bike", and E drops
  you straight onto it.
- **No hint when you can't get off.** If a bike or scooter is boxed in with no free spot beside it, E does nothing and
  no message says why.
- **Vehicles overhang the riverbank.** A bike's front wheel or the end of a canoe can hang over the bank, because
  only the vehicle's centre is checked against the water.
- **Canoe rider sits low.** The rider's feet sit slightly below the canoe's hull.
- **Dock planks aren't walkable.** Your feet sink about 0.25 m into the wooden landing at the Sewell Park dock.
- **You can walk into the river on foot.**
- **Steep downhill walls.** Where the ground drops more than about 4 m beside a building (Matthews Garage, Centennial
  Hall), you may be able to walk into the building from its downhill side.

### Lasso and pounce
- **Lamp posts and trees aren't solid.** You (and the rope) pass through them; only buildings stop you.
- **Lamp swings are short.** Lamps are 4.6 m tall, so a lamp swing reels you in until you hang just above the ground;
  trees and roofs give bigger swings. On a slope the rope drags you uphill to the lamp before you swing.
- **The camera can end up inside a tree crown** while you swing from a tree, because the camera only avoids
  buildings.
- **Holding C through a pounce** starts charging a new one as soon as you land.
- **The rope can pass through a building** if you swing round a corner (it is only checked when you aim).
- **Running into a swing doesn't carry your speed**: the swing starts from the rope's pull, not from your sprint.
- **Pumping works anywhere in the swing**, not just near the bottom.
- **Holding Q while getting off a bike or out of the canoe** throws the lasso straight away.

### The bobcat
- **No path-finding.** The bobcat heads straight for you and slides along walls; if a building is in the way it gets
  stuck and reappears beside you after about 1.5 s instead of walking around.
- **It only leaps with a pounce.** It flies alongside you when you pounce (C), but it won't walk off a ledge: when you
  just walk or jump down from a roof, it reappears beside you half a second later instead of leaping after you.
- **Its hind legs show a little while it sits.**
- **It walks through trees, bikes and people** (nothing but buildings and water stops it).
- **Its body can poke into a wall.** Only its centre is checked, so its head or tail can show a little inside a wall
  while it slides along one.
- **On the sample campus it can start inside a building** if the spawn point is near one.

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

- **Mid-air jump after walking off a roof** (fixed 2026-12-15): falling now counts as being in the air, so Space and C
  do nothing until you land.
