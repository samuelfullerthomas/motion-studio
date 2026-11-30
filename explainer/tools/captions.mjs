// node tools/captions.mjs [vo/<voice>/words.min.json] → film/words.js + film/captions.js
// Captions use the script's own words (vo/beatNN.txt), timed by aligning them to whisper's word timestamps.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const src = process.argv[2] ?? "vo/main/words.min.json";
const heard = JSON.parse(readFileSync(src, 'utf8'));
const beats = readdirSync('vo').filter((f) => /^beat\d\d\.txt$/.test(f)).sort();
const script = beats.flatMap((f, b) => readFileSync(`vo/${f}`, 'utf8').trim().split(/\s+/).map((w) => ({ w, beat: b + 1 })));
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Needleman-Wunsch alignment of script tokens to heard tokens
const A = script.map((x) => norm(x.w)), B = heard.map((x) => norm(x.w));
const n = A.length, m = B.length, D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
for (let i = 1; i <= n; i++) D[i][0] = i;
for (let j = 1; j <= m; j++) D[0][j] = j;
const sim = (a, b) => (a === b ? 0 : a && b && (a.startsWith(b) || b.startsWith(a)) ? 0.4 : 1);
for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
  D[i][j] = Math.min(D[i - 1][j - 1] + sim(A[i - 1], B[j - 1]), D[i - 1][j] + 1, D[i][j - 1] + 1);
const match = new Array(n).fill(-1);
for (let i = n, j = m; i > 0 && j > 0;) {
  if (D[i][j] === D[i - 1][j - 1] + sim(A[i - 1], B[j - 1])) { match[i - 1] = j - 1; i--; j--; }
  else if (D[i][j] === D[i - 1][j] + 1) i--; else j--;
}
// times: matched words take whisper's; unmatched ones are interpolated between neighbours
const words = script.map((x, i) => ({ ...x, t: match[i] >= 0 ? heard[match[i]].t : null, e: match[i] >= 0 ? heard[match[i]].e : null }));
for (let i = 0; i < n; i++) if (words[i].t === null) {
  let a = i - 1; while (a >= 0 && words[a].t === null) a--;
  let b = i + 1; while (b < n && words[b].t === null) b++;
  const t0 = a >= 0 ? words[a].e : 0, t1 = b < n ? words[b].t : t0 + 0.4;
  const k = b - a, f = (i - a) / k;
  words[i].t = t0 + (t1 - t0) * f; words[i].e = t0 + (t1 - t0) * (f + 1 / k);
}
writeFileSync('film/words.js', `(function (r) { const WORDS = ${JSON.stringify(words.map(({ w, t, e, beat }) => ({ w, t: +t.toFixed(3), e: +e.toFixed(3), beat })))};\n if (typeof module !== 'undefined') module.exports = WORDS; else r.WORDS = WORDS; })(this);\n`);

const chunks = [];
let cur = [];
const flush = () => { if (cur.length) chunks.push({ t: cur[0].t, e: cur.at(-1).e, text: cur.map((w) => w.w.replace(/[.,!?;:"()]+/g, '')).join(' ') }); cur = []; };
for (const w of words) {
  if (cur.length && cur[0].beat !== w.beat) flush();
  cur.push(w);
  if (/[.,!?;:)]"?$/.test(w.w) || cur.length >= 3 || cur.map((x) => x.w).join(' ').length > 16) flush();
}
flush();
for (let i = 0; i < chunks.length - 1; i++) chunks[i].e = Math.min(chunks[i + 1].t, Math.max(chunks[i].e, chunks[i].t + 0.35));
writeFileSync('film/captions.js', `(function (r) { const CAPTIONS = ${JSON.stringify(chunks)};\n if (typeof module !== 'undefined') module.exports = CAPTIONS; else r.CAPTIONS = CAPTIONS; })(this);\n`);
const unmatched = match.filter((x) => x < 0).length;
console.log(`wrote film/words.js (${n} words, ${unmatched} interpolated) and film/captions.js (${chunks.length} chunks)`);
