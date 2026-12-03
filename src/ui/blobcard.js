// Swipe card v2: one of the approved compositions (фуникулёр / мыс — Bézier,
// маяк — traced) with any place name. The layout is computed per name:
//  - the giant word clears the photo window by ≥15px (taking its tilt into account),
//  - short single words lean −7°, long or two-line names −5°,
//  - spare height is shared between photo→word, word→caption and caption→buttons,
//  - the word shrinks only when the column does not fit.

import { svg } from '../core/dom.js';
import { onFrame, motion, PAINT_FPS } from '../core/loop.js';
import { bezPath, bezSample, cr, mv, warp, halo, paintDefs, dropAnchors , relax } from '../core/ink.js';
import { measure } from './giant.js';
import BASES from '../data/blobcards.json';

export const BLOB_BASES = BASES;
const W = 390;
const STAR = 'M0 -36 L5 -8 L30 -18 L9 2 L26 26 L2 10 L-2 38 L-6 9 L-30 22 L-10 0 L-28 -20 L-4 -8Z';

function splitLines(word) {
  const ws = word.split(/\s+/);
  if (ws.length < 2) return [word];
  let best = null;
  for (let i = 1; i < ws.length; i++) {
    const l = [ws.slice(0, i).join(' '), ws.slice(i).join(' ')];
    const m = Math.max(...l.map((s) => measure(s, 100).w));
    if (!best || m < best.m) best = { l, m };
  }
  return best.l;
}

// The composition is scaled about the top of its photo window (so it grows both up
// toward the top buttons and down) and lowered by dy. Pools pouring in from the
// bottom edge stay where they are.
function xform(base, s, dy, H) {
  const keep = (shape) => Math.max(...shape.map((p) => p[1])) >= H - 20;
  const W0 = (base.bez ? base.window.map((w) => bezSample(w, 0, 0, 0)) : base.window).flat();
  const PX = 195, PY = Math.min(...W0.map((p) => p[1]));
  const f = (shape) => shape.map(([x, y, ...r]) => {
    const X = PX + (x - PX) * s, Y = PY + (y - PY) * s + dy;
    return base.bez ? [X, Y, r[0], r[1] * s, r[2] * s] : [X, Y];
  });
  const R = (c) => (base.bez ? relax(c) : c);
  return { ...base, paint: base.paint.map((c) => R(f(c))), window: base.window.map(f), drops: base.drops.map(f), pools: base.pools.map((c) => R(keep(c) ? deep(c, H) : f(c))) };
}
// tall phones show ~70px below the 844 design: bottom pools pour on past that edge too
const deep = (c, H) => c.map(([x, y, ...r]) => [x, y > H - 6 ? y + 90 : y, ...r]);

// Column under the giant word: caption · chips · «ещё фото» strip · friends.
// Not every name leaves room for all of it: the card keeps the biggest composition
// and the full word, and drops the chips or the strip rather than crowding.
const G = [18, 10, 14, 14, 20]; // word→caption, caption→chips, →strip, →friends, friends→buttons
const ROW = { cap: 22, chips: 28, fr: 28 };
const stackH = (T, C, k = 1) => (G[0] + G[3] + G[4] + (C ? G[1] : 0) + (T ? G[2] : 0)) * k + ROW.cap + ROW.fr + (C ? ROW.chips : 0) + T;

/**
 * @param base   one of BLOB_BASES
 * @param word   place word (lowercase)
 * @param img    photo key in assets/img
 * @param opt    { H, bottom } — screen height and the top of the button row
 */
