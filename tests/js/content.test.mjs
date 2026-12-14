// node --test tests/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseContent, loadContent, DEFAULT_CAMPUS } from '../../src/content.js';

test('default campus is Texas State', () => assert.equal(DEFAULT_CAMPUS, 'texstate'));

test('valid content parses', () => {
  const c = parseContent({ v: 1, spawn: { x: 1, z: 2, yaw: 3 }, places: { quad: [4, 5] }, landmarks: { oldMain: 'w1' } });
  assert.deepEqual(c.spawn, { x: 1, z: 2, yaw: 3 });
  assert.deepEqual(c.places.quad, [4, 5]);
  assert.deepEqual(c.landmarks, { oldMain: 'w1' });
  assert.equal(c.warnings.length, 0);
});

test('missing spawn gives null and a warning', () => {
  const c = parseContent({ v: 1 });
  assert.equal(c.spawn, null);
  assert.equal(c.warnings.length, 1);
});

test('non-numeric spawn rejected', () => assert.equal(parseContent({ spawn: { x: 'a', z: 0, yaw: 0 } }).spawn, null));

test('bad place entries dropped', () => assert.deepEqual(parseContent({ spawn: null, places: { a: [1], b: [1, 2], c: ['x', 1] } }).places, { b: [1, 2] }));

test('non-object content gives empty result, never throws', () => {
  for (const bad of [null, 42, 'x', []]) { const c = parseContent(bad); assert.equal(c.spawn, null); assert.deepEqual(c.places, {}); }
});

test('landmark ids must be strings or null', () => assert.deepEqual(parseContent({ landmarks: { a: 'w1', b: null, c: 5 } }).landmarks, { a: 'w1', b: null }));

test('404 gives empty content with warning', async () => {
  const c = await loadContent('x', async () => ({ ok: false, status: 404 }));
  assert.equal(c.spawn, null);
  assert.match(c.warnings[0], /404/);
});

test('bad JSON gives empty content with warning', async () => {
  const c = await loadContent('x', async () => ({ ok: true, json: async () => { throw new SyntaxError('bad'); } }));
  assert.equal(c.spawn, null);
  assert.equal(c.warnings.length, 1);
});

test('network error gives empty content with warning', async () => {
  const c = await loadContent('x', async () => { throw new TypeError('Failed to fetch'); });
  assert.equal(c.spawn, null);
  assert.equal(c.warnings.length, 1);
});

test('fetches the campus content file by name', async () => {
  let url;
  await loadContent('tex state', async u => { url = u; return { ok: false, status: 404 }; });
  assert.equal(url, 'data/tex%20state-content.json');
});

test('passages parse; malformed ones are dropped with a warning', () => {
  const ok = { building: 'w1', at: [1, 2], angle: -1.7, width: 11, landmark: 'arch' };
  const c = parseContent({ spawn: { x: 0, z: 0 }, passages: [ok, { building: 'w2', at: [1], angle: 0, width: 5 }, { building: 'w3', at: [0, 0], angle: 0, width: -1 }] });
  assert.deepEqual(c.passages, [ok]);
  assert.equal(c.warnings.length, 2);
});

test('passages default to an empty list', () => assert.deepEqual(parseContent({ spawn: { x: 0, z: 0 } }).passages, []));

test('wall colours: only #rrggbb strings kept', () => {
  const c = parseContent({ spawn: { x: 0, z: 0 }, colors: { w1: '#e4dac8', w2: 'red', w3: 5, w4: '#ABCDEF' } });
  assert.deepEqual(c.colors, { w1: '#e4dac8', w4: '#ABCDEF' });
});

test('scenery: landmarks placed at a point (not replacing a building)', () => {
  const c = parseContent({ spawn: { x: 0, z: 0 }, scenery: [{ landmark: 'sewellPark', at: [400, 50] }, { landmark: 5, at: [0, 0] }, { landmark: 'x', at: [1] }] });
  assert.deepEqual(c.scenery, [{ landmark: 'sewellPark', at: [400, 50] }]);
  assert.equal(c.warnings.length, 2);
  assert.deepEqual(parseContent({ spawn: { x: 0, z: 0 } }).scenery, []);
});

test('racks and docks parse; bad ones are dropped with a warning', () => {
  const rack = { at: [1, 2], angle: 0.5, bikes: 3, scooters: 2 }, dock = { at: [3, 4], angle: -1, canoes: 2 };
  const c = parseContent({ spawn: { x: 0, z: 0 }, racks: [rack, { at: [1, 2], angle: 0, bikes: 20, scooters: 0 }, { at: ['x', 2], angle: 0, bikes: 1, scooters: 1 }], docks: [dock, { at: [0, 0], angle: 0, canoes: 1.5 }] });
  assert.deepEqual(c.racks, [rack]); assert.deepEqual(c.docks, [dock]); assert.equal(c.warnings.length, 3);
});

test('no racks or docks: empty lists', () => {
  const c = parseContent({ spawn: { x: 0, z: 0 } }); assert.deepEqual([c.racks, c.docks], [[], []]);
  assert.deepEqual([parseContent(null).racks, parseContent(null).docks], [[], []]);
});
