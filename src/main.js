// main.js: load one baked campus (data/<name>.json, pick it with ?data=<name>; default: the offline sample),
// build the world in stages while the HTML loading bar moves, then run the loop.
//
// The world, in drawing terms: sky dome, terrain (one mesh + far plane), building chunks (one draw call per 250 m),
// landmarks, tree cells (one InstancedMesh per prototype per cell), the player. Everything shares the uniforms and
// shader chunks in look.js.
import * as THREE from 'three';
import { makeHeightField, buildTerrain } from './terrain.js';
import { paintGround } from './ground.js';
import { buildBuildings } from './buildings.js';
import { buildTrees } from './trees.js';
import { buildSky } from './sky.js';
import { createPlayer } from './player.js';
import { installDebug } from './debug.js';
import { LANDMARKS, buildLandmarks } from './landmarks/index.js';
import { toPts, inside, area } from './geom.js';
import { DEFAULT_CAMPUS, loadContent } from './content.js';
import { loading, fail } from './loading-screen.js';

const $ = id => document.getElementById(id);
const bar = (real, stage) => loading.stage(stage, real);
// let the bar paint between build stages (a frame, or 50 ms if the tab is hidden and frames are paused)
const tick = () => new Promise(r => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 50); });

async function load(name) { // streamed, so the bar moves while the file downloads
  const res = await fetch(`data/${encodeURIComponent(name)}.json`).catch(() => null);
  if (!res || !res.ok) {
    console.error(`data/${name}.json not loaded: run tools/fetch_campus.py first (see README)`);
    fail(`Couldn't load the campus "${name}". Check the link and try again.`);
  }
  const total = +res.headers.get('Content-Length') || 0, reader = res.body.getReader(), parts = [];
  for (let got = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    if (total) bar(0.4 * got / total, 'download');
  }
  return JSON.parse(await new Blob(parts).text());
}

async function main() {
  const canvas = $('view');
  if (!canvas.getContext('webgl2')) fail('This needs WebGL 2. Try a recent Chrome, Firefox or Safari.');
  const name = new URLSearchParams(location.search).get('data') || DEFAULT_CAMPUS;
  const contentP = loadContent(name); // in parallel with the campus; never rejects
  const data = await load(name);
  const content = await contentP;
  content.warnings.forEach(w => console.warn(w));
  const credits = data.credits || [];
  $('credit').textContent = [...(credits.some(c => c.includes('OpenStreetMap')) ? [] : ['© OpenStreetMap contributors']), ...credits].join(' · ');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.3, 9000);

  bar(0.45, 'terrain'); await tick();
  const field = makeHeightField(data.terrain), { heightAt } = field;
  const ground = paintGround(data, field, renderer);
  scene.add(buildTerrain(field, ground.texture));

  bar(0.6, 'buildings'); await tick();
  const buildings = buildBuildings(data, heightAt, new Set(Object.keys(LANDMARKS)));
  const landmarks = buildLandmarks(buildings.records, heightAt);
  scene.add(buildings.group, landmarks.group);

  bar(0.8, 'trees'); await tick();
  const trees = buildTrees(data, heightAt, buildings, ground);
  const sky = buildSky();
  scene.add(trees.group, sky.mesh);

  bar(0.95, 'world'); await tick();
  const player = createPlayer({ camera, dom: canvas, heightAt, buildings });
  scene.add(player.rig);
  // spawn where the content file says, else at the origin or the nearest point outside every building (spiral)
  if (content.spawn) { player.go(content.spawn.x, content.spawn.z); player.look(content.spawn.yaw); }
  else for (let k = 0, a = 0; k < 400; k++, a += 0.7) {
    const r = k * 0.8, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!buildings.grid.at(x, z).some(b => inside(b.rings, x, z))) { player.go(x, z); break; }
  }

  // place names: the smallest named area under the player, at most 4 times a second
  const named = data.areas.filter(a => a.name).map(a => ({ name: a.name, rings: a.rings.map(toPts) })).map(a => ({ ...a, size: Math.abs(area(a.rings[0])) })).sort((a, b) => a.size - b.size);
  let placeAt = 0;
  const place = t => {
    if (t - placeAt < 250) return; placeAt = t;
    const p = player.pos, b = buildings.grid.at(p.x, p.z).find(b => b.name && inside(b.rings, p.x, p.z));
    $('place').textContent = b?.name || named.find(a => inside(a.rings, p.x, p.z))?.name || '';
  };

  const resize = () => {
    const w = innerWidth || 1280, h = innerHeight || 800; // a hidden pane can report 0x0
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  const frame = dt => {
    player.update(dt);
    const fc = window.toolkit?.freeCam; // debug: a free camera { pos: [x, y, z], at: [x, y, z] }
    if (fc) { camera.position.set(...fc.pos); camera.lookAt(...fc.at); }
    sky.update(camera.position); trees.update(camera.position);
    place(performance.now());
    renderer.render(scene, camera);
  };
  const info = { name, content, buildings: buildings.stats, landmarks: landmarks.stats, trees: trees.stats };
  installDebug({ renderer, frame, player, heightAt, info });
  console.info('toolkit: built', info);

  let last = performance.now();
  renderer.setAnimationLoop(t => { frame(Math.min(0.1, (t - last) / 1000)); last = t; });
  loading.finish(); // the draw loop fades the screen out once the bar reaches 100%
}

main().catch(e => { console.error(e); if (!$('loading').classList.contains('error')) fail(`Something went wrong: ${e.message}`); });
