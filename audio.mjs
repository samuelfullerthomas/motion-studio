// node audio.mjs → out/audio.wav. Score + SFX synthesized on the same timeline as the picture.
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const TL = createRequire(import.meta.url)('./film/timeline.js');
const SR = 48000, B = TL.beat, TAU = 2 * Math.PI;
const buf = new Float32Array(Math.ceil(TL.dur * SR));
let seed = 42;
const noise = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2147483648 - 1;

function add(at, len, fn) {
  const start = Math.floor(at * SR);
  let prev = 0;
  for (let i = 0; i < len * SR && start + i < buf.length; i++) {
    const n = noise(), v = fn(i / SR, n - prev);
    prev = n;
    buf[start + i] += v;
  }
}

// Voices. Chirps use the integrated phase so the pitch sweep is correct.
const V = {
  kick: [0.45, (t) => Math.sin(TAU * (45 * t + (110 / 30) * (1 - Math.exp(-30 * t)))) * Math.exp(-t * 7) * 0.8],
  hat: [0.08, (t, hp) => hp * Math.exp(-t * 70) * 0.09],
  click: [0.05, (t) => Math.sin(TAU * 1800 * t) * Math.exp(-t * 90) * 0.35],
  pop: [0.15, (t) => Math.sin(TAU * (600 * t + 450 * t * t)) * Math.exp(-t * 30) * 0.35],
  thump: [0.5, (t) => Math.sin(TAU * (90 * t - 30 * t * t)) * Math.exp(-t * 9) * 0.8],
  whoosh: [0.35, (t, hp) => hp * Math.sin(Math.PI * Math.min(1, t / 0.35)) * 0.18],
};
const bass = (f) => (t) => (Math.sin(TAU * f * t) + 0.35 * Math.sin(2 * TAU * f * t) + 0.15 * Math.sin(3 * TAU * f * t))
  * (1 - Math.exp(-t * 300)) * Math.exp(-t * 5) * 0.28;
const pluck = (f) => (t) => (Math.sin(TAU * f * t) * Math.exp(-t * 14) * 0.09 + Math.sin(2 * TAU * f * t) * Math.exp(-t * 22) * 0.04);

// Am – F – C – G, one chord per bar (4 beats).
const ROOTS = [55, 43.65, 65.41, 49.0];
const CHORDS = [[220, 261.63, 329.63], [174.61, 220, 261.63], [261.63, 329.63, 392], [196, 246.94, 293.66]];
const ARP = [0, 1, 2, 1, 0, 2, 1, 2];
const END = 12.5;

for (let n = 0; n * B < END; n++) {
  const t = n * B, bar = Math.floor(n / 4) % 4;
  add(t, ...V.kick);
  if (t >= 2) { add(t + B / 2, ...V.hat); add(t, 0.5, bass(ROOTS[bar])); }
  if (t >= 4) for (let e = 0; e < 2; e++) add(t + e * B / 2, 0.4, pluck(CHORDS[bar][ARP[(n * 2 + e) % 8]]));
}
for (const c of TL.cues) add(c.t, ...V[c.type]);

const n = buf.length, b = Buffer.alloc(44 + n * 2);
b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8);
b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
b.write('data', 36); b.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.tanh(buf[i] * 1.1) * 32767), 44 + i * 2);
mkdirSync('out', { recursive: true });
writeFileSync('out/audio.wav', b);
console.log('wrote out/audio.wav');
