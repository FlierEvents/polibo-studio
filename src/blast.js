// blast.js - explosions that can be stopped, scrubbed and replayed.
//
// THE KEY IDEA. An explosion here is not a simulation that has to be run. It is a
// formula: give it a time t and it says where every piece is. That is why it can
// freeze at any instant, slide back and forth, and play in reverse. blast.js
// never remembers a "current" speed or position.
//
//   buildBlast()  breaks the page into pieces, once
//   pose()        where is piece p at time t?
//   paintBlast()  draws that moment into the page's pixels (used on freeze)
//   view.js draws the same pose() with the graphics card while it moves.
import { changed, calmDown, liquidAt, mapOf, settle } from './liquid.js';
import { BLAST, BLAST_DEFAULTS, FINE_CUT, PIXEL, TURNS, UNIT_H } from './config.js';
import { C, goldenColor as paletteColor, HEAT, oklch, pick, ramp, ramps } from './colors.js';
import { centroid, clamp, clipHalf, golden, hash2, mod, noise2, rng, rotate, smooth, TAU, thrown, voronoi } from './math.js';
import { capsuleCover, over, polyCover, sample } from './raster.js';
import { BLENDS } from './blend.js';
import { WEAVE_NAMES, weaveAt, weaveMark } from './weaves.js';
import { lofi } from './lofi.js';
import { SCREENS, SIDE, tableOf } from './screens.js';

// Modes ask for color 0, 1, 2 ... of the palette. "Other colors" makes them start farther on.
let firstColor = 0; const goldenColor = i => paletteColor(i + firstColor);
const circle = (n, bump = () => 1) => Array.from({ length: n }, (_, k) => { const a = k * TAU / n, r = bump(a); return [r * Math.cos(a), r * Math.sin(a)]; });
const farCorner = o => Math.hypot(Math.max(o.x, o.w - o.x), Math.max(o.y, o.h - o.y));
// Cut into rings, then cut each ring into n blocks. With n = 4 the "rings" are
// square frames: a circle drawn with only four corners is a square.
const ringBlocks = (o, size, n, wide, turn = 0) => {
  const step = o.step = size * o.u * o.q, out = [], at = (s, k) => { const a = s * TAU / n + turn; return [o.x + k * step * wide * Math.cos(a), o.y + k * step * wide * Math.sin(a)]; };
  for (let k = 0; k * step < farCorner(o) + step; k++) for (let s = 0; s < n; s++) {
    const p = k ? [at(s, k), at(s, k + 1), at(s + 1, k + 1), at(s + 1, k)] : [at(s, 0), at(s, 1), at(s + 1, 1)];
    if (inPage(p, o.w, o.h).length > 2) out.push(p);
  }
  return out;
};
const ringDelay = (o, d) => 1.35 * (1 - Math.min(1, Math.round(d / o.step) * o.step / farCorner(o)));
// Every tile is moved and drawn again in every frame, so there are at most MOST_TILES of them.
// MIX OF SIZES: start from blocks two tiles wide. By a throw of the dice a block stays whole
// or falls into four tiles, and each of those stays whole or falls into four again.
const MOST_TILES = 16000;
const tilesOf = (o, size, copies = 1) => {
  const s = o.tile = Math.max(3, Math.round(size * o.u * o.q), Math.ceil(Math.sqrt(o.w * o.h * copies / MOST_TILES))), out = [], keep = o.ctl.mixed, put = (x, y, w, h) => { if (x < o.w && y < o.h) out.push(inPage(rect(x, y, w, h), o.w, o.h)); };
  if (!keep) { for (let y = 0; y < o.h; y += s) for (let x = 0; x < o.w; x += s) put(x, y, s, s); return out; }
  const a = s >> 1, small = s >= 6 && o.w * o.h * copies / s / s < MOST_TILES / 3;
  for (let y = 0, j = 0; y < o.h; y += 2 * s, j++) for (let x = 0, i = 0; x < o.w; x += 2 * s, i++) {
    if (hash2(i, j) < .4 * keep) { put(x, y, 2 * s, 2 * s); continue; }
    for (let k = 0; k < 4; k++) { const X = x + (k & 1) * s, Y = y + (k >> 1) * s; if (small && hash2(i * 4 + k, j + .5) < .6 * keep) for (let n = 0; n < 4; n++) put(X + (n & 1) * a, Y + (n >> 1) * a, n & 1 ? s - a : a, n >> 1 ? s - a : a); else put(X, Y, s, s); }
  }
  return out;
};
// When a tile leaves, by its place in the chosen dither pattern: 0 = first, 1 = last.
// Whatever moment you freeze, the tiles still there are evenly spread.
const turnOf = (o, c) => tableOf(o.ctl.order)[(Math.floor(c[1] / o.tile) % SIDE) * SIDE + Math.floor(c[0] / o.tile) % SIDE] / 255;
// Columns of one width, and slow noise so that neighbours run at nearly the same speed.
// Mixed, most get thinner and a few get up to four times as wide.
const columns = (o, wide) => { const s = Math.max(2, Math.round(wide * o.u * o.q)), out = []; for (let x = 0, i = 0, w; x < o.w; x += w, i++) { w = Math.max(2, Math.round(s * (1 + o.ctl.mixed * (3.6 * hash2(i, 3) ** 4 - .6)))); out.push(inPage(rect(x, 0, w, o.h), o.w, o.h)); } return out; };
const noise = v => noise2(v, 7.3);
// SMOOTH DRIPS. Cut the page into bars and slide each one down, and every edge in the picture
// turns into stairs. So the bars here are strands about one unit wide, and how far a strand
// runs is a smooth curve across the page. Each lane has one drip, with half a circle for a foot:
//      lane      |   a   |   b   |        run = length * sqrt(1 - z z)
//      foot      '\_____/'\     /'         z = -1 .. 1 across the drip
//                          '---'
// Mixed, some drips are much thinner than their lanes. Returns 0 (between drips) to 1.
const strands = o => { const s = Math.max(1, Math.round(o.u)); return Array.from({ length: Math.ceil(o.w / s) }, (_, i) => inPage(rect(i * s, 0, s, o.h), o.w, o.h)); };
const dripOf = (p, o, wide) => {
  const lane = wide * o.u * o.q, salt = o.salt ??= o.rand() * 1e4 | 0, i = p.lane = Math.floor(p.cx / lane), r = .5 - .4 * o.ctl.mixed * hash2(i, salt), z = (p.cx / lane - i - .5 - (.5 - r) * (2 * hash2(i, salt + 1) - 1)) / r;
  return Math.sqrt(Math.max(0, 1 - z * z)) * hash2(i, salt + 2);
};
// Pieces are drawn in order, so whatever leaves first must come last, or its neighbours would hide it.
const LATE_FIRST = (a, b) => b.delay - a.delay;
// JERKY MOTION. Rounding a smooth trip to whole steps makes it hop like an old game.
const hop = (v, step) => Math.round(v / step) * step;
// The three printing inks, and three directions 120 degrees apart.
const INKS = [[0, 158, 208], [222, 44, 128], [246, 206, 36]];
const scatter = (o, n) => voronoi(Array.from({ length: many(o, n) }, () => [o.rand() * o.w, o.rand() * o.h]), o.w, o.h);
// The "number of pieces" control: counts grow with n, sizes shrink with sqrt(n).
const many = (o, n) => Math.max(3, Math.round(n * o.n));
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export const inPage = (poly, w, h) => [[0, 0, -1, 0], [w, 0, 1, 0], [0, 0, 0, -1], [0, h, 0, 1]].reduce((p, l) => p.length > 2 ? clipHalf(p, ...l) : p, poly);
const tiles = (w, h, s, make) => { const out = []; for (let j = -1; j * s < h + s; j++) for (let i = -1; i * s < w + s; i++) out.push(...make(i, j)); return out; };

// Each mode: how to cut the page (shapes), when each piece goes (delay), and
// optional changes to how it flies (move). `over` adds colored pieces on top.
// `peek` is the moment shown on the mode's button.  o = { w, h, x, y, u, rand }  u = pixels per unit
// Where the seven firework shells go off: the tap first, then evenly spread.
const shells = o => o.shells ??= [[o.x, o.y], ...Array.from({ length: 6 }, (_, i) => [(.1 + .8 * golden(i + 1)) * o.w, (.08 + .7 * mod((i + 1) * .7549, 1)) * o.h])];

