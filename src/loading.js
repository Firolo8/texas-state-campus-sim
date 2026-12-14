// loading.js: how the loading bar moves and which caption it shows. Pure (no DOM), so Node can test it
// (tests/js/loading.test.mjs); main.js draws whatever tick() returns.
//
// The motion, chosen for how long a wait feels: a quick jump at the start (it responded), steady through the middle
// (it is working), and a fast finish (no crawl at 95%). It follows real progress: within a stage it creeps toward the
// next stage's start but never reaches it, so it keeps moving during a slow stage without running ahead of the work.
// It never goes backwards and never shows 100% until finish().

const STAGES = ['download', 'terrain', 'buildings', 'trees', 'world'];
const START = { download: 0, terrain: 0.45, buildings: 0.6, trees: 0.8, world: 0.95 };
const CAPTION_MS = 1100;

export class LoadingBar {
  constructor(captions, { jump = 0.08, cruise = 0.25, finishMs = 250 } = {}) {
    Object.assign(this, { captions, jump, cruise, finishMs });
    this.shown = 0; this.real = 0; this.name = STAGES[0]; this.started = false;
    this.finishing = null; this.error = null; this.capIndex = 0; this.capTime = 0;
  }

  stage(name, real) {
    if (name !== this.name) { this.name = name; this.capIndex = 0; this.capTime = 0; }
    this.real = Math.max(0, Math.min(1, real));
  }

  finish() { if (!this.error && !this.finishing) this.finishing = { from: this.shown, t: 0 }; }
  fail(message) { this.error = message; }

  // How far the bar may go before the work catches up: most of the way to the next stage's start, never 100%.
  ceiling() {
    const next = START[STAGES[STAGES.indexOf(this.name) + 1]] ?? 1;
    return Math.min(0.99, this.real + 0.9 * Math.max(0, next - this.real));
  }

  tick(dtMs) {
    const dt = dtMs / 1000;
    if (!this.error) {
      if (this.finishing) {
        const f = this.finishing; f.t += dtMs;
        this.shown = f.t >= this.finishMs ? 1 : Math.max(this.shown, f.from + (1 - f.from) * (f.t / this.finishMs));
      } else {
        if (!this.started) { this.started = true; this.shown = Math.max(this.shown, this.jump); }
        const top = this.ceiling(), gap = top - this.shown;
        // behind the real progress: catch up quickly; otherwise cruise, easing only in the last stretch of a stage
        const step = this.shown < this.real ? Math.max(this.cruise, (this.real - this.shown) * 4) * dt : Math.min(this.cruise * dt, gap * 3 * dt);
        if (gap > 0) this.shown = Math.min(top, this.shown + step);
      }
      this.capTime += dtMs;
      if (this.capTime >= CAPTION_MS) { this.capTime -= CAPTION_MS; this.capIndex++; }
    }
    const list = this.captions[this.name] || [''];
    const done = !this.error && this.shown >= 1;
    return {
      shown: this.shown,
      percent: done ? 100 : Math.min(99, Math.floor(this.shown * 100)),
      caption: this.error ?? list[this.capIndex % list.length],
      done,
      error: this.error,
    };
  }
}

// How much of a download has arrived, 0..1, or null when it cannot be known. A compressed response's Content-Length
// is the compressed size while the reader counts decoded bytes (GitHub Pages gzips JSON), so it would overshoot.
export function downloadFraction(got, total, encoding) {
  if (!total || (encoding && encoding !== 'identity')) return null;
  return Math.min(1, got / total);
}
