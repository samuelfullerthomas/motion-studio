// Single source of truth for timing. Loaded by index.html (after film/words.js) and audio.mjs (require).
// Every anchor is a word in the voiceover, looked up inside its beat, so a new voice or script retimes the
// whole film: npm run voice, then npm run captions.
(function (root) {
  const WORDS = typeof module !== 'undefined' ? require('./words.js') : root.WORDS;
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  // w(beat, 'word', n) → start of the n-th "word" in that beat; w(beat) → start of the beat
  function w(beat, word, n = 1) {
    let k = 0;
    for (const x of WORDS) if (x.beat === beat && (word === undefined || (norm(x.w) === norm(word) && ++k === n))) return x.t;
    throw new Error(`anchor not found: beat ${beat} ${word} #${n}`);
  }
  const last = WORDS.at(-1);

  // One named anchor per thing that appears on screen. Name them after what they trigger.
  const K = {
    b1: w(1),
    end: last.e + 2.2,
  };

  const cues = [];
  const c = (t, type) => cues.push({ t, type });
  c(K.b1 + 0.2, 'pop');

  const scenes = [{ id: 'world', from: 0, to: K.end }];
  const T = { bpm: 120, beat: 0.5, dur: K.end, width: 1080, height: 1920, scenes, cues, K,
    vo: 'vo/main/scratch_vo.wav', muteCues: ['thump', 'whoosh'] };
  if (typeof module !== 'undefined') module.exports = T;
  else root.TIMELINE = T;
})(this);