export function buildBlobCard(base0, word, img, opt = {}) {
  const { H = 844, bottom = 712 } = opt;
  const lines = splitLines(word);
  const nL = lines.length;
  let maxSz = nL > 1 ? 106 : 150;
  while (maxSz > 44 && Math.max(...lines.map((l) => measure(l, maxSz).w)) > (nL > 1 ? 340 : 350)) maxSz -= 2;
  // candidates in order of preference: [strip height, chips?, scale, dy, word size factor]
  const C = [];
  const big = [[1.08, 16], [1.08, 0], [1.06, 8], [1.06, 0], [1.04, 0]], mid = [[1.02, 0], [1, 0]], low = [[0.98, -6], [0.96, -12]];
  // every card keeps the same column (caption · chips · photos · friends) — the
  // composition and then the word give way first, the rows only as a last resort
  for (const [s, dy] of [...big, ...mid, ...low]) C.push([56, 1, s, dy, 1]);
  for (const f of [0.92, 0.86, 0.8, 0.74, 0.68, 0.62]) C.push([56, 1, 1, 0, f], [56, 1, 0.96, -12, f]);
  for (const f of [0.9, 0.8, 0.7]) C.push([46, 1, 0.96, -12, f]);
  for (const [s, dy] of [...big, ...mid]) C.push([0, 1, s, dy, 1]);
  for (const [s, dy] of low) C.push([0, 1, s, dy, 1]);
  for (const f of [0.94, 0.88, 0.8, 0.7, 0.6, 0]) C.push([0, 1, 0.96, -12, f]);
  let pick = null;
  for (const [T, Ch, s, dy, f] of C) {
    const b = xform(base0, s, dy, H);
    const sz = Math.max(44, Math.round((maxSz * f) / 2) * 2);
    const L = wordAt(b, lines, sz);
    if (L.tb + stackH(T, Ch) <= bottom || f === 0) { pick = { s, dy, b, L, T, Ch, k: 1 }; break; }
  }
  const { b: base, L, s, dy, Ch } = pick;
  let { T } = pick;
  // share the spare height: the strip grows up to +22, the rest goes evenly into the gaps
  let spare = Math.max(0, bottom - (L.tb + stackH(T, Ch)));
  if (T) { const g = Math.min(22, spare * 0.4); T += g; spare -= g; }
  const on = [1, Ch, T ? 1 : 0, 1, 1];
  const n = on.reduce((a, b) => a + b, 0);
  const gaps = G.map((g, i) => (on[i] ? g + Math.min(spare / n, 16) : 0));
  spare -= Math.min(spare / n, 16) * n;
  // whatever is still left lowers the word block a little
  const lift = Math.min(spare * 0.5, 16);
  let y = L.tb + lift + gaps[0];
  const lay = { sz: L.sz, lh: L.lh, by: Math.round(L.by + lift), met: L.met, spare, s, dy, chips: !!Ch };
  lay.metaTop = Math.round(y); y += ROW.cap + gaps[1];
  lay.chipsTop = Math.round(y); if (Ch) y += ROW.chips;
  y += gaps[2];
  lay.thumbsTop = Math.round(y); lay.thumbsH = Math.round(T); y += T + gaps[3];
  lay.friendsTop = Math.round(y);
  // how far right each row may run without touching paint (text never sits on paint)
  const pts = samples(base);
  const rightAt = (y0, y1) => Math.min(366, ...pts.filter(([px, py]) => px > 200 && py > y0 - 10 && py < y1 + 10).map(([px]) => px - 14));
  lay.metaRight = rightAt(lay.metaTop, lay.metaTop + ROW.cap);
  lay.chipsRight = rightAt(lay.chipsTop, lay.chipsTop + ROW.chips);
  lay.thumbsRight = T ? rightAt(lay.thumbsTop, lay.thumbsTop + T) : 366;
  lay.friendsRight = rightAt(lay.friendsTop, lay.friendsTop + ROW.fr);
  // two small drops splashed off the paint toward the top buttons tie them to the composition
  const win = (base.bez ? base.window.map((w) => bezSample(w, 0, 0, 0, 6)) : base.window).flat();
  const clear = (x, y, r) => [...pts, ...win].every(([px, py]) => Math.hypot(px - x, py - y) > r + 12) && x > 132;
  const spot = [[150, 104], [160, 96], [144, 116], [170, 90], [136, 126]].find(([x, y]) => clear(x, y, 8) && clear(x + 17, y - 13, 4.5));
  let deco = base;
  if (spot) {
    const [x, y] = spot;
    const mk = (c) => (base.bez ? dropAnchors(c) : Array.from({ length: 20 }, (_, i) => [c[0] + Math.cos((i / 20) * 6.2832) * c[2], c[1] + Math.sin((i / 20) * 6.2832) * c[2] * 1.06]));
    deco = { ...base, drops: [...base.drops, mk([x, y, 8]), mk([x + 17, y - 13, 4.5])] };
  }
  const ang = nL > 1 || word.length > 6 ? -3 : -4;
  return draw(deco, img, H, lines, nL, ang, L.wb, lay, dy, s);
}

function samples(base) {
  const all = [...base.paint, ...base.pools, ...base.drops];
  return base.bez ? all.flatMap((c) => bezSample(c, 0, 0, 0, 8)) : all.flat().map(([x, y]) => [x, y]);
}