// A liquid mode: one page-sized sheet.
// `best` says what to use it on, and `on` is a page to try it with.
const liquid = (sheet, label, about, best, on, own, life = 1.9, peek = life * .97) => ({ label, about, best, on, peek, own: { burst: 0, trail: 0, ...own }, sheet, shapes: o => [rect(0, 0, o.w, o.h)], init: p => { p.sheet = sheet; }, delay: () => 0, move: () => {}, round: 0, life, even: true, flat: true, spin: 0 });
// For the 1998 style: choppy frames and plain surfaces, and the things several of them share.
const RETRO = { fps: 12, weave: 'plain' };
const drawn = (o, p) => ({ extra: true, cx: o.x, cy: o.y, vx: 0, vy: 0, spin: 0, ...p });
const grayOf = k => [255, 250, 242].map(v => Math.round(v * k));
// Shrinks in four steps at the end of its life. Old machines could not fade.
const stepsDown = k => k < .7 ? 1 : 1 - Math.floor((k - .7) / .3 * 4) / 4;
const hopOut = (p, a, s, k) => { const q = 8 * p.u * p.jerk, z = k * (1 - Math.exp(-1.6 * a)); s.x += hop((p.cx - p.ox) * z, q); s.y += hop((p.cy - p.oy) * z, q); };
const flyLine = (p, a, s) => { const r = p.v * a * p.f, l = Math.min(p.long, r); s.x = p.cx + (r - l / 2) * Math.cos(p.turn); s.y = p.cy + (r - l / 2) * Math.sin(p.turn); s.rot = p.turn; s.sx = l / p.long; s.sy = stepsDown(a / p.life); };
// Clouds are eight-cornered puffs that swell, drift and climb. make(i, share of the way through the list)
const puffs = (o, n, make) => Array.from({ length: many(o, n) }, (_, i) => { const p = drawn(o, make(i, (i + .5) / many(o, n))); return { ...p, pts: circle(8).map(q => [q[0] * p.size, q[1] * p.size]), go: p.go || billow }; });
const billow = (p, a, s) => { const k = 1 - Math.exp(-2.5 * a); s.x = p.cx + p.dx * k * p.f; s.y = p.cy + (p.dy * k - p.up * a) * p.f; s.sx = s.sy = Math.min(1, .3 + 1.4 * a) * stepsDown(a / p.life); };
// A spark cools down from yellow through gold to red.
const GLOW = ramps([[255, 222, 84], [255, 190, 30], [250, 140, 18], [226, 78, 24], [150, 34, 30]]);
const flight = (p, t) => [thrown(p.vx, 0, BLAST.drag, t) * p.f, thrown(p.vy, BLAST.gravity * p.u, BLAST.drag, t) * p.f];
// A STREAK IS A SHORT MEMORY. An eye, or a camera, sees a spark smeared over the last moment.
// So draw a line from where it was to where it is, and it points the right way by itself.
const streak = (p, a, s) => {
  const k = a / p.life, was = Math.max(0, a - .05 * p.ctl.tail), [x, y] = flight(p, a), [X, Y] = flight(p, was), push = v => thrown(0, v * p.u, BLAST.drag, a) - thrown(0, v * p.u, BLAST.drag, was), dx = x - X, dy = y - Y;
  s.x = p.cx + x - dx / 2; s.y = p.cy + y - dy / 2; s.rot = Math.atan2(dy + push(BLAST.gravity * p.ctl.gravity), dx + push(420 * p.ctl.wind));
  s.sy = (1 - k * k) * (1 - p.ctl.glint * (.5 + .5 * Math.sin(a * p.beat + p.beat))); s.sx = Math.max(s.sy, Math.hypot(dx, dy) / p.size); if (p.hot) s.color = pick(GLOW, k);
};
// A bit of a spark that burst. It waits, unseen, until the spark is `at` of the way through its life.
const crackle = (p, a, s) => {
  const t = a - p.at * p.life, k = t / .3; if (k <= 0 || k >= 1) { s.sx = s.sy = 0; return; } const [x, y] = flight(p, p.at * p.life), r = p.far * (1 - (1 - k) ** 2);
  s.x = p.cx + x + r * Math.cos(p.turn); s.y = p.cy + y + r * Math.sin(p.turn); s.rot = p.turn; s.sy = .8 * (1 - k); s.sx = Math.max(s.sy, p.far * .5 * (1 - k) / p.size); if (p.hot) s.color = pick(GLOW, k * .6);
};
const jetsOf = o => o.jets ??= [[o.x, o.y], ...Array.from({ length: o.ctl.jets - 1 }, (_, i) => [golden(i + 1) * o.w, (.3 + .6 * mod((i + 1) * .7549, 1)) * o.h])];
export const MODES = {
  firecracker: {
    label: 'Firecracker', about: 'Shards burst from where you tap',
    // Seeds crowd toward the tap (radius grows faster than the square root), so
    // pieces are small near the bang and big far away.
    loose: true, shapes: o => voronoi(Array.from({ length: many(o, 230) }, (_, i, l = many(o, 230)) => {
      const a = golden(i) * TAU, r = ((i + .5) / l) ** .8 * Math.hypot(Math.max(o.x, o.w - o.x), Math.max(o.y, o.h - o.y));
      return [o.x + r * Math.cos(a) + (o.rand() - .5) * 12 * o.u, o.y + r * Math.sin(a) + (o.rand() - .5) * 12 * o.u];
    }).filter(p => p[0] > 0 && p[1] > 0 && p[0] < o.w && p[1] < o.h), o.w, o.h),
    delay: (o, d) => d / (BLAST.wave * o.u)
  },
  rings: {
    label: 'Big rings', about: 'Circles of picture grow outward from your tap', peek: .95,
    // Cut by distance from the tap, then slice each ring into short blocks.
    shapes: o => ringBlocks(o, 27, 44, 1),
    // Even edges are only cuts between blocks of one ring: draw no border there.
    seams: true, round: 0, life: 1.6, even: true, zoom: true,
    delay: ringDelay,
    // SCALING ABOUT A POINT. Multiply every distance from the tap by k and each
    // circle becomes a bigger circle:      new = tap + k (old - tap)
    // Blocks grow by the same k, so a ring never tears. Outer rings leave first
    // and k only ever grows, so an inner ring can chase but never catch one.
    move: (p, a, s) => { const k = Math.min(60, Math.exp(1.5 * a * a)); s.x = p.ox + (p.cx - p.ox) * k; s.y = p.oy + (p.cy - p.oy) * k; s.sx = s.sy = k; }
  },
  bullseye: {
    label: 'Color circles', about: 'Circles of color and picture spread from your tap', peek: 1.15,
    shapes: o => [rect(0, 0, o.w, o.h)], delay: () => 0, round: 0, flat: true, stars: true, life: 99,
    // Every third circle is a round window onto the untouched picture.
    over: o => Array.from({ length: 15 }, (_, i) => ({ delay: i * .17, pts: circle(72), far: farCorner(o), spin: 0, window: i % 3 === 2 && i < 14, color: i === 14 ? o.paper : goldenColor(i * 2 + 1) }))
  },
  colorburst: {
    label: 'Color burst', about: 'Shards turn bright as a circle of force passes', peek: .55,
    loose: true, shapes: o => scatter(o, 200), delay: (o, d) => d / (BLAST.wave * .75 * o.u),
    init: (p, o, d) => { p.color = goldenColor(Math.floor(d / (42 * o.u)) * 2 + 1); p.dx = d ? (p.cx - p.ox) / d : 0; p.dy = d ? (p.cy - p.oy) / d : -1; },
    move: (p, a, s) => { s.x += thrown(p.dx * 250 * p.u, 0, 1.3, a); s.y += thrown((p.dy * 250 - 60) * p.u, BLAST.gravity * p.u, 1.3, a); s.rot = p.spin * a; s.sx = s.sy = 1 - .3 * a / p.life; s.mix = .88 * smooth(a / .3); }
  },
  fireworks: {
    label: 'Fireworks', about: 'Seven colored bursts knock the picture down', peek: 1,
    loose: true, shapes: o => scatter(o, 150),
    delay: (o, d, c) => Math.min(...shells(o).map((b, i) => i * .26 + Math.hypot(b[0] - c[0], b[1] - c[1]) / (BLAST.wave * .6 * o.u))),
    // Sparks are thrown evenly round a full circle, some faster than others, and
    // then fall by the same formula as everything else.
    over: o => shells(o).flatMap(([x, y], i) => Array.from({ length: many(o, 46) }, (_, k) => { const a = golden(k) * TAU, v = (90 + 260 * Math.sqrt((k + .5) / many(o, 46))) * o.u;
      return { extra: true, cx: x, cy: y, delay: i * .26, life: 1 + .6 * o.rand(), vx: v * Math.cos(a), vy: v * Math.sin(a), spin: (o.rand() - .5) * 9, r: 1, color: goldenColor(i * 3 + 1 + k % 2 * 5), pts: circle(5 + k % 3).map(q => [q[0] * (4 + k % 5) * o.u, q[1] * (4 + k % 5) * o.u]) }; }))
  },
  splats: {
    label: 'Paint splats', about: 'Blobs of paint land in a widening circle', peek: 1.15,
    shapes: o => [rect(0, 0, o.w, o.h)], delay: () => 0, round: 0, flat: true, stars: true, life: 99,
    // A splat is a circle whose radius is nudged by three cosine waves (a small
    // Fourier series). The sunflower spiral spaces them from the tap outward.
    over: o => [...Array.from({ length: many(o, 64) }, (_, i) => { const a = golden(i) * TAU, r = Math.sqrt((i + .5) / many(o, 64)), b = o.rand() * TAU, far = farCorner(o);
      return { cx: o.x + r * far * Math.cos(a), cy: o.y + r * far * Math.sin(a), pop: true, delay: r * 1.9, far: far * (.09 + .08 * o.rand()), spin: 0, color: goldenColor(i), pts: circle(48, t => .78 + .13 * Math.cos(3 * t + b) + .1 * Math.cos(5 * t + 2 * b) + .07 * Math.cos(8 * t)) }; }),
      { delay: 2.1, pts: circle(72), far: farCorner(o), spin: 0, color: o.paper }]
  },
  sunburst: {
    label: 'Sunburst', about: 'Wedges slide out like slices of pie', peek: .85,
    shapes: o => { const n = many(o, 22), R = farCorner(o) * 1.2; return Array.from({ length: n }, (_, i) => inPage([[o.x, o.y], [o.x + R * Math.cos(i * TAU / n), o.y + R * Math.sin(i * TAU / n)], [o.x + R * Math.cos((i + 1) * TAU / n), o.y + R * Math.sin((i + 1) * TAU / n)]], o.w, o.h)); },
    init: (p, o, d, i) => { p.delay = i % 2 * .4; p.dx = (p.cx - p.ox) / (d || 1); p.dy = (p.cy - p.oy) / (d || 1); },
    delay: () => 0, round: 0, life: 2, even: true,
    // Constant push: distance grows with the square of time, d = a t^2 / 2.
    move: (p, a, s) => { const q = 210 * p.u * a * a; s.x += p.dx * q; s.y += p.dy * q; }
  },
  strips: {
    label: 'Sliding strips', about: 'Bands shoot apart, left and right', peek: .85,
    shapes: o => { const s = Math.max(4, Math.round(22 * o.u * o.q)), out = []; for (let y = 0; y < o.h; y += s) out.push(inPage(rect(0, y, o.w, s), o.w, o.h)); return out; },
    init: (p, o, d, i) => { p.dx = i % 2 ? 1 : -1; p.delay = Math.abs(p.cy - o.y) / (BLAST.wave * o.u); },
    delay: () => 0, round: 0, life: 2, even: true, move: (p, a, s) => { s.x += p.dx * 300 * p.u * a * a; }
  },
  flyout: {
    label: 'Fly at you', about: 'Pieces leap out of the picture toward you', peek: .75,
    loose: true, shapes: o => scatter(o, 110), delay: (o, d) => d / (BLAST.wave * 1.3 * o.u), round: .12,
    init: (p, o) => { p.z = .5 + .5 * o.rand(); p.life = .84 / p.z; p.spin *= .35; }, order: (a, b) => a.z - b.z, zoom: true,
    // PERSPECTIVE. Something twice as near looks twice as big, so size = 1 / depth.
    // Depth starts at 1 and shrinks steadily as the piece comes closer. Positions
    // spread from the tap by the same factor. Fast pieces end up nearest, so they
    // are drawn last, on top.
    move: (p, a, s) => { const k = 1 / Math.max(.06, 1 - p.z * a); s.x = p.ox + (p.cx - p.ox) * k; s.y = p.oy + (p.cy - p.oy) * k; s.sx = s.sy = k; s.rot = p.spin * a; }
  },
  chain: {
    label: 'Chain bang', about: 'Six bangs, one after another',
    loose: true, shapes: o => scatter(o, 150),
    // A piece leaves with whichever of the six shock waves reaches it first.
    delay: (o, d, c) => {
      o.bombs ??= [[o.x, o.y], ...Array.from({ length: 5 }, (_, i) => [golden(i + 1) * o.w, mod((i + 1) * .7549, 1) * o.h])];
      return Math.min(...o.bombs.map((b, i) => i * .32 + Math.hypot(b[0] - c[0], b[1] - c[1]) / (BLAST.wave * .7 * o.u)));
    }
  },
  glass: {
    label: 'Glass', about: 'Cracks race out, then it drops',
    // Polar coordinates: cut by angle (spokes), then by distance (rings).
    shapes: o => {
      const spokes = many(o, 17), radii = [0, 22, 52, 95, 150, 225, 330, 480, 720, 1300], out = [];
      const ang = Array.from({ length: spokes }, (_, i) => (i + .7 * (o.rand() - .5)) / spokes * TAU);
      const r = ang.map(() => radii.map((v, k) => v * o.u * (k ? 1 + .3 * (o.rand() - .5) : 0)));
      const at = (s, k) => [o.x + r[s % spokes][k] * Math.cos(ang[s % spokes]), o.y + r[s % spokes][k] * Math.sin(ang[s % spokes])];
      for (let s = 0; s < spokes; s++) for (let k = 0; k < radii.length - 1; k++)
        out.push(inPage(k ? [at(s, k), at(s, k + 1), at(s + 1, k + 1), at(s + 1, k)] : [at(s, 0), at(s, 1), at(s + 1, 1)], o.w, o.h));
      return out;
    },
    delay: (o, d) => d / (BLAST.wave * 1.8 * o.u) + o.rand() * .45, round: .06, spin: .5
  },
  popcorn: {
    label: 'Popcorn', about: 'Pieces pop at random',
    shapes: o => { const s = 17 * o.u * o.q, H = s * Math.sqrt(3); // hexagons: rows 1.5 s apart
      return tiles(o.w, o.h, s * 1.5, (i, j) => [Array.from({ length: 6 }, (_, k) => [i * H + (j & 1) * H / 2 + s * Math.sin(k * TAU / 6), j * 1.5 * s + s * Math.cos(k * TAU / 6)])]).map(p => inPage(p, o.w, o.h)); },
    delay: o => o.rand() ** .8 * 1.5, round: .25, speed: 1, peek: .8
  },
  bricks: {
    label: 'Bricks', about: 'A wall comes down in blocks',
    shapes: o => { const a = 48 * o.u * o.q, b = 24 * o.u * o.q, out = [];
      for (let j = 0; j * b < o.h; j++) for (let i = -1; i * a < o.w; i++) out.push(inPage(rect(i * a + (j & 1) * a / 2, j * b, a, b), o.w, o.h));
      return out; },
    delay: (o, d) => d / (BLAST.wave * o.u) + o.rand() * .12, round: .03
  },
  confetti: {
    label: 'Confetti', about: 'Hundreds of tiny triangles',
    shapes: o => tiles(o.w, o.h, 28 * o.u * o.q, (i, j) => { const s = 28 * o.u * o.q, x = i * s, y = j * s;
      return (i + j & 1 ? [[[x, y], [x + s, y], [x + s, y + s]], [[x, y], [x + s, y + s], [x, y + s]]] : [[[x, y], [x + s, y], [x, y + s]], [[x + s, y], [x + s, y + s], [x, y + s]]]); }).map(p => inPage(p, o.w, o.h)),
    delay: (o, d) => d / (BLAST.wave * .8 * o.u) + o.rand() * .3, round: .02, spin: 2.2
  },
  apart: {
    label: 'Pull apart', about: 'Slides open like a diagram. Great to freeze', peek: .8,
    loose: true, shapes: o => scatter(o, 70),
    delay: (o, d) => d / (BLAST.wave * 2 * o.u), round: .1, life: 2.4,
    // EXPONENTIAL DECAY: each moment covers the same share of what is left, so
    // the pieces leave fast and glide to a stop.
    move: (p, a, s) => { const k = (1 - Math.exp(-2.2 * a)) * .55; s.x += (p.cx - p.ox) * k; s.y += (p.cy - p.oy) * k; s.rot = p.spin * .05 * k; }
  },
  flip: {
    label: 'Domino flip', about: 'Tiles turn over to their colored backs',
    shapes: o => tiles(o.w, o.h, 40 * o.u * o.q, (i, j, s = 40 * o.u * o.q) => [inPage(rect(i * s, j * s, s, s), o.w, o.h)]),
    delay: (o, d) => d / (BLAST.wave * .55 * o.u), round: 0, life: 1.3, peek: .6,
    init: (p, o, d, i) => { p.color = goldenColor(i); },
    // Turning a card seen from the front: its width is the cosine of the angle,
    // and a negative cosine means we are looking at the back.
    move: (p, a, s) => { const c = Math.cos(Math.min(a * 2.6, Math.PI)); s.sx = Math.abs(c); s.mix = c < 0 ? 1 : 0; const e = 1 - smooth((a - .75) / .5); s.sx *= e; s.sy *= e; }
  },
  melt: {
    label: 'Melt', about: 'Runs down the page like wet paint',
    strands: true, shapes: strands, init: (p, o) => { p.fast = .45 + .3 * noise(p.cx / (60 * o.u)) + .7 * dripOf(p, o, 16); },
    delay: (o, d, c) => .5 * noise(c[0] / (45 * o.u)) + Math.abs(c[0] - o.x) / (BLAST.wave * 1.6 * o.u), round: 0, life: 2.6, even: true, flat: true, peek: .95,
    move: (p, a, s) => { s.y += thrown(0, BLAST.gravity * .55 * p.fast * p.u, .5, a); s.sy = 1 + a * .35 * p.fast; }
  },
  popart: {
    label: 'Pop art', about: 'Colored starbursts swallow the picture',
    shapes: o => [rect(0, 0, o.w, o.h)], delay: () => 0, round: 0, stars: true, flat: true, life: 99, peek: .95,
    over: o => Array.from({ length: 13 }, (_, i) => ({ delay: i * .2, far: farCorner(o), spin: i & 1 ? .5 : -.4, color: i === 12 ? o.paper : goldenColor(i * 3 + 1),
      pts: Array.from({ length: 28 }, (_, k) => { const a = k * TAU / 28 + i, q = k & 1 ? .62 : 1; return [q * Math.cos(a), q * Math.sin(a)]; }) }))
  },
  neon: {
    label: 'Neon ripples', about: 'Thin rings of color race out across the picture', peek: 1.1,
    shapes: o => [rect(0, 0, o.w, o.h)], delay: () => 0, round: 0, flat: true, stars: true, life: 99,
    // A thin ring is two growing discs: a colored one, and just behind it a round
    // window that shows the picture again. Only the gap between them stays colored.
    over: o => [...Array.from({ length: 13 }, (_, i) => [[0, 0], [.07, 1]].map(([late, win]) => ({ delay: i * .16 + late, pts: circle(72), far: farCorner(o), spin: 0, window: !!win, color: goldenColor(i * 2) }))).flat(),
      { delay: 2.2, pts: circle(72), far: farCorner(o), spin: 0, color: o.paper }]
  },
  flowers: {
    label: 'Flower power', about: 'Giant flowers bloom outward', peek: 1.1,
    shapes: o => [rect(0, 0, o.w, o.h)], delay: () => 0, round: 0, flat: true, stars: true, life: 99,
    // Radius 1 + cos(n angle): n petals. Each flower has one petal more than the last.
    over: o => Array.from({ length: 13 }, (_, i) => ({ delay: i * .2, pts: circle(96, t => i === 12 ? 1 : .82 + .18 * Math.cos((5 + i % 4) * t)), far: farCorner(o), spin: i & 1 ? .35 : -.35, window: i % 4 === 3 && i < 12, color: i === 12 ? o.paper : goldenColor(i * 2 + 5) }))
  },
  poppers: {
    label: 'Party poppers', about: 'Two corners fire streams of confetti', peek: .95,
    loose: true, shapes: o => scatter(o, 150), delay: (o, d, c) => .25 + Math.min(Math.hypot(c[0], o.h - c[1]), Math.hypot(o.w - c[0], o.h - c[1])) / (BLAST.wave * .8 * o.u),
    over: o => [0, 1].flatMap(side => Array.from({ length: many(o, 110) }, (_, k) => { const lean = (.15 + .85 * o.rand()) * 1.15, v = (320 + 420 * o.rand()) * o.u, w = (3 + 4 * o.rand()) * o.u;
      return { extra: true, cx: side ? o.w : 0, cy: o.h, delay: o.rand() * .9, life: 1.5 + .8 * o.rand(), vx: v * Math.sin(lean) * (side ? -1 : 1), vy: -v * Math.cos(lean), spin: (o.rand() - .5) * 16, r: 1, color: goldenColor(k + side * 7), pts: rect(-w, -w * .5, w * 2, w) }; }))
  },
  volcano: {
    label: 'Volcano', about: 'Hot lava spouts from your tap', peek: .95,
    loose: true, shapes: o => scatter(o, 150), delay: (o, d) => .35 + d / (BLAST.wave * .45 * o.u),
    over: o => Array.from({ length: many(o, 230) }, (_, k) => { const lean = (o.rand() + o.rand() - 1) * .75, v = (180 + 260 * o.rand()) * o.u;
      return { extra: true, heat: true, cx: o.x, cy: o.y, delay: k / many(o, 230) * 1.7, life: 1 + .7 * o.rand(), vx: v * Math.sin(lean), vy: -v * Math.cos(lean), spin: (o.rand() - .5) * 8, r: 1, color: [232, 128, 52], pts: circle(7, () => (3 + 5 * o.rand()) * o.u) }; })
  },
  frames: {
    label: 'Square frames', about: 'Picture frames grow outward from your tap', peek: .95,
    shapes: o => ringBlocks(o, 27, 4, Math.SQRT2, Math.PI / 4), delay: ringDelay, seams: true, round: 0, life: 1.6, even: true, zoom: true,
    move: (p, a, s) => MODES.rings.move(p, a, s)
  },
  checker: {
    label: 'Checkerboard', about: 'Every other square jumps, then the rest', peek: .5,
    shapes: o => tiles(o.w, o.h, 34 * o.u * o.q, (i, j, s = 34 * o.u * o.q) => [inPage(rect(i * s, j * s, s, s), o.w, o.h)]),
    delay: (o, d, c) => d / (BLAST.wave * 1.2 * o.u) + ((Math.floor(c[0] / (34 * o.u * o.q)) + Math.floor(c[1] / (34 * o.u * o.q))) & 1) * .75, round: .02, spin: .4, speed: 1
  },
  diamonds: {
    label: 'Diamonds', about: 'Diamonds twinkle away in a widening diamond', peek: .8,
    // A square grid seen in turned axes: a = x + y, b = x - y.
    shapes: o => { const s = 22 * o.u * o.q, out = []; for (let j = -1; j * s < o.h + s; j++) for (let i = -1; i * s < o.w + s; i++) if (i + j & 1) { const x = i * s, y = j * s; out.push(inPage([[x, y - s], [x + s, y], [x, y + s], [x - s, y]], o.w, o.h)); } return out; },
    // City-block distance |dx| + |dy| makes the wave front itself a diamond.
    delay: (o, d, c) => (Math.abs(c[0] - o.x) + Math.abs(c[1] - o.y)) / (BLAST.wave * .8 * o.u), round: 0, life: 1.1, even: true,
    move: (p, a, s) => { s.sx = s.sy = 1 - smooth(a / p.life); }
  },
  lift: {
    label: 'Up and down', about: 'Columns shoot up and down', peek: .8,
    shapes: o => { const s = Math.max(4, Math.round(26 * o.u * o.q)), out = []; for (let x = 0; x < o.w; x += s) out.push(inPage(rect(x, 0, s, o.h), o.w, o.h)); return out; },
    init: (p, o, d, i) => { p.dy = i % 2 ? 1 : -1; p.delay = Math.abs(p.cx - o.x) / (BLAST.wave * o.u); }, delay: () => 0, round: 0, life: 1.8, even: true,
    move: (p, a, s) => { s.y += p.dy * 260 * p.u * a * a; }
  },
  vacuum: {
    label: 'Vacuum', about: 'Everything is sucked into your tap', peek: .85,
    loose: true, shapes: o => scatter(o, 170), delay: (o, d) => d / (BLAST.wave * .7 * o.u), round: .15, life: 1.1, inward: true,
    // The mirror image of Big rings: the scale about the tap runs down to 0.
    move: (p, a, s) => { const k = 1 - (a / p.life) ** 2; s.x = p.ox + (p.cx - p.ox) * k; s.y = p.oy + (p.cy - p.oy) * k; s.sx = s.sy = .15 + .85 * k; s.rot = p.spin * .1 * a; }
  },
  bounce: {
    label: 'Bouncy', about: 'Pieces drop and bounce on the floor', peek: .95,
    loose: true, shapes: o => scatter(o, 95), delay: (o, d) => d / (BLAST.wave * .8 * o.u) + o.rand() * .2, round: .2, life: 2.6,
    init: (p, o) => { p.floor = Math.max(0, o.h - p.cy - p.r * .4); },
    // BOUNCING, WITHOUT STEPPING. A fall from height h takes t = sqrt(2h / g) and
    // lands at speed sqrt(2 g h). Each bounce keeps 55% of the speed, so hop times
    // shrink like a geometric series:  T, .55T, .30T ...  Subtract whole hops until
    // the moment lies inside one, and that hop is an ordinary parabola.
    move: (p, a, s) => {
      const g = BLAST.gravity * 1.5 * p.u, h = p.floor, t0 = Math.sqrt(2 * h / g); s.x += p.vx * .5 * a; s.rot = p.spin * .5 * Math.min(a, 1.4);
      if (a < t0) { s.y += g * a * a / 2; return; }
      let t = a - t0, v = Math.sqrt(2 * g * h) * .55;
      for (let i = 0; i < 6 && t > 2 * v / g; i++) { t -= 2 * v / g; v *= .55; }
      s.y += h - Math.max(0, v * t - g * t * t / 2);
    }
  },
  // --- Lo-fi modes. `chunk` shows a piece in 16-bit pixels once it has left, and
  // `hard` makes it vanish at once: old machines could not fade.
  pixelpop: {
    label: 'Pixel pop', about: 'The picture bursts into small square tiles', peek: .55,
    shapes: o => tilesOf(o, 15), delay: (o, d) => d / (BLAST.wave * o.u) + o.rand() * .1, round: 0, spin: 0, speed: 1, hard: true, chunk: 1, own: { skin: 'usual' }
  },
  dissolve: {
    label: 'Pixel dissolve', about: 'Pixels switch off in a pattern', peek: .7, shapes: o => tilesOf(o, 13),
    delay: (o, d, c) => turnOf(o, c) * 1.03 + d / (BLAST.wave * 1.1 * o.u), own: { skin: 'dots', skinCell: 1.5, skinSteps: 3 },
    round: 0, life: .3, even: true, hard: true, chunk: 1, move: () => {}
  },
  pixelrain: {
    label: 'Pixel rain', about: 'Pixels drop down in jerky steps', peek: 1.1, shapes: o => tilesOf(o, 15),
    delay: (o, d, c) => (1 - c[1] / o.h) * .9 + hash2(Math.floor(c[0] / o.tile), 7) * .7 + o.rand() * .12, round: 0, life: 1.7, even: true, hard: true, chunk: 1,
    init: (p, o) => { p.step = Math.max(1, Math.round(o.tile * o.ctl.jerk)); }, own: { skin: 'upright', skinSteps: 3 },
    move: (p, a, s) => { s.y += Math.floor(thrown(0, BLAST.gravity * p.u, .3, a) / p.step) * p.step; }      // rounding down to whole tiles is the jerk
  },
  mosaic: {
    label: 'Mosaic burst', about: 'Tiny squares near your tap, huge ones far away', peek: .6,
    // QUADTREE: cut a square into four, and each of those into four, but only where
    // detail is wanted. Here "wanted" means close to the tap.
    shapes: o => { const out = [], cut = (x, y, s) => { if (x >= o.w || y >= o.h) return; const d = Math.hypot(x + s / 2 - o.x, y + s / 2 - o.y);
      if (s > Math.max(9 * o.u * o.q, o.fine < 1 ? 6 : 0) && s > (d * .32 + 6 * o.u) * o.fine) { const q = s / 2; cut(x, y, q); cut(x + q, y, q); cut(x, y + q, q); cut(x + q, y + q, q); } else out.push(inPage(rect(x, y, s, s), o.w, o.h)); };
      const big = 128 * Math.max(1, Math.round(o.u)); for (let y = 0; y < o.h; y += big) for (let x = 0; x < o.w; x += big) cut(x, y, big); return out; },
    delay: (o, d) => d / (BLAST.wave * .9 * o.u), round: 0, life: 1.7, hard: true, chunk: 1, own: { skin: 'diamond', skinSteps: 3 },
    move: (p, a, s) => { const q = 6 * p.u * p.jerk, k = 1 - Math.exp(-1.6 * a); s.x += Math.round((p.cx - p.ox) * k * 1.1 / q) * q; s.y += Math.round((p.cy - p.oy) * k * 1.1 / q) * q; }
  },
  glitch: {
    label: 'Glitch', about: 'Bands jump sideways like a broken video tape', peek: .8,
    shapes: o => { const out = []; for (let y = 0; y < o.h;) { const s = Math.max(3, Math.round((5 + 26 * o.rand() ** 2) * o.u * o.q)); out.push(inPage(rect(0, y, o.w, s), o.w, o.h)); y += s; } return out; },
    init: (p, o, d, i) => { p.id = i; p.delay = o.rand() * .5; p.life = 1.1 + 1.3 * o.rand(); p.color = goldenColor(i * 2 + 1); }, delay: () => 0, round: 0, hard: true, flat: true, own: { skin: 'lines' },
    // Ten times a second each band picks a new place. hash2 turns (band, tick) into
    // a fixed "random" number, so the same moment always shows the same glitch.
    move: (p, a, s) => { const n = Math.floor(a * 10 / p.jerk), j = hash2(p.id, n); s.x += (hash2(n, p.id) - .5) * 260 * p.u * Math.min(1, .25 + a * .7) * (j > .3 ? 1 : 0); if (j > .8) s.mix = .75; }
  },
  // --- Lo-fi blends. The picture stays where it was (see ECHO below) while a copy of it
  // breaks up on top, and the two are mixed by a blend mode. `own` holds the controls a
  // mode likes to start with; the Controls panel shows them and can change every one.
  inverse: {
    label: 'Inverse', about: 'Blocks fly out and turn whatever they cross inside out', peek: .7,
    shapes: o => tilesOf(o, 26), delay: (o, d) => d / (BLAST.wave * .8 * o.u), round: 0, life: 1.7, hard: true, own: { meet: 'difference', echo: 'stay', skin: 'usual' },
    move: (p, a, s) => { const q = 9 * p.u * p.jerk, k = 1 - Math.exp(-1.5 * a); s.x += hop((p.cx - p.ox) * k * .9, q); s.y += hop((p.cy - p.oy) * k * .9, q); }
  },
  plates: {
    label: 'Color plates', about: 'Three printing inks slide apart, like a bad print', peek: .75,
    shapes: o => tilesOf(o, 18), delay: (o, d) => d / (BLAST.wave * 1.2 * o.u), round: 0, life: 1.9, even: true, hard: true, own: { meet: 'multiply', echo: 'stay', skin: 'dots', skinSteps: 3 },
    // Neighbours in a row and in a column always get different inks.
    init: (p, o) => { p.ink = (Math.floor(p.cx / o.tile) + Math.floor(p.cy / o.tile)) % 3; p.color = INKS[p.ink]; const t = p.ink * TAU / 3 - TAU / 4; p.dx = Math.cos(t); p.dy = Math.sin(t); p.tile = o.tile; },
    move: (p, a, s) => { const q = p.tile / 2 * p.jerk, k = 190 * p.u * a * a; s.x += hop(p.dx * k, q); s.y += hop(p.dy * k, q); s.mix = .72; }
  },
  trails: {
    label: 'Echo blocks', about: 'Every block drags two late copies of itself', peek: .8,
    // Three copies of each tile on the same path, each leaving a moment after the last.
    // The path is a formula of time, so "the same, but later" is all a trail needs.
    shapes: o => tilesOf(o, 27, 3).flatMap(q => [q, q, q]), delay: (o, d) => d / (BLAST.wave * o.u), round: 0, life: 1.35, even: true, hard: true, own: { meet: 'multiply', echo: 'stay', skin: 'even', skinSteps: 3 },
    init: (p, o, d, i) => { const k = 2 - i % 3, n = i / 3 | 0; p.copy = k; p.delay += k * .13; p.color = goldenColor(n * 2 + 1); const v = (150 + 130 * hash2(n, 3)) * o.u; p.dx = d ? (p.cx - p.ox) / d * v : 0; p.dy = (d ? (p.cy - p.oy) / d : -1) * v; },
    move: (p, a, s) => { const q = 7 * p.u * p.jerk; s.x += hop(thrown(p.dx, 0, .8, a), q); s.y += hop(thrown(p.dy - 60 * p.u, BLAST.gravity * .8 * p.u, .8, a), q); s.mix = p.copy * .38; s.sx = s.sy = 1 - p.copy * .2; }
  },
  interlace: {
    label: 'Interlace', about: 'Odd and even lines slide apart, like a torn video frame', peek: .6,
    shapes: o => { const s = Math.max(3, Math.round(7 * o.u * o.q)), out = []; for (let y = 0; y < o.h; y += s) out.push(inPage(rect(0, y, o.w, s), o.w, o.h)); return out; },
    init: (p, o, d, i) => { p.dx = i % 2 ? 1 : -1; p.id = i >> 2; p.wide = o.w; p.delay = Math.abs(p.cy - o.y) / (BLAST.wave * 1.6 * o.u); }, delay: () => 0,
    round: 0, life: 1.9, even: true, hard: true, flat: true, own: { meet: 'difference', echo: 'stay', skin: 'lines', skinSteps: 3 },
    move: (p, a, s) => { const q = 12 * p.u * p.jerk, k = a / p.life; s.x += p.dx * hop(p.wide * 1.02 * k ** 2.4 + 26 * p.u * hash2(p.id, Math.floor(a * 5)) * Math.min(1, a * 3), q); }
  },
  negative: {
    label: 'Negative', about: 'Squares turn negative in a pattern, then shrink away', peek: .75,
    shapes: o => tilesOf(o, 16), delay: (o, d, c) => turnOf(o, c) * .55 + d / (BLAST.wave * .9 * o.u), round: 0, life: 1.1, even: true, hard: true, own: { meet: 'invert', by: .85, echo: 'stay', echoLast: 1, skin: 'usual', order: 'dots' },
    // It turns once and never flickers: a whole page blinking could harm some people.
    move: (p, a, s) => { s.sx = s.sy = 1 - Math.max(0, Math.floor((a / p.life - .4) * 10)) / 6; }
  },
  dotscreen: {
    label: 'Dot screen', about: 'The picture becomes big printed dots that shrink', peek: .85,
    shapes: o => tilesOf(o, 17), delay: (o, d, c) => turnOf(o, c) * .4 + d / (BLAST.wave * o.u), life: 1.4, even: true, hard: true, chunk: 1, own: { meet: 'multiply', echo: 'stay', echoLast: .7, skin: 'dots', skinCell: 1.5, order: 'diamond' },
    // Cutting a square's corners at 29% of each side leaves a regular octagon.
    move: (p, a, s) => { const k = a / p.life, n = Math.max(2, Math.round(8 / p.jerk)); s.round = .29; s.sx = s.sy = 1.12 * (1 - Math.floor(k * n) / n); }
  },
  blocksmear: {
    label: 'Block smear', about: 'Blocks stretch and drag their colors along, like a broken video file', peek: .85,
    shapes: o => tilesOf(o, 24), delay: (o, d) => d / (BLAST.wave * .9 * o.u), round: 0, life: 1.8, hard: true, flat: true, own: { meet: 'darken', echo: 'stay', skin: 'cross', skinSteps: 3 },
    // Whole neighbourhoods of 3 x 3 blocks go the same way, one of four directions.
    init: (p, o) => { const i = Math.floor(p.cx / o.tile), j = Math.floor(p.cy / o.tile), t = Math.floor(hash2(Math.floor(i / 3), Math.floor(j / 3)) * 4) * TAU / 4; p.dx = Math.round(Math.cos(t)); p.dy = Math.round(Math.sin(t)); p.far = (.4 + .6 * hash2(i, j)) * 170 * o.u; p.tile = o.tile; },
    move: (p, a, s) => { const k = Math.min(1, a / p.life * 1.25) ** 1.5, away = hop(p.far * k, p.tile / 3 * p.jerk), long = 1 + away / p.tile, end = Math.max(0, a / p.life - .72) / .28, thin = 1 - Math.floor(end * 5) / 5; s.x += p.dx * away * .5; s.y += p.dy * away * .5; if (p.dx) { s.sx = long; s.sy = thin; } else { s.sy = long; s.sx = thin; } }
  },
  // --- Melt and blend. Long smooth pieces that run, sag, stir and soak, most of them over
  // the picture they came from, which then fades away.
  drips: {
    label: 'Long drips', about: 'Drips of every width stretch down the page', peek: 1.1, own: { mixed: .8 },
    strands: true, shapes: strands, init: (p, o) => { p.high = o.h; p.fast = .2 + .3 * noise(p.cx / (70 * o.u)) + 1.1 * dripOf(p, o, 20); }, delay: (o, d, c) => .5 * noise(c[0] / (40 * o.u)) + Math.abs(c[0] - o.x) / (BLAST.wave * 1.4 * o.u), round: 0, life: 2.8, even: true, flat: true,
    // Pinned at the top and pulled at the bottom, then the top lets go as well.
    move: (p, a, s) => { const k = p.fast * .55 * a * a, go = Math.max(0, a - 1.1); s.sy = 1 + k; s.y += p.high * k / 2 + p.high * .62 * go * go; }
  },
  colordrips: {
    label: 'Color drips', about: 'Drips run down and pass through new colors on the way', peek: .85, own: { recolor: 'shift', along: 'yes', mixed: .5 },
    // Columns, each cut into lengths, so that drips begin all over the page and not only at its top.
    shapes: o => columns(o, 9).flatMap((c, i) => { const x0 = Math.min(...c.map(q => q[0])), x1 = Math.max(...c.map(q => q[0])), out = []; for (let y = 0, j = 0, l; y < o.h; y += l, j++) { l = Math.max(4, Math.round((26 + 80 * hash2(i, j)) * o.u * Math.sqrt(o.q))); out.push(inPage(rect(x0, y, x1 - x0, l), o.w, o.h)); } return out; }),
    init: (p, o, d, i) => { const ys = p.pts.map(q => q[1]); p.tall = Math.max(...ys) - Math.min(...ys); p.fast = .35 + .9 * hash2(i, 5); p.hold = .5 + .8 * hash2(i, 7); p.delay += .9 * hash2(i, 9); },
    delay: (o, d) => d / (BLAST.wave * 1.2 * o.u), order: LATE_FIRST, round: .25, life: 2.6, even: true, flat: true,
    move: (p, a, s) => { const run = t => t > 0 ? thrown(0, BLAST.gravity * .6 * p.fast * p.u, .5, t) : 0, low = run(a), high = run(a - p.hold); s.y += (low + high) / 2; s.sy = 1 + (low - high) / p.tall; }
  },
  inkrun: {
    label: 'Ink run', about: 'Wet ink runs down over its own picture', peek: .85, own: { mixed: .6, meet: 'multiply', echo: 'stay', echoEnd: 'fade' },
    strands: true, shapes: strands, init: (p, o) => { p.fast = .3 + .7 * noise(p.cx / (26 * o.u)) + .8 * dripOf(p, o, 12); }, delay: (o, d, c) => Math.abs(c[0] - o.x) / (BLAST.wave * o.u) + .3 * noise(c[0] / (30 * o.u)), round: 0, life: 2.6, even: true, flat: true,
    move: (p, a, s) => { s.y += thrown(0, BLAST.gravity * .6 * p.fast * p.u, .6, a); s.sy = 1 + .3 * a * p.fast; }
  },
  negmelt: {
    label: 'Negative melt', about: 'The picture melts and turns itself inside out', peek: .8, own: { meet: 'difference', echo: 'stay', echoEnd: 'fade' },
    strands: true, shapes: strands, init: (p, o) => { p.fast = .3 + .7 * noise(p.cx / (34 * o.u)) + .6 * dripOf(p, o, 18); }, delay: (o, d, c) => Math.abs(c[0] - o.x) / (BLAST.wave * 1.3 * o.u), round: 0, life: 2.5, even: true, flat: true,
    move: (p, a, s) => { s.y += thrown(0, BLAST.gravity * .5 * p.fast * p.u, .5, a); }
  },
  acid: {
    label: 'Acid melt', about: 'Bright colors run down and stain what is under them', peek: .85, own: { meet: 'darken', echo: 'stay', echoEnd: 'fade' },
    strands: true, shapes: strands, init: (p, o) => { p.fast = .35 + .3 * noise(p.cx / (50 * o.u)) + dripOf(p, o, 15); p.color = oklch(.78, .15, p.cx / o.w * 540 + 20); }, delay: (o, d, c) => .7 * noise(c[0] / (50 * o.u)) + Math.abs(c[0] - o.x) / (BLAST.wave * 2 * o.u), round: 0, life: 2.4, even: true, flat: true,
    move: (p, a, s) => { s.y += thrown(0, BLAST.gravity * .5 * p.fast * p.u, .5, a); s.sy = 1 + .4 * a; s.mix = .75 * smooth(a / .6); }
  },
  slump: {
    label: 'Slump', about: 'The picture sinks to the floor in uneven folds', peek: .95,
    shapes: o => columns(o, 6), init: (p, o) => { p.high = o.h; p.fast = .55 + .8 * noise(p.cx / (45 * o.u)); }, delay: (o, d, c) => Math.abs(c[0] - o.x) / (BLAST.wave * 1.4 * o.u), round: 0, life: 2.4, even: true, flat: true,
    // Squashed toward the bottom edge: height k, so the middle sits half of that above it.
    move: (p, a, s) => { const k = Math.exp(-p.fast * a * a * 1.1); s.sy = k; s.y = p.cy + p.high / 2 * (1 - k); }
  },
  windmelt: {
    label: 'Wind melt', about: 'Rows are blown sideways and soak into the rest', peek: .8, own: { meet: 'multiply', echo: 'stay', echoEnd: 'fade' },
    shapes: o => { const s = Math.max(2, Math.round(6 * o.u * o.q)), out = []; for (let y = 0; y < o.h; y += s) out.push(inPage(rect(0, y, o.w, s), o.w, o.h)); return out; },
    init: (p, o) => { p.wide = o.w; p.fast = .3 + 1.1 * noise(p.cy / (30 * o.u)); }, delay: (o, d, c) => Math.abs(c[1] - o.y) / (BLAST.wave * o.u), round: 0, life: 2.4, even: true, flat: true,
    move: (p, a, s) => { const k = p.fast * .5 * a * a; s.sx = 1 + k * .5; s.x += p.wide * (k * .25 + k * .4); }
  },
  stir: {
    label: 'Stirred paint', about: 'The middle turns fast and the rim slowly, like a spoon in paint', peek: .95,
    own: { border: 0 }, shapes: o => ringBlocks(o, 11, 48, 1), delay: () => 0, seams: true, round: 0, life: 3, even: true,
    init: (p, o, d) => { p.far = Math.exp(-((Math.round(d / o.step) * o.step / (.42 * farCorner(o))) ** 2)); },
    // One angle per ring, so rings stay whole and only slide past each other.
    move: (p, a, s) => { const t = 5.2 * p.far * (1 - Math.exp(-.9 * a)), q = rotate(p.cx - p.ox, p.cy - p.oy, t); s.x = p.ox + q[0]; s.y = p.oy + q[1]; s.rot = t; }
  },
  lava: {
    label: 'Lava lamp', about: 'Soft blobs of picture swell and rise through it', peek: .9, own: { meet: 'multiply', echo: 'stay', echoEnd: 'fade' },
    shapes: o => scatter(o, 46), init: (p, o) => { p.phase = o.rand() * TAU; p.fast = .5 + .8 * o.rand(); p.spin *= .12; }, delay: (o, d) => d / (BLAST.wave * .8 * o.u) + o.rand() * .3, round: .28, life: 2.8, even: true, flat: true,
    move: (p, a, s) => { s.y -= 52 * p.fast * p.u * a * a; s.x += 16 * p.u * Math.sin(a * 2.2 + p.phase) * smooth(a); s.sx = 1 + .35 * a + .1 * Math.sin(a * 3 + p.phase) * smooth(a); s.sy = 1 + .35 * a - .1 * Math.sin(a * 3 + p.phase) * smooth(a); s.rot = p.spin * a; }
  },
  bleed: {
    label: 'Bleed', about: 'Every spot swells and soaks into its neighbours, like wet watercolor', peek: .8, own: { meet: 'multiply', echo: 'stay', echoEnd: 'fade' },
    shapes: o => tilesOf(o, 24), init: (p, o) => { p.fast = .6 + .8 * o.rand(); p.spin = (o.rand() - .5) * .5; }, delay: (o, d) => d / (BLAST.wave * .8 * o.u) + o.rand() * .25, round: .29, life: 2, even: true, flat: true,
    move: (p, a, s) => { s.sx = s.sy = 1 + 1.5 * p.fast * (1 - Math.exp(-1.2 * a)); s.rot = p.spin * a; }
  },
  exposure: {
    label: 'Double exposure', about: 'Two more prints of the whole picture drift across it', peek: .9, own: { meet: 'multiply', echo: 'stay', echoEnd: 'fade' },
    shapes: o => [0, 1].map(() => rect(0, 0, o.w, o.h)), init: (p, o, d, i) => { p.copy = i; p.way = i ? -1 : 1; }, delay: () => 0, round: 0, life: 3, even: true, flat: true, spin: 0,
    move: (p, a, s) => { const k = 1 - Math.exp(-.8 * a); s.x += p.way * 120 * p.u * k; s.y += p.way * 46 * p.u * k; s.sx = s.sy = 1 + .16 * k * p.way; s.rot = .14 * k * p.way; }
  },
  zoomtrail: {
    label: 'Zoom trail', about: 'Prints of the picture grow out of your tap, one after another', peek: 1, own: { meet: 'darken', echo: 'stay', echoEnd: 'fade' },
    shapes: o => Array.from({ length: 6 }, () => rect(0, 0, o.w, o.h)), init: (p, o, d, i) => { p.copy = i; p.delay = (5 - i) * .24; } /* the top print leaves first, or it would hide the others */, delay: () => 0, round: 0, life: 1.7, even: true, flat: true, spin: 0, zoom: true,
    move: (p, a, s) => { const k = Math.exp(.75 * a * a); s.x = p.ox + (p.cx - p.ox) * k; s.y = p.oy + (p.cy - p.oy) * k; s.sx = s.sy = k; }
  },
  // --- Liquid. One sheet, the whole picture, bent by a formula: see liquid.js.
  liquify: liquid('push', 'Liquify', 'Fingers push the paint into folds and swirls', 'Faces, animals and solid shapes', 'shapes', { area: 260 }),
  flipdrips: liquid('run', 'Inverting drips', 'Drips run down over the picture and turn inside out on the way', 'Solid shapes and big words. Tap near the lower edge', 'shapes', { flow: 'negative', flowStep: 45, area: 260 }, 2.4),
  smoke: liquid('smoke', 'Colored smoke', 'Paint rises in wavy plumes, each print another color', 'Words, lines and dark shapes on white paper', 'shapes', { flow: 'shift', flowStep: 70, trail: 5, trailGap: .16, area: 230 }),
  marbling: liquid('marble', 'Marbling', 'Combs drag the whole page into marbled paper', 'Stripes, plaid and full pages of color', 'strata', { area: 620 }, 2.4),
  whirlpool: liquid('whirl', 'Whirlpool', 'Spins into a spiral of picture and negative', 'Stripes, or a spot where several colors meet', 'strata', { flow: 'negative', flowStep: 75, flowSoft: .1, area: 250 }),
  ripples: liquid('ripple', 'Drop in water', 'Round rings bend the picture and change its color', 'Large plain areas and small patterns', 'quilt', { flow: 'shift', flowStep: 60, area: 260 }),
  taffy: liquid('taffy', 'Taffy pull', 'Pulls the paint sideways into long strands', 'Words and single shapes with room beside them', 'shapes', { flow: 'shift', flowStep: 90, trail: 3, trailGap: .22, area: 240 }),
  tunnel: liquid('tunnel', 'Print tunnel', 'Small prints of the whole picture, one inside the other, every other one a negative', 'A finished picture', 'petals', { flow: 'negative', flowSoft: 0, flowPaper: 'change', area: 280 }),
  bubbles: liquid('bubble', 'Rising bubbles', 'Round lenses swell up, with a negative ring in each', 'Dots, flowers and other small patterns', 'petals', { flow: 'negative', flowStep: 60, flowSoft: .1, area: 240 }),
  funhouse: liquid('fun', 'Funhouse mirror', 'The picture sways wide and narrow and its colors trade places', 'Faces, animals, words, plaid', 'plaid', { flow: 'trade', flowStep: 40, area: 420 }),
  wetglass: liquid('glass', 'Wet glass', 'Long panes of the picture shoot past each other, all one way', 'Full pages with many colors, and photos', 'terrazzo', { turn: 25, area: 320 }),
  hotwax: liquid('wax', 'Hot wax', 'A hot blast throws the paint one way in long tongues', 'Solid shapes and full pages of color', 'shapes', { turn: -30, area: 300 }),
  // --- 1998 style. Big flat colors, chunky pixels, hard edges and choppy motion: how a paint
  // program for children blew things up when screens were small. `extra` pieces with a `go` of
  // their own fly by that formula and not by the usual throw: go(p, age, place).
  colorrays: {
    label: 'Color rays', about: 'Lines of color shoot out of your tap and push the picture away', peek: .5, own: { ...RETRO, border: 0 },
    shapes: o => tilesOf(o, 22), delay: (o, d) => .12 + d / (BLAST.wave * 1.1 * o.u), round: 0, life: 1.1, even: true, hard: true, chunk: 1,
    move: (p, a, s) => { hopOut(p, a, s, 1.7); s.sx = s.sy = stepsDown(a / p.life); },
    // Three volleys. A ray grows to its full length while it leaves the tap, then flies on.
    over: o => Array.from({ length: many(o, 96) }, (_, i) => { const t = golden(i) * TAU, long = (50 + 150 * o.rand()) * o.u, wide = (3 + 6 * o.rand()) * o.u;
      return drawn(o, { delay: i % 3 * .28 + .12 * o.rand(), life: 1.1, long, v: (430 + 420 * o.rand()) * o.u, turn: t, color: goldenColor(i), pts: rect(-long / 2, -wide / 2, long, wide), go: flyLine }); })
  },
  shockrings: {
    label: 'Shock waves', about: 'Rings of dashes roll out and shake the picture as they pass', peek: .75, own: RETRO,
    shapes: o => ringBlocks(o, 14, 40, 1), init: (p, o, d) => { p.far = d; }, delay: (o, d) => d / (420 * o.u), round: 0, life: 1.7, even: true, seams: true, hard: true, zoom: true,
    // Every wave that passes knocks the ring out and lets it fall back, harder each time; the last one takes it along.
    move: (p, a, s) => { const k = Math.min(60, 1 + 26 * p.u / (p.far + 30 * p.u) * Math.max(0, Math.sin(a * 11)) + 2.2 * Math.max(0, a - 1) ** 2 * 4); s.x = p.ox + (p.cx - p.ox) * k; s.y = p.oy + (p.cy - p.oy) * k; s.sx = s.sy = k; },
    over: o => Array.from({ length: 5 }, (_, i) => Array.from({ length: 30 }, (_, j) => { const far = farCorner(o) * 1.1, t = (j + i % 2 / 2) * TAU / 30, wide = far * TAU / 30 * .55;
      return drawn(o, { delay: i * .3, life: far / (420 * o.u), v: 420 * o.u, far, turn: t, color: goldenColor(i * 2 + 1), pts: rect(-6 * o.u, -wide / 2, 12 * o.u, wide),
        go: (p, a, s) => { const r = p.v * a * p.f; s.x = p.cx + r * Math.cos(p.turn); s.y = p.cy + r * Math.sin(p.turn); s.rot = p.turn; s.sy = Math.min(1, r / p.far) + .02; } }); })).flat()
  },
  zigzag: {
    label: 'Zigzag lightning', about: 'Colored bolts crack across the picture and it falls to bits', peek: .6, own: RETRO,
    loose: true, shapes: o => scatter(o, 130), delay: (o, d) => .35 + d / (BLAST.wave * .9 * o.u), round: 0, hard: true, chunk: 1,
    // A bolt is a walk away from the tap that keeps turning left and right. Its pieces switch
    // on one after another and go out together.
    over: o => Array.from({ length: many(o, 13) }, (_, i) => { const n = 9, t = (i + .6 * o.rand()) / many(o, 13) * TAU, step = farCorner(o) / n * 1.1, wide = (5 + 6 * o.rand()) * o.u, late = o.rand() * .5; let x = o.x, y = o.y;
      return Array.from({ length: n }, (_, k) => { const a = t + (k & 1 ? 1 : -1) * (.45 + .4 * o.rand()), l = step * (.8 + .4 * o.rand()), cx = x + l / 2 * Math.cos(a), cy = y + l / 2 * Math.sin(a), w = wide * (1 - k / n * .7); x += l * Math.cos(a); y += l * Math.sin(a);
        return drawn(o, { cx, cy, delay: late + k * .035, life: 1.15 - k * .035, color: goldenColor(i * 2), turn: a, pts: rect(-l / 2 - w * .3, -w / 2, l + w * .6, w), go: (p, a, s) => { s.rot = p.turn; s.sy = stepsDown(a / p.life); } }); }); }).flat()
  },
  kaboom: {
    label: 'Kaboom', about: 'A comic-book star jumps out of your tap', peek: .55, own: RETRO,
    shapes: o => tilesOf(o, 24), delay: (o, d) => .2 + d / (BLAST.wave * o.u), round: 0, life: 1.4, even: true, hard: true, flat: true, chunk: 1,
    move: (p, a, s) => { hopOut(p, a, s, 1.5); s.y += 220 * p.u * a * a; s.sx = s.sy = stepsDown(a / p.life); },
    // Four stars, one inside the other: ink, two colors, and a pale middle. A star is not
    // convex, so it is dealt out in slices: middle, valley, point, next valley.
    over: o => { const n = 15, long = Array.from({ length: n }, () => .72 + .28 * o.rand()), R = 185 * o.u;
      return [[1.07, [24, 22, 28]], [1, goldenColor(0)], [.74, goldenColor(4)], [.46, [255, 250, 226]]].flatMap(([k, color], j) => long.flatMap((q, i) => { const at = (r, t) => [r * R * k * Math.cos(t * TAU / n), r * R * k * Math.sin(t * TAU / n)], poly = [[0, 0], at(.5, i - .52), at(q, i), at(.5, i + .52)], c = centroid(poly);
        return drawn(o, { mx: c[0], my: c[1], delay: j * .05, life: 1.3 - j * .05, color, pts: poly.map(z => [z[0] - c[0], z[1] - c[1]]), go: (p, a, s) => { const z = p.f * Math.min(1, .35 + a * 5) * (1 + .07 * Math.sin(a * 26) * Math.exp(-3 * a)) * stepsDown(a / p.life); s.x = p.cx + p.mx * z; s.y = p.cy + p.my * z; s.sx = s.sy = z; } }); })); }
  },
  smokebomb: {
    label: 'Smoke bomb', about: 'Dithered smoke billows up and the picture is gone behind it', peek: .8, own: { ...RETRO, skin: 'usual', skinSteps: 3 },
    shapes: o => tilesOf(o, 13), delay: (o, d) => .35 + turnOf(o, [d, d * .7]) * .4 + d / (BLAST.wave * .55 * o.u), round: 0, life: .3, even: true, hard: true, chunk: 1, move: () => {},
    over: o => puffs(o, 120, (i, k) => { const t = golden(i) * TAU, r = Math.sqrt(k) * farCorner(o) * .95; return { delay: k * 1.15, life: 1.3 + .5 * o.rand(), size: (26 + 34 * o.rand()) * o.u, dx: r * Math.cos(t), dy: r * Math.sin(t) * .8, up: (50 + 70 * o.rand()) * o.u, color: grayOf(.28 + .62 * o.rand()) }; })
  },
  mushroomcloud: {
    label: 'Mushroom cloud', about: 'A column of fire and smoke climbs and rolls over at the top', peek: .85, own: { ...RETRO, skin: 'coarse', skinSteps: 4 },
    shapes: o => tilesOf(o, 20), delay: (o, d) => .25 + d / (BLAST.wave * .8 * o.u), round: 0, life: 1.5, even: true, hard: true, chunk: 1,
    move: (p, a, s) => { hopOut(p, a, s, 1.3); s.y += 260 * p.u * a * a; s.sx = s.sy = stepsDown(a / p.life); },
    // Two in five make the column, the rest the cap: up first, then out to the side and back under.
    over: o => puffs(o, 120, (i, k) => { const cap = i % 5 > 1, side = o.rand() * 2 - 1; return { delay: k * .9, life: 2.1 - k * .6, size: (cap ? 24 + 20 * o.rand() : 15 + 9 * o.rand()) * o.u, high: (cap ? 185 : 165 * o.rand()) * o.u, wide: cap ? side * 125 * o.u : side * 14 * o.u, roll: cap ? Math.abs(side) * 48 * o.u : 0, color: i % 3 ? grayOf(.35 + .5 * o.rand()) : pick(HEAT, .15 + .55 * o.rand()),
      go: (p, a, s) => { const up = 1 - Math.exp(-3.2 * a), out = smooth((a - .15) / .9); s.x = p.cx + p.wide * (p.roll ? out : 1) * p.f; s.y = p.cy - (p.high * up - p.roll * out ** 2) * p.f; s.sx = s.sy = Math.min(1, .3 + a * 2) * stepsDown(a / p.life); } }; })
  },
  rubble: {
    label: 'Dust and rubble', about: 'It crashes to the floor in blocks and throws up clouds of dust', peek: .95, own: RETRO,
    loose: true, shapes: o => scatter(o, 120), delay: (o, d) => d / (BLAST.wave * o.u) + o.rand() * .15, round: 0, life: 2.3, even: true, hard: true, chunk: 1,
    init: (p, o, d) => { MODES.bounce.init(p, o, d); p.spin = Math.sign(p.spin) * Math.min(1.5, Math.abs(p.spin)); }, move: (p, a, s) => MODES.bounce.move(p, a, s),
    over: o => [...puffs(o, 60, (i, k) => ({ cx: golden(i) * o.w, cy: o.h, delay: .75 + .8 * o.rand(), life: .8 + .5 * o.rand(), size: (18 + 26 * o.rand()) * o.u, dx: (o.rand() - .5) * 70 * o.u, dy: 0, up: (16 + 50 * o.rand()) * o.u, color: grayOf(.55 + .35 * o.rand()) })),
      ...Array.from({ length: many(o, 90) }, (_, i) => { const t = golden(i) * TAU, v = (130 + 260 * o.rand()) * o.u, z = (2 + 4 * o.rand()) * o.u; return { extra: true, cx: o.x, cy: o.y, delay: .15 * o.rand(), life: 1.6, vx: v * Math.cos(t), vy: v * Math.sin(t) - 90 * o.u, spin: 0, color: i % 3 ? grayOf(.2 + .4 * o.rand()) : goldenColor(i), pts: rect(-z, -z, 2 * z, 2 * z) }; })]
  },
  accordion: {
    label: 'Accordion', about: 'The picture folds up like a paper fan and shoots away', peek: .6, own: RETRO,
    shapes: o => { const out = [], s = Math.max(2, Math.round((o.fold = 42 * o.u * o.q) / 7)); for (let x = 0; x < o.w; x += s) out.push(inPage(rect(x, 0, s, o.h), o.w, o.h)); return out; },
    // near: 0 on a fold far from you, 1 on one close by. In between, the sheet slants.
    init: (p, o) => { const v = (p.cx - o.x) / o.fold, k = Math.floor(v), f = v - k; p.near = k & 1 ? 1 - f : f; p.dim = k & 1; p.mid = o.h / 2; p.high = o.h; p.wide = Math.max(...p.pts.map(q => q[0])) * 2; }, delay: () => 0, round: 0, life: 1.9, even: true, hard: true, flat: true,
    // A leaf turned by t looks cos t as wide. Its near edge also looks taller than its far one.
    move: (p, a, s) => { const k = clamp(a / 1.35), t = 1.5 * smooth(k), c = Math.cos(t), e = Math.sin(t), go = Math.max(0, a - 1.4) / .5; s.x = p.ox + (p.cx - p.ox) * c; s.sx = c + 1.2 / p.wide; s.sy = 1 + e * (.42 * p.near - .3); s.y = p.mid + (p.cy - p.mid) * s.sy - 1.7 * p.high * go * go; if (p.dim) { s.color = DARK; s.mix = .34 * e; } }
  },
  foldover: {
    label: 'Paper fold', about: 'The page folds over itself, corner first, and shows its colored back', peek: .55, own: { ...RETRO, turn: -25 },
    shapes: o => { const s = Math.max(2, Math.round(4 * o.u * o.q)), out = []; for (let y = 0; y < o.h; y += s) out.push(inPage(rect(0, y, o.w, s), o.w, o.h)); return out; },
    init: (p, o) => { p.high = o.h; p.tall = Math.max(...p.pts.map(q => q[1])) * 2; p.color = goldenColor(3 + (Math.floor(p.cy / (22 * o.u)) & 1) * 4); }, delay: () => 0, round: 0, life: 1.9, even: true, hard: true, flat: true,
    // A MIRROR THAT MOVES. The fold is a line sliding up. What it has passed lands as far
    // above it as it was below:      new = 2 fold - old
    move: (p, a, s) => { const q = a / p.life, fold = p.high * (1 - q * (1.15 - .15 * q)); s.moved = p.cy > fold; if (s.moved) { s.y = 2 * fold - p.cy; s.sy = 1 + 1.2 / p.tall; s.mix = .92; } }
  },
  wackybend: {
    label: 'Wacky bend', about: 'The picture wobbles like rubber, wilder and wilder, until it snaps', peek: .6, own: RETRO,
    shapes: o => { const s = Math.max(2, Math.round(5 * o.u * o.q)), out = []; for (let y = 0; y < o.h; y += s) out.push(inPage(rect(0, y, o.w, s), o.w, o.h)); return out; },
    init: (p, o) => { p.at = (p.cy - o.y) / (46 * o.u); p.wide = o.w; }, delay: () => 0, round: 0, life: 2, even: true, hard: true, flat: true,
    // Two waves run through the rows. They swing farther all the time, and squeeze and stretch
    // the rows as they go; at the end each row lets go to the side it was swinging to.
    move: (p, a, s) => { const w = Math.sin(p.at + 5 * a) + .45 * Math.sin(p.at * 2.3 - 7 * a), far = 78 * p.u * a ** 1.5, go = Math.max(0, a - 1.35) / .65; s.x = p.ox + (p.cx - p.ox) * (1 + .5 * Math.sin(p.at * .8 - 4 * a) * Math.min(1, a)) + far * w + Math.sign(w) * p.wide * 1.7 * go * go; s.sx = 1 + .5 * Math.sin(p.at * .8 - 4 * a) * Math.min(1, a); }
  },
  sparkler: {
    label: 'Sparkler', about: 'A fountain of sparks shoots up and slowly eats the picture away', peek: 1.3, own: { border: 0, round: 0, weave: 'plain' },
    // When a tile goes: its place in the chosen order, blurred by a throw of the dice.
    shapes: o => tilesOf(o, 6), delay: (o, d, c) => { const { eat, rough, burn } = o.ctl, near = Math.min(...jetsOf(o).map(j => Math.hypot(j[0] - c[0], j[1] - c[1]))), k = { tap: near / farCorner(o), even: noise2(c[0] / (30 * o.u), c[1] / (30 * o.u)), up: 1 - c[1] / o.h, down: c[1] / o.h }[eat]; return .15 + burn * (Math.min(1, k) * (1 - rough) + hash2(c[0] + 5, c[1] + 9) * rough); },
    // Most tiles burn up where they are. The rest are carried off by the sparks.
    init: (p, o) => { p.rides = hash2(p.cx, p.cy) < o.ctl.lift; p.life = p.rides ? 1.2 : .45; p.side = (o.rand() - .5) * 120 * o.u; p.up = (160 + 260 * o.rand()) * o.u; },
    order: LATE_FIRST, round: 0, even: true, flat: true,
    move: (p, a, s) => { const k = a / p.life; if (p.rides) { s.x += thrown(p.side, 0, 1, a); s.y += thrown(-p.up, BLAST.gravity * .7 * p.u, 1, a); s.rot = p.spin * a; s.sx = s.sy = 1 - .75 * smooth(k); } else s.sx = s.sy = 1 - k; },
    // Sparks leave one after another for as long as it burns. One in four only spits a little way, to any side.
    over: o => { const c = o.ctl, n = Math.min(2000, Math.round(280 * c.burn * c.sparks)), up = -TAU / 4 + c.turn * Math.PI / 180, size = 4 * c.fat * o.u, hot = c.color === 'picture' && c.glow === 'gold', shape = [[-.5, 0], [.25, -.5], [.5, 0], [.25, .5]].map(q => q.map(v => v * size));
      if (c.turn) o.jets = null;
      return Array.from({ length: n }, (_, i) => {
        const spit = i % 4 === 3, a = up + (spit ? o.rand() * TAU : (o.rand() + o.rand() - 1) / 2 * c.fan * Math.PI / 180), v = (spit ? 60 + 170 * o.rand() : 260 + 360 * o.rand()) * o.u, [cx, cy] = jetsOf(o)[i % c.jets];
        const p = drawn(o, { cx, cy, ctl: c, delay: (i + o.rand()) / n * c.burn, life: spit ? .3 : .75 + .7 * o.rand(), vx: v * Math.cos(a), vy: v * Math.sin(a), size, hot, beat: 18 + 22 * o.rand(), pts: shape, go: streak,
          color: c.glow === 'rainbow' ? oklch(.72, .16, i / n * 1080) : c.glow === 'mine' ? i & 1 ? c.c2 : c.c1 : goldenColor(i) });
        if (spit || o.rand() >= c.crackle) return p;
        const at = .45 + .4 * o.rand(), first = o.rand() * TAU; return [p, ...Array.from({ length: 5 }, (_, k) => ({ ...p, at, turn: first + k * TAU / 5, far: (9 + 12 * o.rand()) * o.u * Math.sqrt(c.fat), go: crackle }))];
      }).flat(); }
  }
};
// The controls as a mode likes them: the usual values with its own on top.
export const normalOf = mode => ({ ...BLAST_DEFAULTS, ...MODES[mode]?.own });

