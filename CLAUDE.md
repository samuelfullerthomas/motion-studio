# Motion studio rules

## Render contract
- Every film is a pure function of time: `window.seek(t)` in `index.html` paints frame t.
- Timing lives in `film/timeline.js` (bpm, scenes, SFX cues). Picture and audio both read it.
- No CSS transitions, no setTimeout, no requestAnimationFrame in render mode, no state carried
  between frames. Seeded noise only (`rng` in `lib/motion.js`), never Math.random.
- Motion uses closed-form springs from `lib/motion.js`. Any value with more than one target uses `track()`.

## Look
- Banned defaults: centered title on gradient, everything fading in, corner labels and frame
  borders, glow on UI chrome, generic particle bursts.
- One display face, one UI face. One accent color unless the brief says otherwise.
- Every 2 to 4 seconds something new must happen on screen.

## Sound
- Score and SFX are synthesized in `audio.mjs` unless a track is supplied.
- Hits sit on the beat grid. Final mix is normalized to -14 LUFS in `npm run mux`.

## Loop before showing the user anything
1. `npm run stills` → open `out/contact.png` and LOOK at it. Use `node stills.mjs --at 6.6,7.4` for close-ups.
2. Score 1-10: hook in first 2s, readability at phone size, motion quality, variety, brand accuracy, sound sync.
3. Fix the 3 worst problems. Repeat until every score is 8+.
4. Only then `npm run draft` (fast) or `npm run build` (60 fps, motion blur).

## Assets
- Product images (screenshots, logo) live in `./assets` and are drawn on the canvas, never redrawn from imagination.
- Preload every image and set `window.ready = Promise.all([...])`; render.mjs and stills.mjs await it before the first seek.

## Narrated explainers
- `explainer/` is a kit laid over a project for voiced films: voice build with a pronunciation dictionary,
  word-anchored timeline, captions, review player, share copy. The motion-reel skill's
  `references/explainer.md` says how to use it. Keep it in step with the latest explainer project.
