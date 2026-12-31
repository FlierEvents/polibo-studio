// brushes.js - how each tool lays paint. `g` is the Studio from game.js: it owns
// the page, the colors, the settings and the lists of moving paint.
// Sizes named r are in page pixels; g.u converts units to pixels.
import { C, goldenColor, PALETTE, shade, tint } from './colors.js';
import { artBitmap, rim } from './art.js';
import { PAPERS } from './patterns.js';
import { bitmap, capsuleCover, over, polyCover, sample } from './raster.js';
import { eachOut, eachPrint, heading, layTip, mapOf, outAt, tipOf } from './tips.js';
import { BLENDS, MIXES } from './blend.js';
import { mini } from './mixers.js';
import { clamp, hash2, lerp, mod, noise2, rotate, smooth, sunflower, TAU, thrown } from './math.js';

// --- Pencil, chalk, crayon, marker ------------------------------------------
// `dry` says how much paint sticks where the paper's bump height is p (0..1).
export const MEDIA = {
  pencil: { label: 'Pencil', width: .5, dry: p => .62 + .38 * p },
  chalk: { label: 'Chalk', width: 1.1, dry: (p, x, y) => clamp(1.5 * p * (.45 + .75 * hash2(x, y)) - .18) },
  crayon: { label: 'Crayon', width: .9, dry: (p, x, y) => clamp(.25 + .5 * p + .55 * noise2(x * .55, y * .55) - .12) },
  marker: { label: 'Marker', width: 1, dry: p => .9 + .1 * p }
};
export const STYLES = { solid: 'Solid', fuzzy: 'Fuzzy', glass: 'See-through' };

// How high the paper's surface is at this pixel. The page is finer on a big
// screen, so divide by the scale first or the grain would shrink.
export const paperAt = (g, x, y) => { const k = Math.max(1, Math.round(g.u * .75)); return PAPERS[g.paper](x / k | 0, y / k | 0); };

function inkPut(g, o, col = g.color) {
  const m = MEDIA[o.medium], opacity = (o.style === 'glass' ? .4 : 1) * (o.opacity ?? 1), grit = o.grain ?? 1, k = Math.max(1, Math.round(g.u * .75));
  const dry = (x, y) => clamp(1 + (m.dry(clamp(paperAt(g, x, y)), x / k | 0, y / k | 0) - 1) * grit), at = typeof col === 'function' ? col : null;
  return (x, y, c) => { if (c >= 1 && !g.page.first(y * g.w + x)) return; g.page.cover(x, y, g.settings.grain ? c * dry(x, y) : c, at ? at(x, y) : col, opacity); };
}
// `run` is how far this stroke has come. The color modes need it to know where
// they are in their loop. Returns the new length.
export function drawLine(g, pts, r, o, run = 0, tip = null, st = {}) {
  const m = MEDIA[o.medium], many = g.colorMode && g.colorMode !== 'mine' && !o.plain; r *= m.width;
  if (many) pts = chop(pts, 4 * g.u);         // short bits, so the color can change along a long line
  let put = inkPut(g, o);
  const soft = Math.max(1, o.style === 'fuzzy' ? r * 1.6 : 1, (o.soft || 0) * r * 2), rr = o.style === 'fuzzy' ? r * 1.25 : r;
  if (pts.length === 1) pts = [pts[0], pts[0]];
  if (tip) {
    const fade = clamp(Math.max(o.style === 'fuzzy' ? .8 : 0, o.soft || 0));
    for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], was = run; if (many) { run += Math.hypot(b[0] - a[0], b[1] - a[1]); put = inkPut(g, o, g.colorAt(run, ...b)); } layTip(g, st, tip, a, b, rr, fade, put, many && ((x, y, z, t, far) => inkPut(g, o, g.colorAt(was + far, x, y)))); }
    return run;
  }
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    if (many) { run += Math.hypot(bx - ax, by - ay); put = inkPut(g, o, g.colorAt(run, bx, by)); }
    capsuleCover(ax, ay, bx, by, rr, soft, g.w, g.h, put);
    g.page.mark(Math.min(ax, bx) - rr - 2, Math.min(ay, by) - rr - 2, Math.max(ax, bx) + rr + 2, Math.max(ay, by) + rr + 2);
  }
  return run;
}
const chop = (pts, step) => { const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } return out; };
export function drawFill(g, pts, o) {
  const x0 = Math.min(...pts.map(p => p[0])), many = g.colorMode && g.colorMode !== 'mine';
  polyCover(pts, g.w, g.h, inkPut(g, o, many ? (x, y) => g.colorAt(x - x0, x, y) : g.color));
  g.page.mark(Math.min(...pts.map(p => p[0])) - 1, Math.min(...pts.map(p => p[1])) - 1, Math.max(...pts.map(p => p[0])) + 1, Math.max(...pts.map(p => p[1])) + 1);
}

