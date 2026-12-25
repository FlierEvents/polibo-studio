// tips.js - the shape of a brush's tip, and how to drag any shape along a line.
//
// A tip is a list of polygons inside a circle of radius 1. Overlaps are fine: whatever
// lies in any of them is painted. Shapes are cut with few corners, upright and even.
import { clamp, mod, rotate, TAU } from './math.js';

const ng = (n, r = 1, turn = -TAU / 4, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => { const a = turn + i * TAU / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const flatTop = (n, r, cx, cy) => ng(n, r, TAU / 4 + TAU / n / 2, cx, cy);
const points = (n, inner) => ng(2 * n).map((p, i) => i & 1 ? [p[0] * inner, p[1] * inner] : p);
const box = (w, h, cx = 0, cy = 0) => [[cx - w, cy - h], [cx + w, cy - h], [cx + w, cy + h], [cx - w, cy + h]];
const turned = (poly, deg) => poly.map(p => rotate(p[0], p[1], deg * TAU / 360));
// A band between two outlines with the same number of corners: rings and crescents.
const band = (a, b, close = true) => a.slice(0, close ? undefined : -1).map((p, i) => [p, a[(i + 1) % a.length], b[(i + 1) % a.length], b[i]]);
const arc = (r, from, to, n, cx = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = (from + (to - from) * i / n) * TAU / 360; return [cx + r * Math.cos(a), r * Math.sin(a)]; });
const mirrored = half => [...half, ...half.filter(p => p[0]).reverse().map(([x, y]) => [-x, y])];

// [name, polygons, how it likes to be used]
//   prints: leave separate prints (a dragged star is only a thick line)
//   follow: point the way the stroke goes        edge: outline to show, if not the polygons
export const TIPS = {
  round: ['Round', [ng(32)]], square: ['Square', [box(.8, .8)]], tri: ['Triangle', [ng(3)]], diamond: ['Diamond', [ng(4)]], pent: ['Pentagon', [ng(5)]], hex: ['Hexagon', [ng(6)]], oct: ['Octagon', [flatTop(8, 1)]],
  half: ['Half round', [[...arc(1, 180, 360, 8)].map(([x, y]) => [x, y + .45])]],
  flat: ['Flat', [box(1, .2)]], upright: ['Upright', [box(.2, 1)]], slash: ['Slanted', [turned(box(1, .16), -45)]],
  comb: ['Comb', [-.8, -.4, 0, .4, .8].map(y => box(.62, .1, 0, y))], rake: ['Rake', [-.84, -.42, 0, .42, .84].map(x => flatTop(6, .15, x, 0))],
  twin: ['Two dots', [flatTop(8, .36, -.62, 0), flatTop(8, .36, .62, 0)]], trio: ['Three dots', [0, 1, 2].map(i => flatTop(8, .36, .62 * Math.cos(-TAU / 4 + i * TAU / 3), .62 * Math.sin(-TAU / 4 + i * TAU / 3)))],
  grid: ['Grid', [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => box(.17, .17, x * .53, y * .53)))],
  specks: ['Specks', [flatTop(6, .17, 0, 0), ...Array.from({ length: 6 }, (_, i) => flatTop(5, .13, .5 * Math.cos(i * TAU / 6), .5 * Math.sin(i * TAU / 6))), ...Array.from({ length: 10 }, (_, i) => flatTop(5, .09, .88 * Math.cos((i + .5) * TAU / 10), .88 * Math.sin((i + .5) * TAU / 10)))]],
  star: ['Star', [points(5, .45)], { prints: true }], spark: ['Spark', [points(4, .32)], { prints: true }], burst: ['Burst', [points(12, .66)], { prints: true }],
  cross: ['Cross', [box(1, .3), box(.3, 1)], { prints: true }], ex: ['X', [turned(box(1, .24), 45), turned(box(1, .24), -45)], { prints: true }],
  heart: ['Heart', [mirrored([[0, -.42], [.3, -.8], [.72, -.8], [.98, -.42], [.86, .08], [.44, .56], [0, .95]])], { prints: true }],
  flower: ['Flower', [flatTop(6, .34, 0, 0), ...Array.from({ length: 5 }, (_, i) => flatTop(8, .38, .6 * Math.cos(-TAU / 4 + i * TAU / 5), .6 * Math.sin(-TAU / 4 + i * TAU / 5)))], { prints: true }],
  gear: ['Gear', [ng(16, .74), ...Array.from({ length: 4 }, (_, i) => turned(box(1, .17), i * 45))], { prints: true }],
  cloud: ['Cloud', [flatTop(8, .42, -.5, .12), flatTop(8, .52, 0, -.12), flatTop(8, .42, .5, .12), box(.52, .28, 0, .23)], { prints: true }],
  ring: ['Ring', band(ng(12), ng(12, .62)), { prints: true, edge: [ng(12), ng(12, .62)] }], frame: ['Frame', band(box(.8, .8), box(.48, .48)), { prints: true, edge: [box(.8, .8), box(.48, .48)] }],
  moon: ['Crescent', band(arc(1, 65, 295, 9, .22), arc(.74, 70, 290, 9, .5), false).map(q => q.map(([x, y]) => [x, y])), { prints: true }],
  drop: ['Drop', [mirrored([[0, -1], [.34, -.3], [.6, .14], [.56, .58], [.28, .9]])].map(q => turned(q, 90)), { prints: true, follow: true }],
  leaf: ['Leaf', [[[-1, 0], [-.45, -.4], [.15, -.46], [.65, -.24], [1, 0], [.65, .24], [.15, .46], [-.45, .4]]], { prints: true, follow: true }],
  arrow: ['Arrow', [[[.1, -.62], [1, 0], [.1, .62]], [[-.95, -.22], [.15, -.22], [.15, .22], [-.95, .22]]], { prints: true, follow: true }],
  chevron: ['Chevron', [[[-.6, -.8], [-.1, -.8], [.65, 0], [.15, 0]], [[-.6, .8], [-.1, .8], [.65, 0], [.15, 0]]], { prints: true, follow: true }],
  bolt: ['Bolt', [[[.3, -.95], [-.5, .12], [.12, .12]], [[-.3, .95], [.5, -.12], [-.12, -.12]]], { prints: true }],
  shard: ['Shard', [[[-1, 0], [-.2, -.34], [1, 0], [-.2, .34]]], { prints: true, follow: true }]
};
export const TIP_NAMES = Object.fromEntries(Object.entries(TIPS).map(([k, v]) => [k, v[0]]));