// How the picker groups them. A mode may sit in more than one group.
export const GROUPS = {
  all: ['All explosions', Object.keys(MODES)],
  circles: ['Circles and shapes', ['rings', 'bullseye', 'neon', 'frames', 'flowers', 'diamonds', 'splats', 'popart', 'vacuum']],
  pieces: ['Breaking up', ['firecracker', 'chain', 'glass', 'popcorn', 'bricks', 'confetti', 'checker', 'bounce', 'flyout', 'sparkler', 'pixelpop', 'mosaic']],
  lofi: ['Lo-fi pixels', ['pixelpop', 'dissolve', 'pixelrain', 'mosaic', 'glitch']],
  blends: ['Lo-fi blends', ['inverse', 'plates', 'trails', 'interlace', 'negative', 'dotscreen', 'blocksmear']],
  melts: ['Melt and blend', ['drips', 'colordrips', 'inkrun', 'negmelt', 'acid', 'slump', 'windmelt', 'stir', 'lava', 'bleed', 'exposure', 'zoomtrail', 'melt']],
  liquid: ['Liquid', Object.keys(MODES).filter(k => MODES[k].sheet)],
  retro: ['1998 style', ['colorrays', 'shockrings', 'zigzag', 'kaboom', 'smokebomb', 'mushroomcloud', 'rubble', 'accordion', 'foldover', 'wackybend']],
  slides: ['Coming apart', ['apart', 'sunburst', 'strips', 'lift', 'flip']],
  color: ['Colorful', ['colorburst', 'fireworks', 'sparkler', 'poppers', 'volcano', 'splats', 'bullseye', 'neon', 'flowers', 'popart']]
};