// How soft the brush is, 0 to 1. Soft hairs fade toward their sides, and the outer hairs of
// a brush lay less paint than those in the middle: thin() is their share.
const softNow = g => g.tool === 'brush' ? g.adv.brush.soft : 0;
const thin = (g, x, y) => 1 - .9 * softNow(g) * Math.min(1, x * x + y * y);
// A line in any color, painted straight on, for brushes that mix many colors.
export function rawLine(g, ax, ay, bx, by, r, col, a = 1) {
  const p = g.page, d = p.data, w = g.w, [R, G, B] = col;
  // Inside, solid paint is one color: work out the first pixel and repeat it along the row.
  capsuleCover(ax, ay, bx, by, r, Math.max(1, softNow(g) * r * 2), w, g.h, (x, y, c) => over(d, (y * w + x) * 4, R, G, B, c * a),
    (y, l, e) => { const i = y * w + l, n = y * w + e; if (a >= 1) { over(d, i * 4, R, G, B, 1); p.ints.fill(p.ints[i], i, n + 1); } else for (let j = i; j <= n; j++) over(d, j * 4, R, G, B, a); });
  p.mark(Math.min(ax, bx) - r - 2, Math.min(ay, by) - r - 2, Math.max(ax, bx) + r + 2, Math.max(ay, by) + r + 2);
}
// Let paint build up: each pass covers part of what is still uncovered, so the
// cover creeps toward full and never jumps past it (exponential approach).
const soak = (g, x, y, c, col, opacity) => { const m = g.page.mask[y * g.w + x] / 255; g.page.cover(x, y, m + (1 - m) * c, col, opacity); };
// The same for the round tip, straight onto page p, skipping what is already full.
const soakAt = (p, x, y, c, col, opacity) => { const m = p.mask[y * p.w + x]; if (m < 255) p.cover(x, y, m / 255 + (1 - m / 255) * c, col, opacity); };
// Visit every pixel within R of the middle, row by row: f(x, y, how far right, how far down).
function inRound(w, h, cx, cy, R, f) {
  for (let y = Math.max(0, Math.ceil(cy - R - .5)), y1 = Math.min(h - 1, Math.floor(cy + R - .5)); y <= y1; y++) {
    const dy = y + .5 - cy, half = Math.sqrt(R * R - dy * dy); for (let x = Math.max(0, Math.ceil(cx - half - .5)), x1 = Math.min(w - 1, Math.floor(cx + half - .5)); x <= x1; x++) f(x, y, x + .5 - cx, dy);
  }
}
const every = (st, len, gap, f) => { gap /= st.amount ?? 1; st.left = (st.left ?? 0) + len; while (st.left >= gap) { st.left -= gap; f(1 - st.left / Math.max(len, 1e-6)); } };
// A big brush has more hairs, not fatter ones. Hairs share out the area, so four times as
// many need half the thickness each.
const hairs = (g, r) => clamp(r / (22 * g.u), 1, 5);
const bristles = (g, st, n, r) => (n = Math.max(3, Math.round(n * (st.amount ?? 1) * hairs(g, r))), st.b ??= places(g.tip, n).map(([x, y]) => [x, y, .78 + .4 * g.rand(), g.rand()]));
// Where the hairs stand: evenly over a disc, or only inside the tip's shape.
function places(tip, n) { if (!tip) return Array.from({ length: n }, (_, i) => sunflower(i, n)); const m = mapOf(tip), all = Array.from({ length: 900 }, (_, i) => sunflower(i, 900)).filter(p => outAt(m, ...p) < .96); return all.length <= n ? all : Array.from({ length: n }, (_, i) => all[i * all.length / n | 0]); }
// A hair's path for this bit of the stroke. With a turning tip it swings round too.
const turnOf = (g, st, a, b, r) => { const t = g.tip; if (!t) return [0, 0]; const was = t.turn + (t.follow ? st.ang ?? Math.atan2(b[1] - a[1], b[0] - a[0]) : 0); return [was, t.turn + (t.follow ? heading(st, a, b, r) : 0)]; };
const hair = (a, b, x, y, r, [t0, t1]) => { const p = t0 || t1 ? rotate(x * r, y * r, t0) : [x * r, y * r], q = t0 === t1 ? p : rotate(x * r, y * r, t1); return [a[0] + p[0], a[1] + p[1], b[0] + q[0], b[1] + q[1]]; };
// PRINTS OF A HAIRY BRUSH. Set down and lifted, hairs leave short parallel streaks. `tone`
// gives the color of streak number k, or null where that hair was dry.
const streaky = (g, st, a, b, r, tone, opacity) => layTip(g, st, g.tip, a, b, r, softNow(g), null, (x, y, z, ang) => { const c = Math.cos(ang), s = Math.sin(ang), wide = Math.max(1.2 * g.u, z * .09), seed = g.rand() * 1e4 | 0; return (px, py, v) => { const k = Math.floor(((py - y) * c - (px - x) * s) / wide), col = tone(k + seed, px, py); if (col) g.page.cover(px, py, v, col, opacity); }; });
// A sponge's mark: slow noise n cut off at a height that rises toward the rim (d = 1).
const blot = (g, n, d) => { const k = softNow(g); return clamp((n - .38 - .35 * d ** 4 - .3 * k * d * d) * 6 * (1 - .7 * k)); };
// An airbrush's puff at q = distance squared: a steep hill, or when soft a low and wide one.
const puff = (g, q) => lerp(Math.exp(-3.5 * q), .5 * (1 - q / 1.62), softNow(g));
// Soft dabs along the stroke for the wet brushes. f(cx, cy, turn, size, strength).
const dabs = (g, st, a, b, r, gap, f) => { const t = g.tip, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (t?.follow && st.ang === undefined && l < .01 && !st.tap) return; const ang = t ? t.turn + (t.follow ? heading(st, a, b, r) : 0) : 0; if (t?.prints) return eachPrint(g, st, t, a, b, r, (x, y, z) => f(x, y, ang, z, 5)); every(st, l || gap, gap, q => f(lerp(a[0], b[0], q), lerp(a[1], b[1], q), ang, r, 1)); };
// A patch of slow noise, worked out coarsely and read in between. Asking the noise for
// every pixel of a brush 800 pixels wide would take a tenth of a second per dab.
const NN = 65, noises = (k, s) => { const m = new Float32Array(NN * NN); for (let j = 0; j < NN; j++) for (let i = 0; i < NN; i++) m[j * NN + i] = noise2((i / (NN - 1) * 3 - 1.5) * k + s, (j / (NN - 1) * 3 - 1.5) * k); return m; };
const patch = (k, s) => { const m = noises(k, s); return (x, y) => { const u = clamp((x + 1.5) / 3) * (NN - 1.001), v = clamp((y + 1.5) / 3) * (NN - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, n = j * NN + i; return (m[n] * (1 - a) + m[n + 1] * a) * (1 - b) + (m[n + NN] * (1 - a) + m[n + NN + 1] * a) * b; }; };
// ONE ROUND PUDDLE OF WATERCOLOR, radius r. It covers up to half a million pixels, so every
// step here is written out: the noise between two grid rows is mixed once per row, and what
// is left for each pixel is one step along it, then the sums of page.cover() for solid paper.
// A row has its own function because browsers speed up a function that is called often much
// sooner than one long loop. In one piece, the first few dabs took 50 ms on Safari's engine.
function puddle(p, cx, cy, r, k, col, opacity, seed) {
  const m = noises(1.6, seed), row = new Float32Array(NN), far = r * 1.35, step = (NN - 1.001) / 3 / r, mid = (NN - 1.001) / 2;
  for (let y = Math.max(0, Math.ceil(cy - far - .5)), y1 = Math.min(p.h - 1, Math.floor(cy + far - .5)); y <= y1; y++) {
    const dy = y + .5 - cy, half = Math.sqrt(far * far - dy * dy), v = mid + dy * step, j = v | 0, t = v - j; for (let i = 0; i < NN; i++) row[i] = m[j * NN + i] * (1 - t) + m[j * NN + NN + i] * t;
    puddleRow(p, y, Math.max(0, Math.ceil(cx - half - .5)), Math.min(p.w - 1, Math.floor(cx + half - .5)), cx, dy * dy, 1 / (r * r), row, mid, step, k, col, opacity);
  }
}
function puddleRow(p, y, x0, x1, cx, dy2, rr, row, mid, step, k, col, opacity) {
  const { w, data: d, base: b, mask } = p, R = col[0], G = col[1], B = col[2], most = .16 * (1 - k);
  for (let x = x0; x <= x1; x++) {
    const at = y * w + x, was = mask[at]; if (was === 255) continue;
    const dx = x + .5 - cx, u = mid + dx * step, i = u | 0, edge = .8 + .55 * (row[i] + (row[i + 1] - row[i]) * (u - i)), q = (dx * dx + dy2) * rr / (edge * edge); if (q >= 1) continue;
    const now = was + (255 - was) * (.07 * (1 - k * q) + most * q * q * q) + .5 | 0; if (now <= was) continue;
    const o = at * 4; if (b[o + 3] < 255) { p.cover(x, y, now / 255, col, opacity); continue; }
    mask[at] = now; const a = now / 255 * opacity; d[o] = b[o] + (R - b[o]) * a; d[o + 1] = b[o + 1] + (G - b[o + 1]) * a; d[o + 2] = b[o + 2] + (B - b[o + 2]) * a;
  }
}
const DISC = { key: 'disc', polys: [Array.from({ length: 48 }, (_, i) => [Math.cos(i * TAU / 48), Math.sin(i * TAU / 48)])] }, HUGE = 60;      // wider than this many pixels, take the quick way

// --- Paintbrush: realistic ---------------------------------------------------
// Each brush gets (g, st, a, b, r): st is private to the stroke, a-b the newest bit.
export const REAL = {
  // The plain one: a single color, even all through, with an edge that fades a little. Less
  // paint is see-through, and more paint fills the edge up.
  soft: { label: 'Soft', seg(g, st, a, b, r) {
    const m = st.amount ?? 1, fade = (.5 + .5 * softNow(g)) / Math.max(1, m), put = (x, y, c) => g.page.cover(x, y, c, g.color, Math.min(1, m)); if (g.tip) return layTip(g, st, g.tip, a, b, r, fade, put);
    capsuleCover(...a, ...b, r, Math.max(1, r * fade), g.w, g.h, put);
    g.page.mark(Math.min(a[0], b[0]) - r - 2, Math.min(a[1], b[1]) - r - 2, Math.max(a[0], b[0]) + r + 2, Math.max(a[1], b[1]) + r + 2); } },
  house: { label: 'House paint', seg(g, st, a, b, r) {
    if (g.tip?.prints) return streaky(g, st, a, b, r, k => shade(g.color, .78 + .4 * hash2(k, 5)), 1);
    const T = turnOf(g, st, a, b, r), w = r * .13 / Math.sqrt(hairs(g, r)) + .4; for (const [x, y, k] of bristles(g, st, 34, r)) rawLine(g, ...hair(a, b, x, y, r, T), w, shade(g.color, k), thin(g, x, y)); } },
  oil: { label: 'Oil', seg(g, st, a, b, r) {
    if (g.tip?.prints) return streaky(g, st, a, b, r, k => shade(g.color, .85 + .2 * hash2(k, 9)), .85);
    const T = turnOf(g, st, a, b, r), W = r * .17 / Math.sqrt(hairs(g, r)) + .4;
    // Each bristle carries its own color and picks up a little of what it crosses.
    for (const q of bristles(g, st, 26, r)) {
      const [x, y, k] = q, path = hair(a, b, x, y, r, T), px = clamp(path[2] | 0, 0, g.w - 1), py = clamp(path[3] | 0, 0, g.h - 1), i = (py * g.w + px) * 4, d = g.page.base;
      q[4] ??= shade(g.color, .85 + k * .15); if (g.colorMode !== 'mine') q[4] = q[4].map((v, j) => lerp(v, g.color[j], .25));
      const wet = Math.min(.12, Math.hypot(b[0] - a[0], b[1] - a[1]) / (r * 40));
      if (d[i + 3] > 9 && d[i] + d[i + 1] + d[i + 2] < 750) q[4] = q[4].map((v, j) => lerp(v, d[i + j], wet * 4));
      rawLine(g, ...path, W, q[4], .8 * thin(g, x, y));
    } } },
  water: { label: 'Watercolor', seg(g, st, a, b, r) {
    if (g.tip) return dabs(g, st, a, b, r, r * .3, (cx, cy, ang, z, strong) => {
      const n = patch(1.6, g.rand() * 99), k = softNow(g); eachOut(g.tip, cx, cy, z, ang, g.w, g.h, (x, y, d, lx, ly) => { const e = d / (.8 + .55 * n(lx, ly)); if (e < 1) soak(g, x, y, Math.min(.8, (.07 * (1 - k * e * e) + .16 * (1 - k) * e ** 6) * strong), g.color, .62); }, 1.35); const R = z * 1.5; g.page.mark(cx - R, cy - R, cx + R, cy + R); });
    if (r > HUGE) return dabs(g, st, a, b, r, r * .3, (cx, cy) => { puddle(g.page, cx, cy, r, softNow(g), g.color, .62, g.rand() * 99); const R = r * 1.35 + 1; g.page.mark(cx - R, cy - R, cx + R, cy + R); });
    every(st, Math.hypot(b[0] - a[0], b[1] - a[1]) || r * .3, r * .3, t => {
      const cx = lerp(a[0], b[0], t), cy = lerp(a[1], b[1], t), s = g.rand() * 99;
      // A puddle's edge: a circle whose radius is wobbled by smooth noise.
      const R = r * 1.4, X = Math.ceil(R), k = softNow(g);
      for (let y = -X; y <= X; y++) for (let x = -X; x <= X; x++) {
        const px = cx + x | 0, py = cy + y | 0; if (px < 0 || py < 0 || px >= g.w || py >= g.h) continue;
        const d = Math.hypot(x, y) / (r * (.8 + .55 * noise2(x / r * 1.6 + s, y / r * 1.6)));
        if (d < 1) soak(g, px, py, .07 * (1 - k * d * d) + .16 * (1 - k) * d ** 6, g.color, .62);
      }
      g.page.mark(cx - R - 1, cy - R - 1, cx + R + 1, cy + R + 1);
    }); } },
  nib: { label: 'Ink nib', seg(g, st, a, b, r) {
    // A flat nib held at 45 degrees sweeps a parallelogram. It is wide when you
    // move across the nib and hair-thin along it: that is calligraphy.
    if (g.tip || softNow(g)) return layTip(g, st, g.tip || tipOf('slash'), a, b, g.tip ? r : r * 1.13, softNow(g), (x, y, c) => g.page.cover(x, y, c, g.color, 1));
    const n = r * .8, put = (x, y, c) => g.page.cover(x, y, c, g.color, 1);
    polyCover([[a[0] - n, a[1] + n], [a[0] + n, a[1] - n], [b[0] + n, b[1] - n], [b[0] - n, b[1] + n]], g.w, g.h, put);
    capsuleCover(b[0] - n, b[1] + n, b[0] + n, b[1] - n, .7 * g.u, 1, g.w, g.h, put);
    g.page.mark(Math.min(a[0], b[0]) - n - 3, Math.min(a[1], b[1]) - n - 3, Math.max(a[0], b[0]) + n + 3, Math.max(a[1], b[1]) + n + 3); } },
  dry: { label: 'Dry brush', seg(g, st, a, b, r) {
    if (g.tip?.prints) return streaky(g, st, a, b, r, (k, x, y) => hash2(k, 3) > .3 && paperAt(g, x, y) + hash2(x, y) * .5 > .5 ? g.color : null, .9);
    const T = turnOf(g, st, a, b, r), W = r * .035 / Math.sqrt(hairs(g, r)) + .3;
    st.dry = (st.dry ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1]) / (g.u * 700 * Math.max(1, r / (40 * g.u)));   // runs out of paint
    const p = g.page, col = g.color; for (const [x, y, , k] of bristles(g, st, 60, r)) if (k > st.dry) { const share = thin(g, x, y); capsuleCover(...hair(a, b, x, y, r, T), W, Math.max(1, softNow(g) * W * 2), g.w, g.h,
      // Look at the paper only where this hair would add paint: hairs overlap a lot.
      (px, py, c) => Math.round(c * share * 255) > p.mask[py * p.w + px] && paperAt(g, px, py) + hash2(px, py) * .5 > .62 && p.cover(px, py, c * share, col, .9)); }
    g.page.mark(Math.min(a[0], b[0]) - r - 2, Math.min(a[1], b[1]) - r - 2, Math.max(a[0], b[0]) + r + 2, Math.max(a[1], b[1]) + r + 2); } },
  sponge: { label: 'Sponge', seg(g, st, a, b, r) {
    if (g.tip || r > HUGE) return dabs(g, st, a, b, r, r * .9, (cx, cy, ang, z) => { const n = patch(Math.min(16, 5 * Math.sqrt(Math.max(1, z / HUGE))), g.rand() * 99);
      eachOut(g.tip || DISC, cx, cy, z, ang, g.w, g.h, (x, y, d, lx, ly) => g.page.cover(x, y, blot(g, n(lx, ly), d), g.color, .85)); g.page.mark(cx - z - 1, cy - z - 1, cx + z + 1, cy + z + 1); });
    every(st, Math.hypot(b[0] - a[0], b[1] - a[1]) || r, r * .9, t => {
      const cx = lerp(a[0], b[0], t), cy = lerp(a[1], b[1], t), s = g.rand() * 99, k = 5 / r, X = Math.ceil(r);
      for (let y = -X; y <= X; y++) for (let x = -X; x <= X; x++) { const px = cx + x | 0, py = cy + y | 0, d = Math.hypot(x, y) / r;
        if (px >= 0 && py >= 0 && px < g.w && py < g.h && d < 1) g.page.cover(px, py, blot(g, noise2(x * k + s, y * k + s), d), g.color, .85); }
      g.page.mark(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1);
    }); } },
  air: { label: 'Airbrush', seg(g, st, a, b, r) {
    if (g.tip) return dabs(g, st, a, b, r, r * .2, (cx, cy, ang, z, strong) => { eachOut(g.tip, cx, cy, z, ang, g.w, g.h, (x, y, d) => soak(g, x, y, Math.min(.9, .16 * strong * puff(g, d * d)), g.color, 1), 1.27); const R = z * 1.5; g.page.mark(cx - R, cy - R, cx + R, cy + R); });
    // A round puff depends only on the distance, so work the hill out once, in 1024 steps.
    const N = 1024, hill = Float32Array.from({ length: N + 1 }, (_, i) => .16 * puff(g, (i + .5) / N * 1.6)), R = r * Math.sqrt(1.6), s = N / (R * R), p = g.page, col = g.color;
    every(st, Math.hypot(b[0] - a[0], b[1] - a[1]) || r * .2, r * .2, t => {
      const cx = lerp(a[0], b[0], t), cy = lerp(a[1], b[1], t);
      inRound(g.w, g.h, cx, cy, R, (x, y, dx, dy) => soakAt(p, x, y, hill[(dx * dx + dy * dy) * s | 0], col, 1));
      p.mark(cx - R - 1, cy - R - 1, cx + R + 1, cy + R + 1);
    }); } }
};