// The tip a tool holds now, with its controls applied. Null for the plain round brush,
// whose exact old way of painting is kept.
export function tipOf(name, a = {}) {
  const [, polys, like = {}] = TIPS[name] || TIPS.round, thin = a.thin ?? 1, prints = (a.lay ?? 'auto') === 'auto' ? !!like.prints : a.lay === 'prints';
  if ((name === 'round' || !TIPS[name]) && thin === 1 && !prints) return null;
  const flat = q => q.map(([x, y]) => [x, y * thin]);
  return { name, thin, key: name + thin, prints, polys: polys.map(flat), edge: (like.edge || polys).map(flat), follow: (a.follow ?? 'auto') === 'auto' ? !!like.follow : a.follow === 'yes', turn: (a.tturn || 0) * TAU / 360, gap: a.gap ?? 1.1, vary: a.tvary || 0, strew: a.strew || 0 };
}
export const placed = (polys, x, y, r, ang) => { const c = Math.cos(ang) * r, s = Math.sin(ang) * r; return polys.map(q => q.map(p => [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c])); };

// WHICH WAY IS THE STROKE GOING? Tiny moves point anywhere, because positions are whole
// pixels. So turn only part of the way, by how far we went compared with the brush.
// The difference of two angles is wrapped into half a turn, or 359 to 1 would spin round.
export function heading(st, a, b, r) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < .01) return st.ang ?? 0; const t = Math.atan2(dy, dx);
  return st.ang = st.ang === undefined ? t : st.ang + (mod(t - st.ang + Math.PI, TAU) - Math.PI) * Math.min(1, l / Math.max(2, r * .5));
}

