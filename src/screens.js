// screens.js - the lo-fi menus, and the dither patterns behind them.
export const LOOKS = { full: 'All colors', web: '216 web colors', crush: 'Crushed colors', sixteen: '16 earthy colors', eight: '8 loud colors', four: '4 pocket greens', grays: '4 grays', ink: 'My two colors', amber: 'Amber screen', two: 'Black and white' };
export const SCREENS = { usual: 'Classic grid', coarse: 'Coarse grid', fine: 'Fine grid', dots: 'Newspaper dots', diamond: 'Diamonds', lines: 'Lines', upright: 'Upright lines', slant: 'Slanted lines', cross: 'Cross-hatch', bricks: 'Bricks', even: 'Even grain', rough: 'Rough grain' };
export const BLURS = { soft: 'Soft', side: 'Sideways', tall: 'Up and down', zoom: 'Rushing outward', spin: 'Spinning', glow: 'Glow', bleed: 'Ink bleed' };
export const BLUR_AT = { before: 'Under it', after: 'Over it' };

// BAYER MATRIX. A table of thresholds, arranged so that the first n of them are
// spread as evenly as possible for every n. Each size is built from the one before:
//   M(2n) = | 4M      4M + 2 |      0  8  2 10
//           | 4M + 3  4M + 1 |     12  4 14  6   ...
const bayer = n => { let m = [0], s = 1; for (; s < n; s *= 2) { const o = []; for (let y = 0; y < 2 * s; y++) for (let x = 0; x < 2 * s; x++) o.push(4 * m[(y % s) * s + x % s] + [[0, 2], [3, 1]][y / s | 0][x / s | 0]); m = o; } return m; };
export const BAYER = bayer(4);

// A DITHER PATTERN IS A TABLE OF THRESHOLDS. A printer with only black ink makes gray
// by leaving some dots white. Which ones? Compare each spot with its own threshold:
//
//   gray .5   against   .1 .6 .3 .9   gives   1 0 1 0      brighter than it: white
//
// So the ORDER in which spots turn white is the whole look. Scattered order gives a
// fine grid, an order that grows from a center gives newspaper dots, and an order by
// rows gives lines. Every pattern below is only that order. Rounding to the nearest
// ink without a table would turn a smooth sky into a few flat bands.
export const SIDE = 32, CELLS = SIDE * SIDE;      // every pattern repeats inside 32 x 32

// Rank the spots by f, smallest first, then spread the ranks over 0..1. Ranking makes
// every pattern use all levels equally, so none makes the picture darker. Ties are
// broken by a Bayer table, which keeps the growing edge tidy.
const tie = bayer(SIDE);
function byOrder(f, n) {      // n: the pattern's own period
  const v = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) v.push([f(x, y) + tie[y * SIDE + x] * 1e-6, y * n + x]);
  const out = new Float64Array(n * n); v.sort((a, b) => a[0] - b[0]).forEach(([, i], r) => out[i] = (r + .5) / (n * n)); return (x, y) => out[(y % n) * n + x % n];
}
const TAU = Math.PI * 2, wave = v => Math.cos(v * TAU);
const grid = n => { const m = bayer(n); return (x, y) => (m[(y % n) * n + x % n] + .5) / (n * n); };

// EVEN GRAIN ("blue noise"): looks random but has no clumps and no holes. Place the
// spots one at a time, each time in the emptiest place. Every placed spot adds a soft
// hill of height e^(-d^2 / 4.5) around it; the lowest point left is the emptiest.
// Plain random numbers clump, which the eye reads as dirt.
function evenGrain() {
  const hill = new Float64Array(CELLS), out = new Float64Array(CELLS), used = new Uint8Array(CELLS), bump = new Float64Array(CELLS);
  for (let i = 0; i < CELLS; i++) { const x = i % SIDE, y = i / SIDE | 0, dx = Math.min(x, SIDE - x), dy = Math.min(y, SIDE - y); bump[i] = Math.exp(-(dx * dx + dy * dy) / 4.5); hill[i] = tie[i] * 1e-9; }
  for (let r = 0, at = 5; r < CELLS; r++) {
    out[at] = (r + .5) / CELLS; used[at] = 1; const ax = at % SIDE, ay = at / SIDE | 0; let low = Infinity, next = 0;
    for (let i = 0; i < CELLS; i++) { hill[i] += bump[((i / SIDE | 0) - ay & 31) * SIDE + ((i % SIDE) - ax & 31)]; if (!used[i] && hill[i] < low) { low = hill[i]; next = i; } }
    at = next;
  }
  return (x, y) => out[(y & 31) * SIDE + (x & 31)];
}
const roughGrain = () => { let s = 7; return byOrder(() => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 1, SIDE); };

const MAKE = {
  usual: () => grid(4), coarse: () => grid(2), fine: () => grid(8),
  // Dots on a grid turned 45 degrees, as in newspapers: two waves multiplied would
  // give a checker of dots, two waves added give round dots that meet at the corners.
  dots: () => byOrder((x, y) => wave((x + .5) / 8) + wave((y + .5) / 8), 8),
  diamond: () => byOrder((x, y) => -Math.abs((x + .5) % 8 - 4) - Math.abs((y + .5) % 8 - 4), 8),
  lines: () => byOrder((x, y) => [0, 2, 3, 1][y % 4], 4), upright: () => byOrder((x, y) => [0, 2, 3, 1][x % 4], 4),
  slant: () => byOrder((x, y) => [0, 2, 3, 1][(x + y) % 4], 4),
  cross: () => byOrder((x, y) => Math.max(wave((x + y) / 8), wave((x - y) / 8)), 8),
  bricks: () => byOrder((x, y) => y % 4 === 0 ? 2 : (x + (y >> 2 & 1) * 4) % 8 === 0 ? 2 : -Math.abs(y % 4 - 2), 8),
  even: evenGrain, rough: roughGrain
};
// The finished table as bytes. shapes.js sends the same bytes to the graphics card, so
// the moving and the frozen picture use exactly the same thresholds.
const made = {};
export const tableOf = name => made[name] ??= (() => { const f = (MAKE[name] || MAKE.usual)(), t = new Uint8Array(CELLS); for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) t[y * SIDE + x] = Math.round(f(x, y) * 255); return t; })();