// --- Paintbrush: wacky -------------------------------------------------------
// These leave "actors" behind: little workers that keep painting for a moment
// after the brush has passed. step(dt) returns false when the worker is done.
export const WACKY = {
  abc: { label: 'ABC text', seg(g, st, a, b, r) {
    every(st, Math.hypot(b[0] - a[0], b[1] - a[1]) || r * 2, Math.max(8 * g.u, r * 1.7), t => {
      const text = [...(g.opts.brush.words || 'ABC')], ch = text[mod(st.n = (st.n ?? -1) + 1, text.length)];
      if (ch === ' ') return;
      const bmp = g.services.text({ text: ch, size: Math.max(14 * g.u, r * 2.6), color: goldenColor(st.n), bold: true, font: 'system-ui' });
      g.sprite({ bmp, x: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t), w: bmp.w, h: bmp.h, rot: (g.rand() - .5) * .5, ttl: .45, move: 'pop' });
    }); } },
  vines: { label: 'Vines', seg(g, st, a, b, r) {
    const stem = g.colorMode === 'mine' ? C.moss : g.color; rawLine(g, ...a, ...b, r * .22 + .8, shade(stem, .85));
    every(st, Math.hypot(b[0] - a[0], b[1] - a[1]), 16 * g.u, t => {
      // A curl: walk forward while turning a little more each step. Curvature that
      // grows steadily with distance draws a spiral (an Euler spiral).
      let x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), n = 0, turn = (st.flip = !st.flip) ? 1 : -1;
      let dir = Math.atan2(b[1] - a[1], b[0] - a[0]) + turn * 1.1;
      const len = g.adv.brush.reach * (26 + 22 * g.rand()) * g.u * (.6 + r / (20 * g.u)), leaf = artBitmap('leaf', (8 + r * .5) * 1.2, g.look(), g.shapeOf('leaf'));
      g.actor(dt => {
        const v = 95 * g.u * dt; n += v; dir += turn * dt * (1 + 9 * n / len);
        const nx = x + v * Math.cos(dir), ny = y + v * Math.sin(dir);
        rawLine(g, x, y, nx, ny, Math.max(.7, r * .16 * (1 - n / len) + .5), stem); x = nx; y = ny;
        if (n >= len) { g.stampBmp(leaf, x, y, leaf.w, leaf.h, dir + Math.PI / 2); return false; }
        return true;
      });
    }); } },
  drips: { label: 'Drips', seg(g, st, a, b, r) {
    rawLine(g, ...a, ...b, r, g.color);
    every(st, Math.hypot(b[0] - a[0], b[1] - a[1]), Math.max(6 * g.u, r * .9), t => {
      const x = lerp(a[0], b[0], t) + (g.rand() - .5) * r, w = r * (.12 + .22 * g.rand()) + .6; const col = g.color; let y = lerp(a[1], b[1], t), v = 0, left = g.adv.brush.reach * (20 + 110 * g.rand() ** 2) * g.u;
      g.actor(dt => { v = Math.min(v + 260 * g.u * dt, 120 * g.u); const d = Math.min(v * dt, left); rawLine(g, x, y, x, y + d, w, col); y += d; left -= d;
        if (left <= .01) { g.report('drip', { p: [x, y] }); rawLine(g, x, y, x, y, w * 1.45, col); return false; } return true; });
    }); } },
  sparks: { label: 'Sparks', seg(g, st, a, b, r) {
    every(st, Math.hypot(b[0] - a[0], b[1] - a[1]) || 9 * g.u, 9 * g.u, tt => {
      const x0 = lerp(a[0], b[0], tt), y0 = lerp(a[1], b[1], tt), th = (g.rand() - .5) * 2.6, v = g.adv.brush.reach * (70 + 110 * g.rand()) * g.u, col = goldenColor(g.rand() * 40 | 0), life = .5 + .5 * g.rand();
      let t = 0, x = x0, y = y0;
      g.actor(dt => { t += dt; const nx = x0 + thrown(v * Math.sin(th), 0, .9, t), ny = y0 + thrown(-v * Math.cos(th), 440 * g.u, .9, t);
        rawLine(g, x, y, nx, ny, Math.max(.5, r * .3 * (1 - t / life)), col); x = nx; y = ny; return t < life; });
    }); } },
  bubbles: { label: 'Bubbles', seg(g, st, a, b, r) {
    every(st, Math.hypot(b[0] - a[0], b[1] - a[1]) || r, Math.max(7 * g.u, r * .8), t => {
      const s = r * (.7 + 1.6 * g.rand()), bmp = artBitmap('bubble', s, g.look());
      g.sprite({ bmp, x: lerp(a[0], b[0], t) + (g.rand() - .5) * r * 2, y: lerp(a[1], b[1], t) + (g.rand() - .5) * r * 2, w: s, h: s, ttl: .8 + .7 * g.rand(), move: 'rise', alpha: .8 });
    }); } },
  rainbow: { label: 'Rainbow', seg(g, st, a, b, r) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < .5) return;
    const nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d, p = st.nx ?? [nx, ny]; st.nx = [nx, ny];   // the normal: the direction turned 90 degrees
    for (let i = 0; i < 6; i++) { const o = (i - 2.5) * r * .36; rawLine(g, a[0] + p[0] * o, a[1] + p[1] * o, b[0] + nx * o, b[1] + ny * o, r * .2 + .4, PALETTE.colors[12 + i * 2]); } } },
  spring: { label: 'Spring', seg(g, st, a, b, r) {
    // Circle motion plus forward motion makes a coil (a trochoid).
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / (1.2 * g.u));
    for (let i = 1; i <= n; i++) { st.a = (st.a ?? 0) + d / n / (r * .34 + g.u); const q = [lerp(a[0], b[0], i / n) + r * 1.4 * Math.cos(st.a), lerp(a[1], b[1], i / n) + r * 1.4 * Math.sin(st.a)];
      if (st.q) rawLine(g, ...st.q, ...q, r * .13 + .7, g.color); st.q = q; } } },
  mirror: { label: 'Kaleidoscope', seg(g, st, a, b, r) {
    // The same rotation matrix applied 6 times, plus a mirror copy of each.
    const cx = g.w / 2, cy = g.h / 2;
    for (let i = 0; i < 6; i++) for (const m of [1, -1]) { const p = rotate((a[0] - cx) * m, a[1] - cy, i * TAU / 6), q = rotate((b[0] - cx) * m, b[1] - cy, i * TAU / 6);
      rawLine(g, cx + p[0], cy + p[1], cx + q[0], cy + q[1], r * .5, i & 1 ? g.color2 : g.color); } } },
  grass: { label: 'Grass', seg(g, st, a, b, r) {
    every(st, Math.hypot(b[0] - a[0], b[1] - a[1]) || 3 * g.u, 2.4 * g.u, t => {
      let x = lerp(a[0], b[0], t) + (g.rand() - .5) * r, y = lerp(a[1], b[1], t) + (g.rand() - .5) * r * .6, dir = -Math.PI / 2 + (g.rand() - .5) * .7, n = 0; const bend = (g.rand() - .5) * 2.4, len = g.adv.brush.reach * (r * (1 + 1.6 * g.rand()) + 6 * g.u), col = shade(g.color, .75 + .5 * g.rand());
      g.actor(dt => { const v = len * 2.4 * dt; dir += bend * dt * 2.4; const nx = x + v * Math.cos(dir), ny = y + v * Math.sin(dir); rawLine(g, x, y, nx, ny, Math.max(.5, (r * .09 + g.u) * (1 - n / len)), col); x = nx; y = ny; n += v; return n < len; });
    }); } },
  rings: { label: 'Ripple rings', seg(g, st, a, b, r) {
    every(st, Math.hypot(b[0] - a[0], b[1] - a[1]) || r * 2.6, r * 2.6, t => {
      const cx = lerp(a[0], b[0], t), cy = lerp(a[1], b[1], t), first = g.rand() * 40 | 0; let k = 6, wait = 0;
      // Biggest first, so each smaller disc lands on top of the last.
      g.actor(dt => { wait -= dt; if (wait > 0) return true; wait = .07; rawLine(g, cx, cy, cx, cy, r * 1.7 * k / 6, goldenColor(first + k)); return --k > 0; });
    }); } }
};

