// The film as one pure function of time. Replace draw() with the story; keep seek, ready and the preview loop.
function draw(t) {
  background();
  const s = spring(t - K.b1, 300, 20);
  if (s > 0.001) node({ x: W / 2, y: 760, w: 400, h: 120, title: 'First piece', sub: 'appears on its word' }, s);
  captions(t);
}

window.seek = (t) => { draw(t); return true; };
window.ready = Promise.all([`600 40px ${UI}`, `900 40px ${LABEL}`, `600 40px ${DISPLAY}`, `400 28px ${MONO}`].map((f) => document.fonts.load(f))).then(() => true);
if (!navigator.webdriver && !window.PLAYER) {
  const t0 = performance.now();
  (function loop() { draw(((performance.now() - t0) / 1000) % DUR); requestAnimationFrame(loop); })();
}
