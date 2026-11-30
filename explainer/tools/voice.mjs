// node tools/voice.mjs [--voice <name>] [--takes 3] [--only 03,09]
// Builds the voiceover from docs/script.md with Chatterbox, using docs/pronunciations.json:
// each beat gets up to N takes (cycling spellings and sampling temperature), whisper transcribes
// every take, and the take that passes the most pronunciation checks and drops the fewest script
// words wins. Writes vo/<voice>/{beatNN.wav, scratch_vo.wav, words.min.json, report.json}.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const VOICE = arg("voice", "main"), TAKES = Number(arg('takes', 3));
const ONLY = arg('only', '') ? arg('only').split(',').map((s) => s.padStart(2, '0')) : null;
const WHISPER_MODEL = process.env.WHISPER_MODEL || `${process.env.HOME}/.local/share/whisper/ggml-large-v3-turbo-q5_0.bin`;
const TEMPS = [null, 0.6, 1.0, 0.8, 0.5];          // null = the model's default

const dict = JSON.parse(readFileSync(join(ROOT, 'docs/pronunciations.json'), 'utf8'));
const out = join(ROOT, 'vo', VOICE); mkdirSync(out, { recursive: true });
const tmp = join(out, 'takes'); mkdirSync(tmp, { recursive: true });
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }).toString();

// beats from the script (the words the captions show)
const beats = readFileSync(join(ROOT, 'docs/script.md'), 'utf8').split('\n').filter((l) => /^\d+\. /.test(l))
  .map((l, i) => ({ n: String(i + 1).padStart(2, '0'), text: l.replace(/^\d+\. [A-Z][A-Z '-]*\. /, '') }));
for (const b of beats) writeFileSync(join(ROOT, 'vo', `beat${b.n}.txt`), b.text);

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ruleRe = (r) => new RegExp((/^\w/.test(r.text) ? '\\b' : '') + esc(r.text) + (/\w$/.test(r.text) ? '\\b' : ''), 'g');
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// spoken text for take k: each rule uses its k-th spelling (cycling)
function spoken(text, k) {
  const used = [];
  let s = text;
  for (const r of dict.rules) {
    const re = ruleRe(r);
    if (!re.test(s)) continue;
    const say = r.say[k % r.say.length];
    s = s.replace(ruleRe(r), say);
    used.push({ text: r.text, say, heard: r.heard, count: (text.match(ruleRe(r)) || []).length });
  }
  return { s: s.replace(/_/g, ' '), used };
}

function transcribe(wav) {
  run('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-ar', '16000', '-ac', '1', join(tmp, 'w16.wav')]);
  return run('whisper-cli', ['-m', WHISPER_MODEL, '-f', join(tmp, 'w16.wav'), '-nt']).replace(/\s+/g, ' ').trim();
}

// script words whisper didn't hear (ignoring terms the dictionary covers, which are checked separately)
function dropped(text, heard, used) {
  let t = text;
  for (const u of used) t = t.replace(ruleRe({ text: u.text }), ' ');
  const h = new Set(norm(heard).split(' '));
  return norm(t).split(' ').filter((w) => w && !h.has(w));
}

function take(b, k) {
  const { s, used } = spoken(b.text, k);
  const prefix = `beat${b.n}-t${k}`;
  for (const f of readdirSync(tmp)) if (f.startsWith(prefix + '_')) rmSync(join(tmp, f));
  const args = ['--model', dict.voice.model, '--exaggeration', String(dict.voice.exaggeration), '--output_path', tmp,
    '--file_prefix', prefix, '--audio_format', 'wav', '--text', s];
  if (dict.voice.ref_audio) args.push('--ref_audio', dict.voice.ref_audio);
  const temp = TEMPS[k % TEMPS.length];
  if (temp !== null) args.push('--temperature', String(temp));
  run('mlx_audio.tts.generate', args);
  const parts = readdirSync(tmp).filter((f) => f.startsWith(prefix + '_') && f.endsWith('.wav')).sort();
  writeFileSync(join(tmp, 'parts.txt'), parts.map((p) => `file ${join(tmp, p)}`).join('\n'));
  const wav = join(tmp, prefix + '.wav');
  run('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'parts.txt'), '-ar', '44100', '-ac', '1', wav]);
  const heard = transcribe(wav), h = norm(heard);
  // a term used twice in the line must be heard twice
  const checks = used.filter((u) => u.heard).map((u) => ({ term: u.text, say: u.say, ok: (h.match(new RegExp(u.heard, 'g')) || []).length >= u.count }));
  const miss = dropped(b.text, heard, used);
  return { k, temp, wav, spoken: s, heard, checks, failed: checks.filter((c) => !c.ok).map((c) => c.term), dropped: miss,
    score: checks.filter((c) => c.ok).length * 10 - miss.length };
}

const report = existsSync(join(out, 'report.json')) ? JSON.parse(readFileSync(join(out, 'report.json'), 'utf8')) : {};
for (const b of beats) {
  if (ONLY && !ONLY.includes(b.n) && existsSync(join(out, `beat${b.n}.wav`))) continue;
  const takes = [];
  for (let k = 0; k < TAKES; k++) {
    const t = take(b, k); takes.push(t);
    process.stdout.write(`beat ${b.n} take ${k + 1}: ${t.failed.length ? 'failed ' + t.failed.join(', ') : 'terms ok'}${t.dropped.length ? ', dropped: ' + t.dropped.join(' ') : ''}\n`);
    if (!t.failed.length && t.dropped.length <= 1) break;            // good enough: stop early
  }
  const best = takes.reduce((a, c) => (c.score > a.score ? c : a));
  copyFileSync(best.wav, join(out, `beat${b.n}.wav`));
  report[b.n] = { take: best.k + 1, of: takes.length, temperature: best.temp, failed: best.failed, dropped: best.dropped, spoken: best.spoken, heard: best.heard };
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));

// assemble the track with 0.4 s gaps, then word timings for the whole thing
const gap = join(out, 'gap.wav');
if (!existsSync(gap)) run('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '0.4', gap]);
writeFileSync(join(out, 'list.txt'), beats.map((b) => `file ${join(out, `beat${b.n}.wav`)}\nfile ${gap}`).join('\n'));
run('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(out, 'list.txt'), join(out, 'scratch_vo.wav')]);
run('ffmpeg', ['-loglevel', 'error', '-y', '-i', join(out, 'scratch_vo.wav'), '-ar', '16000', '-ac', '1', join(out, 's16.wav')]);
run('whisper-cli', ['-m', WHISPER_MODEL, '-f', join(out, 's16.wav'), '-ml', '1', '-sow', '-oj', '-of', join(out, 'words')]);
const j = JSON.parse(readFileSync(join(out, 'words.json'), 'utf8'));
const words = j.transcription.map((s) => ({ t: s.offsets.from / 1000, e: s.offsets.to / 1000, w: s.text.trim() })).filter((x) => x.w);
writeFileSync(join(out, 'words.min.json'), JSON.stringify(words));

const open = Object.entries(report).filter(([, r]) => r.failed.length || r.dropped.length > 1);
console.log(`\n${words.length} words, ${words.at(-1).e.toFixed(1)}s. ${open.length ? 'Still off:' : 'Every beat passed.'}`);
for (const [n, r] of open) console.log(`  beat ${n} (take ${r.take}/${r.of}): ${[...r.failed.map((f) => 'term ' + f), ...(r.dropped.length > 1 ? ['dropped: ' + r.dropped.join(' ')] : [])].join('; ')}`);