// --- Spray can ---------------------------------------------------------------
// SHADING A BALL. At offset (x, y) from the middle of a unit ball, the surface
// points toward n = (x, y, z) with z = sqrt(1 - x^2 - y^2), by Pythagoras. The
// light on it is the dot product n.L: 1 facing the lamp, 0 edge-on.
const solids = new Map();
export const clearSolids = () => solids.clear();
export function solid(kind, col, size) {
  size = Math.max(6, Math.round(size)); const key = kind + col + size;
  if (solids.has(key)) return solids.get(key);
  const b = bitmap(size, size), L = [-.48, -.62, .62], put = (x, y, c, k, a) => over(b.data, (y * size + x) * 4, ...c.map(v => k > 1 ? lerp(v, 255, k - 1) : v * k), a);
  if (kind === 'cubes') {
    const h = size / 2, q = (...p) => p.map(v => [h + v[0] * h * .92, h + v[1] * h * .92]);
    polyCover(q([0, -1], [.87, -.5], [0, 0], [-.87, -.5]), size, size, (x, y, a) => put(x, y, col, 1.35, a));
    polyCover(q([-.87, -.5], [0, 0], [0, 1], [-.87, .5]), size, size, (x, y, a) => put(x, y, col, 1, a));
    polyCover(q([.87, -.5], [.87, .5], [0, 1], [0, 0]), size, size, (x, y, a) => put(x, y, col, .7, a));
  } else for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let u = (x + .5) / size * 2 - 1, v = (y + .5) / size * 2 - 1, c = col, r2;
    if (kind === 'tubes') { u = Math.max(0, Math.abs(u) - .55) / .4 * Math.sign(u); v /= .4; }
    if (kind === 'rings') { const r = Math.hypot(u, v) || 1e-6, s = (r - .66) / .3; if (Math.abs(s) >= 1) continue; const z = Math.sqrt(1 - s * s); put(x, y, col, .5 + .75 * Math.max(0, s * u / r * L[0] + s * v / r * L[1] + z * L[2]), clamp((1 - Math.abs(s)) * size * .15)); continue; }
    r2 = u * u + v * v; if (r2 >= 1) continue;
    const z = Math.sqrt(1 - r2), d = Math.max(0, u * L[0] + v * L[1] + z * L[2]);
    if (kind === 'marbles') c = mod(Math.atan2(v, u) / TAU * 3 + z, 1) < .5 ? col : tint(col, .6);
    put(x, y, c, .42 + .72 * d + 1.1 * Math.max(0, d - .9) * 6, clamp((1 - Math.sqrt(r2)) * size / 2));
  }
  rim(b, .7); if (solids.size > 500) solids.clear(); solids.set(key, b); return b;
}
export const SPRAY = {
  balls: { label: 'Balls' }, cubes: { label: 'Cubes' }, tubes: { label: 'Pills' }, rings: { label: 'Rings' }, marbles: { label: 'Marbles' },
  candy: { label: 'Candy', art: ['candy', 'donut', 'cupcake', 'cone'] }, balloons: { label: 'Balloons', art: ['balloon'] }, bugs: { label: 'Bugs', art: ['beetle', 'butterfly', 'bee'] }
};
export const MOVING = {
  hop: { label: 'Frogs', art: ['frog'], move: 'hop' }, fly: { label: 'Bees', art: ['bee', 'butterfly', 'bird'], move: 'flutter' },
  swim: { label: 'Fish', art: ['fish'], move: 'swim' }, crawl: { label: 'Snails', art: ['snail', 'beetle'], move: 'crawl' }, rise: { label: 'Bubbles', art: ['bubble'], move: 'rise' }
};
export function sprayAt(g, st, x, y, r) {
  const o = g.opts.spray, adv = g.adv.spray, def = SPRAY[o.kind] || MOVING[o.kind], i = st.k = (st.k ?? g.rand() * 99 | 0) + 1;
  const [ox, oy] = sunflower(i % 24, 24), s = r * (1.05 - adv.vary * (1 - g.rand())), px = x + ox * r * 1.5 * adv.spread, py = y + oy * r * 1.5 * adv.spread, rot = (g.rand() - .5) * (def.move ? .3 : 1.4) * adv.turn;
  const col = o.mix ? goldenColor(i) : g.color, bmp = def.art ? artBitmap(def.art[i % def.art.length], s * 1.5, o.mix ? { mode: 'mine', c1: col, c2: g.color2, run: 0 } : g.look(px, py), g.shapeOf(def.art[i % def.art.length])) : solid(o.kind, col, s);
  g.report(def.move && def.move !== 'rise' ? 'creature' : 'spray', { what: o.kind, move: def.move, i, p: [px, py] });
  if (def.move) g.sprite({ bmp, x: px, y: py, w: bmp.w, h: bmp.h, rot, flip: g.rand() < .5, ttl: 1.4 + 1.4 * g.rand(), move: def.move });
  else g.stampBmp(bmp, px, py, bmp.w, bmp.h, rot);
}

