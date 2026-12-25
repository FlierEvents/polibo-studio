// patterns.js - repeating designs for the fill bucket, the paper grain, and the
// shared Mac-style dot texture. Each is a function of a pixel's position, so a
// pattern is endless, needs no image files, and joins up between separate fills.
import { C } from './colors.js';
import { hash2, mod, noise2 } from './math.js';

// One-color patterns: true = your color, false = your second color. (x, y) are
// in units. mod() wraps the position into one tile, the wrap-around arithmetic
// that makes a small rule repeat forever.
export const MONO = {
  dots: (x, y) => Math.hypot(mod(x, 10) - 5, mod(y, 10) - 5) < 3,
  stripes: (x, y) => mod(x + y, 10) < 5,
  checks: (x, y) => (Math.floor(x / 8) + Math.floor(y / 8)) & 1,
  bricks: (x, y) => mod(y, 10) > 1.6 && mod(x + (Math.floor(y / 10) & 1) * 10, 20) > 1.6,
  waves: (x, y) => mod(y + 3 * Math.sin(x * .4), 9) < 4.5,
  scales: (x, y) => { const r = Math.floor(y / 7); return Math.hypot(mod(x + (r & 1) * 7, 14) - 7, mod(y, 7)) > 6; },
  grid: (x, y) => mod(x, 9) > 1.5 && mod(y, 9) > 1.5,
  zigzag: (x, y) => mod(y + Math.abs(mod(x, 14) - 7), 9) < 4.5,
  plus: (x, y) => { const u = Math.abs(mod(x, 14) - 7), v = Math.abs(mod(y, 14) - 7); return u < 5 && v < 1.6 || v < 5 && u < 1.6; },
  confetti: (x, y) => hash2(Math.floor(x / 4), Math.floor(y / 4)) > .68
};

const pick = (list, i) => C[list[mod(i, list.length)]];

// Many-color patterns: return a color.
export const MULTI = {
  quilt: (x, y) => { const i = Math.floor(x / 20), j = Math.floor(y / 20); return mod(x, 20) + mod(y, 20) < 20 ? pick(['clay', 'teal', 'ochre', 'mauve'], i + j * 3) : pick(['sand', 'sage', 'rose', 'slate'], i * 3 + j); },
  sweets: (x, y) => { const i = Math.floor(x / 14), j = Math.floor(y / 14); return Math.hypot(mod(x, 14) - 7, mod(y, 14) - 7) < 5 ? pick(['rose', 'ochre', 'teal', 'mauve', 'clay'], i * 2 + j * 3) : C.cream; },
  strata: (x, y) => pick(['clay', 'ochre', 'sand', 'brick', 'rose', 'bark'], Math.floor((y + 9 * noise2(x / 30, y / 90)) / 9)),
  pebbles: (x, y) => {   // nearest-seed cells, the Voronoi idea done per pixel
    let best = 1e9, second = 1e9, id = 0;
    const gx = Math.floor(x / 14), gy = Math.floor(y / 14);
    for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
      const d = Math.hypot((i + hash2(i, j)) * 14 - x, (j + hash2(j, i + 99)) * 14 - y);
      if (d < best) { second = best; best = d; id = i * 7 + j * 13; } else if (d < second) second = d;
    }
    return second - best < 1.6 ? C.bark : pick(['stone', 'sand', 'sage', 'slate', 'clay'], id);
  },
  plaid: (x, y) => { const a = mod(x, 30), b = mod(y, 30); return a < 3 && b < 3 ? C.cream : a < 3 || b < 3 ? C.ochre : a > 12 && a < 20 ? (b > 12 && b < 20 ? C.navy : C.teal) : b > 12 && b < 20 ? C.slate : C.sage; },
  pond: (x, y) => { const n = noise2(x / 24, y / 24) + .4 * noise2(x / 9, y / 9); return pick(['navy', 'slate', 'teal', 'sky', 'sage'], Math.floor(n * 7)); },
  petals: (x, y) => { const r = Math.floor(y / 26), u = mod(x + (r & 1) * 13, 26) - 13, v = mod(y, 26) - 13, d = Math.hypot(u, v); return d < 3 ? C.ochre : d < 6.5 + 3.5 * Math.cos(5 * Math.atan2(v, u)) ? C.rose : C.moss; },
  terrazzo: (x, y) => { const n = noise2(x / 6, y / 6); return n > .72 ? C.clay : n < .22 ? C.teal : noise2(x / 5 + 40, y / 5) > .78 ? C.ochre : C.cream; }
};

// PAPER. How much of the paper's surface catches the crayon at page pixel (x, y).
export const PAPERS = {
  smooth: () => 1,
  drawing: (x, y) => .35 + .75 * hash2(x, y),
  rough: (x, y) => .1 + 1.2 * noise2(x / 2.6, y / 2.6),
  canvas: (x, y) => .55 + .28 * (Math.sin(x * 1.25) * ((y >> 2) & 1 ? 1 : -1) + Math.sin(y * 1.25)) + .2 * hash2(x, y),
  laid: (x, y) => (mod(y, 5) < 1.5 ? .3 : .95) - .3 * hash2(x, y),
  bark: (x, y) => .2 + 1.1 * noise2(x / 9, y / 1.8),
  bubbles: (x, y) => Math.hypot(mod(x + (Math.floor(y / 8) & 1) * 4, 8) - 4, mod(y, 8) - 4) < 3 ? 1 : .35
};

// THE SHARED DOT TEXTURE. One square dot, then a gap one dot wide, in straight rows,
// like old Mac desktop patterns. It belongs to the SCREEN, not to the picture: baked
// into the paint it would be resized with the page and blur into a moire. So paint
// stays pure, shapes.js adds the dots last on exact screen pixels, and addDots() does
// the same for a picture that is saved or printed.
//   light color   the dot is a little darker
//   dark color    a little lighter, or black lines would swallow it
//   white paper   nothing
export const TEXTURES = {
  dots: (x, y) => (x & 1) === 0 && (y & 1) === 0,
  checker: (x, y) => ((x + y) & 1) === 0,
  lines: (x, y) => (y & 1) === 0,
  none: () => false
};
// SOLID LOOK. One switch over everything that breaks up a color: these dots, the desk's
// dots, the Lo-fi dithering, and the surfaces and dithering of explosions (game.js).
// It only covers the other settings, so switching it off brings them all back.
export const lookNow = s => s.solid ? { ...s, texStrength: 0, bgDots: 0, loScreen: 'off' } : s;
export function addDots(b, settings) {
  const tex = lookNow(settings);
  const { w, h, data: d } = b, s = tex.texSize | 0 || 1, on = TEXTURES[tex.texStyle], k = tex.texStrength;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x / s | 0, y / s | 0)) continue; const i = (y * w + x) * 4, low = Math.min(d[i], d[i + 1], d[i + 2]), a = k * Math.min(1, Math.max(0, (252 - low) / 20)); if (a <= 0) continue;
    const dark = .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2] < 75; for (let q = 0; q < 3; q++) d[i + q] += dark ? (255 - d[i + q]) * a * .55 : -d[i + q] * a * .6;
  }
  return b;
}