// ALL SORTS OF DEBRIS. Take the cells of a Voronoi cut and break some of them again:
//      whole      splinters     wedges       crumbs
//      .--.        .||.          .\\|/.        .-,-.
//     |    |      | || |        |--*--|      |_:_|_|
//      '--'        '||'          '/|\\'        '-'-'
// Every cut only divides a cell along straight lines, so the parts still fill it
// exactly and stay convex. At time 0 the page is whole, whatever the mix.
export function splitUp(cells, shape, u, rand) {
  if (shape === 'chunks') return cells;
  return cells.flatMap(cell => {
    const r = rand(), a = rand() * TAU, [cx, cy, area] = centroid(cell), size = Math.sqrt(area); if (size < 9 * u) return [cell];
    const kind = shape !== 'mixed' ? shape : r < .3 ? 'chunks' : r < .58 ? 'splinters' : r < .78 ? 'crumbs' : 'wedges';
    if (kind === 'splinters') {        // parallel cuts, uneven on purpose
      const nx = Math.cos(a), ny = Math.sin(a), n = Math.min(6, 2 + Math.round(size / (11 * u))), at = Array.from({ length: n - 1 }, (_, i) => ((i + 1 + (rand() - .5) * .6) / n - .5) * size * 1.15), out = []; let rest = cell;
      for (const d of at) { const x = cx + nx * d, y = cy + ny * d; out.push(clipHalf(rest, x, y, nx, ny)); rest = clipHalf(rest, x, y, -nx, -ny); if (rest.length < 3) break; }
      return [...out, rest].filter(p => p.length > 2);
    }
    if (kind === 'wedges') return cell.map((p, i) => [[cx, cy], p, cell[(i + 1) % cell.length]]);
    if (kind === 'crumbs') {           // a small Voronoi cut inside the cell
      const n = Math.min(9, 3 + Math.round(size / (9 * u))), seeds = Array.from({ length: n }, () => { const t = rand() * TAU, q = Math.sqrt(rand()) * size * .55; return [cx + q * Math.cos(t), cy + q * Math.sin(t)]; });
      return seeds.map((s, i) => seeds.reduce((p, q, j) => j === i || p.length < 3 ? p : clipHalf(p, (s[0] + q[0]) / 2, (s[1] + q[1]) / 2, q[0] - s[0], q[1] - s[1]), cell)).filter(p => p.length > 2);
    }
    return [cell];
  });
}

