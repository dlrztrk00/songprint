// A short tune made in code, so the page has something to show before anyone
// drops a song. Returns mono samples at RATE.
import { RATE } from './analyse.js';

const CHORDS = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]];
const MELODY = [76, 72, 74, 69, 72, 69, 65, 67, 67, 72, 76, 74, 74, 71, 67, 69];
const BEAT = 0.56;

export function sampleTune() {
  const bars = 20, out = new Float32Array(Math.round((bars * 4 + 4) * BEAT * RATE));
  const pluck = (midi, at, length, gain) => {
    const w = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / RATE, start = Math.round(at * RATE);
    for (let i = 0; i < length * RATE && start + i < out.length; i++) {
      const fade = Math.exp((-3.2 * i) / (length * RATE)) * Math.min(1, i / 90);
      out[start + i] += gain * fade * (Math.sin(w * i) + 0.4 * Math.sin(2 * w * i) + 0.18 * Math.sin(3 * w * i));
    }
  };
  for (let bar = 0; bar < bars; bar++) {
    const chord = CHORDS[bar % 4], swell = 0.35 + 0.65 * Math.sin((Math.PI * (bar + 1)) / (bars + 1));
    for (let step = 0; step < 8; step++) pluck(chord[[0, 1, 2, 3, 2, 1, 3, 2][step]], (bar * 4 + step / 2) * BEAT, 1.6, 0.11 * swell);
    if (bar >= 4 && bar < 18) for (let b = 0; b < 4; b++) pluck(MELODY[(bar % 4) * 4 + b], (bar * 4 + b) * BEAT, 1.2, 0.13 * swell);
  }
  return out;
}

export function wav(samples) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  return new Blob([view], { type: 'audio/wav' });
}
