import { analyse, RATE } from './analyse.js';
import { poster, shape, inkFor, clock, WIDTH, HEIGHT } from './print.js';
import { sampleTune, wav } from './sample.js';

const $ = (id) => document.getElementById(id);
const audio = $('audio'), sheet = $('sheet'), status = $('status');
const MAX_MINUTES = 20;
let song = null, drawn = null, url = null, job = 0;

async function decode(file) {
  // Decoding in a context at RATE also resamples, and works without a click.
  const context = new OfflineAudioContext(1, 1, RATE);
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  const mono = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += data[i] / buffer.numberOfChannels;
  }
  return mono;
}

function draw() {
  sheet.innerHTML = poster(song, $('title').value, drawn);   // poster() escapes the title
}

async function show(getSamples, blob, title, message) {
  const mine = ++job;
  audio.pause();
  document.body.classList.add('working');
  try {
    const samples = await getSamples();
    if (samples.length > MAX_MINUTES * 60 * RATE) throw new Error('long');
    const next = await analyse(samples, (p) => {
      if (mine === job) status.textContent = `Listening… ${Math.round(p * 100)}%`;
    });
    if (mine !== job) return;                 // a newer song was dropped meanwhile
    if (next.silent) throw new Error('silent');
    song = next; drawn = shape(song);
    $('title').value = title;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    audio.src = url;
    document.documentElement.style.setProperty('--ink', inkFor(song.key));
    sheet.classList.remove('playing');
    $('seek').value = 0; $('time').textContent = '0:00';
    draw();
    status.textContent = message;
  } catch (error) {
    if (mine !== job) return;
    status.textContent = {
      silent: 'That file is silent, so there is nothing to print. Try another one.',
      long: `That file is longer than ${MAX_MINUTES} minutes. Try a single song.`,
    }[error.message] ?? 'Your browser could not read that file. MP3, M4A and WAV usually work.';
  } finally {
    if (mine === job) document.body.classList.remove('working');
  }
}

const open = (file) => {
  if (!file) return;
  status.textContent = 'Listening…';
  show(() => decode(file), file, file.name.replace(/\.[^.]+$/, ''), 'Here it is. Click a ridge to hear that moment.');
};

$('file').addEventListener('change', (e) => { open(e.target.files[0]); e.target.value = ''; });
let depth = 0;
addEventListener('dragenter', (e) => { e.preventDefault(); depth++; document.body.classList.add('dragging'); });
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; document.body.classList.remove('dragging'); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); depth = 0; document.body.classList.remove('dragging'); open(e.dataTransfer.files[0]); });

// Playing: ridges light up from the centre as they are heard.
function follow() {
  if (!song) return;
  const at = audio.currentTime / song.seconds;
  const heard = audio.ended ? song.rings.length : Math.floor(at * song.rings.length);
  sheet.querySelectorAll('path').forEach((p, i) => p.classList.toggle('heard', i <= heard));
  $('seek').value = at;
  $('time').textContent = clock(audio.currentTime);
  if (!audio.paused) requestAnimationFrame(follow);
}
const label = () => { const t = audio.paused ? 'Play' : 'Pause'; $('play').textContent = t; $('play').setAttribute('aria-label', t); };
audio.addEventListener('play', () => { sheet.classList.add('playing'); label(); follow(); });
audio.addEventListener('pause', label);
audio.addEventListener('ended', () => { label(); sheet.classList.remove('playing'); });
audio.addEventListener('seeked', follow);
$('play').addEventListener('click', () => (audio.paused ? audio.play() : audio.pause()));
$('seek').addEventListener('input', (e) => { if (song) { audio.currentTime = e.target.value * song.seconds; sheet.classList.add('playing'); } });
sheet.addEventListener('click', (e) => {
  if (!drawn) return;
  const box = sheet.firstElementChild.getBoundingClientRect();
  const ring = drawn.ringAt(((e.clientX - box.left) / box.width) * WIDTH, ((e.clientY - box.top) / box.height) * HEIGHT);
  if (ring < 0) return;
  audio.currentTime = ((ring + 0.02) / song.rings.length) * song.seconds;
  audio.play();
});

$('title').addEventListener('input', () => { if (song) { draw(); follow(); } });
function save(blob, ending) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${($('title').value.trim() || 'songprint').replace(/[\\/:*?"<>|]/g, '-')}.${ending}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
const vector = () => new Blob([poster(song, $('title').value, drawn)], { type: 'image/svg+xml' });
$('svg').addEventListener('click', () => song && save(vector(), 'svg'));
export async function png() {
  const image = new Image(), source = URL.createObjectURL(vector());
  image.width = WIDTH * 3; image.height = HEIGHT * 3;       // 3600 × 4800: 30 × 40 cm at 300 dpi
  image.src = source;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH * 3, height: HEIGHT * 3 });
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(source);
  return new Promise((done) => canvas.toBlob(done, 'image/png'));
}
$('png').addEventListener('click', async () => {
  if (!song) return;
  try { save(await png(), 'png'); } catch { status.textContent = 'The PNG could not be made here. The SVG should still work.'; }
});

const tune = sampleTune();
show(async () => tune, wav(tune), 'Example tune', status.textContent);
