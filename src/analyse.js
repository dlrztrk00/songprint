// Turns mono samples into what the print is drawn from: one entry per ring,
// each with the strength of the 12 notes, the loudness and the brightness.
// Pure maths, no browser APIs, so the same samples always give the same result.

export const RATE = 22050;
const SIZE = 8192;              // 2.7 Hz per bin: separates low semitones
const HOP = 4096;
const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

// Krumhansl-Kessler key profiles: how much each note belongs to a key.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const ringCount = (seconds) => clamp(Math.round(seconds / 2.2), 26, 84);

function makeFft(n) {
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | ((i & 1) << (bits - 1));
  return (re, im) => {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) {
        for (let k = 0; k < half; k++) {
          const c = cos[k * step], s = sin[k * step], a = i + k, b = a + half;
          const tr = re[b] * c + im[b] * s, ti = im[b] * c - re[b] * s;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
  };
}

function correlation(a, b, shift) {
  const ma = a.reduce((x, y) => x + y) / 12, mb = b.reduce((x, y) => x + y) / 12;
  let top = 0, va = 0, vb = 0;
  for (let i = 0; i < 12; i++) {
    const x = a[(i + shift) % 12] - ma, y = b[i] - mb;
    top += x * y; va += x * x; vb += y * y;
  }
  return va && vb ? top / Math.sqrt(va * vb) : 0;
}

export function likelyKey(chroma) {
  let best = { score: -2, tonic: 0, minor: false };
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const minor of [false, true]) {
      const score = correlation(chroma, minor ? MINOR : MAJOR, tonic);
      if (score > best.score) best = { score, tonic, minor };
    }
  }
  return { ...best, name: `${NOTES[best.tonic]} ${best.minor ? 'minor' : 'major'}` };
}

export async function analyse(samples, onProgress = () => {}) {
  const seconds = samples.length / RATE;
  const count = ringCount(seconds);
  const rings = Array.from({ length: count }, () => ({ notes: new Array(12).fill(0), power: 0, high: 0, all: 0, frames: 0 }));
  const fft = makeFft(SIZE), re = new Float64Array(SIZE), im = new Float64Array(SIZE);
  const window = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const noteOf = new Int8Array(SIZE / 2).fill(-1);
  for (let bin = 1; bin < SIZE / 2; bin++) {
    const hz = (bin * RATE) / SIZE;
    if (hz >= 80 && hz <= 2000) noteOf[bin] = ((Math.round(69 + 12 * Math.log2(hz / 440)) % 12) + 12) % 12;
  }
  const frames = Math.max(1, Math.ceil(samples.length / HOP));
  const highFrom = Math.round((2000 * SIZE) / RATE);

  for (let f = 0; f < frames; f++) {
    const start = f * HOP;
    for (let i = 0; i < SIZE; i++) { re[i] = (samples[start + i] || 0) * window[i]; im[i] = 0; }
    fft(re, im);
    const ring = rings[Math.min(count - 1, Math.floor((f / frames) * count))];
    for (let bin = 1; bin < SIZE / 2; bin++) {
      const p = re[bin] * re[bin] + im[bin] * im[bin];
      if (noteOf[bin] >= 0) ring.notes[noteOf[bin]] += Math.sqrt(p);
      if (bin >= highFrom) ring.high += p;
      ring.all += p;
    }
    ring.frames++;
    if (f % 64 === 63) { onProgress(f / frames); await new Promise((r) => setTimeout(r)); }
  }

  const total = new Array(12).fill(0);
  for (const ring of rings) {
    ring.notes.forEach((v, i) => { total[i] += v; });
    ring.level = Math.sqrt(ring.all / Math.max(1, ring.frames));
  }
  const peak = Math.max(...rings.map((r) => r.level));
  const silent = peak < 1e-3;
  const loudest = peak || 1;
  return {
    seconds, silent, key: likelyKey(total),
    rings: rings.map((r) => {
      const top = Math.max(...r.notes), low = Math.min(...r.notes);
      return {
        // 0..1 within the ring. Rounded, so tiny decoder differences between
        // browsers don't move the lines.
        notes: r.notes.map((v) => (top > low ? Math.round(((v - low) / (top - low)) * 100) / 100 : 0)),
        loud: Math.round(clamp(1 + Math.log10(Math.max(1e-9, r.level / loudest)) / 1.1, 0, 1) * 100) / 100,
        bright: Math.round(clamp(Math.sqrt(r.high / (r.all || 1)) * 2.2, 0, 1) * 100) / 100,
      };
    }),
  };
}