// DRAGGING A SHAPE ALONG A LINE covers three things: the shape where it starts, the shape
// where it ends, and the band each of its edges sweeps on the way.
//        /\ - - - /\
//       /  \     /  \      every point in between was crossed by an edge
//      /____\ - /____\
// Placing many copies close together would do too, but leave a jagged rim.
export function swept(polys, a, b, r, ang) {
  const from = placed(polys, ...a, r, ang); if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .01) return from;
  const to = placed(polys, ...b, r, ang), out = [...from, ...to];
  from.forEach((q, k) => q.forEach((p, i) => { const j = (i + 1) % q.length; out.push([p, q[j], to[k][j], to[k][i]]); })); return out;
}

// FILL SEVERAL POLYGONS AS ONE. For each thin row, note where every polygon begins and
// ends, sort, and join spans that touch. Filling them one after another would leave a
// pale line wherever two half-covered edges meet.
//      a |-----|        b    |------|        joined |---------|
export function unionCover(polys, w, h, put) {
  const S = 4, edges = []; let top = Infinity, low = -Infinity;
  polys.forEach((q, k) => q.forEach((p, i) => { const n = q[(i + 1) % q.length]; top = Math.min(top, p[1]); low = Math.max(low, p[1]); if (p[1] !== n[1]) edges.push([Math.min(p[1], n[1]), Math.max(p[1], n[1]), p[0] - p[1] * (n[0] - p[0]) / (n[1] - p[1]), (n[0] - p[0]) / (n[1] - p[1]), k]); }));
  const y0 = Math.max(0, Math.floor(top)), y1 = Math.min(h - 1, Math.floor(low)), row = new Float32Array(w + 2), hits = polys.map(() => []); edges.sort((a, b) => a[0] - b[0]); let next = 0, live = [];
  for (let y = y0; y <= y1; y++) {
    let lo = w, hi = -1; while (next < edges.length && edges[next][0] < y + 1) live.push(edges[next++]); live = live.filter(e => e[1] > y);
    for (let s = 0; s < S; s++) {
      const sy = y + (s + .5) / S, spans = []; for (const e of live) if (e[0] <= sy && e[1] > sy) hits[e[4]].push(e[2] + e[3] * sy);
      for (const x of hits) { if (!x.length) continue; if (x.length > 1) { if (x.length > 2) x.sort((a, b) => a - b); for (let i = 0; i + 1 < x.length; i += 2) spans.push(x[i] < x[i + 1] ? [x[i], x[i + 1]] : [x[i + 1], x[i]]); } x.length = 0; }
      spans.sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < spans.length;) {
        let [a, b] = spans[i++]; while (i < spans.length && spans[i][0] <= b) b = Math.max(b, spans[i++][1]);
        a = clamp(a, 0, w); b = clamp(b, 0, w); if (b <= a) continue; const x0 = Math.floor(a), x1 = Math.min(w - 1, Math.floor(b)); lo = Math.min(lo, x0); hi = Math.max(hi, x1);
        for (let x = x0; x <= x1; x++) row[x] += (Math.min(b, x + 1) - Math.max(a, x)) / S;
      }
    }
    for (let x = lo; x <= hi; x++) { if (row[x] > .004) put(x, y, Math.min(1, row[x])); row[x] = 0; }
  }
}

