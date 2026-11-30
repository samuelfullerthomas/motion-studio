// node audio.mjs → out/audio.wav. Voiceover + a soft synthesized bed + SFX, all on the timeline.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const TL = createRequire(import.meta.url)('./film/timeline.js');
const SR = 48000, TAU = 2 * Math.PI;
const buf = new Float32Array(Math.ceil(TL.dur * SR));
let seed = 42;
const noise = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2147483648 - 1;

function add(at, len, fn, gain = 1) {
  const start = Math.floor(at * SR);
  let prev = 0;
  for (let i = 0; i < len * SR && start + i < buf.length; i++) {
    const n = noise(), v = fn(i / SR, n - prev);
    prev = n;
    if (start + i >= 0) buf[start + i] += v * gain;
  }
}

const V = {
  click: [0.05, (t) => Math.sin(TAU * 1800 * t) * Math.exp(-t * 90) * 0.3],
  pop: [0.15, (t) => Math.sin(TAU * (600 * t + 450 * t * t)) * Math.exp(-t * 30) * 0.3],
  thump: [0.5, (t) => Math.sin(TAU * (90 * t - 30 * t * t)) * Math.exp(-t * 9) * 0.7],
  whoosh: [0.35, (t, hp) => hp * Math.sin(Math.PI * Math.min(1, t / 0.35)) * 0.15],
};

// Soft bed: a gentle pluck arpeggio (C – Am – F – G), quiet enough to sit under speech.
const CHORDS = [[261.63, 329.63, 392], [220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66]];
const pluck = (f) => (t) => Math.sin(TAU * f * t) * Math.exp(-t * 6) * 0.05 + Math.sin(TAU * 2 * f * t) * Math.exp(-t * 12) * 0.015;
const step = TL.beat / 2;
for (let n = 0; n * step < TL.dur - 0.5; n++) {
  const chord = CHORDS[Math.floor(n / 8) % 4];
  add(n * step, 1.2, pluck(chord[[0, 1, 2, 1][n % 4]]));
}
// TL.muteCues lists cue types to leave out of the mix (people found thump and whoosh distracting under speech).
const MUTE = new Set(TL.muteCues ?? ["thump", "whoosh"]);
for (const c of TL.cues) if (!MUTE.has(c.type)) add(c.t, ...V[c.type]);

// Voiceover (16-bit PCM WAV, any rate, mono or stereo), resampled linearly.
function readWav(path) {
  const b = readFileSync(path);
  let p = 12, fmt, data;
  while (p < b.length) {
    const id = b.toString('ascii', p, p + 4), sz = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    if (id === 'data') data = b.subarray(p + 8, p + 8 + sz);
    p += 8 + sz + (sz & 1);
  }
  if (fmt.bits !== 16) throw new Error('voiceover must be 16-bit PCM');
  const frames = data.length / 2 / fmt.ch, out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) { let s = 0; for (let c = 0; c < fmt.ch; c++) s += data.readInt16LE((i * fmt.ch + c) * 2); out[i] = s / fmt.ch / 32768; }
  return { sr: fmt.sr, x: out };
}
const vo = readWav(TL.vo), ratio = vo.sr / SR;
const voAt = new Float32Array(buf.length);
for (let i = 0; i < buf.length; i++) {
  const p = i * ratio, k = Math.floor(p);
  if (k + 1 >= vo.x.length) break;
  voAt[i] = vo.x[k] + (vo.x[k + 1] - vo.x[k]) * (p - k);
}
// duck the bed under speech (simple envelope follower)
let env = 0;
for (let i = 0; i < buf.length; i++) {
  env = Math.max(Math.abs(voAt[i]), env * 0.9997);
  buf[i] = buf[i] * (1 - 0.55 * Math.min(1, env * 6)) + voAt[i] * 0.95;
}

const n = buf.length, b = Buffer.alloc(44 + n * 2);
b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8);
b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
b.write('data', 36); b.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.tanh(buf[i] * 1.05) * 32767), 44 + i * 2);
mkdirSync('out', { recursive: true });
writeFileSync('out/audio.wav', b);
console.log('wrote out/audio.wav');