// How moving paint moves. s = the sprite, t = its age, k = age / lifetime (0..1).
// Every motion ends where it stands, so nothing jumps when it dries.
export const MOVES = {
  pop: (s, t, k) => { s.scale = k < .6 ? 1.25 * k / .6 : lerp(1.25, 1, (k - .6) / .4); },
  rise: (s, t, k, u) => { s.x = s.x0 + 5 * u * Math.sin(t * 5 + s.seed); s.y = s.y0 - 42 * u * t; s.scale = Math.min(1, .3 + k * 2); },
  // HOPS are repeated parabolas: y = -4h p(1-p), highest at p = 1/2.
  hop: (s, t, k, u) => { const p = mod(t * 2.2, 1); s.x = s.x0 + (s.flip ? 1 : -1) * 30 * u * t; s.y = s.y0 - 4 * 20 * u * p * (1 - p) * (k < .97 ? 1 : 0); },
  flutter: (s, t, k, u) => { s.x = s.x0 + 34 * u * Math.sin(t * 2.3 + s.seed) - 34 * u * Math.sin(s.seed); s.y = s.y0 - 20 * u * t + 9 * u * Math.sin(t * 9); s.scaleX = .7 + .3 * Math.abs(Math.cos(t * 14)); if (k > .95) s.scaleX = 1; },
  swim: (s, t, k, u) => { s.x = s.x0 + (s.flip ? 1 : -1) * 32 * u * t; s.y = s.y0 + 5 * u * Math.sin(t * 6); s.rot = s.rot0 + .22 * Math.sin(t * 9); },
  crawl: (s, t, k, u) => { s.x = s.x0 + (s.flip ? 1 : -1) * 13 * u * t; s.scaleX = 1 + .09 * Math.sin(t * 7); if (k > .97) s.scaleX = 1; }
};