// HOW FAR OUT IS A POINT? 0 in the middle of a part, 1 on its edge, 2 twice as far. For a
// circle that is distance / radius. For a polygon, stretch it from its middle until its
// edge touches the point. Soft brushes fade by this number, so their glow has the tip's
// shape. Worked out once on a small grid, then looked up.
const GRID = 96, WIDE = 1.5, maps = new Map();
export function mapOf(tip) {
  let m = maps.get(tip.key); if (m) return m; if (maps.size > 60) maps.clear(); m = new Float32Array(GRID * GRID).fill(9);
  for (const q of tip.polys) {
    const cx = q.reduce((s, p) => s + p[0], 0) / q.length, cy = q.reduce((s, p) => s + p[1], 0) / q.length, pts = q.map(p => [p[0] - cx, p[1] - cy]);
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const x = ((i + .5) / GRID * 2 - 1) * WIDE - cx, y = ((j + .5) / GRID * 2 - 1) * WIDE - cy; let d = 0;
      for (let k = 0; k < pts.length; k++) { const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length], ex = bx - ax, ey = by - ay, den = x * ey - y * ex; if (Math.abs(den) < 1e-9) continue; const t = (ax * ey - ay * ex) / den, u = (ax * y - ay * x) / den; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) d = Math.max(d, 1 / t); }
      m[j * GRID + i] = Math.min(m[j * GRID + i], d); }
  }
  maps.set(tip.key, m); return m;
}
// Read the map between its grid points (bilinear). (x, y) in brush sizes, not turned.
export function outAt(m, x, y) {
  const u = (x / WIDE + 1) / 2 * GRID - .5, v = (y / WIDE + 1) / 2 * GRID - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= GRID - 1 || j >= GRID - 1) return 9; const fx = u - i, fy = v - j, k = j * GRID + i;
  return (m[k] * (1 - fx) + m[k + 1] * fx) * (1 - fy) + (m[k + GRID] * (1 - fx) + m[k + GRID + 1] * fx) * fy;
}
// Visit every pixel a soft tip reaches: f(x, y, how far out, local x, local y).
export function eachOut(tip, cx, cy, r, ang, w, h, f, most = 1) {
  const m = mapOf(tip), R = Math.min(r * WIDE, r * most * 1.02 + 1), c = Math.cos(ang) / r, s = Math.sin(ang) / r, x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(w - 1, Math.ceil(cx + R)), y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(h - 1, Math.ceil(cy + R));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const dx = x + .5 - cx, dy = y + .5 - cy, lx = dx * c + dy * s, ly = dy * c - dx * s, d = outAt(m, lx, ly); if (d < most) f(x, y, d, lx, ly); }
}

// SEPARATE PRINTS. Walk along the stroke and stop every `step`. What is left of the last
// step is remembered, so many short moves leave the same prints as one long one.
export function eachPrint(g, st, tip, a, b, r, f) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), step = Math.max(1, tip.gap * 2 * r); let at = st.next ?? 0;
  while (at <= l) { const k = l ? at / l : 0, z = r * (1 - tip.vary * g.rand()), t = g.rand() * TAU, far = tip.strew * 2 * r * Math.sqrt(g.rand()); f(a[0] + (b[0] - a[0]) * k + far * Math.cos(t), a[1] + (b[1] - a[1]) * k + far * Math.sin(t), z, at); at += step; }
  st.next = at - l;
}

// One bit of a stroke with this tip, as cover for `put`. soft = share of the tip that
// fades out, 0 for a crisp edge. Returns how far the paint may reach, for marking.
export function layTip(g, st, tip, a, b, r, soft, put, each) {
  // A tip that points somewhere waits for the first move. A tap has none, and says so.
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (tip.follow && st.ang === undefined && l < .01 && !st.tap) return;
  const ang = (tip.follow ? heading(st, a, b, r) : 0) + tip.turn, at = (x, y, z, how) => soft > .01 ? eachOut(tip, x, y, z, ang, g.w, g.h, (px, py, d) => how(px, py, Math.min(1, (1 - d) / soft))) : unionCover(placed(tip.polys, x, y, z, ang), g.w, g.h, how);
  if (tip.prints) return eachPrint(g, st, tip, a, b, r, (x, y, z, run) => { at(x, y, z, each ? each(x, y, z, ang, run) : put); g.page.mark(x - z - 2, y - z - 2, x + z + 2, y + z + 2); });
  if (soft > .01) { const n = Math.max(1, Math.ceil(l / Math.max(1, r * Math.min(tip.thin, .5) * .16))); for (let i = l ? 1 : 0; i <= (l ? n : 0); i++) at(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, r, put); }
  else unionCover(swept(tip.polys, a, b, r, ang), g.w, g.h, put);
  g.page.mark(Math.min(a[0], b[0]) - r - 2, Math.min(a[1], b[1]) - r - 2, Math.max(a[0], b[0]) + r + 2, Math.max(a[1], b[1]) + r + 2);
}
