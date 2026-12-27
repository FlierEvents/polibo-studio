// lofi.js - turns a finished picture into chunky, few-color pixels: an explosion frame,
// or the whole picture on its way to a file. filter.js holds the same steps as a
// shader for what moves on the screen. Keep the two in step.
import { blur } from './blur.js';
import { PIXEL_SAVED } from './config.js';
import { smooth } from './math.js';
import { oklch } from './colors.js';
import { SIDE, tableOf } from './screens.js';
export { BAYER, LOOKS } from './screens.js';

const rgb = (...c) => c;
const SIXTEEN = [...Array.from({ length: 12 }, (_, i) => oklch(i % 2 ? .72 : .52, .11, i * 30 + 20)), rgb(28, 28, 32), rgb(110, 108, 104), rgb(190, 186, 176), rgb(250, 246, 236)];
const EIGHT = Array.from({ length: 8 }, (_, i) => rgb(i & 1 ? 240 : 24, i & 2 ? 232 : 24, i & 4 ? 236 : 32));
const BW = [rgb(26, 26, 28), rgb(250, 248, 240)];
// The inks a pixel is compared with, and the inks it is printed in. They differ
// only for "my two colors": the picture is judged in black and white, then the
// darker of your colors stands in for black and the lighter one for white.
const GRAYS = [20, 96, 172, 250].map(v => rgb(v, v, v)), AMBER = [rgb(34, 20, 8), rgb(255, 176, 40)];
export const inksOf = ctl => ({ sixteen: SIXTEEN, eight: EIGHT, four: [rgb(30, 50, 42), rgb(62, 102, 76), rgb(134, 164, 98), rgb(212, 222, 160)], grays: GRAYS, ink: BW, amber: BW, two: BW })[ctl.look] || [];

const lightOf = c => .3 * c[0] + .59 * c[1] + .11 * c[2];
export const printOf = ctl => ctl.look === 'ink' ? [ctl.c1, ctl.c2].sort((a, b) => lightOf(a) - lightOf(b)) : ctl.look === 'amber' ? AMBER : inksOf(ctl);

// A dither pattern needs few colors to have anything to do. Picking one while the menu
// says "All colors" brings the 216 web colors along, or nothing would seem to happen.
const lookOf = c => c.look === 'full' && c.screen && c.screen !== 'usual' ? 'web' : c.look;
// Two jobs: crisp is pixels, inks and lines; a blur can go under or over them.
export const isCrisp = c => c.pixel > 0 || lookOf(c) !== 'full' || c.scan > 0;
export const isLofi = c => isCrisp(c) || c.blur > 0;
// Colors sit on evenly spaced steps when there is no list of inks: 6 or 4 per channel.
export const stepOf = c => ({ web: 51, crush: 85 })[lookOf(c)] || 0;
// WHOLE PICTURE (Settings, then Apply; see Studio.treat). The settings say the same things
// as an explosion's controls, so they are dressed up as one and use the same code.
export const wholeLook = (s, c1, c2) => ({ pixel: s.loPixel, when: 'always', look: s.loLook === 'full' && s.loScreen !== 'off' ? 'web' : s.loLook, screen: s.loScreen === 'off' ? 'usual' : s.loScreen, dither: s.loScreen === 'off' ? 0 : s.loDither, scan: s.loScan, blur: s.loBlur, blurKind: s.loBlurKind, blurAt: s.loBlurAt, c1, c2 });
// READY-MADE LOOKS FOR SAVING. The first two are how the picture looks on the screen, with
// its dots or without. The others are old screens and printers: few colors, visible pixels,
// and dithering to make up for the colors that are missing.
//   [name, colors, dither pattern, pixel size, scan lines]
export const FINISHES = {
  screen: ['As on the screen'], solid: ['Solid, no dots'],
  mac: ['Vintage: 256 colors', 'web', 'usual', 2, 0], sixteen: ['Vintage: 16 colors', 'sixteen', 'usual', 3, 0], news: ['Vintage: newspaper', 'grays', 'dots', 2, 0], bit: ['Vintage: my two colors', 'ink', 'usual', 3, 0],
  pocket: ['Vintage: pocket game', 'four', 'coarse', PIXEL_SAVED, 0], amber: ['Vintage: amber screen', 'amber', 'usual', 3, .25], tv: ['Vintage: old television', 'crush', 'fine', 3, .35]
};
export const isVintage = k => (FINISHES[k]?.length || 0) > 1;
// p: { look, pixel, screen, dither, scan }. u: pixels per unit, 1 on a picture 1080 pixels high.
export const vintage = (page, p, c1, c2, u, film = false) => finish(page, { loPixel: p.pixel, loLook: FINISHES[p.look][1], loScreen: p.screen, loDither: p.dither, loScan: p.scan, loBlur: 0, loBlurKind: 'soft', loBlurAt: 'before' }, c1, c2, u, film);
export function finish(page, settings, c1, c2, u, film = false, least = 1) { const ctl = wholeLook(settings, c1, c2); if (isLofi(ctl)) lofi(page, { ctl, u, end: 1, x: page.w / 2, y: page.h / 2, least }, 0, film); return page; }
// Side of one big pixel, in page pixels, at time t.
export function blockSize(b, t) {
  const c = b.ctl, age = Math.min(1, t / b.end * 1.5);
  const k = c.when === 'grow' ? smooth(age) : c.when === 'shrink' ? 1 - smooth(age) : 1;
  return Math.max(b.least || 1, Math.round(c.pixel * b.u * k));      // least: one whole screen pixel
}
// How far dithering may push a color before the nearest ink is chosen: about the
// distance between neighbouring inks. Fewer inks need a bigger push.
export const pushOf = c => lookOf(c) === 'full' ? 0 : c.dither * ({ web: 51, crush: 64, sixteen: 70, eight: 200, four: 75, grays: 76, ink: 215, amber: 215, two: 215 })[lookOf(c)];

