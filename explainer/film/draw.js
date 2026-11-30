// Drawing primitives for the diagram film. Everything is a pure function of its arguments.
const TL = window.TIMELINE, W = TL.width, H = TL.height, DUR = TL.dur, K = TL.K;
const CAPS = window.CAPTIONS;
const g = document.getElementById('c').getContext('2d');

// Palette: replace with the brand's. Keep the keys; film code reads them.
const C = {
  bg: '#11151d', dot: '#1f2532', surface: '#181d27', fg: '#e4e8ef', muted: '#9aa5b6', line: '#3a4458',
  accent: '#8ea8ff', accentSoft: '#1f2a4a', gate: '#f0b45a', gateSoft: '#3a2a12', green: '#5BD37A',
  label: '#F5B323', ink: '#0b0e14', red: '#E0453A', white: '#FFFFFF',
};
const FONTS = window.FONTS || {};
const DISPLAY = FONTS.display || '"Avenir Next", "Helvetica Neue", sans-serif';
const MONO = FONTS.mono || 'Menlo, "SF Mono", monospace';
const LABEL = FONTS.label || '"Avenir Next Condensed", "Arial Narrow", sans-serif';
const UI = FONTS.ui || 'GibsonM, Gibson, "Avenir Next", sans-serif';

function rrect(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }
const appear = (t, t0, k = 260, d = 17) => spring(t - t0, k, d);
// in at a, out at b (0 → 1 → 0)
const vis = (t, a, b = 1e9, k = 260, d = 18) => Math.max(0, spring(t - a, k, d) - spring(t - b, k, 24));
// keyframed value with springs between targets
const kf = (t, keys, k = 110, d = 19) => track(t, keys, k, d);
function text(str, x, y, font, color, align = 'center') { g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(str, x, y); }

// Diagram node. b = { x, y, w, h, title, sub, kind: 'plain'|'lead'|'gate'|'new'|'ghost', fs }
function node(b, s, opts = {}) {
  if (s <= 0.001) return;
  const { hot = 0, alpha = 1, strike = 0, tint = null } = opts;
  g.save(); g.globalAlpha = alpha * Math.min(1, s * 1.4);
  g.translate(b.x, b.y); const sc = 0.82 + 0.18 * s; g.scale(sc, sc);
  const kind = b.kind ?? 'plain';
  const stroke = tint ?? (kind === 'lead' ? C.accent : kind === 'gate' ? C.gate : kind === 'new' ? C.accent : C.line);
  rrect(-b.w / 2, -b.h / 2, b.w, b.h, 18);
  g.fillStyle = kind === 'lead' ? C.accentSoft : kind === 'gate' ? C.gateSoft : C.surface; g.fill();
  g.lineWidth = 3 + 3 * hot; g.strokeStyle = hot ? (kind === 'gate' ? C.gate : C.accent) : stroke;
  if (kind === 'new') g.setLineDash([12, 9]);
  g.stroke(); g.setLineDash([]);
  if (hot) { g.save(); g.globalAlpha *= 0.3 * hot; rrect(-b.w / 2 - 10, -b.h / 2 - 10, b.w + 20, b.h + 20, 26); g.lineWidth = 7; g.strokeStyle = kind === 'gate' ? C.gate : C.accent; g.stroke(); g.restore(); }
  const fs = b.fs ?? 54, hasSub = !!b.sub;
  text(b.title, 0, hasSub ? -fs * 0.4 : 0, `600 ${fs}px ${DISPLAY}`, C.fg);
  if (hasSub) text(b.sub, 0, fs * 0.62, `400 ${Math.round(fs * 0.57)}px ${MONO}`, C.muted);
  if (strike > 0) { g.strokeStyle = C.red; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(-b.w / 2 + 20, 0); g.lineTo(-b.w / 2 + 20 + (b.w - 40) * strike, 0); g.stroke(); }
  g.restore();
}

