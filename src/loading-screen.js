// loading-screen.js: draws the loading screen. Loaded by index.html as its own module BEFORE main.js and without
// three.js, so the bar starts moving while the 3D engine is still downloading. main.js imports the same instance.
import { LoadingBar } from './loading.js';
import { CAPTIONS } from './loading-captions.js';

const $ = id => document.getElementById(id);
export const loading = new LoadingBar(CAPTIONS);
loading.stage('download', 0);

let drawnAt = performance.now();
function draw(t) {
  const s = loading.tick(Math.max(0, t - drawnAt)); drawnAt = t;
  $('bar').style.transform = `scaleX(${s.shown})`; $('pct').textContent = `${s.percent}%`; $('status').textContent = s.caption;
  if (s.done) $('loading').classList.add('done'); else if (!s.error) requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

// Stop with a plain message in place of the caption; the bar freezes below 100%.
export function fail(msg) {
  loading.fail(msg); $('status').textContent = msg; $('loading').classList.add('error');
  throw new Error(msg);
}
