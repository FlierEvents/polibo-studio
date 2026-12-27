// geometry.js - the basic geometry of animals and things: how many corners, how round
// they are, how wide, how far apart. Numbers in, corner points out. No drawing here.
import { clamp, hash2, TAU } from './math.js';
import { crudeOval, fewer, nudge } from './crude.js';

// Every control: [key, label, normal value, smallest, largest, step, unit] or a menu.
// The Controls panel is built from this list, for all shapes or for one of them.
export const GEO = [
  ['round', 'Rounded corners', .8, 0, 1, .05, '%'],
  ['corners', 'Corners', 7, 3, 16, 1],
  ['mix', 'Mix of shapes', 0, 0, 1, .05, '%'],
  ['stand', 'Stands on', 'flat', { flat: 'A flat side', point: 'A corner' }],
  ['stretch', 'Tall or wide', 0, -.4, .4, .05],
  ['lean', 'Lean', 0, -.4, .4, .05],
  ['taper', 'Narrow top or bottom', 0, -.6, .6, .05],
  ['bow', 'Bend up or down', 0, -1, 1, .05],
  ['wave', 'Wavy sides', 0, 0, 1, .05, '%'],
  ['chunk', 'Size of parts', 1, .7, 1.4, .05, 'x'],
  ['spread', 'Parts apart', 0, -.3, .5, .05],
  ['detail', 'Small parts', 1, 0, 1, .05, '%'],
  ['rough', 'Uneven', .3, 0, 2, .1],
  ['eyes', 'Eyes and spots', 'round', { round: 'Round', match: 'Like the body', square: 'Square', diamond: 'Diamond', sleepy: 'Sleepy' }],
  ['eye', 'Size of eyes', 1.1, .5, 2, .05, 'x'],
  ['line', 'Thickness of lines', 1.2, .5, 3, .1, 'x']
];
export const GEO_KEYS = GEO.map(c => c[0]), NORMAL_GEO = Object.fromEntries(GEO.map(c => [c[0], c[2]]));
// Whole looks, one tap each. Whatever is not named goes back to normal.
export const GEO_LOOKS = {
  soft: ['Soft', {}],
  circles: ['Circles', { corners: 16, round: 1, rough: 0 }],
  blocks: ['Blocks', { corners: 4, round: .35, rough: 0, eyes: 'square' }],
  gems: ['Gems', { corners: 4, stand: 'point', round: .25, rough: 0, eyes: 'diamond' }],
  tents: ['Triangles', { corners: 3, round: .45, rough: 0 }],
  pebbles: ['Pebbles', { corners: 5, round: 1, rough: 1.4 }],
  sharp: ['Sharp', { corners: 8, round: 0, rough: 1, eyes: 'match', eye: 1, line: 1 }],
  jumble: ['Jumble', { mix: 1, round: .3, rough: 0 }],
  jelly: ['Jelly', { wave: .7, round: 1, corners: 12 }],
  pear: ['Pear', { taper: .5 }],
  cone: ['Top-heavy', { taper: -.5 }],
  smile: ['Curled up', { bow: -.7 }],
  droop: ['Drooping', { bow: .7 }],
  tall: ['Tall', { stretch: -.25 }],
  wide: ['Wide', { stretch: .25 }],
  apart: ['Apart', { spread: .35, chunk: .85 }],
  bold: ['Bold', { chunk: 1.2, eye: 1.5, line: 2.2 }]
};
// Pictures saved before these controls existed: sharp, with fewer corners on small parts.
export const OLD_GEO = { ...NORMAL_GEO, round: 0, corners: 0, rough: 1, eyes: 'match', eye: 1, line: 1 };

