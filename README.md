# Songprint (working title)

Drop a song on the page and get its fingerprint: a poster drawn only from its
notes and loudness. Everything runs in the browser; the file is never uploaded.

**Try it: https://dlrztrk00.github.io/songprint/**

![Six fingerprints of my own songs: three versions of the same song share one shape with different lines, and three other songs each have their own](docs/prints.jpg)

The top row is three versions of one song of mine. Same shape, different lines.

## How to read a print

- **Centre to rim is time.** Each ridge is a moment; click one to hear it.
- **Direction is the note**, C at the top, neighbours a fifth apart. The print
  stretches towards the notes the song leans on.
- **Thickness is loudness.** Quiet moments go thin or break up; bright, noisy
  sound roughens the edges.
- **Colour is the key**, which is an estimate and can be wrong.

The same file gives the same print. Another recording in another key gives a
turned shape, because direction is the actual note.

## Run it

No build and no dependencies.

```bash
python3 -m http.server 3013
```

Tests (Node 20 or later):

```bash
npm test
```

## How it works

`src/analyse.js` takes an 8192-point FFT of the mono sound, adds up the 12
notes between 80 Hz and 2 kHz for each ridge, and guesses the key by comparing
the totals with the Krumhansl-Kessler profiles. `src/print.js` turns each
ridge's notes into a gap at every angle and adds the gaps up from the centre,
so ridges bend around each other and never cross. PNGs are 3600 × 4800.
