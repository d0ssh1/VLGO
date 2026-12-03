// 02 · Лента — «находка» of the day in a paint window + two smaller finds.

import { h } from '../core/dom.js';
import { buildArt, buildLive } from './art.js';
import { livingFrame, mapAnchorsFn } from '../ui/frame.js';
import { dropAnchors } from '../core/ink.js';
import { BLOB_BASES } from '../ui/blobcard.js';
import { logoSVG, LOGO_DEFS } from '../ui/logo.js';
import { tabbar } from '../ui/kit.js';
import { originOf } from '../core/util.js';
import SHAPES from '../data/shapes.json';

export function feed(ctx) {
  const spec = SHAPES.feed;
  const el = h('section', { class: 'screen scr-feed' });
  const art = buildArt({ ...spec, paint: [], photos: [], stars: spec.stars.map((st) => ({ ...st, cx: 360, cy: 200, R: 20 })) }, { amp: 8, wordText: 'сегодня', wordDy: -28, warp: 'none' });
  // the hero uses the approved «фуникулёр» composition, stretched into the hero zone
  const FUN = BLOB_BASES.find((b) => b.kind === 'funicular');
  // above the window the lobe is squashed (it only dips behind the lower part of the word)
  // and leans toward «н»; the window's bottom-left corner is let down so the white text sits inside
  const sm = (u) => Math.max(0, Math.min(1, u)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, u)));
  const f = (x, y) => {
    const up = Math.max(0, 148 - y);
    const Y = y >= 148 ? 218 + (y - 148) * 1.16 : 218 - up * 0.58;
    const X = x + 4 + 30 * sm(up / 79);
    const X2 = X - 16 * sm((X - 300) / 90); // keep the right side off the screen edge
    return [X2, Y + 16 * sm((140 - X2) / 80) * sm((Y - 330) / 90)];
  };
  // the paint's bottom-left band gets a little thicker than the window's corner move
  const fp = (x, y) => { const [X, Y] = f(x, y); return [X, Y + 8 * sm((150 - X) / 90) * sm((Y - 380) / 80)]; };
  const M = (an) => mapAnchorsFn(an, f);
  const MP = (an) => mapAnchorsFn(an, fp);
  const stopFrame = livingFrame(art.root, art.defs, {
    img: 'rooftop', shade: true, before: art.top, anchors: true,
    paint: FUN.paint.map(MP), window: M(FUN.window[0]),
    drops: [...FUN.drops.filter((d) => Math.max(...d.map((p) => p[1])) < 400 && d[0][0] > 100).map(M).map((d) => d.map(([x, y, ...r]) => [x + 5, y, ...r])), dropAnchors([34, 216, 9])],
  });
  // logo + bell sit in the art svg so they share its coordinate system
  art.top.insertAdjacentHTML('afterbegin', logoSVG(24, 66, 83));
  el.appendChild(art.root);

  el.insertAdjacentHTML('beforeend', `
    <button class="icon-btn bell" aria-label="Уведомления" style="right:22px;top:58px;background:transparent;box-shadow:none">
      <svg width="22" height="25" viewBox="0 0 22 25" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M3 18.5h16l-2.2-3V10a5.8 5.8 0 0 0-11.6 0v5.5z"/><path d="M8.6 21.2a2.4 2.4 0 0 0 4.8 0"/></svg>
      <span class="dot"></span></button>
    <button class="hit hero-hit" data-place="krysha" aria-label="Крыша на Алеутской"></button>
    <div class="hero-text rise" style="--d:2"><b>Крыша<br>на Алеутской</b><span>Закат над Золотым Рогом<br>и весь город внизу</span></div>
    <img class="card-img pop" src="assets/img/coffee.jpg" alt="" style="left:24px;top:540px;--d:3"><img class="card-img pop" src="assets/img/gallery.jpg" alt="" style="left:203px;top:540px;--d:4">
    <button class="hit card-hit" data-place="svet" style="left:24px;top:540px;width:163px;height:106px" aria-label="Кофейня Тёплый свет"></button>
    <button class="hit card-hit" data-place="zarya" style="left:203px;top:540px;width:163px;height:106px" aria-label="Заря"></button>
    <div class="card-text rise" style="left:26px;top:652px;--d:4"><b>Кофейня<br>«Тёплый свет»</b><span>Раф на халве<br>и окна во двор</span></div>
    <div class="card-text rise" style="left:205px;top:652px;--d:5"><b>«Заря»</b><span>Выставки и маркет<br>в старом цеху</span></div>
    ${tabbar('feed')}`);

  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-place]');
    if (t) ctx.router.go('place', { id: t.dataset.place }, { transition: 'flood', origin: originOf(ctx, t) });
  });
  return { el, destroy: () => { art.stop(); stopFrame(); } };
}