// ROUNDING A CORNER. Roll a coin of radius r into the corner until it touches both
// sides, and follow its rim instead of the point:
//
//        b                 half = half the angle at b
//       /_\  <- coin       from b to where it touches:  t = r / tan(half)
//    p / o \ q             from b to its middle o:      d = r / sin(half)
//     /     \              the rim turns by             PI - 2 half
//    a       c
//
// A sharp corner pushes the coin far away from b. It may not pass the middle of a side,
// or two neighbours would overlap, so t is cut to half the shorter side and the coin
// shrinks with it. A simple blur would round corners too, but softens the edge and shrinks
// thin parts; this keeps every straight side straight and every edge crisp.
export function roundCorners(pts, r, closed = true) {
  if (r <= 0 || pts.length < 3) return pts;
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const b = pts[i]; if (!closed && (i === 0 || i === n - 1)) { out.push(b); continue; }
    const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], A = Math.hypot(a[0] - b[0], a[1] - b[1]), B = Math.hypot(c[0] - b[0], c[1] - b[1]); if (A < 1e-6 || B < 1e-6) continue;
    const u = [(a[0] - b[0]) / A, (a[1] - b[1]) / A], v = [(c[0] - b[0]) / B, (c[1] - b[1]) / B], half = Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1)) / 2;
    if (half > 1.55 || half < .02) { out.push(b); continue; }            // straight on, or folded back
    const t = Math.min(r / Math.tan(half), A / 2, B / 2), R = t * Math.tan(half), m = [u[0] + v[0], u[1] + v[1]], M = Math.hypot(...m), d = R / Math.sin(half), o = [b[0] + m[0] / M * d, b[1] + m[1] / M * d];
    const from = Math.atan2(b[1] + u[1] * t - o[1], b[0] + u[0] * t - o[0]); let turn = Math.atan2(b[1] + v[1] * t - o[1], b[0] + v[0] * t - o[0]) - from; turn -= TAU * Math.round(turn / TAU);
    const steps = Math.max(2, Math.ceil(Math.abs(turn) / .2)); for (let k = 0; k <= steps; k++) out.push([o[0] + R * Math.cos(from + turn * k / steps), o[1] + R * Math.sin(from + turn * k / steps)]);
  }
  return out;
}

const boxOf = pts => { const X = pts.map(p => p[0]), Y = pts.map(p => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
const areaOf = pts => Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
// Eyes and spots: small black or white ovals on an animal.
export const isEye = ([kind, color, , , rx]) => kind === 'e' && (color === 'ink' || color === 'white') && rx <= 3;

// Which controls do something for this piece of art.
export function geoFor(list, animal) {
  const oval = list.some(p => p[0] === 'e'), eyes = animal && list.some(isEye), line = list.some(p => p[0] === 'l');
  return GEO_KEYS.filter(k => k === 'corners' || k === 'stand' || k === 'mix' ? oval : k === 'eyes' || k === 'eye' ? eyes : k === 'line' ? line : k === 'detail' || k === 'spread' || k === 'chunk' ? list.length > 1 : true);
}

// Points along every side, at most 1.5 apart, so that a straight side can bend.
const dense = (pts, closed) => pts.flatMap((a, i) => { const b = pts[(i + 1) % pts.length]; if (!closed && i === pts.length - 1) return [a]; const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5)); return Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); });
// WAVY SIDES. Move each point in and out along the line from the middle of its part, by a
// cosine of its angle. Counted from straight down, left and right get the same wave.
const wavy = (pts, by) => { const b = boxOf(pts), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; return dense(pts, true).map(p => { const k = 1 + .13 * by * Math.cos(7 * Math.atan2(p[0] - x, p[1] - y)); return [x + (p[0] - x) * k, y + (p[1] - y) * k]; }); };

