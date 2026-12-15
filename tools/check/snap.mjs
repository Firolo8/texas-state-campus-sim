#!/usr/bin/env node
// Dev-only checker: opens the campus page in Chrome, takes the snapshots listed in shots.json through the page's own
// window.toolkit, prints toolkit.info (and a benchmark with --bench), and exits 1 if the page logged any console
// error or threw. Snapshots land in .snaps/ when the page is served by tools/serve.py.
//
//   python3 tools/serve.py 5390 &
//   node tools/check/snap.mjs [--url URL] [--shots FILE] [--bench] [--headed] [--block HOST]...
//
// shots.json: [{ "name": "spawn" }, { "name": "quad", "place": "quad", "yaw": 0, "pitch": -0.1 },
//              { "name": "x", "at": [x, z], "yaw": 0 }, { "name": "overview", "freeCam": { "pos": [..], "at": [..] } }]
//   "spawn" snapshots the view as loaded; "place" looks up toolkit.info.content.places; "only" limits a run:
//   --only quad,spawn
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const all = k => args.flatMap((a, i) => (a === k ? [args[i + 1]] : []));
const url = opt('--url', 'http://127.0.0.1:5390/');
const only = opt('--only', '')?.split(',').filter(Boolean);
let shots = JSON.parse(readFileSync(opt('--shots', join(here, 'shots.json')), 'utf8'));
if (only.length) shots = shots.filter(s => only.includes(s.name));
const headed = args.includes('--headed'), blocked = all('--block');

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: !headed,
  args: headed ? [] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  defaultViewport: { width: 1280, height: 800 },
});
const errors = [];
try {
  const page = await browser.newPage();
  const expected404 = m => /-content\.json$/.test(m.location()?.url || ''); // a campus without a content file is allowed
  page.on('console', m => { if (m.type() === 'error' && !expected404(m)) errors.push(`console: ${m.text()} ${m.location()?.url || ''}`); else if (m.type() === 'warn') console.log(`  page warn: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`page: ${e.message}`));
  page.on('requestfailed', r => { if (!blocked.some(h => r.url().includes(h))) errors.push(`request failed: ${r.url()} (${r.failure()?.errorText})`); });
  if (blocked.length) {
    await page.setRequestInterception(true);
    page.on('request', r => (blocked.some(h => new URL(r.url()).host.includes(h)) ? r.abort() : r.continue()));
  }
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.toolkit || document.getElementById('loading')?.classList.contains('error'), { timeout: 180000 });
  const failed = await page.evaluate(() => (window.toolkit ? null : document.getElementById('status')?.textContent));
  if (failed) throw new Error(`page reported a loading error: ${failed}`);

  for (const s of shots) {
    const res = await page.evaluate(async s => {
      const t = window.toolkit, fails = [];
      if (!s.continue) { // "continue": carry on from where the previous shot left the player
        t.vehicles?.reset(); t.player.reset?.(); // a fresh shot starts on foot, on the ground
        t.freeCam = s.freeCam || null;
        const at = s.at || (s.place && t.info.content?.places?.[s.place]);
        if (s.place && !at) return { out: 'skipped', fails: [`no place "${s.place}" in the content file`] };
        // a drop starts straight above the point (go() would put the player on the ground, inside any building there)
        if (at && s.drop) { t.player.pos.set(at[0], t.heightAt(at[0], at[1]) + s.drop, at[1]); t.player.state.vy = 0; }
        else if (at) t.go(at[0], at[1]);
        if (s.yaw !== undefined) t.look(s.yaw, s.pitch ?? -0.18);
      }
      // "vehicle": { kind, put?: [x, z, heading] }: stand beside the nearest one of that kind, facing the way it faces
      if (s.vehicle) {
        const P = t.player.pos, vs = t.vehicles.list.filter(v => v.kind === s.vehicle.kind);
        const v = vs.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
        if (!v) return { out: 'skipped', fails: [`no ${s.vehicle.kind} in the world`] };
        if (s.vehicle.put) t.vehicles.put(v.id, ...s.vehicle.put);
        t.go(v.x + Math.cos(v.heading) * 1.2, v.z - Math.sin(v.heading) * 1.2); t.look(v.heading, -0.25);
      }
      if (s.aimAt && !t.aimAt(s.aimAt)) return { out: 'skipped', fails: [`no ${s.aimAt} to aim at near ${s.at}`] }; // turn the camera to the nearest lamp / tree
      const p = t.player.pos, p0 = [p.x, p.z];
      for (const code of s.press || []) dispatchEvent(new KeyboardEvent('keydown', { code })); // held through the whole shot
      for (const [code, ms] of s.keys || []) { // hold a key for ms, stepping 1/30 s frames
        dispatchEvent(new KeyboardEvent('keydown', { code }));
        t.step(Math.max(1, Math.round(ms / 1000 * 30)));
        dispatchEvent(new KeyboardEvent('keyup', { code }));
        t.step(1);
      }
      const petSlips = []; // watchPet: every waited frame, the bobcat must not be inside the player in mid-air
      if (s.wait) for (let i = 0; i < s.wait; i++) {
        t.step(1);
        const q = t.pet?.pos;
        if (s.watchPet && q && Math.hypot(q.x - p.x, q.z - p.z) < 0.5 && q.y - t.heightAt(q.x, q.z) > 1) petSlips.push(i);
      }
      if (petSlips.length) fails.push(`watchPet: the bobcat was inside the player in mid-air on frames ${petSlips.slice(0, 5).join(', ')}`);
      if (s.drop) t.step(150); // ~5 s: long enough to land from 40 m
      const e = s.expect || {};
      if (e.aboveGround !== undefined && !(p.y - t.heightAt(p.x, p.z) >= e.aboveGround))
        fails.push(`aboveGround: ${(p.y - t.heightAt(p.x, p.z)).toFixed(2)} < ${e.aboveGround}`);
      if (e.maxAboveGround !== undefined && !(p.y - t.heightAt(p.x, p.z) <= e.maxAboveGround))
        fails.push(`maxAboveGround: ${(p.y - t.heightAt(p.x, p.z)).toFixed(2)} > ${e.maxAboveGround}`);
      if (e.mode !== undefined && t.player.modes.current !== e.mode) fails.push(`mode: ${t.player.modes.current} != ${e.mode}`);
      const moved = Math.hypot(p.x - p0[0], p.z - p0[1]);
      if (e.movedAtLeast !== undefined && !(moved >= e.movedAtLeast)) fails.push(`movedAtLeast: ${moved.toFixed(1)} < ${e.movedAtLeast}`);
      if (e.movedAtMost !== undefined && !(moved <= e.movedAtMost)) fails.push(`movedAtMost: ${moved.toFixed(1)} > ${e.movedAtMost}`);
      if (e.onWater !== undefined && t.vehicles.onWater(p.x, p.z) !== e.onWater) fails.push(`onWater: ${!e.onWater}`);
      const q = t.pet?.pos, petD = q && Math.hypot(q.x - p.x, q.z - p.z);
      if (e.petWithin !== undefined && !(petD <= e.petWithin)) fails.push(`petWithin: ${petD?.toFixed(1)} > ${e.petWithin}`);
      if (e.petState !== undefined && t.pet?.state !== e.petState) fails.push(`petState: ${t.pet?.state} != ${e.petState}`);
      if (e.petAboveGround !== undefined && !(q.y - t.heightAt(q.x, q.z) >= e.petAboveGround)) fails.push(`petAboveGround: ${(q.y - t.heightAt(q.x, q.z)).toFixed(2)} < ${e.petAboveGround}`);
      if (e.petOutsideFootprints && t.vehicles.inFootprint(q.x, q.z)) fails.push(`petOutsideFootprints: pet inside a building at ${q.x.toFixed(1)},${q.z.toFixed(1)}`);
      if (e.petOnWater !== undefined && t.vehicles.onWater(q.x, q.z) !== e.petOnWater) fails.push(`petOnWater: ${!e.petOnWater}`);
      if (e.lassoState !== undefined && t.player.lasso?.state !== e.lassoState) fails.push(`lassoState: ${t.player.lasso?.state} != ${e.lassoState}`);
      if (e.landedOnRoof) { // standing (within 0.1 m) on the top of a building whose footprint contains you
        const roof = t.player.roofUnder?.();
        if (!roof) fails.push(`landedOnRoof: not on a roof (y ${p.y.toFixed(2)}, ground ${t.heightAt(p.x, p.z).toFixed(2)})`);
      }
      if (e.outsideFootprints && t.vehicles.inFootprint(p.x, p.z)) fails.push(`outsideFootprints: inside a building at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
      if (s.sideCam) { // a free camera sideCam metres off the player's right (camera-relative), a little above, looking at them
        const h = t.player.state.camYaw, d = s.sideCam;
        t.freeCam = { pos: [p.x + Math.cos(h) * d, p.y + 2.5, p.z - Math.sin(h) * d], at: [p.x - Math.sin(h) * 3, p.y + 2.5, p.z - Math.cos(h) * 3] };
      }
      if (s.petCam) { // a free camera petCam metres in front of the bobcat, at its height, looking at it
        const q = t.pet.pos, h = t.player.state.yaw;
        t.freeCam = { pos: [q.x - Math.sin(h) * s.petCam * 0.7 + Math.cos(h) * s.petCam * 0.7, q.y + 0.9, q.z - Math.cos(h) * s.petCam * 0.7 - Math.sin(h) * s.petCam * 0.7], at: [q.x, q.y + 0.4, q.z] };
      }
      if (s.hold) dispatchEvent(new KeyboardEvent('keydown', { code: s.hold })); // keep moving while the picture is taken
      const out = s.noSnap ? 'checked' : await t.snap(s.name, s.snapFrames ?? 30);
      if (s.hold) dispatchEvent(new KeyboardEvent('keyup', { code: s.hold }));
      for (const code of s.press || []) dispatchEvent(new KeyboardEvent('keyup', { code }));
      t.freeCam = null;
      return { out, fails };
    }, s);
    console.log(`snap ${s.name}: ${res.out}`);
    for (const f of res.fails) errors.push(`expect ${s.name}: ${f}`);
  }
  const info = await page.evaluate(() => JSON.stringify(window.toolkit.info, (k, v) => (k === 'places' ? undefined : v)));
  console.log(`info: ${info}`);
  if (args.includes('--bench')) console.log(`bench: ${JSON.stringify(await page.evaluate(() => window.toolkit.bench(60)))}`);
} catch (e) {
  errors.push(`checker: ${e.message}`);
} finally {
  await browser.close();
}
if (errors.length) { console.error(`FAILED with ${errors.length} error(s):\n  ${errors.join('\n  ')}`); process.exit(1); }
console.log('OK: no console errors');