export function buildBlast({ mode, w, h, x, y, seed = 1, calm = false, u = h / UNIT_H, ctl = {} }) {
  ctl = { ...BLAST_DEFAULTS, c1: C.clay, c2: C.teal, ...ctl }; firstColor = ctl.tones;
  const paper = { white: [255, 255, 255], black: [20, 20, 22], first: ctl.c1, second: ctl.c2 }[ctl.behind];
  const m = MODES[mode], rand = rng(seed), o = { w, h, x, y, u, rand, paper, ctl, n: ctl.pieces, fine: FINE_CUT.includes(mode) ? 1 / ctl.detail : 1 }, pieces = []; o.q = o.fine / Math.sqrt(ctl.pieces);
  // TURNING THE CUT. Rather than teach forty modes about angles, turn the page under them.
  // The mode works in its own upright frame, which is just big enough to hold the turned
  // page, and cuts and moves there as always. Afterwards every point is turned back:
  //      page = tap + R(angle) (own - tap in own frame)
  // Pieces that would lie outside the page are clipped away, so it is still covered once.
  const tilt = TURNS.includes(mode) ? ctl.turn * Math.PI / 180 : 0, turned = tilt !== 0 && !m.stars && !m.sheet; let corners = null, back = q => q;
  if (turned) {
    const c = [[0, 0], [w, 0], [w, h], [0, h]].map(([a, b]) => rotate(a - x, b - y, -tilt)), x0 = Math.min(...c.map(q => q[0])), y0 = Math.min(...c.map(q => q[1]));
    Object.assign(o, { x: -x0, y: -y0, w: Math.max(...c.map(q => q[0])) - x0, h: Math.max(...c.map(q => q[1])) - y0 }); corners = c.map(q => [q[0] - x0, q[1] - y0]); back = (px, py) => { const q = rotate(px - OX, py - OY, tilt); return [x + q[0], y + q[1]]; };
  }
  const OX = o.x, OY = o.y;
  const insideTurned = q => corners.reduce((p, a, i) => { const e = corners[(i + 1) % 4]; return p.length > 2 ? clipHalf(p, a[0], a[1], e[1] - a[1], a[0] - e[0]) : p; }, q);
  const [lo, hi] = [m.speed ? 140 : BLAST.speedMin, BLAST.speedMax];
  for (let poly of m.loose ? splitUp(m.shapes(o), ctl.shape, u, rng(seed + 7)) : m.shapes(o)) {
    if (turned) poly = insideTurned(poly); if (poly.length < 3) continue;
    const [cx, cy, area] = centroid(poly);
    if (area < 1) continue;
    const dx = cx - o.x, d = Math.hypot(dx, cy - o.y);
    // POLAR LAUNCH. Choose an angle from straight up and a speed, then turn them
    // into sideways and up-down parts with sine and cosine:
    //      up          Pieces left of the tap lean left, pieces right of it lean
    //    \ | /         right, never past 75 degrees, so everything goes up a
    //   ---x---        little first and then gravity takes over.
    const lean = clamp(dx / (150 * u) + (rand() - .5) * .9, -1, 1) * BLAST.cone * Math.PI / 180;
    const v = (lo + (hi - lo) * rand()) * u;
    const p = {
      cx, cy, ox: o.x, oy: o.y, u, r: Math.sqrt(area), jerk: ctl.jerk,
      pts: poly.map(p => [p[0] - cx, p[1] - cy]),
      delay: m.delay(o, d, [cx, cy]), life: m.life ? m.life * (m.even ? 1 : .85 + .15 * rand()) : BLAST.lifeMin + (BLAST.lifeMax - BLAST.lifeMin) * rand(),
      vx: v * Math.sin(lean), vy: -v * Math.cos(lean),
      spin: calm ? 0 : (rand() - .5) * 8 * (m.spin ?? 1), color: null
    };
    m.init?.(p, o, d, pieces.length); pieces.push(p);
  }
  const own = pieces.length;
  if (m.order) pieces.sort(m.order);
  // Extra colored pieces: shapes that grow on top, or sparks that fly.
  if (turned) Object.assign(o, { x, y, w, h });
  for (const p of m.over?.(o) || []) { if (calm) p.spin = 0; pieces.push({ cx: x, cy: y, u, r: 1, life: 99, star: !p.extra, last: p.color === paper, ...p }); }   // last: the clean paper that ends it
  // Used as a mask, growing shapes take turns: one opens the mask, the next closes it.
  if (ctl.cut && m.stars) pieces.filter(p => p.star && !p.last).forEach((p, i) => p.window = i % 2 === 1);
  // The controls act on finished pieces, after all the random numbers are drawn, so
  // moving a slider changes the look of this explosion and does not reshuffle it.
  if (turned) for (const p of pieces) if (!p.star && !p.extra) { p.loc = { x: p.cx, y: p.cy }; [p.cx, p.cy] = back(p.cx, p.cy); p.tilt = tilt; }
  else if (tilt && p.star) p.tilt = tilt;
  // VARIATION. Each piece draws its own five numbers from -1 to 1, once, from a separate
  // list. Sliders only say how much they count, so nothing jumps while you try them.
  // Strands take theirs from slow noise instead, or neighbours would part and the drips would fray.
  const luck = rng(seed + 71), any = () => luck() * 2 - 1, slow = p => [1, 2, 3, 4, 5].map(k => 2 * noise2(p.cx / (40 * u), seed + 9 * k) - 1);
  for (const p of pieces) { const [a, b, c, d, e] = m.strands ? slow(p) : [any(), any(), any(), any(), any()]; p.lucky = [a, b, c, d]; if (!p.last && !p.sheet) p.delay += ctl.vtime * .45 * (a + 1); if (!p.star) p.life *= 1 + ctl.vlife * .7 * e; }
  const lut = ctl.color === 'blend' ? ramp(ctl.c1, ctl.c2) : ctl.color === 'heat' ? HEAT : null, far = farCorner(o), tone = rng(seed + 99);
  pieces.forEach((p, i) => {
    p.delay /= ctl.wave; p.spin *= ctl.spin; if (!p.star) p.life *= ctl.life;
    // Blocks: sample the picture on a coarse grid centered on the piece.
    if (!p.star && !p.extra) p.chunk = (m.chunk ? PIXEL : ctl.chunk) * u;
    if (p.vx !== undefined) { p.vx *= ctl.force; p.vy *= ctl.force; } p.f = ctl.force;
    if (ctl.color === 'picture' || p.window || p.star && p.color === paper) return;
    const d = Math.hypot(p.cx - x, p.cy - y) / far, k = p.star ? (i - own) / Math.max(1, pieces.length - own - 1) : p.extra ? tone() : clamp(d);
    p.color = ctl.color === 'rainbow' ? oklch(.68, .15, 360 * (p.star ? k * 2 : k + Math.atan2(p.cy - y, p.cx - x) / TAU))
      : ctl.color === 'bands' ? goldenColor(p.star || p.extra ? i : Math.floor(d * 9)) : ctl.color === 'set' ? goldenColor(tone() * 60 | 0)
      : ctl.color === 'shadow' ? [34 + 40 * k, 34 + 40 * k, 40 + 40 * k].map(Math.round) : pick(lut, k);
    p.dyed = !p.star && !p.extra; p.heat = ctl.color === 'heat' && !p.star;
  });
  // SURFACES. Four in ten stay plain; busy debris needs some calm to stand against.
  // Blocks that must look like one ring, and the pixel modes, keep the bare picture.
  const cloth = rng(seed + 31), bare = m.seams || m.hard || m.flat;
  pieces.forEach(p => { const r = cloth(), q = cloth(); p.weave = p.star || p.window || bare && !p.extra ? 0 : ctl.weave !== 'mixed' ? WEAVE_NAMES.indexOf(ctl.weave) : r < .4 ? 0 : 1 + (q * (WEAVE_NAMES.length - 1) | 0); });
  // BIG SHAPES. Each growing circle, flower or splat is a colored glass over the picture. Work
  // out which glass each one is, and how soft its rim: a share of its size.
  if (!ctl.cut) { let n = 0; pieces.forEach(p => { if (!p.star) return; p.layer = n; if (!p.last && !p.window) { p.glass = ctl.glass === 'paint' ? 0 : ctl.glass === 'cycle' ? CYCLE[n % CYCLE.length] : GLASS.indexOf(ctl.glass); n++; } if (!p.last) p.soft = Math.min(.95, ctl.feather * (1 + ctl.featherVary * p.lucky[3])); }); }
  // DITHERED PIECES: which pattern each one wears, or 0 for none.
  const skin = rng(seed + 57), own1 = SKINS.indexOf(ctl.skin);
  pieces.forEach(p => { const q = skin(); p.skin = ctl.skin === 'off' || p.window || p.star && p.last ? 0 : ctl.skin === 'each' ? 1 + (q * (SKINS.length - 1) | 0) : own1; });
  const end = m.stars ? Math.max(...pieces.map(p => p.star ? p.delay : 0)) + 1.3 : Math.max(...pieces.map(p => p.delay + p.life));
  // ECHO. The picture stays behind as one sheet under all the pieces. It never moves.
  // It fades, or goes out dot by dot at moments set by a dither pattern (its skin), so the
  // picture thins out evenly. A mask, or circles growing over the page, have no use for it.
  if (ctl.echo === 'stay' && !m.stars && !ctl.cut) {
    pieces.unshift({ echo: true, cx: w / 2, cy: h / 2, u, r: 1, life: 1, delay: 0, last: ctl.echoLast * end * .97, pts: rect(-w / 2, -h / 2, w, h), spin: 0, color: null, weave: 0, skin: ctl.echoEnd === 'fade' ? 0 : SKINS.indexOf(ctl.echoScreen), chunk: 0 });
  }
  // The mode's own view of each turned piece, for its move() formula.
  if (turned) for (const p of pieces) if (p.loc) p.loc = { ...p, cx: p.loc.x, cy: p.loc.y, ox: OX, oy: OY };
  return { mode, w, h, x, y, u, seed, calm, ctl, paper, pieces, end, tilt, OX, OY };
}