// Turn a list from art.js into outlines. Each part is changed about its own middle, and
// everything asks for its distance from the middle line x = 16, so halves stay equal.
export function build(list, geo, seed, animal = false) {
  const g = { ...NORMAL_GEO, ...geo };
  let parts = list.map((p, at) => {
    const [kind, color, ...v] = p, eye = animal && isEye(p); let pts = [], wide = 0;
    if (kind === 'e') {
      let [cx, cy, rx, ry] = v, n = g.corners, point = g.stand === 'point', size = 1;
      // MIX OF SHAPES. Each oval gets its own number of corners, looked up from its size and height, so two equal ears stay equal.
      if (g.mix) { const h = hash2(Math.round(rx * 7 + ry * 13), Math.round(cy * 10) + seed); n = clamp(Math.round(n + (h < .5 ? -1 : 1) * (1 + 7 * Math.abs(h * 2 - 1)) * g.mix), 3, 16); }
      if (eye) { size = g.eye; if (g.eyes === 'round') n = 16; else if (g.eyes === 'square') { n = 4; point = false; } else if (g.eyes === 'diamond') { n = 4; point = true; } else if (g.eyes === 'sleepy') { n = 16; ry *= .4; } }
      pts = crudeOval(cx, cy, rx * size, ry * size, g.rough, seed, 16, n, point);
    } else {
      for (let i = kind === 'l' ? 1 : 0; i < v.length; i += 2) pts.push([v[i], v[i + 1]]);
      if (kind === 'l') wide = v[0] * g.line; else pts = nudge(pts.length > 24 ? fewer(pts, 10) : pts, g.rough, seed, 16);
    }
    const b = boxOf(pts), mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    if (list.length > 1 && kind !== 'l' && !eye && g.chunk !== 1) pts = pts.map(q => [mid[0] + (q[0] - mid[0]) * g.chunk, mid[1] + (q[1] - mid[1]) * g.chunk]);
    if (list.length > 1 && g.spread) { const dx = (mid[0] - 16) * g.spread, dy = (mid[1] - 16) * g.spread; pts = pts.map(q => [q[0] + dx, q[1] + dy]); }
    return { kind, color, wide, pts, eye, at, soft: eye && g.eyes !== 'match' ? (g.eyes === 'square' || g.eyes === 'diamond' ? .3 : 1) : g.round };
  });
  // Leave out the smallest parts first, but never the eyes, nor the largest part.
  if (g.detail < 1) {
    const size = p => p.kind === 'l' ? p.wide * 4 : areaOf(p.pts), can = parts.filter(p => !p.eye).sort((a, b) => size(b) - size(a)), keep = Math.max(1, Math.round(can.length * g.detail)), gone = new Set(can.slice(keep));
    parts = parts.filter(p => !gone.has(p));
  }
  // Tall or wide and leaning, about the middle of the feet.
  if (g.stretch || g.lean) for (const p of parts) p.pts = p.pts.map(([x, y]) => [16 + (x - 16) * (1 + g.stretch) + (31 - y) * g.lean, 16 + (y - 16) * (1 - g.stretch)]);
  // The coin is measured against the part, so a big body and a small ear look alike.
  // For a circle of radius R, half the root of its area is .89 R.
  for (const p of parts) { const size = p.kind === 'l' ? 8 : Math.sqrt(areaOf(p.pts)) / 2; p.corners = p.pts; p.pts = roundCorners(p.pts, p.soft * size, p.kind !== 'l'); }
  if (g.wave) for (const p of parts) if (p.kind !== 'l' && !p.eye) p.pts = wavy(p.pts, g.wave);
  // Narrower toward the top (or the bottom), and the sides higher or lower than the middle.
  if (g.taper || g.bow) for (const p of parts) { const f = ([x, y]) => [16 + (x - 16) * (1 + g.taper * (y - 16) / 16), y + 9 * g.bow * ((x - 16) / 16) ** 2]; p.pts = dense(p.pts, p.kind !== 'l').map(f); p.corners = p.corners.map(f); }
  // KEEP IT IN THE BOX. Shrink and slide the whole thing, the same amount both ways, only
  // if some of it sticks out of the 32 x 32 square. Lines need half their width more.
  const all = parts.map(p => { const b = boxOf(p.pts), w = p.wide / 2; return [b[0] - w, b[1] - w, b[2] + w, b[3] + w]; }), x0 = Math.min(...all.map(b => b[0])), y0 = Math.min(...all.map(b => b[1])), x1 = Math.max(...all.map(b => b[2])), y1 = Math.max(...all.map(b => b[3]));
  const k = Math.min(1, 32 / (x1 - x0), 32 / (y1 - y0)), slide = (a, b) => { const lo = 16 + (a - 16) * k, hi = 16 + (b - 16) * k; return lo < 0 ? -lo : hi > 32 ? 32 - hi : 0; }, sx = slide(x0, x1), sy = slide(y0, y1), put = q => [16 + (q[0] - 16) * k + sx, 16 + (q[1] - 16) * k + sy];
  if (k < 1 || sx || sy) for (const p of parts) { p.pts = p.pts.map(put); p.corners = p.corners.map(put); p.wide *= k; }
  return parts.map(({ kind, color, wide, pts, corners, at }) => ({ kind, color, wide, pts, corners, at }));
}
