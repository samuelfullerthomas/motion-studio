// node tools/stage-player.mjs <staging dir>
// Stages the review player for an Artifact publish: beat list (script.json), the current mix as MP3
// (artifacts don't serve .m4a), the film code and the engine. Publish <dir>/player.html with a files map
// for script.json, voiceover.mp3, film/*.js and lib/motion.js.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const dir = process.argv[2];
if (!dir) { console.error('usage: node tools/stage-player.mjs <staging dir>'); process.exit(1); }
const WORDS = createRequire(import.meta.url)('../film/words.js');
const md = readFileSync('docs/script.md', 'utf8');
const title = (md.match(/^# (.*?)(?: \(script.*\))?$/m) || [, 'Explainer'])[1];
const keep = JSON.parse(readFileSync('docs/pronunciations.json', 'utf8')).rules.map((r) => r.text);
const beats = md.split('\n').filter((l) => /^\d+\. /.test(l)).map((l, i) => {
  const [, , head, text] = l.match(/^(\d+)\. ([A-Z][A-Z '-]*)\. (.*)$/);
  let s = head.toLowerCase(); s = s[0].toUpperCase() + s.slice(1);
  for (const k of keep) s = s.replace(new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), k);
  return { n: i + 1, title: s, text, t: +WORDS.find((w) => w.beat === i + 1).t.toFixed(2) };
});
mkdirSync(`${dir}/film`, { recursive: true }); mkdirSync(`${dir}/lib`, { recursive: true });
writeFileSync(`${dir}/script.json`, JSON.stringify(beats));
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', 'out/audio.wav', '-c:a', 'libmp3lame', '-b:a', '128k', `${dir}/voiceover.mp3`]);
writeFileSync(`${dir}/player.html`, readFileSync('artifact/player.html', 'utf8').replaceAll('{{TITLE}}', title));
for (const f of ['words', 'timeline', 'captions', 'draw', 'film']) copyFileSync(`film/${f}.js`, `${dir}/film/${f}.js`);
copyFileSync('lib/motion.js', `${dir}/lib/motion.js`);
console.log(`staged "${title}" (${beats.length} beats) in ${dir}`);
