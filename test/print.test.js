import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, RATE } from '../src/analyse.js';
import { poster, shape } from '../src/print.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
function tune(chords, { seconds = 2, gain = 0.2, harmonics = 4 } = {}) {
  const n = Math.round(seconds * RATE), out = new Float32Array(n * chords.length);
  chords.forEach((chord, c) => chord.forEach((m) => {
    for (let h = 1; h <= harmonics; h++)
      for (let i = 0; i < n; i++) out[c * n + i] += (gain / h / h) * Math.sin((2 * Math.PI * hz(m) * h * i) / RATE) * Math.exp((-1.2 * i) / n);
  }));
  return out;
}
const C = [48, 60, 64, 67], G = [43, 59, 62, 67], Am = [45, 57, 60, 64], F = [41, 57, 60, 65];
const song = [C, G, Am, F, C, G, F, C, C, G, Am, F, C, G, F, C];
const distance = (a, b) => {
  let d = 0;
  a.rings.forEach((r, k) => r.notes.forEach((v, i) => { d += Math.abs(v - b.rings[k].notes[i]); }));
  return d / a.rings.length / 12;
};

test('same audio gives exactly the same poster', async () => {
  assert.equal(poster(await analyse(tune(song)), 'a'), poster(await analyse(tune(song)), 'a'));
});
test('hears the key', async () => {
  assert.equal((await analyse(tune(song))).key.name, 'C major');
  assert.equal((await analyse(tune(song.map((c) => c.map((m) => m + 2))))).key.name, 'D major');
});
test('a different sound of the same song stays closer than another song', async () => {
  const a = await analyse(tune(song));
  const cover = await analyse(tune(song, { harmonics: 8, gain: 0.1 }));
  const other = await analyse(tune([[45, 57, 61, 64], [52, 56, 59, 64], [47, 59, 62, 66], [50, 57, 62, 66]].flatMap((x) => [x, x, x, x])));
  assert.ok(distance(a, cover) < distance(a, other) / 2, `${distance(a, cover)} vs ${distance(a, other)}`);
});
test('silence and very short files do not break it', async () => {
  const s = await analyse(new Float32Array(RATE));
  assert.ok(s.silent);
  assert.ok(!poster(s, '').includes('NaN'));
  assert.ok(!poster(await analyse(new Float32Array(10).fill(0.5)), 'x').includes('NaN'));
});
test('titles are escaped', async () => {
  assert.ok(!poster(await analyse(tune([C])), '<script>"').includes('<script>'));
});
test('a ring can be found under the pointer', async () => {
  const s = shape(await analyse(tune(song)));
  assert.equal(s.ringAt(0, 0), -1);
  assert.ok(s.ringAt(600, 660) >= 0);
});