// DITHERED PIECES. A color channel may only take a few values, n + 1 of them. Between
// two values, a threshold T from the pattern decides which one a spot gets:
//     out = floor(c n + T) / n        c = .5, n = 1:  T .3 gives 0,  T .7 gives 1
// The pattern sits on the piece and travels with it. Plain rounding (T = .5 for all)
// would flatten a soft shade into one step. shapes.js has the same lines as a shader.
export const SKINS = ['off', ...Object.keys(SCREENS)];
// The threshold of the dot at (x, y), from 0 to 1. q: how wide a dot is.
const dotAt = (skin, x, y, q) => (tableOf(SKINS[skin])[mod(Math.floor(y / q), SIDE) * SIDE + mod(Math.floor(x / q), SIDE)] + .5) / 256;
export function dither(c, x, y, skin, ctl, u) {
  const T = dotAt(skin, x, y, ctl.skinCell * u), n = ctl.skinSteps - 1;
  for (let k = 0; k < 3; k++) c[k] += (Math.floor(clamp(c[k] / 255) * n + T) / n * 255 - c[k]) * ctl.skinBy; return c;
}
// What pieces blend with: the picture itself when it stays behind, as solid color even
// where the layer is clear; otherwise the layers below, or null for the bare paper.
export function backOf(b, src, film) {
  if (b.ctl.echo !== 'stay' || b.ctl.cut || MODES[b.mode].stars) return film && src.under || null; if (!src.see) return src.data; if (src.pic) return src.pic;
  const d = src.data, o = src.pic = new Uint8ClampedArray(d.length); for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; for (let k = 0; k < 3; k++) { const e = src.under ? src.under[i + k] : 255; o[i + k] = e + (d[i + k] - e) * a; } o[i + 3] = 255; } return o;
}

