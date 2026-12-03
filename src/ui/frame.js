// A living paint frame around one photo (the approved blob language): hand-placed
// contour points → smooth Bézier anchors that breathe; paper rim in places;
// optional dark gradient on the photo for white text.

import { svg } from '../core/dom.js';
import { onFrame, motion, PAINT_FPS } from '../core/loop.js';
import { bezPath, bezSample, halo, autoAnchors, dropAnchors, paintDefs, relax } from '../core/ink.js';

// map Bézier anchors through x' = ax·x + bx, y' = ay·y + by (tangents and handles follow the stretch)
export function mapAnchors(an, ax, bx, ay, by) {
  return an.map(([x, y, a, hi, ho]) => {
    const r = (a * Math.PI) / 180, c = Math.cos(r) * ax, s = Math.sin(r) * ay, k = Math.hypot(c, s);
    return [x * ax + bx, y * ay + by, (Math.atan2(s, c) * 180) / Math.PI, hi * k, ho * k];
  });
}

// map anchors through any smooth point map f(x,y) → [x,y]; tangents/handles follow it
export function mapAnchorsFn(an, f) {
  return an.map(([x, y, a, hi, ho]) => {
    const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    const P = f(x, y), I = f(x - c * hi, y - s * hi), O = f(x + c * ho, y + s * ho);
    return [P[0], P[1], (Math.atan2(O[1] - I[1], O[0] - I[0]) * 180) / Math.PI, Math.hypot(P[0] - I[0], P[1] - I[1]), Math.hypot(O[0] - P[0], O[1] - P[1])];
  });
}

export function livingFrame(root, defs, { paint, window: win, drops = [], img, shade = false, seed = 1.7, before = null, anchors = false }) {
  const P = paintDefs(defs);
  const S = anchors
    ? { paint: paint.map((c) => relax(c)), window: relax(win), drops }
    : { paint: paint.map((c) => relax(autoAnchors(c))), window: relax(autoAnchors(win)), drops: drops.map(dropAnchors) };
  if (anchors) win = bezSample(win, 0, 0, 0);
  const clip = svg('clipPath', { id: `${P.id}w` }); const wp = svg('path'); clip.appendChild(wp); defs.appendChild(clip);
  const g = svg('g', { class: 'paint-in' });
  const parts = [...S.paint.map((c) => ({ c, k: 1 })), ...S.drops.map((c) => ({ c, k: 0.5, drop: true }))];
  for (const p of parts) { p.el = svg('path', { fill: P.tex }); p.g = svg('path', { fill: P.glow }); g.appendChild(p.el); g.appendChild(p.g); }
  const rim = svg('path', { fill: '#F5F1EA' }); g.appendChild(rim);
  const wb = win.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);
  const ph = svg('g', { class: 'photo-window photo-in', 'clip-path': `url(#${P.id}w)` });
  ph.appendChild(svg('image', { href: `assets/img/${img}.jpg`, x: wb[0] - 14, y: wb[1] - 14, width: wb[2] - wb[0] + 28, height: wb[3] - wb[1] + 28, preserveAspectRatio: 'xMidYMid slice' }));
  if (shade) {
    const gr = svg('linearGradient', { id: `${P.id}s`, x1: 0, y1: 0, x2: 0, y2: 1 });
    [['0', 0], ['.38', 0], ['1', 0.7]].forEach(([o, a]) => gr.appendChild(svg('stop', { offset: o, 'stop-color': '#0E121D', 'stop-opacity': a })));
    defs.appendChild(gr);
    ph.appendChild(svg('rect', { x: wb[0] - 14, y: wb[1] - 14, width: wb[2] - wb[0] + 28, height: wb[3] - wb[1] + 28, fill: `url(#${P.id}s)` }));
  }
  g.appendChild(ph);
  root.insertBefore(g, before);
  const render = (T) => {
    parts.forEach((p, i) => {
      let c = p.c;
      if (p.drop) { const ox = Math.sin(T * 0.55 + i * 2 + seed) * 2, oy = Math.sin(T * 0.45 + i * 1.3 + seed) * 2.6; c = c.map(([x, y, ...r]) => [x + ox, y + oy, ...r]); }
      const d = bezPath(c, T, seed + i * 0.3, p.k); p.el.setAttribute('d', d); p.g.setAttribute('d', d);
    });
    wp.setAttribute('d', bezPath(S.window, T, seed + 3, 0.8));
    rim.setAttribute('d', halo(bezSample(S.window, T, seed + 3, 0.8), T, seed));
    P.pat.setAttribute('patternTransform', `translate(${(Math.sin(T * 0.07 + seed) * 60).toFixed(1)} ${((T * 6) % 512).toFixed(1)})`);
  };
  render(0);
  return motion.reduced ? () => {} : onFrame((now) => render(now), { fps: PAINT_FPS });
}
