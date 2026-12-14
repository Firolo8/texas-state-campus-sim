// landmarks/index.js: the registry of hand-built landmarks. One builder file per landmark, keyed here by the id of
// the map building it replaces (OSM "w<way id>" / "r<relation id>", or "s<n>" in the offline sample). The extruded
// building with that id is skipped (buildings.js), its footprint still blocks the player, and the builder's merged
// mesh stands in its place. See README.md in this folder for the workflow and the budget.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { palette, paint, solidMaterial } from '../look.js';
import exampleTower from './example.js';
import arch from './arch.js';
import oldMain from './old-main.js';
import alkek from './alkek.js';
import lbj from './lbj.js';
import sewellPark from './sewell-park.js';

// Builders by name. A campus's content file says which map building each one replaces
// ("landmarks": { "oldMain": "w45839122" }) or, for a walkway through a building, names it on the passage.
export const BUILDERS = { exampleTower, arch, oldMain, alkek, lbj, sewellPark };
const SAMPLE = { s4: 'exampleTower' }; // "Tower" in data/sample.json

// map building id -> builder name, for every building a builder replaces (buildings.js skips these)
export function landmarkIds(content = {}) {
  const ids = { ...SAMPLE };
  for (const [name, id] of Object.entries(content.landmarks || {})) if (id && BUILDERS[name]) ids[id] = name;
  return ids;
}

// placed: passages from passages.js applyPassages(); their landmark fills the gap between the building's two parts.
// scenery: content "scenery" items, built at a point. extra: what builders may read (content places, map areas).
export function buildLandmarks(records, heightAt, ids = SAMPLE, placed = [], scenery = [], extra = {}) {
  const material = solidMaterial(), group = new THREE.Group(), built = [];
  const ctx = { THREE, heightAt, palette, paint, mergeGeometries, material, ...extra };
  const run = (id, name, args) => {
    try {
      const obj = BUILDERS[name]({ ...ctx, ...args });
      obj.name = `landmark:${id}`;
      group.add(obj);
      built.push(id);
    } catch (e) { console.warn(`landmark ${id} failed to build:`, e); } // a silent failure is easy to miss: check toolkit.info.landmarks
  };
  for (const rec of records) if (ids[rec.id]) run(rec.id, ids[rec.id], { building: rec });
  for (const p of placed) {
    if (!BUILDERS[p.landmark]) continue;
    const sides = records.filter(r => r.id.startsWith(`${p.building}:`));
    if (!sides.length) continue;
    const base = Math.min(...sides.map(r => r.base));
    run(p.building, p.landmark, { building: { id: p.building, name: p.name, h: p.h, base, top: base + p.h, rings: [] }, passage: p });
  }
  for (const s of scenery) if (BUILDERS[s.landmark]) run(s.landmark, s.landmark, { at: s.at });
  let triangles = 0, drawCalls = 0;
  group.traverse(o => { if (o.isMesh) { drawCalls++; const g = o.geometry; triangles += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  return { group, stats: { landmarks: built, drawCalls, triangles: Math.round(triangles) } };
}
