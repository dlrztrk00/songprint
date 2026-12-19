// Draws an analysed song as a fingerprint.
// Time runs outwards: the centre is the first second, the rim the last.
// Direction is the note. Neighbours are a fifth apart (C on top, then G, D…),
// so notes that sound related pull the print the same way.
// Gaps add up from the centre, so ridges bend around each other, never cross.

export const WIDTH = 1200, HEIGHT = 1600;
const FIFTHS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
const STEPS = 288;
const AREA = { x: 600, y: 660, w: 900, h: 1060 };

// One ink per tonic, in the same fifths order.
const INKS = ['#c8321f', '#b8480a', '#8f6200', '#55700f', '#1c7a3e', '#00776a',
              '#006f92', '#1f5fb8', '#3f48bd', '#6a3ab0', '#9a2b93', '#b82460'];
export const PAPER = '#e6eae8';
export const inkFor = (key) => INKS[FIFTHS.indexOf(key.tonic)];

const escape = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Weight of each of the 12 notes at every angle: a smooth bump per note.
const WEIGHTS = Array.from({ length: STEPS }, (_, s) => {
  const at = (s / STEPS) * 12;
  const raw = FIFTHS.map((_, i) => {
    const d = Math.min(Math.abs(at - i), 12 - Math.abs(at - i));
    return Math.exp((-d * d) / 1.1);
  });
  const sum = raw.reduce((a, b) => a + b);
  return raw.map((v) => v / sum);
});

export function shape(song) {
  let radius = new Float64Array(STEPS).fill(0.6);
  const rings = song.rings.map((ring, k) => {
    const inner = new Float64Array(STEPS), outer = new Float64Array(STEPS);
    const next = new Float64Array(STEPS);
    for (let s = 0; s < STEPS; s++) {
      let pull = 0;
      for (let i = 0; i < 12; i++) pull += WEIGHTS[s][i] * ring.notes[FIFTHS[i]];
      const gap = 0.5 + 1.25 * pull;
      const t = (s / STEPS) * 2 * Math.PI;
      // Bright, noisy sound roughens the edge of the ridge.
      const rough = ring.bright * 0.16 * Math.sin(t * 36 + k * 2.4) * Math.sin(t * 7 + k * 1.3);
      const fill = Math.min(0.78, Math.max(0, ring.loud * ring.loud * 0.62 + pull * 0.4 - 0.14 + rough));
      const middle = radius[s] + gap / 2;
      inner[s] = middle - (gap * fill) / 2;
      outer[s] = middle + (gap * fill) / 2;
      next[s] = radius[s] + gap;
    }
    radius = next;
    return { inner, outer };
  });

  // Fit to the poster: centre the outline, stretch it slightly to a fingertip.
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let s = 0; s < STEPS; s++) {
    const a = (s / STEPS) * 2 * Math.PI - Math.PI / 2;
    const x = Math.cos(a) * radius[s], y = Math.sin(a) * radius[s] * 1.16;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const scale = Math.min(AREA.w / (x1 - x0), AREA.h / (y1 - y0));
  const cx = AREA.x - ((x0 + x1) / 2) * scale, cy = AREA.y - ((y0 + y1) / 2) * scale;
  const line = (r, backwards) => {
    let d = '';
    for (let n = 0; n <= STEPS; n++) {
      const s = (backwards ? STEPS - n : n) % STEPS;
      const a = (s / STEPS) * 2 * Math.PI - Math.PI / 2;
      d += `${n ? 'L' : 'M'}${(cx + Math.cos(a) * r[s] * scale).toFixed(1)} ${(cy + Math.sin(a) * r[s] * 1.16 * scale).toFixed(1)}`;
    }
    return d + 'Z';
  };
  return {
    paths: rings.map((r) => line(r.outer) + line(r.inner, true)),
    // Which ring is under a point of the poster, or -1 outside the print.
    ringAt(x, y) {
      const dx = (x - cx) / scale, dy = (y - cy) / scale / 1.16;
      const r = Math.hypot(dx, dy);
      const s = Math.round(((Math.atan2(dy, dx) + Math.PI / 2 + 2 * Math.PI) / (2 * Math.PI)) * STEPS) % STEPS;
      if (r > radius[s]) return -1;
      const k = rings.findIndex((ring) => r <= ring.outer[s]);
      return k < 0 ? rings.length - 1 : k;
    },
  };
}

export function poster(song, title, drawn = shape(song)) {
  const ink = inkFor(song.key);
  const name = title.trim() || 'Untitled';
  const size = Math.min(92, Math.floor(1900 / Math.max(10, name.length)));
  const font = "font-family=\"'Helvetica Neue', Helvetica, Arial, sans-serif\"";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Fingerprint of ${escape(name)}">
<rect width="${WIDTH}" height="${HEIGHT}" fill="${PAPER}"/>
<g fill="${ink}" fill-rule="evenodd">${drawn.paths.map((d) => `<path d="${d}"/>`).join('')}</g>
<g fill="${ink}" ${font}><text x="80" y="1440" font-size="${size}" font-weight="700" letter-spacing="${(-size * 0.03).toFixed(1)}">${escape(name)}</text>
<text x="80" y="1510" font-size="30">${clock(song.seconds)}</text><text x="${WIDTH - 80}" y="1510" font-size="30" text-anchor="end">around ${song.key.name}</text></g>
</svg>`;
}