// WHAT A BIG SHAPE DOES TO THE PICTURE UNDER IT. One rule per kind, on red, green and blue
// from 0 to 1; shapes.js has the same list for the graphics card.
export const GLASS = ['paint', 'negative', 'poster', 'posterneg', 'shift', 'trade', 'tint', 'duo', 'gray'], CYCLE = [1, 2, 4, 3, 6, 5, 7];
const lumOf = c => .3 * c[0] + .59 * c[1] + .11 * c[2], tintOf = (l, c, k) => l < .5 ? c[k] * (.2 + 1.6 * l) : c[k] + (1 - c[k]) * (2 * l - 1);
// TURNING A HUE WITHOUT TABLES. Gray lies along the line r = g = b. Turning a color about
// that line leaves its brightness roughly alone and changes only its hue (Rodrigues' formula
// for the axis (1,1,1) / sqrt 3).
// The answer goes into `out`, not into a new array: this runs for every pixel.
export function glassy(out, kind, c, own, layer, ctl) {
  const n = ctl.levels - 1, step = v => Math.min(n, Math.floor(v * ctl.levels)) / n, l = lumOf(c);
  if (kind === 1) for (let k = 0; k < 3; k++) out[k] = 1 - c[k];
  else if (kind === 2) for (let k = 0; k < 3; k++) out[k] = step(c[k]);
  else if (kind === 3) for (let k = 0; k < 3; k++) out[k] = 1 - step(c[k]);
  else if (kind === 4) { const a = ctl.hueBy * (layer + 1) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a) / Math.sqrt(3), m = (c[0] + c[1] + c[2]) / 3 * (1 - co); for (let k = 0; k < 3; k++) out[k] = clamp(c[k] * co + (c[(k + 2) % 3] - c[(k + 1) % 3]) * si + m); }
  else if (kind === 5) for (let k = 0; k < 3; k++) out[k] = c[(k + 1) % 3];
  else if (kind === 6) for (let k = 0; k < 3; k++) out[k] = tintOf(l, own, k);
  else if (kind === 7) { const swap = lumOf(ctl.c1) >= lumOf(ctl.c2), d = swap ? ctl.c2 : ctl.c1, e = swap ? ctl.c1 : ctl.c2; for (let k = 0; k < 3; k++) out[k] = (d[k] + (e[k] - d[k]) * l) / 255; }
  else out[0] = out[1] = out[2] = l;
  return out;
}
// CHANGED PIECES. The same rules for ordinary pieces: which one, or 0 for none.
// ALONG THE WAY. The change can also grow with the distance a spot has come from its own place in
// the picture. Hues keep turning, one step in every ALONG units; the others reach full strength there.
export const ALONG = 60;
export const recolorOf = ctl => ctl.recolorBy > 0 ? Math.max(0, GLASS.indexOf(ctl.recolor)) : 0;
// THE RIM. t = 1 in the middle, 0 on the outline. Fade over the outer `soft` part of it.
export function rimOf(ctl, soft, t, x, y, u) {
  if (soft <= .004) return t > 0 ? 1 : 0; let a = smooth(t / soft); if (ctl.edge === 'steps') a = Math.round(a * 4) / 4;
  if (ctl.edge === 'dots') { const q = 2 * u; a = a > (tableOf('usual')[mod(Math.floor(y / q), SIDE) * SIDE + mod(Math.floor(x / q), SIDE)] + .5) / 256 ? 1 : 0; } return a;
}
export const EDGES = ['fade', 'blur', 'steps', 'dots'];

const LIGHT = [255, 255, 255], DARK = [16, 16, 20];
const S = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, alpha: 1, round: 0, moved: false, mix: 0, color: null };
// Where is this piece at time t? Returns null once it has gone. The same object
// is reused every call, because this runs thousands of times per frame.
export function pose(b, p, t) {
  const m = MODES[b.mode], c = b.ctl, s = S;
  if (c.fps) t = Math.floor(t * c.fps) / c.fps;        // hold each frame, like a slow old machine
  const a = t - p.delay;
  s.x = p.cx; s.y = p.cy; s.rot = p.star ? 0 : p.tilt || 0; s.sx = s.sy = s.alpha = 1; s.round = 0; s.mix = 0; s.color = p.color;
  s.moved = a > 0;
  if (t >= b.end) return null;
  // Of a dissolving sheet, alpha is the share of dots still there.
  if (p.echo) { s.moved = false; if (t >= p.last) return null; s.alpha = p.skin ? 1 - clamp((t / p.last - .25) / .75) : 1 - smooth((t / p.last - .3) / .7); return s; }
  if (p.star) {
    if (a <= 0) return null;
    // Splats land fast and settle (k -> 1); the rest keep growing.
    s.sx = s.sy = p.pop ? p.far * (1 - Math.exp(-14 * a)) : p.far * 1.7 * (a / 1.2) ** 1.5; s.rot = p.spin * a + (p.tilt || 0) + (b.calm ? 0 : TAU * (c.roll + c.swirl) * (1 - Math.exp(-.8 * a))); if (!p.last) s.sx = s.sy *= 1 + c.vsize * .35 * p.lucky[2]; if (p.soft && c.edge === 'blur') s.sx = s.sy *= 1 + p.soft * .5; s.mix = p.window ? 0 : 1;
    return s;
  }
  if (p.extra) { if (a <= 0) return null; s.mix = 1; }
  if (a <= 0 || m.stars) { s.moved = false; return s; }
  const age = a / p.life;
  if (age >= 1) return null;
  // Whole-page prints keep the page's square corners.
  if (p.r * p.r < .9 * b.w * b.h) s.round = Math.min(.5, (m.round ?? .22) + (m.seams ? 0 : c.round)) * smooth(a / .25);
  if (p.go) p.go(p, a, s);
  else if (m.move && !p.extra) {
    if (p.loc) {        // let the mode move the piece in its own frame, then turn the result
      const q = p.loc; s.x = q.cx; s.y = q.cy; s.rot = 0; m.move(q, a, s); const z = rotate(s.x - b.OX, s.y - b.OY, b.tilt); s.x = b.x + z[0]; s.y = b.y + z[1]; s.rot += b.tilt;
    } else m.move(p, a, s);
    // Force stretches the trip. Modes that scale about the tap must stretch their
    // size by the same factor, or rings would tear.
    if (c.force !== 1 && !m.inward) { s.x = p.cx + (s.x - p.cx) * c.force; s.y = p.cy + (s.y - p.cy) * c.force; if (m.zoom) s.sx = s.sy = 1 + (s.sx - 1) * c.force; }
  }
  else {
    s.x += thrown(p.vx, 0, BLAST.drag, a);
    s.y += thrown(p.vy, BLAST.gravity * b.u, BLAST.drag, a);
    s.rot += p.spin * a;
    s.sx = s.sy = 1 - .3 * age;
  }
  // ADDING FORCES. The drag equation is linear, so the path under two forces is the
  // sum of the paths under each. Wind and extra gravity can simply be added on.
  if (c.gravity) s.y += thrown(0, BLAST.gravity * b.u * c.gravity, BLAST.drag, a);
  if (c.wind) s.x += thrown(0, 420 * b.u * c.wind, BLAST.drag, a);
  if (c.grow) { const k = Math.max(0, 1 + c.grow * age); s.sx *= k; s.sy *= k; }
  const L = p.lucky, soft = 1 - Math.exp(-2.5 * a);
  if (c.vspeed && !p.sheet) { const k = 1 + c.vspeed * .8 * L[1]; s.x = p.cx + (s.x - p.cx) * k; s.y = p.cy + (s.y - p.cy) * k; }
  if (c.vsize) { const k = 1 + c.vsize * .75 * L[2] * soft; s.sx *= k; s.sy *= k; }
  if (c.vturn) s.rot += c.vturn * Math.PI * L[3] * soft;
  if (!b.calm && c.roll) s.rot += TAU * c.roll * a / p.life;
  // SWIRL. Turn the piece's whole trip about the tap, and the piece with it, so a ring
  // stays a ring. The angle grows with age; `swirlFar` makes it depend on distance too,
  // which bends straight rays into spiral arms.
  if (!b.calm && c.swirl) { const dx = s.x - b.x, dy = s.y - b.y, t = TAU * c.swirl * age * (2 - age) * .5 * (1 + c.swirlFar * (Math.hypot(p.cx - b.x, p.cy - b.y) / (.5 * b.h) - .5)), q = rotate(dx, dy, t); s.x = b.x + q[0]; s.y = b.y + q[1]; s.rot += t; }
  // Lighter and darker pieces: mix in some white or black. A piece that already wears a
  // color keeps it.
  if (c.vshade && !s.mix && !p.window) { s.mix = c.vshade * .55 * Math.abs(L[0]) * soft; s.color = L[0] > 0 ? LIGHT : DARK; }
  if (p.dyed) { s.mix = Math.max(s.color === p.color ? s.mix : 0, c.tint * smooth(a / .3)); s.color = p.color; }
  if (p.heat) s.color = pick(HEAT, age);
  s.alpha = m.hard ? 1 : 1 - (p.sheet ? c.after === 'stay' ? 0 : smooth((age - .8) / .2) : smooth((age - .65) / .35));
  return s;
}

// ROUND THE CORNERS (Chaikin's corner cutting). Replace each corner with two
// points a little way along its edges:      /\   ->   /-\
// r = 0 leaves the shape alone, so a piece that has not moved yet still fits its
// neighbours exactly, with no white specks showing through.
export function rounded(pts, r) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], p = pts[i], b = pts[(i + 1) % n];
    out.push([p[0] + (a[0] - p[0]) * r, p[1] + (a[1] - p[1]) * r], [p[0] + (b[0] - p[0]) * r, p[1] + (b[1] - p[1]) * r]);
  }
  return out;
}

// One pixel of a liquid explosion.
//
// A TRAIL OF PRINTS. The newest print of the moving paint lies on top. Under it lie prints of
// how it was a moment ago, and a moment before that, each with its colors one change further.
// They show wherever the newer ones have a hole, or only white paper. Go from the top down and
// let every print fill what is still uncovered; stop when nothing is:
//      color += (1 - filled) * cover * print        filled += (1 - filled) * cover
//
// PULLING COLORS APART: the top print reads red from a moment ago and blue from a moment ahead,
// so wherever the paint moves they no longer lie on top of each other.
function liquidMaps(L) { L.maps = Array.from({ length: L.prints }, (_, n) => { const a = L.a - n * L.gap; return n && a <= 0 ? null : mapOf(L, a); }); if (L.split) L.sides = [1 - .3 * L.split, 1 + .3 * L.split].map(k => mapOf(L, L.a * k)); return L; }
const FROM = [0, 0, 0], TO = [0, 0, 0];      // one pixel's color before and after glassy(), from 0 to 1
const ONE = [0, 0, 0, 0], SIDE_INK = [0, 0, 0, 0], MIX = [0, 0, 0];
function liquidPixel(L, src, x, y, px, o, ctl) {
  let full = 0; MIX[0] = MIX[1] = MIX[2] = 0; const over = L.kind === 2, thin = L.clean && (L.prints > 1 || over) && !src.see;
  const dx = (x - L.x) / L.u, dy = (y - L.y) / L.u, c = Math.cos(L.turn), v = Math.sin(L.turn), calm = calmDown(L, dx * c + dy * v, -dx * v + dy * c); if (calm <= 0) { sample(src, x, y, px); const a = src.see ? px[3] / 255 : 1; px[3] = 255; return a; }
  for (let n = 0; n < L.prints && full < .996; n++) {
    if (!L.maps[n]) break; settle(L, L.maps[n](x, y, o), (L.a - n * L.gap) * calm); let cover = o.in; if (cover <= 0) continue; const far = o.far + n * L.step * Math.min(1, calm * 3); sample(src, o.x, o.y, ONE);
    if (!n && L.split) for (const q of [0, 1]) { settle(L, L.sides[q](x, y, o), L.a * calm); sample(src, o.x, o.y, SIDE_INK); if (SIDE_INK[3] > 0) ONE[q * 2] = SIDE_INK[q * 2]; }
    if (src.see) cover *= ONE[3] / 255; const ink = (255 - Math.min(ONE[0], ONE[1], ONE[2])) / 255; if (ink < .0006 && thin) continue;
    // Clean paper: the closer a color is to white, the less it changes. The slope is long
    // because a half-covered rim pixel is a pale color, and its negative would draw a dark line.
    let k = L.flow ? changed(L, far) : 0; if (L.clean) k *= smooth(ink * 1.7);
    if (k > 0) { for (let i = 0; i < 3; i++) FROM[i] = ONE[i] / 255; const q = glassy(TO, L.flow, FROM, FROM, L.flow === 4 ? far / L.step - 1 : 0, ctl); for (let i = 0; i < 3; i++) ONE[i] += (q[i] * 255 - ONE[i]) * k; }
    // White paper in a trail is see-through. A pale rim is paint thinned with white: take the
    // white out again, or every print would wear a light outline.
    if (thin) { const thick = clamp(ink * 6); if (thick < .004) continue; if (thick < 1) for (let i = 0; i < 3; i++) ONE[i] = clamp((ONE[i] - 255 * (1 - thick)) / thick / 255) * 255; cover *= thick; }
    const add = (1 - full) * cover; for (let i = 0; i < 3; i++) MIX[i] += ONE[i] * add; full += add;
  }
  // Drips run over the picture, so the picture is still there beside them.
  if (over && full < 1) { sample(src, x, y, ONE); const add = (1 - full) * (src.see ? ONE[3] / 255 : 1); for (let i = 0; i < 3; i++) MIX[i] += ONE[i] * add; full += add; }
  px[3] = 255; if (full > 0) for (let i = 0; i < 3; i++) px[i] = MIX[i] / full; return full;
}

