// mixers.js - Electric Mixers. `mega` changes the whole page, `mini` only the
// area under the pointer. Both work from a copy, because reading a pixel that
// was just changed would smear the effect across the page.
import { PIXEL } from './config.js';
import { clamp, hash2, lerp, mod, noise2, smooth, TAU } from './math.js';
import { goldenColor, HEAT, oklab, pick, toOklab } from './colors.js';
import { blur } from './blur.js';
import { coloringPage } from './coloring.js';

// WARPING. Every warp here answers one question for each new pixel: "which old
// pixel should I show?" Asking it that way round leaves no holes.
function warp(p, u, from) {
  const { w, h, data: d, base: b } = p, o = [0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    from(x, y, o);
    let X = clamp(o[0], 0, w - 1.001), Y = clamp(o[1], 0, h - 1.001);
    const xi = X | 0, yi = Y | 0, i = (yi * w + xi) * 4, j = (y * w + x) * 4, a = X - xi, c = Y - yi;
    if (!p.solid) {        // film: average paint x amount, or clear spots would leak black
      const at = [i, i + 4, i + w * 4, i + w * 4 + 4], share = [(1 - a) * (1 - c), a * (1 - c), (1 - a) * c, a * c]; let r = 0, g = 0, l = 0, n = 0;
      for (let k = 0; k < 4; k++) { const q = at[k], s = share[k] * b[q + 3]; r += b[q] * s; g += b[q + 1] * s; l += b[q + 2] * s; n += s; }
      if (n > 0) { d[j] = r / n; d[j + 1] = g / n; d[j + 2] = l / n; } d[j + 3] = n; continue;
    }
    for (let k = 0; k < 3; k++) d[j + k] = (b[i + k] * (1 - a) + b[i + 4 + k] * a) * (1 - c) + (b[i + w * 4 + k] * (1 - a) + b[i + w * 4 + 4 + k] * a) * c;
  }
}
function recolor(p, u, f) {
  const { w, h, data: d, base: b } = p, o = [0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    o[0] = b[i]; o[1] = b[i + 1]; o[2] = b[i + 2];
    f(o, x, y, i); d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2];
  }
}
const lum = o => .3 * o[0] + .59 * o[1] + .11 * o[2];
const invert = o => { o[0] = 255 - o[0]; o[1] = 255 - o[1]; o[2] = 255 - o[2]; };
// Turning a color's hue is a rotation in OKLab's (a, b) plane. Remember recent
// answers: a picture has few different colors and the maths is slow.
const hueMemo = new Map(); let turn = 1.2;
const setTurn = t => { if (t !== turn) { turn = t; hueMemo.clear(); } };
const hue = o => {
  const key = o[0] << 16 | o[1] << 8 | o[2];
  let v = hueMemo.get(key);
  if (!v) { const [L, a, b] = toOklab(o), c = Math.cos(turn), s = Math.sin(turn); v = oklab(L, a * c - b * s, a * s + b * c); if (hueMemo.size > 40000) hueMemo.clear(); hueMemo.set(key, v); }
  o[0] = v[0]; o[1] = v[1]; o[2] = v[2];
};
// A fixed shuffle: walk the list and trade each place with a random later one.
const shuffled = (n, seed) => { const l = Array.from({ length: n }, (_, i) => i); for (let i = 0; i < n - 1; i++) { const j = i + Math.floor(hash2(i, seed) * (n - i)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const sketch = (b, w, i, k = 1) => {     // EDGES: how fast brightness changes sideways and down
  const L = k => { const a = b[k + 3] / 255; return lum([b[k], b[k + 1], b[k + 2]]) * a + 255 * (1 - a); };
  const at = L(i) || 0, r = L(i + 8) || at, dn = L(i + w * 8) || at;
  return 255 - Math.min(255, 2.4 * k * Math.hypot(r - at, dn - at));
};

export const MEGA = {
  mirror: ['Mirror', (p, u) => warp(p, u, (x, y, o) => { o[0] = x < p.w / 2 ? x : p.w - 1 - x; o[1] = y; })],
  flip: ['Upside down', (p, u) => warp(p, u, (x, y, o) => { o[0] = x; o[1] = p.h - 1 - y; })],
  // KALEIDOSCOPE. In polar coordinates, fold the angle into one wedge: mod() wraps
  // it, and mirroring the second half makes the wedges meet without a seam.
  kaleido: ['Kaleidoscope', (p, u) => warp(p, u, (x, y, o) => {
    const dx = x - p.w / 2, dy = y - p.h / 2, r = Math.hypot(dx, dy), W = TAU / (2 * Math.max(1, Math.round(4 / p.detail)));
    let a = mod(Math.atan2(dy, dx), W); if (a > W / 2) a = W - a;
    a += .5; o[0] = p.w / 2 + Math.abs(mod(r * Math.cos(a) + p.w / 2, p.w) - p.w / 2); o[1] = p.h / 2 + Math.abs(mod(r * Math.sin(a) + p.h / 2, p.h) - p.h / 2); })],
  many: ['Many copies', (p, u) => warp(p, u, (x, y, o) => { const n = Math.max(2, Math.round(3 * p.strength)); o[0] = mod(x * n, p.w); o[1] = mod(y * n, p.h); })],
  ripple: ['Ripple', (p, u) => warp(p, u, (x, y, o) => { const f = .06 / p.detail, m = 9 * u * p.strength; o[0] = x + m * Math.sin(y / u * f); o[1] = y + m * Math.sin(x / u * f); })],
  twist: ['Twirl', (p, u) => warp(p, u, (x, y, o) => {
    const dx = x - p.w / 2, dy = y - p.h / 2, r = Math.hypot(dx, dy) / (Math.min(p.w, p.h) * .55 * p.detail), a = 3 * p.strength * smooth(1 - r), c = Math.cos(a), s = Math.sin(a);
    o[0] = p.w / 2 + dx * c - dy * s; o[1] = p.h / 2 + dx * s + dy * c; })],
  frosted: ['Frosted glass', (p, u) => warp(p, u, (x, y, o) => { const m = 14 * u * p.strength; o[0] = x + (hash2(x, y) - .5) * m; o[1] = y + (hash2(y, x) - .5) * m; })],
  wobble: ['Wobble', (p, u) => warp(p, u, (x, y, o) => { const m = 40 * u * p.strength, d = u * 50 * p.detail; o[0] = x + m * (noise2(x / d, y / d) - .5); o[1] = y + m * (noise2(x / d + 90, y / d) - .5); })],
  blocks: ['Blocks', (p, u) => warp(p, u, (x, y, o) => { const s = Math.max(2, PIXEL * u); o[0] = (Math.floor(x / s) + .5) * s; o[1] = (Math.floor(y / s) + .5) * s; })],
  opposite: ['Opposites', (p, u) => recolor(p, u, invert)],
  hue: ['New colors', (p, u) => recolor(p, u, hue)],
  sketch: ['Sketch', (p, u) => recolor(p, u, (o, x, y, i) => { o[0] = o[1] = o[2] = sketch(p.base, p.w, i, p.strength); })],
  // ORDERED DITHERING. Compare each pixel with a small repeating table of
  // thresholds (Bayer 4 x 4). Brighter areas pass more often, so only two inks
  // give the look of many grays.
  newsprint: ['Newsprint', (p, u) => { const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], s = Math.max(1, Math.round(Math.min(PIXEL, 1.4 * p.detail) * u));
    recolor(p, u, (o, x, y) => { const v = lum(o) / 255 > (B[((y / s | 0) & 3) * 4 + ((x / s | 0) & 3)] + .5) / 16 ? 255 : 34; o[0] = o[1] = o[2] = v; }); }],
  popcolor: ['Poster', (p, u) => { const inks = [[34, 34, 40], goldenColor(4), goldenColor(1), goldenColor(6), [250, 246, 236]]; recolor(p, u, o => { const c = inks[Math.min(4, lum(o) / 52 | 0)]; o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; }); }, 'color'],
  // --- mirrors and folds ---
  four: ['Four ways', (p, u) => warp(p, u, (x, y, o) => { o[0] = x < p.w / 2 ? x : p.w - 1 - x; o[1] = y < p.h / 2 ? y : p.h - 1 - y; }), 'mirrors'],
  corner: ['Folded corner', (p, u) => warp(p, u, (x, y, o) => { const a = x / p.w, b = y / p.h; if (a > b) { o[0] = x; o[1] = y; } else { o[0] = b * p.w; o[1] = a * p.h; } }), 'mirrors'],
  halls: ['Hall of mirrors', (p, u) => warp(p, u, (x, y, o) => { const s = Math.max(8, 90 * u * p.detail), f = v => Math.abs(mod(v, 2 * s) - s); o[0] = p.w / 2 - s / 2 + f(x - p.w / 2); o[1] = p.h / 2 - s / 2 + f(y - p.h / 2); }), 'mirrors'],
  // DROSTE. Shrinking by the same factor again and again is adding the same number again
  // and again to the logarithm of the distance. So wrap the logarithm with mod().
  tunnel: ['Endless tunnel', (p, u) => warp(p, u, (x, y, o) => { const dx = x - p.w / 2, dy = y - p.h / 2, a = p.w / p.h, r = Math.max(Math.abs(dx) / a, Math.abs(dy), .5) / (p.h / 2), z = 1 + .9 * p.detail, k = Math.exp(-mod(-Math.log(r), Math.log(z))) / r; o[0] = p.w / 2 + dx * k; o[1] = p.h / 2 + dy * k; }), 'mirrors'],
  // --- bends ---
  fisheye: ['Fisheye', (p, u) => warp(p, u, (x, y, o) => { const dx = x - p.w / 2, dy = y - p.h / 2, R = Math.min(p.w, p.h) * .55 * p.detail, r = Math.hypot(dx, dy) / R, k = r < 1 ? lerp(1, r ** (1.1 * p.strength), 1 - r * r) : 1; o[0] = p.w / 2 + dx * k; o[1] = p.h / 2 + dy * k; }), 'bends'],
  pinch: ['Pinch', (p, u) => warp(p, u, (x, y, o) => { const dx = x - p.w / 2, dy = y - p.h / 2, r = Math.hypot(dx, dy) / (Math.min(p.w, p.h) * .55 * p.detail), k = 1 + 1.4 * p.strength * smooth(1 - r); o[0] = p.w / 2 + dx * k; o[1] = p.h / 2 + dy * k; }), 'bends'],
  // POLAR AND BACK. Read the picture as if left to right were an angle and up a distance.
  planet: ['Little planet', (p, u) => warp(p, u, (x, y, o) => { const dx = x - p.w / 2, dy = y - p.h / 2; o[0] = mod(Math.atan2(dy, dx) / TAU + .25, 1) * (p.w - 1); o[1] = p.h * (1 - Math.min(1, Math.hypot(dx, dy) / (p.h * .5 * p.detail)) ** (1 / Math.max(.4, p.strength))); }), 'bends'],
  unroll: ['Unrolled', (p, u) => warp(p, u, (x, y, o) => { const a = x / p.w * TAU - TAU / 4, r = (1 - y / p.h) * p.h * .5 * p.detail; o[0] = p.w / 2 + r * Math.cos(a) * p.w / p.h; o[1] = p.h / 2 + r * Math.sin(a); }), 'bends'],
  rings: ['Water rings', (p, u) => warp(p, u, (x, y, o) => { const dx = x - p.w / 2, dy = y - p.h / 2, r = Math.hypot(dx, dy) || 1, k = 1 + 11 * u * p.strength * Math.sin(r / u / (9 * p.detail)) / r; o[0] = p.w / 2 + dx * k; o[1] = p.h / 2 + dy * k; }), 'bends'],
  lean: ['Lean over', (p, u) => warp(p, u, (x, y, o) => { o[0] = mod(x + (y - p.h / 2) * .5 * p.strength, p.w); o[1] = y; }), 'bends'],
  drip: ['Drip down', (p, u) => warp(p, u, (x, y, o) => { const m = 110 * u * p.strength * noise2(x / (9 * u * p.detail), 3) ** 2; o[0] = x; o[1] = y - m * smooth(y / p.h * 1.6); }), 'bends'],
  // --- cut into pieces ---
  shuffle: ['Shuffled tiles', (p, u) => { const n = Math.max(2, Math.round(7 / p.detail)), m = Math.max(2, Math.round(n * p.h / p.w)), order = shuffled(n * m, Math.round(p.strength * 10)); warp(p, u, (x, y, o) => { const a = x * n / p.w, b = y * m / p.h, i = Math.min(n - 1, a | 0), j = Math.min(m - 1, b | 0), t = order[j * n + i]; o[0] = (t % n + a - i) * p.w / n; o[1] = ((t / n | 0) + b - j) * p.h / m; }); }, 'pieces'],
  slices: ['Slipped slices', (p, u) => warp(p, u, (x, y, o) => { const s = Math.max(2, 26 * u * p.detail), k = Math.floor(x / s); o[0] = x; o[1] = mod(y + (hash2(k, 3) - .5) * 150 * u * p.strength, p.h); }), 'pieces'],
  tornvideo: ['Torn video', (p, u) => warp(p, u, (x, y, o) => { const s = Math.max(2, 9 * u * p.detail), k = Math.floor(y / s), j = hash2(k, 11); o[0] = mod(x + (j > .6 ? (hash2(k, 5) - .5) * 220 * u * p.strength : 0), p.w); o[1] = y; }), 'pieces'],
  bricks: ['Glass bricks', (p, u) => warp(p, u, (x, y, o) => { const s = Math.max(4, 34 * u * p.detail), cx = (Math.floor(x / s) + .5) * s, cy = (Math.floor(y / s) + .5) * s, k = 1 + .9 * p.strength; o[0] = cx + (x - cx) * k; o[1] = cy + (y - cy) * k; }), 'pieces'],
  // CRYSTALS. One seed per cell of a loose grid; every pixel takes the color of its nearest.
  crystals: ['Crystals', (p, u) => warp(p, u, (x, y, o) => { const s = Math.max(3, 20 * u * p.detail), i = Math.floor(x / s), j = Math.floor(y / s); let best = 1e9; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const X = (i + a + .1 + .8 * hash2(i + a, j + b)) * s, Y = (j + b + .1 + .8 * hash2(j + b, i + a + 50)) * s, d = (x - X) ** 2 + (y - Y) ** 2; if (d < best) { best = d; o[0] = X; o[1] = Y; } } }), 'pieces'],
  hexes: ['Honeycomb', (p, u) => warp(p, u, (x, y, o) => { const s = Math.max(3, 13 * u * p.detail), H = s * Math.sqrt(3), near = (oy, ox) => { const Y = Math.round((y - oy) / (3 * s)) * 3 * s + oy, X = Math.round((x - ox) / H) * H + ox; return [X, Y, (x - X) ** 2 + (y - Y) ** 2]; }, a = near(0, 0), b = near(1.5 * s, H / 2), c = a[2] < b[2] ? a : b; o[0] = c[0]; o[1] = c[1]; }), 'pieces'],
  woven: ['Woven', (p, u) => { const s = Math.max(4, 16 * u * p.detail); recolor(p, u, (o, x, y) => { const i = Math.floor(x / s), j = Math.floor(y / s), over = (i + j) & 1, t = over ? mod(x, s) / s : mod(y, s) / s, k = 1 - Math.min(.8, .45 * p.strength) * (2 * t - 1) ** 2, X = over ? x : (i + .5) * s, Y = over ? (j + .5) * s : y, q = (Math.min(p.h - 1, Y | 0) * p.w + Math.min(p.w - 1, X | 0)) * 4; if (p.solid || p.base[q + 3] > 128) { o[0] = p.base[q]; o[1] = p.base[q + 1]; o[2] = p.base[q + 2]; } o[0] *= k; o[1] *= k; o[2] *= k; }); }, 'pieces'],
  // PIXEL SORTING. Along each row, find stretches of middling brightness and sort them.
  sorted: ['Sorted pixels', (p, u) => { const v = new Uint32Array(p.data.buffer, p.data.byteOffset, p.w * p.h), L = q => .3 * (q & 255) + .59 * (q >> 8 & 255) + .11 * (q >> 16 & 255), low = 128 - 100 * Math.min(1.25, p.strength), high = 128 + 100 * Math.min(1.25, p.strength), most = Math.max(4, 160 * u * p.detail); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w;) { const at = y * p.w; let e = x; while (e < p.w && e - x < most && v[at + e] >>> 24 > 200 && L(v[at + e]) > low && L(v[at + e]) < high) e++; if (e - x > 3) { const run = [...v.subarray(at + x, at + e)].sort((a, b) => L(a) - L(b)); v.set(run, at + x); } x = e + 1; } }, 'pieces'],
  // --- color ---
  split: ['Split colors', (p, u) => { const m = Math.max(1, Math.round(6 * u * p.strength)), n = Math.round(2 * u * p.strength); recolor(p, u, (o, x, y, i) => { const b = p.base, a = (y * p.w + Math.max(0, x - m)) * 4, c = (Math.max(0, y - n) * p.w + Math.min(p.w - 1, x + m)) * 4; if (b[a + 3] > 128 || p.solid) o[0] = b[a]; if (b[c + 3] > 128 || p.solid) o[2] = b[c + 2]; }); }, 'color'],
  solar: ['Burnt film', (p, u) => recolor(p, u, o => { for (let k = 0; k < 3; k++) { const v = o[k] * p.strength; o[k] = v > 127 ? Math.max(0, 255 - v) * 2 : v * 2; } }), 'color'],
  steps: ['Few shades', (p, u) => { const n = Math.max(1, Math.round(4 / p.strength)); recolor(p, u, o => { for (let k = 0; k < 3; k++) o[k] = Math.round(o[k] / 255 * n) / n * 255; }); }, 'color'],
  heat: ['Heat camera', (p, u) => recolor(p, u, o => { const c = pick(HEAT, clamp(1 - lum(o) / 255 * p.strength)); o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; }), 'color'],
  vivid: ['More vivid', (p, u) => recolor(p, u, o => { const l = lum(o), k = 1 + .8 * p.strength; for (let i = 0; i < 3; i++) o[i] = clamp(l + (o[i] - l) * k, 0, 255); }), 'color'],
  faded: ['Old photo', (p, u) => recolor(p, u, (o, x, y) => { const l = lum(o), m = Math.min(1, .8 * p.strength), v = 1 - .35 * m * smooth(Math.hypot(x / p.w - .5, y / p.h - .5) * 1.7 - .25), t = [l * .92 + 26, l * .82 + 18, l * .64 + 14]; for (let k = 0; k < 3; k++) o[k] = lerp(o[k], t[k], m) * v; }), 'color'],
  swap: ['Traded colors', (p, u) => recolor(p, u, o => { [o[0], o[1], o[2]] = [o[1], o[2], o[0]]; }), 'color'],
  // --- texture ---
  soften: ['Blur', (p, u) => blur(p, 'soft', 6 * u * p.strength * p.detail, p.w / 2, p.h / 2, !p.solid), 'texture'],
  glowing: ['Glow', (p, u) => { blur(p, 'glow', 9 * u * p.detail, p.w / 2, p.h / 2, !p.solid); }, 'texture'],
  rush: ['Rushing', (p, u) => blur(p, 'zoom', 9 * u * p.strength, p.w / 2, p.h / 2, !p.solid), 'texture'],
  // EMBOSS: a slope facing the light is bright, one facing away dark. The slope is the
  // difference between the neighbours on either side, along the direction of the light.
  emboss: ['Pressed metal', (p, u) => { const n = Math.max(1, Math.round(u * p.detail)); recolor(p, u, (o, x, y, i) => { const l = at => { const a = p.base[at + 3] / 255; return lum([p.base[at], p.base[at + 1], p.base[at + 2]]) * a + 255 * (1 - a); }, A = l((Math.max(0, y - n) * p.w + Math.max(0, x - n)) * 4), B = l((Math.min(p.h - 1, y + n) * p.w + Math.min(p.w - 1, x + n)) * 4), v = 140 + (B - A) * p.strength; o[0] = lerp(v, o[0], .25); o[1] = lerp(v, o[1], .25); o[2] = lerp(v, o[2], .25); }); }, 'texture'],
  inked: ['Inked outlines', (p, u) => recolor(p, u, (o, x, y, i) => { const k = sketch(p.base, p.w, i, 1.6 * p.strength) / 255; o[0] *= k; o[1] *= k; o[2] *= k; }), 'texture'],
  crisp: ['Sharper', (p, u) => { const n = Math.max(1, Math.round(u * p.detail)), k = .8 * p.strength; recolor(p, u, (o, x, y, i) => { const b = p.base, q = [[-n, 0], [n, 0], [0, -n], [0, n]].map(([a, c]) => (clamp(y + c, 0, p.h - 1) * p.w + clamp(x + a, 0, p.w - 1)) * 4).map(j => p.solid || b[j + 3] > 200 ? j : i); for (let c = 0; c < 3; c++) o[c] = clamp(o[c] + k * (4 * o[c] - b[q[0] + c] - b[q[1] + c] - b[q[2] + c] - b[q[3] + c]) / 2, 0, 255); }); }, 'texture'],
  coloring: ['Coloring page', coloringPage, 'texture'],
  hatched: ['Pen hatching', (p, u) => { const s = Math.max(3, 6 * u * p.detail); recolor(p, u, (o, x, y) => { const v = lum(o) / 255 * p.strength, a = mod(x + y, s) < s * .3, b = mod(x - y, s) < s * .3, c = mod(x, s) < s * .3; const ink = v < .8 && a || v < .55 && b || v < .3 && c; o[0] = o[1] = ink ? 36 : 250; o[2] = ink ? 42 : 244; }); }, 'texture'],
  stitched: ['Cross-stitch', (p, u) => { const s = Math.max(4, Math.round(9 * u * p.detail)); recolor(p, u, (o, x, y) => { const X = mod(x, s) / s - .5, Y = mod(y, s) / s - .5, on = Math.min(Math.abs(X - Y), Math.abs(X + Y)) < .22, q = (Math.min(p.h - 1, y - mod(y, s) + (s >> 1)) * p.w + Math.min(p.w - 1, x - mod(x, s) + (s >> 1))) * 4; if (p.solid || p.base[q + 3] > 128) { o[0] = p.base[q]; o[1] = p.base[q + 1]; o[2] = p.base[q + 2]; } const k = on ? 1 : .62; for (let c = 0; c < 3; c++) o[c] = o[c] > 247 ? o[c] - (on ? 0 : 10) : o[c] * k; }); }, 'texture']
};
// How the picker sorts them.
const FIRST = { mirror: 'mirrors', flip: 'mirrors', kaleido: 'mirrors', many: 'mirrors', ripple: 'bends', twist: 'bends', wobble: 'bends', frosted: 'texture', blocks: 'pieces', opposite: 'color', hue: 'color', sketch: 'texture', newsprint: 'texture' };
export const FAMILIES = Object.fromEntries(Object.entries({ all: 'All effects', mirrors: 'Mirrors and folds', bends: 'Bends', pieces: 'Cut to pieces', color: 'Color', texture: 'Texture' }).map(([k, l]) => [k, [l, Object.keys(MEGA).filter(m => k === 'all' || (MEGA[m][2] || FIRST[m]) === k)]]));
export function mega(page, kind, u, { strength = 1, detail = 1 } = {}) { page.strength = strength; page.detail = detail; setTurn(1.2 * strength); MEGA[kind][1](page, u); page.markAll(); }