// Container (dashed or solid zone) with an eyebrow label
function zone(z, p, opts = {}) {
  if (p <= 0.001) return;
  const { color = C.accent, dashed = true, label = '', alpha = 1, fill = null } = opts;
  const pts = [[z.x, z.y], [z.x + z.w, z.y], [z.x + z.w, z.y + z.h], [z.x, z.y + z.h], [z.x, z.y]];
  g.save(); g.globalAlpha = alpha;
  if (fill) { g.globalAlpha = alpha * Math.min(1, p); rrect(z.x, z.y, z.w, z.h, 24); g.fillStyle = fill; g.fill(); g.globalAlpha = alpha; }
  g.strokeStyle = color; g.lineWidth = 4; if (dashed) g.setLineDash([16, 12]);
  let left = 2 * (z.w + z.h) * Math.min(1, p); g.beginPath(); g.moveTo(z.x, z.y);
  for (let i = 1; i < pts.length && left > 0; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay), f = Math.min(1, left / l);
    g.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f); left -= l;
  }
  g.stroke(); g.setLineDash([]);
  if (label) {
    g.globalAlpha = alpha * clamp((p - 0.3) * 3);
    g.font = `500 30px ${MONO}`; const lw = g.measureText(label).width + 28;
    g.fillStyle = C.bg; g.fillRect(z.x + 24, z.y - 22, lw, 44);
    text(label, z.x + 38, z.y + 1, `500 30px ${MONO}`, color, 'left');
  }
  g.restore();
}

// Arrow along a polyline, drawn on with progress p. opts: label, labelAt (index of segment), side, flow, color, alpha, dash
function edge(pts, p, opts = {}) {
  if (p <= 0.001) return;
  if (pts.length === 2 && !Array.isArray(pts[0][0]) && typeof pts[0] === 'number') pts = [pts];
  const { label = '', flow = 0, t = 0, color = C.muted, side = 1, alpha = 1, dash = false, seg = 0, lw = 3.5, at = 0.5 } = opts;
  const lens = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); lens.push(l); total += l; }
  let left = total * Math.min(1, p);
  g.save(); g.globalAlpha = alpha;
  const col = flow ? C.accent : color;
  g.strokeStyle = col; g.lineWidth = flow ? lw + 1.5 : lw; g.lineCap = 'round'; g.lineJoin = 'round';
  if (flow) { g.setLineDash([16, 12]); g.lineDashOffset = -t * 60; } else if (dash) g.setLineDash([12, 10]);
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  let ex = pts[0][0], ey = pts[0][1], ang = 0;
  for (let i = 1; i < pts.length && left > 0; i++) {
    const f = Math.min(1, left / lens[i - 1]);
    ex = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f; ey = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f;
    ang = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
    g.lineTo(ex, ey); left -= lens[i - 1];
  }
  g.stroke(); g.setLineDash([]);
  g.translate(ex, ey); g.rotate(ang); g.fillStyle = col;
  g.beginPath(); g.moveTo(2, 0); g.lineTo(-20, -11); g.lineTo(-20, 11); g.closePath(); g.fill();
  g.restore();
  if (label && p > 0.6) {
    const a = pts[seg], b = pts[seg + 1];
    const mx = a[0] + (b[0] - a[0]) * at + 22 * side, my = a[1] + (b[1] - a[1]) * at;
    g.save(); g.globalAlpha = alpha * Math.min(1, (p - 0.6) * 3);
    text(label, mx, my, `400 28px ${MONO}`, typeof opts.labelColor === 'string' ? opts.labelColor : C.muted, side > 0 ? 'left' : 'right'); g.restore();
  }
}

function chip(str, x, y, s, color = C.fg, border = C.line, fill = C.surface, opts = {}) {
  if (s <= 0.001) return;
  const { rot = 0, size = 30, alpha = 1, strike = 0 } = opts;
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); g.globalAlpha = alpha;
  g.font = `600 ${size}px ${UI}`; const w = g.measureText(str).width + size * 1.2, h = size * 1.75;
  rrect(-w / 2, -h / 2, w, h, h / 2); g.fillStyle = fill; g.fill(); g.lineWidth = 3; g.strokeStyle = border; g.stroke();
  text(str, 0, 1, `600 ${size}px ${UI}`, color);
  if (strike > 0) { g.strokeStyle = C.red; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-w / 2 + 8, 0); g.lineTo(-w / 2 + 8 + (w - 16) * strike, 0); g.stroke(); }
  g.restore();
}

// A dot travelling along a polyline over [t0, t0+len]. back: also return. stopAt: fraction where it halts.
function pulseDot(t, pts, t0, len, opts = {}) {
  const { back = true, color = C.accent, stopAt = 1, r = 16 } = opts;
  let u = (t - t0) / len; if (u <= 0 || u >= 1) return;
  let v = back ? (u < 0.5 ? u * 2 : (1 - u) * 2) : u;
  v = Math.min(v, stopAt);
  const segs = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); total += l; }
  let d = v * total, i = 0; while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
  const f = segs[i] ? d / segs[i] : 0, x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
  const col = typeof color === 'function' ? color(v) : color;
  g.save(); g.fillStyle = col; g.globalAlpha = 0.25; g.beginPath(); g.arc(x, y, r * 2, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.restore();
}

