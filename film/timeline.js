// Single source of truth for timing. Loaded by index.html (classic script) and audio.mjs (require).
(function (root) {
  const bpm = 120, beat = 60 / bpm;

  const scenes = [
    { id: 'hook', from: 0, to: 2 },
    { id: 'grid', from: 2, to: 4 },
    { id: 'words', from: 4, to: 6 },
    { id: 'morph', from: 6, to: 8.5 },
    { id: 'plot', from: 8.5, to: 10.5 },
    { id: 'rings', from: 10.5, to: 12.5 },
    { id: 'lockup', from: 12.5, to: 15 },
  ];

  const cues = [];
  for (let i = 0; i < 6; i++) cues.push({ t: 0.06 * i, type: 'click' });
  cues.push({ t: 0.55, type: 'whoosh' });
  cues.push({ t: 2.0, type: 'thump' }, { t: 2.9, type: 'whoosh' }, { t: 3.45, type: 'pop' });
  for (let i = 0; i < 4; i++) cues.push({ t: 4 + i * beat, type: i === 3 ? 'thump' : 'pop' });
  cues.push({ t: 6.5, type: 'click' }, { t: 7.3, type: 'pop' }, { t: 7.95, type: 'whoosh' });
  cues.push({ t: 8.5, type: 'thump' });
  for (let i = 0; i < 4; i++) cues.push({ t: 10.5 + i * beat, type: 'pop' });
  cues.push({ t: 12.5, type: 'thump' });
  for (let i = 0; i < 14; i += 2) cues.push({ t: 12.5 + i * 0.04, type: 'click' });
  cues.push({ t: 13.3, type: 'pop' });

  const T = { bpm, beat, dur: 15, width: 1080, height: 1920, scenes, cues };
  if (typeof module !== 'undefined') module.exports = T;
  else root.TIMELINE = T;
})(this);
