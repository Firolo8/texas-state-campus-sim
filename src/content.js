// content.js: a campus's hand-authored content (data/<name>-content.json): where the player spawns, named places,
// which map buildings are hand-built landmarks. Later: NPCs, racks, market stands, Class Dash, field guide.
//
// Nothing here may break the page: a missing or malformed file gives an empty result plus warnings, and the world
// still loads with the toolkit's defaults. No three.js import, so Node can unit-test it (tests/js/content.test.mjs).

export const DEFAULT_CAMPUS = 'texstate';

const isNum = v => typeof v === 'number' && Number.isFinite(v);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const empty = warnings => ({ spawn: null, places: {}, landmarks: {}, passages: [], colors: {}, scenery: [], racks: [], docks: [], warnings });

export function parseContent(json) {
  if (!isObj(json)) return empty(['content: not a JSON object']);
  const warnings = [];

  const s = json.spawn;
  const spawn = isObj(s) && isNum(s.x) && isNum(s.z) ? { x: s.x, z: s.z, yaw: isNum(s.yaw) ? s.yaw : 0 } : null;
  if (!spawn) warnings.push('content: no valid spawn {x, z, yaw}; using the default spawn');

  const places = {};
  for (const [k, v] of Object.entries(isObj(json.places) ? json.places : {})) {
    if (Array.isArray(v) && v.length === 2 && v.every(isNum)) places[k] = [v[0], v[1]];
  }

  const landmarks = {};
  for (const [k, v] of Object.entries(isObj(json.landmarks) ? json.landmarks : {})) {
    if (typeof v === 'string' || v === null) landmarks[k] = v;
  }

  // walkways through a building (src/passages.js): { building, at: [x, z], angle (radians), width (m), landmark }
  const passages = [];
  for (const p of Array.isArray(json.passages) ? json.passages : []) {
    const ok = isObj(p) && typeof p.building === 'string' && Array.isArray(p.at) && p.at.length === 2 && p.at.every(isNum)
      && isNum(p.angle) && isNum(p.width) && p.width > 0 && (p.landmark === undefined || p.landmark === null || typeof p.landmark === 'string');
    if (ok) passages.push({ building: p.building, at: [p.at[0], p.at[1]], angle: p.angle, width: p.width, landmark: p.landmark ?? null });
    else warnings.push(`content: passage ${JSON.stringify(p)} is malformed; skipped`);
  }

  // per-building wall colours (OSM id -> '#rrggbb'), for buildings people recognise by their colour
  const colors = {};
  for (const [k, v] of Object.entries(isObj(json.colors) ? json.colors : {})) if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) colors[k] = v;

  // landmarks placed at a point rather than replacing a building (the riverbank at Sewell Park)
  const scenery = [];
  for (const p of Array.isArray(json.scenery) ? json.scenery : []) {
    if (isObj(p) && typeof p.landmark === 'string' && Array.isArray(p.at) && p.at.length === 2 && p.at.every(isNum)) scenery.push({ landmark: p.landmark, at: [p.at[0], p.at[1]] });
    else warnings.push(`content: scenery ${JSON.stringify(p)} is malformed; skipped`);
  }

  // vehicles: bike racks ({ at, angle, bikes, scooters }) and canoe docks ({ at, angle, canoes }); counts 0-8
  const count = v => Number.isInteger(v) && v >= 0 && v <= 8, pt = v => Array.isArray(v) && v.length === 2 && v.every(isNum);
  const list = (key, ok, pick) => (Array.isArray(json[key]) ? json[key] : []).flatMap(r => {
    if (isObj(r) && pt(r.at) && isNum(r.angle) && ok(r)) return [pick(r)];
    warnings.push(`content: ${key} entry ${JSON.stringify(r)} is malformed; skipped`); return [];
  });
  const racks = list('racks', r => count(r.bikes) && count(r.scooters), r => ({ at: [r.at[0], r.at[1]], angle: r.angle, bikes: r.bikes, scooters: r.scooters }));
  const docks = list('docks', r => count(r.canoes), r => ({ at: [r.at[0], r.at[1]], angle: r.angle, canoes: r.canoes }));

  return { spawn, places, landmarks, passages, colors, scenery, racks, docks, warnings };
}

export async function loadContent(name, fetchFn = fetch) {
  const file = `data/${encodeURIComponent(name)}-content.json`;
  try {
    const res = await fetchFn(file);
    if (!res.ok) return empty([`content: ${file} not loaded (${res.status}); using defaults`]);
    return parseContent(await res.json());
  } catch (e) {
    return empty([`content: ${file} could not be read (${e.message}); using defaults`]);
  }
}