function keyGlyph(x, y, s, color, label) {
  if (s <= 0.001) return;
  g.save(); g.translate(x, y); g.scale(s, s);
  g.strokeStyle = C.ink; g.lineWidth = 5; g.fillStyle = color;
  g.beginPath(); g.arc(-40, 0, 30, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.arc(-40, 0, 11, 0, Math.PI * 2); g.fillStyle = C.bg; g.fill(); g.stroke();
  rrect(-12, -9, 90, 18, 4); g.fillStyle = color; g.fill(); g.stroke();
  for (const tx of [44, 64]) { g.fillRect(tx, 6, 10, 18); g.strokeRect(tx, 6, 10, 18); }
  if (label) text(label, 10, 62, `600 30px ${UI}`, color);
  g.restore();
}

function cursor(x, y, s, press = 0) {
  if (s <= 0.001) return;
  g.save(); g.translate(x, y); g.scale(s * (1 - 0.15 * press), s * (1 - 0.15 * press));
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 54); g.lineTo(14, 41); g.lineTo(25, 64); g.lineTo(34, 60); g.lineTo(23, 37); g.lineTo(41, 37); g.closePath();
  g.fillStyle = C.white; g.fill(); g.lineWidth = 4; g.strokeStyle = C.ink; g.stroke(); g.restore();
}

// ---------- screen-space overlays ----------
function bigLabel(t, t0, tOut, str, x, y, rot = -0.04, opts = {}) {
  const s = spring(t - t0, 260, 15), out = spring(t - tOut, 220, 22);
  if (s < 0.001 || out > 0.999) return;
  const { strikeAt = null, size = 104 } = opts;
  g.save(); g.translate(x, y - 80 * out); g.rotate(rot); g.scale(s, s); g.globalAlpha = 1 - out;
  g.font = `900 ${size}px ${LABEL}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = C.ink; g.strokeText(str, 0, 0);
  g.fillStyle = C.label; g.fillText(str, 0, 0);
  if (strikeAt !== null) {
    const k = clamp((t - strikeAt) / 0.3), wdt = g.measureText(str).width;
    if (k > 0) { g.strokeStyle = C.red; g.lineWidth = 14; g.lineCap = 'round'; g.beginPath(); g.moveTo(-wdt / 2 - 10, 4); g.lineTo(-wdt / 2 - 10 + (wdt + 20) * k, 4); g.stroke(); }
  }
  g.restore(); g.globalAlpha = 1;
}
function arrowsIcon(t, t0, dur, x, y, dir = 1) {
  const s = spring(t - t0, 240, 16), out = clamp((t - t0 - dur) / 0.2);
  if (s < 0.001 || out >= 1) return;
  g.save(); g.translate(x, y); g.scale(s * dir, s); g.globalAlpha = 1 - out; g.fillStyle = C.label; g.strokeStyle = C.ink; g.lineWidth = 6;
  for (const dx of [-40, 22]) { g.beginPath(); g.moveTo(dx - 28, -36); g.lineTo(dx + 32, 0); g.lineTo(dx - 28, 36); g.closePath(); g.fill(); g.stroke(); }
  g.restore(); g.globalAlpha = 1;
}
function tint(color, a) { if (a <= 0.001) return; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = a; g.fillStyle = color; g.fillRect(0, 0, W, H); g.restore(); }
function captions(t) {
  const c = CAPS.find((c) => t >= c.t && t < c.e + 0.05);
  if (!c) return;
  const s = 0.9 + 0.1 * spring(t - c.t, 400, 22);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.translate(W / 2, 1790); g.scale(s, s);
  g.font = `600 64px ${UI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 16; g.shadowOffsetY = 3;
  g.fillStyle = C.white; g.fillText(c.text, 0, 0);
  g.restore();
}
function background() {
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = C.dot;
  for (let y = 20; y < H; y += 48) for (let x = 20; x < W; x += 48) { g.beginPath(); g.arc(x, y, 2.4, 0, Math.PI * 2); g.fill(); }
}
