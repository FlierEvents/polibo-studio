// art.js - original stamps, stickers and movers, as short lists of shapes in a
// 32 x 32 box, so they stay sharp at any size. Edit them freely:
//   ['e', color, cx, cy, rx, ry]     ellipse
//   ['p', color, x, y, x, y, ...]    filled polygon
//   ['l', color, width, x, y, ...]   line
// These are the tidy versions. geometry.js rounds and shapes them before drawing.
import { bitmap, capsuleCover, cloneBitmap, over, polyCover } from './raster.js';
import { C, hex, modeLoop, oklab, pick, shade, toOklab } from './colors.js';
import { TAU } from './math.js';
import { seedOf } from './crude.js';
import { build, geoFor, NORMAL_GEO } from './geometry.js';

const star = (cx, cy, R, r, n = 5, a0 = -Math.PI / 2) =>
  Array.from({ length: n * 2 }, (_, i) => { const a = a0 + i * Math.PI / n, q = i & 1 ? r : R; return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; }).flat();
const heart = (cx, cy, s) => Array.from({ length: 40 }, (_, i) => {   // a Fourier-style curve
  const t = i / 40 * TAU;
  return [cx + s * 16 * Math.sin(t) ** 3, cy - s * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
}).flat();

export const FOLDERS = {
  Outside: {
    sun: [['p', 'ochre', ...star(16, 16, 15, 9.5, 10)], ['e', 'sand', 16, 16, 8, 8]],
    cloud: [['e', 'sky', 9, 19, 7, 6], ['e', 'sky', 17, 14, 8, 8], ['e', 'sky', 24, 19, 6.5, 6], ['p', 'sky', 9, 18, 24, 18, 24, 25, 9, 25]],
    tree: [['p', 'bark', 14, 18, 18, 18, 19, 31, 13, 31], ['e', 'moss', 10, 15, 8, 7], ['e', 'sage', 21, 15, 9, 8], ['e', 'moss', 16, 9, 8, 8]],
    pine: [['p', 'bark', 14, 24, 18, 24, 18, 31, 14, 31], ['p', 'moss', 16, 10, 28, 26, 4, 26], ['p', 'teal', 16, 5, 25, 18, 7, 18], ['p', 'sage', 16, 0, 22, 10, 10, 10]],
    flower: [['l', 'moss', 2, 16, 14, 16, 31], ['e', 'sage', 20, 25, 4, 2], ...[0, 1, 2, 3, 4].map(i => ['e', 'rose', 16 + 6 * Math.cos(i * TAU / 5), 11 + 6 * Math.sin(i * TAU / 5), 5, 5]), ['e', 'ochre', 16, 11, 3.6, 3.6]],
    mushroom: [['p', 'cream', 12, 16, 20, 16, 22, 30, 10, 30], ['p', 'brick', 2, 18, 4, 10, 10, 4, 16, 2, 22, 4, 28, 10, 30, 18], ['e', 'cream', 10, 11, 2.6, 2.6], ['e', 'cream', 20, 8, 2.4, 2.4], ['e', 'cream', 24, 14, 1.8, 1.8]],
    hills: [['p', 'slate', 0, 30, 11, 7, 22, 30], ['p', 'mauve', 12, 30, 22, 12, 32, 30], ['p', 'white', 11, 12, 14, 18, 11, 16, 8, 18]]
  },
  Animals: {
    fish: [['p', 'ochre', 22, 16, 31, 8, 31, 24], ['p', 'brick', 10, 9, 16, 4, 19, 9], ['e', 'clay', 14, 16, 13, 8], ['e', 'white', 7, 14, 2.6, 2.6], ['e', 'ink', 6.4, 14, 1.3, 1.3], ['l', 'brick', 1.2, 13, 12, 15, 16, 13, 20]],
    bird: [['p', 'slate', 22, 15, 31, 9, 28, 19], ['e', 'sky', 16, 17, 10, 8], ['e', 'sky', 9, 11, 6, 6], ['p', 'ochre', 4, 10, 0, 12.5, 5, 14], ['e', 'slate', 19, 17, 6, 4], ['e', 'ink', 8, 10, 1.3, 1.3], ['l', 'bark', 1.2, 14, 25, 14, 30], ['l', 'bark', 1.2, 18, 25, 18, 30]],
    butterfly: [['e', 'mauve', 9, 11, 8, 8], ['e', 'mauve', 23, 11, 8, 8], ['e', 'rose', 10, 22, 6, 6], ['e', 'rose', 22, 22, 6, 6], ['e', 'ochre', 9, 11, 3, 3], ['e', 'ochre', 23, 11, 3, 3], ['e', 'ink', 16, 17, 1.8, 9], ['l', 'ink', .8, 16, 9, 13, 3], ['l', 'ink', .8, 16, 9, 19, 3]],
    snail: [['p', 'sand', 3, 28, 5, 14, 10, 14, 11, 23, 28, 23, 31, 28], ['e', 'clay', 19, 16, 9, 9], ['e', 'ochre', 19, 16, 5.5, 5.5], ['e', 'clay', 19, 16, 2.4, 2.4], ['l', 'bark', 1, 6, 15, 3, 8], ['l', 'bark', 1, 9, 15, 10, 8], ['e', 'ink', 6.5, 18, 1, 1]],
    frog: [['e', 'moss', 6, 26, 6, 4], ['e', 'moss', 26, 26, 6, 4], ['e', 'sage', 16, 20, 12, 9], ['e', 'sage', 9, 10, 5, 5], ['e', 'sage', 23, 10, 5, 5], ['e', 'white', 9, 9.5, 3, 3], ['e', 'white', 23, 9.5, 3, 3], ['e', 'ink', 9, 10, 1.5, 1.5], ['e', 'ink', 23, 10, 1.5, 1.5], ['l', 'moss', 1.4, 9, 20, 13, 23, 19, 23, 23, 20]],
    bee: [['e', 'sky', 13, 8, 5, 7], ['e', 'sky', 21, 8, 5, 7], ['e', 'ochre', 17, 18, 12, 8], ['p', 'ink', 13, 10.6, 16, 10.1, 16, 25.9, 13, 25.4], ['p', 'ink', 20, 10.3, 23, 11.4, 23, 24.6, 20, 25.7], ['e', 'ink', 9, 16, 1.3, 1.3], ['p', 'ink', 28.5, 16, 32, 18, 28.5, 20]],
    cat: [['l', 'bark', 3, 24, 28, 30, 25, 28, 17], ['e', 'clay', 16, 25, 8.5, 7], ['p', 'clay', 6.5, 12, 6.5, 1, 14, 6], ['p', 'clay', 25.5, 12, 25.5, 1, 18, 6], ['e', 'clay', 16, 12, 10.5, 8.5], ['e', 'sand', 16, 26.5, 4.5, 4.5], ['e', 'white', 11.5, 11, 2.6, 2.6], ['e', 'white', 20.5, 11, 2.6, 2.6], ['e', 'ink', 11.5, 11.2, 1.3, 1.3], ['e', 'ink', 20.5, 11.2, 1.3, 1.3], ['p', 'rose', 14.2, 14.5, 17.8, 14.5, 16, 16.8], ['l', 'ink', .7, 9.5, 15.5, 2.5, 14.5], ['l', 'ink', .7, 9.5, 17, 3, 18.5], ['l', 'ink', .7, 22.5, 15.5, 29.5, 14.5], ['l', 'ink', .7, 22.5, 17, 29, 18.5]],
    dog: [['e', 'sand', 16, 26, 9, 6], ['e', 'bark', 5, 14, 3.6, 8], ['e', 'bark', 27, 14, 3.6, 8], ['e', 'sand', 16, 12, 10.5, 9.5], ['e', 'bark', 21, 8.5, 4.2, 4.2], ['p', 'rose', 14, 20, 18, 20, 18, 25, 14, 25], ['e', 'cream', 16, 17, 6, 4.6], ['e', 'ink', 11.5, 9.5, 1.6, 1.6], ['e', 'ink', 20.5, 9.5, 1.6, 1.6], ['p', 'ink', 13.2, 13.6, 18.8, 13.6, 16, 17]],
    rabbit: [['e', 'mauve', 11, 7, 3.2, 7], ['e', 'mauve', 21, 7, 3.2, 7], ['e', 'rose', 11, 7.5, 1.5, 4.6], ['e', 'rose', 21, 7.5, 1.5, 4.6], ['e', 'mauve', 16, 25, 9, 6.5], ['e', 'mauve', 16, 16.5, 8, 7], ['e', 'white', 16, 27, 5, 4], ['e', 'ink', 12.6, 15.5, 1.4, 1.4], ['e', 'ink', 19.4, 15.5, 1.4, 1.4], ['p', 'rose', 14.6, 18, 17.4, 18, 16, 19.8]],
    fox: [['e', 'brick', 26, 25, 5.5, 4], ['p', 'cream', 27, 21, 32, 22, 30, 29, 27, 28], ['e', 'brick', 14, 25, 8, 6.5], ['p', 'brick', 4, 13, 3, 1, 12, 6], ['p', 'brick', 24, 13, 25, 1, 16, 6], ['p', 'brick', 3, 11, 9, 5, 19, 5, 25, 11, 14, 22], ['p', 'cream', 3, 11, 10, 13, 14, 22], ['p', 'cream', 25, 11, 18, 13, 14, 22], ['e', 'ink', 10.2, 11, 1.4, 1.4], ['e', 'ink', 17.8, 11, 1.4, 1.4], ['e', 'ink', 14, 20.8, 1.7, 1.4]],
    owl: [['p', 'bark', 6, 9, 6, 1, 13, 5], ['p', 'bark', 26, 9, 26, 1, 19, 5], ['e', 'bark', 16, 17, 11, 13], ['e', 'sand', 16, 22, 6.5, 7], ['e', 'slate', 5.5, 19, 3, 8], ['e', 'slate', 26.5, 19, 3, 8], ['e', 'cream', 11.2, 11, 4.8, 4.8], ['e', 'cream', 20.8, 11, 4.8, 4.8], ['e', 'ink', 11.2, 11, 2.2, 2.2], ['e', 'ink', 20.8, 11, 2.2, 2.2], ['p', 'ochre', 14, 13.5, 18, 13.5, 16, 18], ['l', 'ochre', 1.6, 12.5, 29.5, 12.5, 31], ['l', 'ochre', 1.6, 19.5, 29.5, 19.5, 31]],
    penguin: [['e', 'ochre', 11, 30, 4, 1.8], ['e', 'ochre', 21, 30, 4, 1.8], ['e', 'navy', 5.5, 18, 2.6, 7], ['e', 'navy', 26.5, 18, 2.6, 7], ['e', 'navy', 16, 16, 10, 14], ['e', 'white', 16, 20, 7, 9], ['e', 'cream', 12.2, 10, 3.4, 3.8], ['e', 'cream', 19.8, 10, 3.4, 3.8], ['e', 'ink', 12.8, 10, 1.4, 1.4], ['e', 'ink', 19.2, 10, 1.4, 1.4], ['p', 'ochre', 13.4, 12.6, 18.6, 12.6, 16, 16.6]],
    elephant: [['e', 'slate', 6, 12, 6, 8], ['e', 'slate', 26, 12, 6, 8], ['e', 'mauve', 6, 12.5, 3.4, 5], ['e', 'mauve', 26, 12.5, 3.4, 5], ['e', 'slate', 16, 13, 9, 10], ['l', 'slate', 5, 16, 17, 16, 25, 19.5, 29], ['p', 'cream', 9.5, 19, 12, 19.5, 10.5, 26], ['p', 'cream', 22.5, 19, 20, 19.5, 21.5, 26], ['e', 'white', 12, 11, 2.2, 2.2], ['e', 'white', 20, 11, 2.2, 2.2], ['e', 'ink', 12, 11.2, 1.2, 1.2], ['e', 'ink', 20, 11.2, 1.2, 1.2]],
    turtle: [['e', 'sage', 8, 26, 3.4, 3.6], ['e', 'sage', 21, 26, 3.4, 3.6], ['p', 'sage', 1, 24, 5, 20, 6, 25], ['e', 'sage', 27, 16, 4.6, 4.6], ['e', 'moss', 14.5, 18, 12, 9], ['e', 'ochre', 14.5, 15.5, 3.6, 3.6], ['e', 'ochre', 7.5, 19, 2.4, 2.4], ['e', 'ochre', 21, 19, 2.4, 2.4], ['e', 'ink', 28.4, 15, 1.2, 1.2]],
    whale: [['l', 'sky', 1.8, 11, 9, 11, 4, 7, 2], ['l', 'sky', 1.8, 11, 4, 15, 2], ['p', 'teal', 25, 20, 24, 8, 28, 11, 32, 7, 31, 20], ['e', 'teal', 14, 20, 13.5, 10.5], ['e', 'cream', 12, 26, 9.5, 4], ['e', 'white', 7.5, 17.5, 2, 2], ['e', 'ink', 7.2, 17.6, 1.1, 1.1], ['e', 'slate', 17, 22.5, 4, 2.4]],
    octopus: [['l', 'rose', 3.4, 9, 19, 4, 24, 3, 30], ['l', 'rose', 3.4, 12.5, 20, 11, 25, 9, 31], ['l', 'rose', 3.4, 19.5, 20, 21, 25, 23, 31], ['l', 'rose', 3.4, 23, 19, 28, 24, 29, 30], ['l', 'rose', 3.4, 16, 20, 16, 30], ['e', 'rose', 16, 12, 11, 11], ['e', 'white', 11.5, 13, 2.8, 2.8], ['e', 'white', 20.5, 13, 2.8, 2.8], ['e', 'ink', 11.8, 13.2, 1.4, 1.4], ['e', 'ink', 20.2, 13.2, 1.4, 1.4], ['e', 'mauve', 11, 6, 1.8, 1.4], ['e', 'mauve', 20, 5, 2.2, 1.6]],
    beetle: [['l', 'ink', 1.5, 3, 10, 29, 24], ['l', 'ink', 1.5, 29, 10, 3, 24], ['l', 'ink', 1.5, 2, 17, 30, 17], ['e', 'ink', 16, 7, 5, 5], ['e', 'brick', 16, 18, 10, 11], ['l', 'ink', 1.2, 16, 7, 16, 29], ['e', 'ink', 11, 15, 2, 2], ['e', 'ink', 21, 15, 2, 2], ['e', 'ink', 11, 22, 2, 2], ['e', 'ink', 21, 22, 2, 2]]
  },
  Things: {
    house: [['p', 'sand', 5, 15, 27, 15, 27, 30, 5, 30], ['p', 'brick', 1, 16, 16, 3, 31, 16], ['p', 'teal', 13, 20, 19, 20, 19, 30, 13, 30], ['p', 'sky', 7, 18, 11, 18, 11, 23, 7, 23], ['p', 'sky', 21, 18, 25, 18, 25, 23, 21, 23]],
    rocket: [['p', 'ochre', 12, 24, 20, 24, 16, 32], ['p', 'brick', 11, 16, 4, 26, 11, 25], ['p', 'brick', 21, 16, 28, 26, 21, 25], ['p', 'stone', 11, 25, 10, 13, 16, 1, 22, 13, 21, 25], ['e', 'teal', 16, 13, 3.4, 3.4]],
    boat: [['p', 'bark', 15, 3, 17, 3, 17, 22, 15, 22], ['p', 'ochre', 18, 4, 29, 19, 18, 19], ['p', 'rose', 14, 7, 14, 19, 5, 19], ['p', 'slate', 2, 21, 30, 21, 25, 29, 7, 29]],
    car: [['p', 'teal', 8, 14, 11, 7, 21, 7, 25, 14], ['p', 'clay', 1, 14, 31, 14, 31, 23, 1, 23], ['p', 'sky', 11, 13, 13, 9, 16, 9, 16, 13], ['p', 'sky', 17, 13, 17, 9, 20, 9, 22, 13], ['e', 'ink', 8, 24, 4, 4], ['e', 'ink', 24, 24, 4, 4], ['e', 'stone', 8, 24, 1.8, 1.8], ['e', 'stone', 24, 24, 1.8, 1.8]],
    balloon: [['l', 'bark', 1, 16, 23, 15, 27, 17, 31], ['p', 'brick', 16, 21, 19, 25, 13, 25], ['e', 'brick', 16, 12, 10, 11.5], ['e', 'rose', 12.5, 8, 2.5, 3.6]],
    kite: [['l', 'bark', 1, 16, 20, 16, 25, 19, 27, 16, 30], ['p', 'clay', 16, 1, 27, 11, 16, 25, 5, 11], ['p', 'teal', 16, 1, 27, 11, 16, 11], ['p', 'ochre', 16, 1, 5, 11, 16, 11], ['p', 'clay', 5, 11, 16, 25, 16, 11], ['p', 'mauve', 27, 11, 16, 25, 16, 11]],
    star: [['p', 'ochre', ...star(16, 17, 15.5, 7)]],
    heart: [['p', 'brick', ...heart(16, 15, .92)]]
  },
  Treats: {
    candy: [['p', 'mauve', 8, 16, 0, 9, 0, 23], ['p', 'mauve', 24, 16, 32, 9, 32, 23], ['e', 'rose', 16, 16, 9, 9], ['p', 'cream', 13, 7.6, 17, 7.1, 14, 24.7, 10.5, 22.9], ['p', 'cream', 21, 8.6, 24, 12, 21, 23.2, 18, 24.7]],
    cone: [['p', 'ochre', 8, 15, 24, 15, 16, 32], ['e', 'rose', 11, 11, 7, 7], ['e', 'cream', 21, 11, 7, 7], ['e', 'mauve', 16, 6, 6, 6]],
    cupcake: [['p', 'teal', 6, 17, 26, 17, 23, 30, 9, 30], ['e', 'rose', 16, 15, 12, 5], ['e', 'rose', 16, 10, 8.5, 4.5], ['e', 'rose', 16, 6, 5, 3.6], ['e', 'brick', 16, 2.8, 2.5, 2.5]],
    apple: [['l', 'bark', 2, 16, 10, 18, 2], ['e', 'sage', 22, 4.5, 5, 2.5], ['e', 'brick', 11, 18, 9, 11], ['e', 'brick', 21, 18, 9, 11], ['e', 'rose', 9, 14, 2, 3.4]],
    donut: [['e', 'ochre', 16, 16, 14.5, 14.5], ['e', 'rose', 16, 15.5, 12.5, 12.5], ['e', 'ochre', 16, 16, 5.4, 5.4], ['e', 'white', 16, 16, 4, 4], ['l', 'teal', 1.6, 8, 10, 10, 8], ['l', 'cream', 1.6, 22, 7, 24, 10], ['l', 'navy', 1.6, 7, 19, 9, 22], ['l', 'teal', 1.6, 23, 21, 21, 24], ['l', 'cream', 1.6, 14, 25, 17, 26]]
  }
};
export const ART = Object.assign({}, ...Object.values(FOLDERS));
// Not in the stamp folders: used by the spray can and wacky brushes.
ART.bubble = [['e', 'sky', 16, 16, 15, 15], ['e', 'cream', 16, 16, 12.5, 12.5], ['e', 'white', 11, 10, 3, 4]];
ART.leaf = [['p', 'moss', 16, 1, 24, 10, 23, 20, 16, 28, 9, 20, 8, 10], ['l', 'sage', 1.2, 16, 5, 16, 31]];

const ANIMALS = new Set(Object.keys(FOLDERS.Animals)), BUBBLE = { ...NORMAL_GEO, corners: 16, round: 1, rough: 0 };
export const isAnimal = name => ANIMALS.has(name), geoOf = name => geoFor(ART[name], isAnimal(name));
// The outlines of one piece of art, corners as [x, y] in the 32 x 32 box. `geo` holds the
// shape controls from geometry.js. Soap bubbles stay round.
export const outlines = (name, geo = NORMAL_GEO) => build(ART[name], name === 'bubble' ? BUBBLE : geo, seedOf(name) % 997, isAnimal(name));

// YOUR COLORS. `look` = { mode, c1, c2, run }: the Color menu, your two colors, and
// where on a color loop this one starts. Each colored part gets a color from there, but
// keeps being lighter or darker than the others, so an animal still reads as itself.
// Black, white and cream stay: they are eyes, wheels and icing.
export function paintOf(name, look) {
  const map = {}, parts = [...new Set(ART[name].map(p => p[1]))].filter(k => !['ink', 'white', 'cream'].includes(k)); if (!look) return map;
  const light = parts.map(k => toOklab(C[k])[0]), mid = light.reduce((a, v) => a + v, 0) / (light.length || 1), loop = look.mode === 'mine' || look.mode === 'blend' ? null : modeLoop(look.mode, look.c1, look.c2);
  parts.forEach((k, i) => { const [L, a, b] = toOklab(loop ? pick(loop, (look.run + i * .19) % 1) : look.mode === 'blend' && i & 1 ? look.c2 : look.c1), dim = light[i] - mid || (i ? .06 * (i & 1 ? 1 : -1) : 0); map[k] = oklab(Math.min(.96, Math.max(.2, L + dim)), a, b); });
  return map;
}
const lookKey = l => l ? l.mode + hex(l.c1) + hex(l.c2) + l.run.toFixed(2) : '';
const cache = new Map();
export const clearArt = () => cache.clear();       // after the color sliders move
export const EDITED = {};                          // stamp editor results: name -> { grid, big }

// Draw one piece of art at a given size, with a thin darker rim.
export function artBitmap(name, size, look = null, geo = NORMAL_GEO) {
  if (EDITED[name]) return EDITED[name].big;
  size = Math.max(4, Math.round(size));
  const key = name + size + lookKey(look) + Object.values(geo).join();
  if (cache.has(key)) return cache.get(key);
  const b = bitmap(size, size), k = size / 32, mine = paintOf(name, look);
  for (const { kind, color, wide, pts: list } of outlines(name, geo)) {
    const col = mine[color] || C[color], put = (x, y, c) => over(b.data, (y * size + x) * 4, ...col, c), pts = list.map(p => [p[0] * k, p[1] * k]);
    if (kind !== 'l') polyCover(pts, size, size, put); else for (let i = 1; i < pts.length; i++) capsuleCover(...pts[i - 1], ...pts[i], wide * k / 2, 1, size, size, put);
  }
  rim(b);
  if (cache.size > 400) cache.clear();
  cache.set(key, b);
  return b;
}

// Darken solid pixels that touch an empty one.
export function rim(b, k = .62) {
  const a = b.data.slice(), { w, h } = b, at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : a[(y * w + x) * 4 + 3];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (a[i + 3] && Math.min(at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)) < 128)
      [b.data[i], b.data[i + 1], b.data[i + 2]] = shade([a[i], a[i + 1], a[i + 2]], k);
  }
  return b;
}

// Stamp editor: a 32 x 32 grid. The edited stamp is kept four times larger with
// every square copied exactly, so its pixels stay sharp when stamped big.
export const editGrid = (name, geo) => cloneBitmap(EDITED[name]?.grid || artBitmap(name, 32, null, geo));
export function saveGrid(name, grid) {
  const big = bitmap(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) big.data.set(grid.data.subarray(((y >> 2) * 32 + (x >> 2)) * 4, ((y >> 2) * 32 + (x >> 2)) * 4 + 4), (y * 128 + x) * 4);
  EDITED[name] = { grid, big };
}