// the giant word under the window: it clears the window by ≥15px (taking its tilt into account)
function wordAt(base, lines, sz) {
  const nL = lines.length;
  const word = lines.join(' ');
  const ang = nL > 1 || word.length > 6 ? -3 : -4;
  const ta = Math.tan((ang * Math.PI) / 180);
  const W0 = (base.bez ? base.window.map((w) => bezSample(w, 0, 0, 0)) : base.window).flat();
  const wb = W0.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);
  const lh = sz * (nL > 1 ? 0.85 : 0.86);
  const met = lines.map((l) => measure(l, sz));
  let by = 0;
  for (const [wx, wy] of W0) met.forEach((m, k) => { if (wx >= 14 && wx <= 26 + m.w) by = Math.max(by, wy + 15 + (nL - 1 - k) * lh + m.asc - (wx - 20) * ta); });
  return { sz, lh, met, by, tb: by + met[nL - 1].desc, wb };
}

function draw(base, img, H, lines, nL, ang, wb, lay, dy, sc = 1) {

  // ---- svg
  const root = svg('svg', { class: 'art', viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' });
  const defs = svg('defs');
  root.appendChild(defs);
  const P = paintDefs(defs);
  const clipId = `${P.id}w`;
  const clip = svg('clipPath', { id: clipId });
  const winPath = svg('path');
  clip.appendChild(winPath);
  defs.appendChild(clip);

  const blue = svg('g', { class: 'paint-v2' });
  root.appendChild(blue);
  const parts = [
    ...base.pools.map((c) => ({ c, k: 0.7 })),
    ...base.paint.map((c) => ({ c, k: 1 })),
    ...base.drops.map((c) => ({ c, k: base.bez ? 0.5 : 1, drop: true })),
  ];
  for (const p of parts) {
    p.el = svg('path', { fill: P.tex }); p.g = svg('path', { fill: P.glow });
    blue.appendChild(p.el); blue.appendChild(p.g);
  }
  const rim = svg('path', { fill: '#F5F1EA' });
  root.appendChild(rim);
  const win = svg('g', { class: 'photo-window', 'clip-path': `url(#${clipId})` });
  win.appendChild(svg('image', { href: `assets/img/${img}.jpg`, x: wb[0] - 14, y: wb[1] - 14, width: wb[2] - wb[0] + 28, height: wb[3] - wb[1] + 28, preserveAspectRatio: 'xMidYMid slice' }));
  root.appendChild(win);

  const star = svg('g', { transform: `translate(334 ${(112 + dy - (sc - 1) * 36).toFixed(1)}) scale(.74)` }, [svg('path', { d: STAR, fill: '#0E121D' })]);
  root.appendChild(star);

  const giant = svg('g', { class: 'giant', transform: `rotate(${ang} 20 ${lay.by})` });
  lines.forEach((l, k) => {
    const t = svg('text', { class: 'gw-line', x: 20, y: (lay.by - (nL - 1 - k) * lay.lh).toFixed(1), 'font-family': 'Inter Tight', 'font-weight': 900, 'font-size': lay.sz, 'letter-spacing': (-lay.sz * 0.03).toFixed(1), fill: '#0E121D', style: `--i:${k}` });
    t.textContent = l;
    giant.appendChild(t);
  });
  root.appendChild(giant);

  // ---- motion
  const seed = Math.random() * 10;
  const render = (T) => {
    parts.forEach((p, i) => {
      let c = p.c;
      if (p.drop) { const ox = Math.sin(T * 0.55 + i * 2 + seed) * 2.5, oy = Math.sin(T * 0.45 + i * 1.3 + seed) * 3; c = c.map(([x, y, ...r]) => [x + ox, y + oy, ...r]); }
      const d = base.bez ? bezPath(c, T, seed + i * 0.3, p.drop ? 0.5 : p.k) : cr(warp(mv(c, T, seed, p.k), W, H));
      p.el.setAttribute('d', d); p.g.setAttribute('d', d);
    });
    const ws = base.window.map((c) => (base.bez ? bezSample(c, T, seed + 3, 0.8) : mv(c, T, seed, 0.9)));
    winPath.setAttribute('d', base.window.map((c) => (base.bez ? bezPath(c, T, seed + 3, 0.8) : cr(mv(c, T, seed, 0.9)))).join(' '));
    rim.setAttribute('d', ws.map((w) => halo(w, T, seed)).join(' '));
    P.pat.setAttribute('patternTransform', `translate(${(Math.sin(T * 0.07 + seed) * 60).toFixed(1)} ${((T * 6) % 512).toFixed(1)})`);
  };
  render(0);
  const off = motion.reduced ? () => {} : onFrame((now) => render(now), { fps: PAINT_FPS });

  return {
    root, stop: off, layout: lay,
    box: [wb[0], wb[1], wb[2] - wb[0], wb[3] - wb[1]],
    paints: [],
  };
}
