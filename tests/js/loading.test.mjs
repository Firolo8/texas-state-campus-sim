// node --test 'tests/js/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LoadingBar } from '../../src/loading.js';
import { CAPTIONS } from '../../src/loading-captions.js';

const CAPS = { download: ['d1', 'd2'], terrain: ['t1', 't2'], buildings: ['b1'], trees: ['r1'], world: ['w1'] };
const run = (bar, ms, step = 16) => { let s; for (let t = 0; t < ms; t += step) s = bar.tick(step); return s; };

test('jumps at the start', () => {
  const b = new LoadingBar(CAPS); b.stage('download', 0);
  assert.ok(b.tick(16).shown >= 0.08);
});

test('never goes backwards', () => {
  const b = new LoadingBar(CAPS); b.stage('download', 0); let last = 0;
  for (const [s, r] of [['download', 0.3], ['terrain', 0.45], ['buildings', 0.6], ['download', 0.1]]) {
    b.stage(s, r); const v = run(b, 2000).shown; assert.ok(v >= last, `${s}: ${v} < ${last}`); last = v;
  }
});

test('keeps moving while a stage takes a while, without passing the next stage', () => {
  const b = new LoadingBar(CAPS); b.stage('terrain', 0.45);
  const a = run(b, 300).shown, c = run(b, 1000).shown;
  assert.ok(c > a, 'moved'); assert.ok(c < 0.6, 'stayed under the buildings stage');
});

test('never reaches 1 before finish, even if loading stalls', () => {
  const b = new LoadingBar(CAPS); b.stage('world', 0.95);
  const s = run(b, 60000); assert.ok(s.shown < 1); assert.ok(s.percent < 100); assert.equal(s.done, false);
});

test('fast finish', () => {
  const b = new LoadingBar(CAPS); b.stage('terrain', 0.45); run(b, 500); b.finish();
  const s = run(b, 260);
  assert.equal(s.shown, 1); assert.equal(s.done, true); assert.equal(s.percent, 100);
});

test('fail freezes and reports', () => {
  const b = new LoadingBar(CAPS); b.stage('terrain', 0.45);
  const v = run(b, 500).shown; b.fail('Could not load');
  const s = run(b, 2000);
  assert.equal(s.shown, v); assert.equal(s.error, 'Could not load'); assert.ok(s.percent < 100); assert.equal(s.done, false);
});

test('finish after fail does not show 100%', () => {
  const b = new LoadingBar(CAPS); b.stage('terrain', 0.45); run(b, 100); b.fail('x'); b.finish();
  assert.ok(run(b, 500).percent < 100);
});

test('caption comes from the current stage and rotates', () => {
  const b = new LoadingBar({ terrain: ['a', 'b'], buildings: ['c'] }); b.stage('terrain', 0.45);
  const first = b.tick(16).caption; assert.ok(['a', 'b'].includes(first));
  assert.notEqual(run(b, 1200).caption, first);
  b.stage('buildings', 0.6); assert.equal(b.tick(16).caption, 'c');
});

test('percent is a whole number matching shown', () => {
  const b = new LoadingBar(CAPS); b.stage('terrain', 0.45); const s = run(b, 700);
  assert.equal(s.percent, Math.floor(s.shown * 100));
});

test('real captions: every stage has at least 3, including the author\'s', () => {
  for (const k of ['download', 'terrain', 'buildings', 'trees', 'world']) assert.ok(CAPTIONS[k]?.length >= 3, k);
  const all = Object.values(CAPTIONS).flat();
  for (const c of ['Loading the hills', 'Building Alkek stairs', 'Filling the river']) assert.ok(all.includes(c), c);
});

import { downloadFraction } from '../../src/loading.js';

test('download fraction: plain responses use Content-Length', () => assert.equal(downloadFraction(50, 200, null), 0.25));
test('download fraction: compressed responses are unknown (length is the compressed size)', () => {
  assert.equal(downloadFraction(150000, 58600, 'gzip'), null);
  assert.equal(downloadFraction(10, 100, 'identity'), 0.1);
});
test('download fraction: never above 1, unknown without a length', () => {
  assert.equal(downloadFraction(300, 200, null), 1);
  assert.equal(downloadFraction(300, 0, null), null);
});