export function lofi(page, b, t, film = false) {
  const c = b.ctl; if (!isLofi(c)) return; const soften = () => blur(page, c.blurKind, c.blur * b.u, b.x, b.y, film);
  if (c.blur > 0 && c.blurAt !== 'after') soften();
  if (isCrisp(c)) crisp(page, b, t, film);
  if (c.blur > 0 && c.blurAt === 'after') soften();
}
function crisp(page, b, t, film) {
  const c = b.ctl, table = tableOf(c.screen), step = stepOf(c), snap = v => step * Math.round(Math.min(255, Math.max(0, v)) / step);
  const { w, h, data: d } = page, s = blockSize(b, t), inks = inksOf(c), print = printOf(c), push = pushOf(c), line = Math.max(2, s), out = [0, 0, 0];
  for (let y0 = 0, j = 0; y0 < h; y0 += s, j++) {
    // Read one row of blocks before writing it. Each block takes the color of the
    // pixel in its middle: averaging would be smoother, and smooth is not lo-fi.
    const my = Math.min(h - 1, y0 + (s >> 1)), row = d.slice(my * w * 4, (my + 1) * w * 4), y1 = Math.min(h, y0 + s);
    for (let x0 = 0, i = 0; x0 < w; x0 += s, i++) {
      const x1 = Math.min(w, x0 + s), m = Math.min(w - 1, x0 + (s >> 1)) * 4;
      // On clear film a block is either there or not. Half-there pixels are not lo-fi.
      if (film) { const on = row[m + 3] >= 128; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d[(y * w + x) * 4 + 3] = on ? 255 : 0; if (!on) continue; }
      const nudge = push * (table[(j % SIDE) * SIDE + i % SIDE] / 255 - .5);
      let r = row[m] + nudge, g = row[m + 1] + nudge, l = row[m + 2] + nudge;
      if (inks.length) {      // nearest ink: smallest squared distance in color space
        let best = 1e9, k = 0; for (let q = 0; q < inks.length; q++) { const e = (r - inks[q][0]) ** 2 + (g - inks[q][1]) ** 2 + (l - inks[q][2]) ** 2; if (e < best) { best = e; k = q; } }
        r = print[k][0]; g = print[k][1]; l = print[k][2];
      } else if (step) { r = snap(r); g = snap(g); l = snap(l); }
      out[0] = r; out[1] = g; out[2] = l;
      for (let y = y0; y < y1; y++) { const dim = c.scan && (y / line & 1) ? 1 - c.scan : 1; for (let x = x0, q = (y * w + x0) * 4; x < x1; x++, q += 4) { d[q] = out[0] * dim; d[q + 1] = out[1] * dim; d[q + 2] = out[2] * dim; } }
    }
  }
}