// How far a big shape's outline reaches in each of AROUND directions, looked up once.
const AROUND = 720;
const reachOf = p => p.reach ??= (() => { const N = AROUND, R = new Float32Array(N + 1), n = p.pts.length; for (let i = 0; i <= N; i++) { const a = i / N * TAU, c = Math.cos(a), q = Math.sin(a); for (let k = 0; k < n; k++) { const [ax, ay] = p.pts[k], [bx, by] = p.pts[(k + 1) % n], ex = bx - ax, ey = by - ay, z = c * ey - q * ex; if (Math.abs(z) < 1e-12) continue; const d = (ax * ey - ay * ex) / z, v = (ax * q - ay * c) / z; if (d > 0 && v >= -1e-6 && v <= 1.000001) R[i] = Math.max(R[i], d); } } return R; })();
const unit = (d, i) => { for (let k = 0; k < 3; k++) FROM[k] = d[i + k] / 255; return FROM; };
// DO NOT PAINT WHAT WILL BE COVERED. Big shapes grow over one another, a dozen deep, and
// each one takes its color from the picture, not from the shapes below it. So under the
// solid middle of a later shape nothing needs painting. For every piece: the largest such
// middle that is still to come, as a circle, one pixel smaller to be safe.
function hiders(b, list, t, thin) {
  const out = []; let top = null; if (thin) return out;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]; out[i] = top; if (!p.star || p.last || !(p.glass || p.soft)) continue;
    const s = pose(b, p, t), r = s ? reachOf(p).reduce((a, v) => Math.min(a, v)) * s.sx * (1 - p.soft) - 1 : 0; if (r > (top?.r || 0)) top = { x: s.x, y: s.y, r };
  }
  return out;
}

// Draw one moment of the blast into real pixels. `src` is the picture before.
// On clear film (film = true) "clean paper" means nothing at all: the last star rubs
// out instead of painting, and a window swaps in what was there, holes included.
export function paintBlast(dst, b, t, src, film = false) {
  const see = !!src.see;
  const { w, h, data } = dst, px = [0, 0, 0, 0], flat = MODES[b.mode].flat;
  // MIXING WITH WHAT LIES BEHIND. src.under is the picture made by the layers below. On
  // plain paper there is none, and the paper's own color takes its place.
  const { meet, by } = b.ctl, M = by > 0 && BLENDS[meet] && meet !== 'normal' ? BLENDS[meet][1] : null, thin = meet === 'show' ? 1 - by : 1, under = backOf(b, src, film);
  const mixIn = (c, i) => { if (M) for (let k = 0; k < 3; k++) c[k] += (M(under ? under[i + k] : b.paper[k], c[k]) - c[k]) * by; return c; };
  // Skip whatever a page-sized circle or starburst has already hidden: its
  // narrowest point (.6 of its size) reaches past the farthest corner.
  const spot = {}, change = recolorOf(b.ctl), few = b.ctl.recolorBy, along = b.ctl.along === 'yes' ? ALONG * b.u : 0;
  const from = thin < 1 ? 0 : Math.max(0, b.pieces.findLastIndex(p => p.star && !p.pop && !p.window && (pose(b, p, t)?.sx ?? 0) * .6 * (1 - (p.soft || 0)) > p.far));
  const list = b.pieces.slice(from), hider = hiders(b, list, t, see || thin < 1);
  for (const [at, p] of list.entries()) {
    const s = pose(b, p, t);
    if (!s || s.sx < .02 || s.sy < .02 || s.alpha <= 0) continue;
    const local = s.round ? rounded(p.pts, s.round) : p.pts;
    const pts = local.map(q => { const r = rotate(q[0] * s.sx, q[1] * s.sy, s.rot); return [r[0] + s.x, r[1] + s.y]; });
    // Glass, or any soft shape: ask of every pixel how far out it is: its distance over
    // the outline's reach in that direction, 0 to 1.
    if (p.star && !p.last && (p.glass || p.soft)) {
      const N = AROUND, reach = reachOf(p), top = hider[at], q = [0, 0, 0];
      const far = Math.max(...reach) * s.sx, x0 = Math.max(0, Math.floor(s.x - far)), x1 = Math.min(w - 1, Math.ceil(s.x + far)), y0 = Math.max(0, Math.floor(s.y - far)), y1 = Math.min(h - 1, Math.ceil(s.y + far)), own = s.color.map(v => v / 255), g = b.ctl.glassBy, keep = p.window || !p.glass;
      for (let y = y0; y <= y1; y++) { const half = top ? top.r * top.r - (y + .5 - top.y) ** 2 : 0, skip = half > 0 ? Math.sqrt(half) : 0; for (let x = x0; x <= x1; x++) {
        if (skip && Math.abs(x + .5 - top.x) < skip) { x = Math.floor(top.x + skip - .5); continue; }
        const dx = x + .5 - s.x, dy = y + .5 - s.y, r = Math.hypot(dx, dy), a = mod(Math.atan2(dy, dx) - s.rot, TAU) / TAU * N, k = a | 0, R = (reach[k] + (reach[k + 1] - reach[k]) * (a - k)) * s.sx; if (r > R + .5) continue;
        const i = (y * w + x) * 4, al = see && (p.glass || p.window) ? src.data[i + 3] / 255 : 1;
        if (p.glass && !p.window) { glassy(TO, p.glass, unit(src.data, i), own, p.layer, b.ctl); for (let k = 0; k < 3; k++) q[k] = (own[k] + (TO[k] - own[k]) * g) * 255; } else for (let k = 0; k < 3; k++) q[k] = p.window ? src.data[i + k] : s.color[k];
        if (!p.window) { mixIn(q, i); if (p.skin) dither(q, x + .5, y + .5, p.skin, b.ctl, b.u); }
        const c = (p.soft > .004 ? rimOf(b.ctl, p.soft, 1 - r / R, x + .5, y + .5, b.u) : Math.min(1, R + .5 - r)) * al * (p.window ? 1 : thin); if (c > 0) over(data, i, q[0], q[1], q[2], c);
      } }
      continue;
    }
    if (p.star && film && (p.last || p.window)) {
      polyCover(pts, w, h, (x, y, c) => { const i = (y * w + x) * 4, a0 = data[i + 3], a1 = p.last ? 0 : src.data[i + 3], a = a0 + (a1 - a0) * c; if (a > .5) for (let k = 0; k < 3; k++) data[i + k] = (data[i + k] * a0 * (1 - c) + src.data[i + k] * a1 * c) / a; data[i + 3] = a; });
      if (p.last) continue;
    } else if (p.star) polyCover(pts, w, h, (x, y, c) => { const i = (y * w + x) * 4; if (p.window) return over(data, i, src.data[i], src.data[i + 1], src.data[i + 2], see ? c * src.data[i + 3] / 255 : c); const q = p.last ? s.color : mixIn([...s.color], i); if (p.skin) dither(q, x + .5, y + .5, p.skin, b.ctl, b.u); over(data, i, q[0], q[1], q[2], p.last ? c : c * thin); });
    if (p.star) {
      for (let i = 0; i < pts.length; i++)
        capsuleCover(...pts[i], ...pts[(i + 1) % pts.length], .5 * b.u, 1, w, h, (x, y, c) => over(data, (y * w + x) * 4, s.color[0] * .6, s.color[1] * .6, s.color[2] * .6, c));
      continue;
    }
    // Every piece is convex, so a pixel's distance to the rim is the smallest of
    // its distances to the edge lines, each found with one dot product.
    const n = pts.length, [, , area] = centroid(pts);
    if (area < .5) continue;
    let turn = 0; for (let i = 0; i < n; i++) { const a = pts[i], q = pts[(i + 1) % n]; turn += a[0] * q[1] - q[0] * a[1]; }
    const edges = [], seams = MODES[b.mode].seams && !p.extra;
    for (let i = 0; i < n; i++) {
      const a = pts[i], q = pts[(i + 1) % n], ex = q[0] - a[0], ey = q[1] - a[1], l = Math.hypot(ex, ey);
      if (l > 1e-6) edges.push([-ey / l * Math.sign(turn), ex / l * Math.sign(turn), a[0], a[1], seams && !(i & 1)]);
    }
    const x0 = Math.max(0, Math.floor(Math.min(...pts.map(q => q[0])) - 1)), x1 = Math.min(w - 1, Math.ceil(Math.max(...pts.map(q => q[0])) + 1));
    const y0 = Math.max(0, Math.floor(Math.min(...pts.map(q => q[1])) - 1)), y1 = Math.min(h - 1, Math.ceil(Math.max(...pts.map(q => q[1])) + 1));
    const tilt = p.loc ? p.tilt : 0, ct = Math.cos(tilt), st = Math.sin(tilt);     // the cut was turned, but the picture on the piece was not
    const co = Math.cos(s.rot), si = Math.sin(s.rot), rimW = BLAST.border * b.ctl.border, L = p.sheet && s.moved ? liquidMaps(liquidAt(b, p, t, src)) : null;
    for (let y = y0; y <= y1; y++) {
      // A long slanted strip fills little of the box around it. Each edge says how far left or
      // right this row can reach, so start and stop there (one pixel wider, to be safe).
      let from = x0, to = x1; for (const e of edges) { const c = (y + .5 - e[3]) * e[1] + .5; if (e[0] > 1e-6) from = Math.max(from, Math.floor(e[2] - c / e[0] - 1.5)); else if (e[0] < -1e-6) to = Math.min(to, Math.ceil(e[2] - c / e[0] + .5)); }
      for (let x = from; x <= to; x++) {
      const X = x + .5, Y = y + .5;
      let d = 1e9, gx = 0, gy = 0;
      // A seam gets no soft edge: a pixel belongs to one side or the other. Two
      // half-covered edges side by side would let the paper shine through.
      for (const e of edges) { const q = (X - e[2]) * e[0] + (Y - e[3]) * e[1]; if (e[4] && s.moved) { if (q < 0) { d = -1; break; } } else if (q < d) d = q; if (d <= -.5) break; }
      if (d <= -.5) continue;
      const i = (y * w + x) * 4; let mark = 0, whole = 1;
      if (s.alpha < 1 && p.echo) { const left = !p.skin ? s.alpha : s.alpha > dotAt(p.skin, x + .5, y + .5, PIXEL * b.u) ? 1 : 0; over(data, i, src.data[i], src.data[i + 1], src.data[i + 2], left * (see ? src.data[i + 3] / 255 : 1)); continue; }
      if (!s.moved) {                  // still in place: copy the picture exactly
        data[i] = src.data[i]; data[i + 1] = src.data[i + 1]; data[i + 2] = src.data[i + 2]; data[i + 3] = see ? src.data[i + 3] : 255; continue;
      }
      if (s.mix < 1 || see && !p.extra || p.weave || p.skin) {
        const dx = X - s.x, dy = Y - s.y;                       // undo the move,
        let lx = (dx * co + dy * si) / s.sx, ly = (-dx * si + dy * co) / s.sy;  // the turn and the scale
        if (tilt) { const z = lx * ct - ly * st; ly = lx * st + ly * ct; lx = z; }
        const ux = lx, uy = ly; gx = lx; gy = ly; mark = p.weave ? clamp(weaveAt[p.weave](lx / b.u, ly / b.u) * b.u + .5) : 0;
        if (p.chunk >= 1) { lx = Math.floor(lx / p.chunk + .5) * p.chunk; ly = Math.floor(ly / p.chunk + .5) * p.chunk; }
        if (L) whole = liquidPixel(L, src, lx + p.cx, ly + p.cy, px, spot, b.ctl);
        else sample(src, clamp(lx + p.cx, .5, w - .5), clamp(ly + p.cy, .5, h - .5), px);
        if (change && !p.sheet && !p.extra) { const far = along ? Math.hypot(X - ux - p.cx, Y - uy - p.cy) / along : 1, q = glassy(TO, change, unit(px, 0), null, far - 1, b.ctl), by = change === 4 ? few : few * Math.min(1, far); for (let k = 0; k < 3; k++) px[k] += (q[k] * 255 - px[k]) * by; }
      }
      if (s.mix) for (let q = 0; q < 3; q++) px[q] = (s.mix < 1 ? px[q] * (1 - s.mix) : 0) + s.color[q] * s.mix;
      if (mark) weaveMark(px, mark);
      if (M) mixIn(px, i);
      if (p.skin) dither(px, gx, gy, p.skin, b.ctl, b.u);
      const k = d < rimW && !flat ? .62 : 1;
      over(data, i, px[0] * k, px[1] * k, px[2] * k, Math.min(1, d + .5) * s.alpha * thin * whole * (see && !p.extra ? px[3] / 255 : 1));
    } }
  }
  lofi(dst, b, t, film);
}
// Every departure and landing of an explosion, in order of time. Speeds and sizes
// are in units, so they mean the same on every screen.
//   shards  a piece of the picture sets off        sparks  a colored extra flies
//   bloom   a circle or splat of color opens       land    a bouncing piece hits the floor
export function timeline(b) {
  const list = [], u = b.u, m = MODES[b.mode];
  for (const p of b.pieces) {
    if (p.echo) continue; const base = { t: p.delay, x: p.cx, y: p.cy, speed: Math.hypot(p.vx || 0, p.vy || 0) / u, size: (p.r || 1) / u, color: p.color };
    if (p.star) { if (!p.window) list.push({ ...base, kind: 'bloom' }); continue; }
    if (p.sheet) { const q = rng(b.seed + 5); for (let i = 0; i < 12; i++) list.push({ ...base, t: p.delay + (i + q()) * p.life * .05, x: q() * b.w, y: q() * b.h, size: 30 + 60 * q(), kind: 'shards' }); continue; }      // no pieces to count, so a dozen gulps
    if (p.extra) { list.push({ ...base, kind: 'sparks' }); continue; }
    if (m.stars) continue;
    list.push({ ...base, kind: 'shards' });
    if (p.floor !== undefined) {        // the same bounce formula as in MODES.bounce
      const g = BLAST.gravity * 1.5 * u; let v = Math.sqrt(2 * g * p.floor), t = p.delay + v / g;
      for (let n = 0; n < 3 && t < p.delay + p.life && v / u > 60; n++) { list.push({ ...base, t, y: b.h, speed: v / u, kind: 'land' }); v *= .55; t += 2 * v / g; }
    }
  }
  return list.sort((a, c) => a.t - c.t);
}