// --- Smear -------------------------------------------------------------------
// THE LOADED FINGER. A finger dragged through wet paint picks some up, carries it
// and puts it down a little further on. `st.hold` is the paint on the finger: one
// color for every spot under it. At each small step:
//     page = mix(page, hold)      it leaves paint behind
//     hold = mix(hold, page)      and picks up what was there just before
// so a color's share shrinks by the same factor each step: exponential decay with
// distance. Steps are a fixed distance apart, so slow and fast drags match.
//
// The simple way, moving pixels along the drag, tears holes and never blends.
function finger(g, st, a, b, r, { grit = null, load = 0 } = {}) {
  const adv = g.adv.smear, { to, back } = MIXES[adv.mix], R = Math.ceil(r), N = 2 * R + 1, page = g.page, d = page.data, skip = adv.paper === 'skip';
  const mine = g.color.map(v => to[v]), inner = r * adv.hard * .95, first = !st.hold; st.hold ??= new Float32Array(N * N * 4);
  every(st, Math.hypot(b[0] - a[0], b[1] - a[1]) || (first ? r : 0), Math.max(1, r * .12), t => {
    const cx = Math.round(lerp(a[0], b[0], t)), cy = Math.round(lerp(a[1], b[1], t)), H = st.hold;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const px = cx + x, py = cy + y, q = Math.hypot(x, y); if (q > r || px < 0 || py < 0 || px >= g.w || py >= g.h) continue;
      const i = (py * g.w + px) * 4, k = ((y + R) * N + x + R) * 4;
      if (!page.solid) {        // clear film: the finger smears "how much paint" along with the color
        const A = d[i + 3] / 255, P = [to[d[i]] * A, to[d[i + 1]] * A, to[d[i + 2]] * A, A], up = (1 - adv.carry) * .6; if (!st.wet) for (let n = 0; n < 4; n++) H[k + n] = P[n];
        const m = adv.strength * smooth((r - q) / Math.max(1, r - inner)) * (grit ? grit(x, y, r) : 1), a = A + (H[k + 3] - A) * m;
        if (m > .003) { if (a > .004) for (let n = 0; n < 3; n++) d[i + n] = back((P[n] + (H[k + n] - P[n]) * m) / a); d[i + 3] = a * 255; }
        for (let n = 0; n < 4; n++) { H[k + n] += (P[n] - H[k + n]) * up; if (load) H[k + n] += ((n < 3 ? mine[n] : 1) - H[k + n]) * load * .12; }
        continue;
      }
      // Hold color x amount, not plain color: then "no paint here" (white paper,
      // if you leave it out) mixes in as nothing at all instead of as white.
      const some = skip && d[i] + d[i + 1] + d[i + 2] > 756 ? 0 : 1;
      if (!st.wet) { H[k] = to[d[i]] * some; H[k + 1] = to[d[i + 1]] * some; H[k + 2] = to[d[i + 2]] * some; H[k + 3] = some; }
      const edge = smooth((r - q) / Math.max(1, r - inner)) * (grit ? grit(x, y, r) : 1), got = H[k + 3], lay = adv.strength * edge * got;
      let c0 = to[d[i]], c1 = to[d[i + 1]], c2 = to[d[i + 2]]; const p0 = c0 * some, p1 = c1 * some, p2 = c2 * some;
      if (lay > .003) { c0 += (H[k] / got - c0) * lay; c1 += (H[k + 1] / got - c1) * lay; c2 += (H[k + 2] / got - c2) * lay; d[i] = back(c0); d[i + 1] = back(c1); d[i + 2] = back(c2); }
      const up = (1 - adv.carry) * .6;
      H[k] += (p0 - H[k]) * up; H[k + 1] += (p1 - H[k + 1]) * up; H[k + 2] += (p2 - H[k + 2]) * up; H[k + 3] += (some - H[k + 3]) * up;
      if (load) { const m = load * .12; H[k] += (mine[0] - H[k]) * m; H[k + 1] += (mine[1] - H[k + 1]) * m; H[k + 2] += (mine[2] - H[k + 2]) * m; H[k + 3] += (1 - H[k + 3]) * m; }
    }
    st.wet = true; page.mark(cx - R, cy - R, cx + R, cy + R);
  });
}
export const SMEAR = {
  finger: { label: 'Finger', seg: finger },
  // Bristles: some spots press hard, some barely touch, so paint drags in streaks.
  bristle: { label: 'Bristles', seg: (g, st, a, b, r) => finger(g, st, a, b, r, { grit: (x, y, R) => clamp(noise2(x / R * 7 + 20, y / R * 7 + 20) * 2.4 - .7) }) },
  wet: { label: 'Wet paint', seg: (g, st, a, b, r) => finger(g, st, a, b, r, { load: g.adv.smear.load }) },
  // A knife is a straight edge: only a thin bar across the disc touches.
  knife: { label: 'Palette knife', seg: (g, st, a, b, r) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > .5) st.n = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; const [nx, ny] = st.n || [1, 0]; finger(g, st, a, b, r, { grit: (x, y, R) => Math.abs(x * nx + y * ny) < R * .22 ? 1 : 0 }); } },
  // EDDIES. A paddle pulled through water leaves a trail of little whirls behind it, one to the
  // left, one to the right, turning opposite ways. The finger drags the paint, and every so often
  // lets a whirl go; it stays where it is and winds up while the finger moves on.
  swirl: { label: 'Swirl', seg(g, st, a, b, r) {
    finger(g, st, a, b, r * .3); st.eddies ??= []; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (a[1] - b[1]) / l, ny = (b[0] - a[0]) / l;
    hop(a, b, r * .12, (x, y, dx, dy) => {
      st.gone = (st.gone ?? r * .4) + Math.hypot(dx, dy); if (st.gone >= r * .75) { st.gone = 0; st.side = -(st.side ?? 1); st.eddies.push({ x: x + nx * r * .5 * st.side, y: y + ny * r * .5 * st.side, turn: st.side, left: 14 }); }
      for (const e of st.eddies) { mini(g.page, e.turn > 0 ? 'untwirl' : 'twirl', e.x, e.y, r * .85, 0, 0, g.u, { strength: (.6 + g.adv.smear.carry) * g.adv.smear.strength * 1.8 }); e.left--; } st.eddies = st.eddies.filter(e => e.left > 0);
    });
  } },
  push: { label: 'Push', seg(g, st, a, b, r) { hop(a, b, r * .2, (x, y, dx, dy) => mini(g.page, 'smear', x, y, r, dx, dy, g.u, { strength: g.adv.smear.strength * 1.2 })); } },
  soften: { label: 'Blend soft', seg(g, st, a, b, r) { hop(a, b, r * .3, (x, y) => mini(g.page, 'blur', x, y, r, 0, 0, g.u, { strength: g.adv.smear.strength * 1.6, detail: 1.5 })); } },
  // MOTION BLUR: average a few pixels along the direction of the drag only.
  streak: { label: 'Streak', seg(g, st, a, b, r) { hop(a, b, r * .35, (x, y, dx, dy) => {
    const l = Math.hypot(dx, dy); if (!l) return; const { to, back } = MIXES[g.adv.smear.mix], R = Math.ceil(r), d = g.page.data, W = 2 * R + 1, old = new Uint8ClampedArray(W * W * 4), reach = r * .8 * (.3 + g.adv.smear.carry), at = v => clamp(Math.round(v), 0, 2 * R);
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const q = (clamp(y - R + j, 0, g.h - 1) * g.w + clamp(x - R + i, 0, g.w - 1)) * 4; for (let k = 0; k < 4; k++) old[(j * W + i) * 4 + k] = d[q + k]; }
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const px = x - R + i, py = y - R + j, q = Math.hypot(i - R, j - R); if (q > r || px < 0 || py < 0 || px >= g.w || py >= g.h) continue;
      const m = g.adv.smear.strength * smooth((1 - q / r) * 2), o = (py * g.w + px) * 4;
      if (!g.page.solid) { const s = [0, 0, 0, 0], A = d[o + 3] / 255; for (let n = -3; n <= 3; n++) { const z = (at(j + dy / l * reach * n / 3) * W + at(i + dx / l * reach * n / 3)) * 4, a = old[z + 3] / 255 / 7; for (let k = 0; k < 3; k++) s[k] += to[old[z + k]] * a; s[3] += a; }
        const a = lerp(A, s[3], m); if (a > .004) for (let k = 0; k < 3; k++) d[o + k] = back(lerp(to[d[o + k]] * A, s[k], m) / a); d[o + 3] = a * 255; continue; }
      for (let k = 0; k < 3; k++) { let s = 0; for (let n = -3; n <= 3; n++) s += to[old[(at(j + dy / l * reach * n / 3) * W + at(i + dx / l * reach * n / 3)) * 4 + k]]; d[o + k] = back(lerp(to[d[o + k]], s / 7, m)); } }
    g.page.mark(x - R, y - R, x + R, y + R); }); } }
};
const hop = (a, b, step, f) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / Math.max(1, step))), dx = (b[0] - a[0]) / n, dy = (b[1] - a[1]) / n; for (let i = 1; i <= n; i++) f(a[0] + dx * i, a[1] + dy * i, dx, dy); };