// "once" mixers change each spot only once per drag; the others build up.
export const MINI = {
  twirl: ['Twirl'], bulge: ['Magnify'], smear: ['Smear'], blur: ['Blur'], scatter: ['Scatter'],
  blocks: ['Blocks', 1], opposite: ['Opposites', 1], hue: ['New colors', 1], sketch: ['Sketch', 1], shade: ['Darken'],
  untwirl: ['Twirl back'], pinch: ['Pinch'], ripple: ['Ripple'], melt: ['Drip down'], bright: ['Lighten'], vivid: ['More vivid'], fade: ['Wash out'],
  split: ['Split colors', 1], solar: ['Burnt film', 1], steps: ['Few shades', 1], heat: ['Heat camera', 1], crystal: ['Crystals', 1], dots: ['Newsprint', 1], fold: ['Mirror', 1]
};
export function mini(page, kind, x, y, r, dx, dy, u, { strength = 1, detail = 1 } = {}) {
  setTurn(1.2 * strength);
  const { w, h, data: d, base: b } = page;
  const x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r)), x1 = Math.min(w - 1, Math.ceil(x + r)), y1 = Math.min(h - 1, Math.ceil(y + r));
  if (x1 < x0 || y1 < y0) return;
  const W = x1 - x0 + 1, H = y1 - y0 + 1, once = MINI[kind][1], old = new Uint8ClampedArray(W * H * 4);
  for (let j = 0; j < H; j++) old.set(d.subarray(((y0 + j) * w + x0) * 4, ((y0 + j) * w + x1 + 1) * 4), j * W * 4);
  const film = !page.solid; if (film) for (let i = 0; i < old.length; i += 4) for (let k = 0; k < 3; k++) old[i + k] = old[i + k] * old[i + 3] / 255;     // color x amount
  const o = [0, 0, 0], s = Math.max(2, PIXEL * u), v4 = [0, 0, 0, 0];
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
    const ex = px - x, ey = py - y, q = Math.hypot(ex, ey) / r;
    if (q >= 1) continue;
    const i = (py * w + px) * 4, f = smooth(1 - q);     // strongest in the middle
    if (once) {
      let k = i;
      if (kind === 'blocks') k = (clamp((Math.floor(py / s) + .5) * s | 0, 0, h - 1) * w + clamp((Math.floor(px / s) + .5) * s | 0, 0, w - 1)) * 4;
      if (kind === 'crystal') { const S = Math.max(3, 14 * u * detail), I = Math.floor(px / S), J = Math.floor(py / S); let best = 1e9; for (let n = -1; n < 2; n++) for (let m = -1; m < 2; m++) { const X = (I + m + .1 + .8 * hash2(I + m, J + n)) * S, Y = (J + n + .1 + .8 * hash2(J + n, I + m + 50)) * S, D = (px - X) ** 2 + (py - Y) ** 2; if (D < best) { best = D; k = (clamp(Y | 0, 0, h - 1) * w + clamp(X | 0, 0, w - 1)) * 4; } } }
      if (kind === 'fold') k = (py * w + clamp(Math.round(2 * (page.foldX ??= x) - px), 0, w - 1)) * 4;      // the line of the mirror is where the drag began
      o[0] = b[k]; o[1] = b[k + 1]; o[2] = b[k + 2];
      if (kind === 'opposite') invert(o); else if (kind === 'hue') hue(o); else if (kind === 'sketch') o[0] = o[1] = o[2] = sketch(b, w, i, strength);
      else if (kind === 'split') { const m = Math.max(1, Math.round(5 * u * strength)), a = (py * w + Math.max(0, px - m)) * 4, c = (py * w + Math.min(w - 1, px + m)) * 4; if (b[a + 3] > 128) o[0] = b[a]; if (b[c + 3] > 128) o[2] = b[c + 2]; }
      else if (kind === 'solar') { for (let n = 0; n < 3; n++) o[n] = o[n] > 127 ? (255 - o[n]) * 2 : o[n] * 2; } else if (kind === 'steps') { const n = Math.max(1, Math.round(4 / strength)); for (let c = 0; c < 3; c++) o[c] = Math.round(o[c] / 255 * n) / n * 255; }
      else if (kind === 'heat') { const c = pick(HEAT, 1 - lum(o) / 255); o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; } else if (kind === 'dots') { const S = Math.max(3, 5 * u * detail), X = mod(px, S) / S - .5, Y = mod(py, S) / S - .5, on = Math.hypot(X, Y) < .72 * Math.sqrt(1 - lum(o) / 255); o[0] = o[1] = on ? 34 : 250; o[2] = on ? 40 : 244; }
      if (page.solid) page.cover(px, py, Math.min(1, (1 - q) * r), o, 1);
      else {             // film: recolor the paint that is there, but add none
        const c = Math.min(1, (1 - q) * r), t = py * w + px, m = Math.round(c * 255); if (m <= page.mask[t]) continue; page.mask[t] = m;
        const a0 = b[i + 3], a1 = kind === 'blocks' || kind === 'crystal' || kind === 'fold' ? b[k + 3] : a0, a = lerp(a0, a1, c); if (a > 0) for (let n = 0; n < 3; n++) d[i + n] = (b[i + n] * a0 * (1 - c) + o[n] * a1 * c) / a; d[i + 3] = a;
      }
      continue;
    }
    let sx = px, sy = py;
    if (kind === 'twirl' || kind === 'untwirl') { const a = .22 * strength * f * (kind === 'twirl' ? 1 : -1), c = Math.cos(a), n = Math.sin(a); sx = x + ex * c - ey * n; sy = y + ex * n + ey * c; }
    if (kind === 'bulge') { const k = 1 - Math.min(.9, .1 * strength) * f; sx = x + ex * k; sy = y + ey * k; }
    if (kind === 'pinch') { const k = 1 + Math.min(.9, .1 * strength) * f; sx = x + ex * k; sy = y + ey * k; }
    if (kind === 'ripple') { const m = 1.6 * u * strength * f; sx = px + m * Math.sin(py / u / (3 * detail)); sy = py + m * Math.sin(px / u / (3 * detail)); }
    if (kind === 'melt') sy = py - 5 * u * strength * f * noise2(px / (5 * u * detail), 7);
    if (kind === 'smear') { const m = Math.min(1.4, strength) * f; sx = px - dx * m; sy = py - dy * m; }
    if (kind === 'scatter') { const a = Math.random() * TAU, m = 7 * u * strength * detail * f; sx = px + m * Math.cos(a); sy = py + m * Math.sin(a); }
    sx = clamp(sx, x0, x1 - .001) - x0; sy = clamp(sy, y0, y1 - .001) - y0;
    const xi = sx | 0, yi = sy | 0, a = sx - xi, c = sy - yi, k0 = (yi * W + xi) * 4, k1 = k0 + (xi < W - 1 ? 4 : 0), dn = yi < H - 1 ? W * 4 : 0;
    for (let k = film ? 3 : 2; k >= 0; k--) {
      let v = lerp(lerp(old[k0 + k], old[k1 + k], a), lerp(old[k0 + dn + k], old[k1 + dn + k], a), c);
      if (kind === 'blur') { const g = Math.max(1, 1.6 * u * detail | 0), X = px - x0, Y = py - y0, at = (m, n) => old[(clamp(Y + n, 0, H - 1) * W + clamp(X + m, 0, W - 1)) * 4 + k];
        v = lerp(v, (at(-g, 0) + at(g, 0) + at(0, -g) + at(0, g) + v) / 5, Math.min(1, f * strength)); }
      if (k < 3 && (kind === 'shade' || kind === 'bright' || kind === 'vivid' || kind === 'fade')) {      // on film these are colors x amount, so white is the amount
        const top = film ? old[(((py - y0) * W) + px - x0) * 4 + 3] : 255, j = ((py - y0) * W + px - x0) * 4, l = .3 * old[j] + .59 * old[j + 1] + .11 * old[j + 2], g = Math.min(.9, (kind === 'shade' ? .04 : .06) * strength) * f;
        v = kind === 'shade' ? v * (1 - g) : kind === 'bright' ? v + (top - v) * g : kind === 'vivid' ? clamp(l + (v - l) * (1 + g * 1.6), 0, top) : v + (l * .5 + top * .5 - v) * g; }
      if (film) v4[k] = v; else d[i + k] = v;
    }
    if (film) { const a = v4[3]; if (a > .5) for (let k = 0; k < 3; k++) d[i + k] = v4[k] * 255 / a; d[i + 3] = a; }
  }
  page.mark(x0, y0, x1, y1);
}