// --- Clone stamp -------------------------------------------------------------
// Paint with a piece of the picture. `from(x, y)` says which old pixel belongs at
// this spot (game.js cloneSource). Reading from a copy taken when the stroke began
// stops the brush from cloning its own fresh paint into an endless trail.
export function cloneSeg(g, a, b, r, from, src, st = {}) {
  const { opacity, soft, blend } = g.adv.clone, mode = BLENDS[blend][1], base = g.page.base, px = [0, 0, 0, 0], col = [0, 0, 0];
  const put = (x, y, c) => {
    if (c >= 1 && !g.page.first(y * g.w + x)) return; const [sx, sy] = from(x + .5, y + .5); if (sx < 0 || sy < 0 || sx >= g.w || sy >= g.h) return;
    sample(src, clamp(sx, .5, g.w - .5), clamp(sy, .5, g.h - .5), px); const i = (y * g.w + x) * 4;
    const under = base[i + 3] / 255; for (let k = 0; k < 3; k++) col[k] = under < 1 ? px[k] + (mode(base[i + k], px[k]) - px[k]) * under : mode(base[i + k], px[k]);     // nothing below, nothing to blend with
    g.page.cover(x, y, src.see ? c * px[3] / 255 : c, col, opacity);
  };
  if (g.tip) return layTip(g, st, g.tip, a, b, r, soft, put); capsuleCover(a[0], a[1], b[0], b[1], r, Math.max(1, soft * r * 1.6), g.w, g.h, put);
  g.page.mark(Math.min(a[0], b[0]) - r - 2, Math.min(a[1], b[1]) - r - 2, Math.max(a[0], b[0]) + r + 2, Math.max(a[1], b[1]) + r + 2);
}
