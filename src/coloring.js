// coloring.js - turns any picture into a coloring page: white areas between closed lines.
//
//   1. shrink the picture to cells of about one unit, which also calms its grain
//   2. join neighbouring cells of similar color into areas
//   3. sort out what is too small or too thin to color in
//   4. trace the borders between the areas, smooth them, and draw them in ink
//
// p.look, if there, is the picture to read instead of the page's own: see megaMix() in game.js.
import { C } from './colors.js';
import { clamp } from './math.js';
import { trace } from './outline.js';
import { capsuleCover } from './raster.js';

export function coloringPage(p, u) {
  const { w, h, data: d } = p, b = p.look || p.base, s = Math.max(2, Math.round(1.2 * u)), W = Math.ceil(w / s), H = Math.ceil(h / s), N = W * H, big = p.detail;
  // Four numbers per cell: its color as it looks on white paper, and how much paint is there.
  const sum = new Float64Array(N * 4), size = new Float64Array(N), root = Int32Array.from({ length: N }, (_, i) => i);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, j = ((y / s | 0) * W + (x / s | 0)) * 4, a = b[i + 3] / 255; for (let k = 0; k < 3; k++) sum[j + k] += 255 + (b[i + k] - 255) * a; sum[j + 3] += b[i + 3]; size[j >> 2]++; }
  for (let i = 0; i < N; i++) { for (let k = 0; k < 4; k++) sum[i * 4 + k] /= size[i]; size[i] = 1; }

  // JOINING CELLS (Felzenszwalb and Huttenlocher). Look at all pairs of neighbours, the most
  // alike first. Join two areas if the step between them is no bigger than the steps already
  // inside them, plus an allowance that shrinks as they grow. So brush hairs disappear into
  // their stroke, while a clean edge between two flat colors survives however faint it is.
  const find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  const apart = (i, j) => { let t = 0; for (let k = 0; k < 4; k++) t += (sum[i * 4 + k] / size[i] - sum[j * 4 + k] / size[j]) ** 2; return Math.sqrt(t); };
  const join = (i, j) => { if (size[i] < size[j]) [i, j] = [j, i]; root[j] = i; size[i] += size[j]; for (let k = 0; k < 4; k++) sum[i * 4 + k] += sum[j * 4 + k]; return i; };
  let pairs = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x + 1 < W) pairs.push([i, i + 1]); if (y + 1 < H) pairs.push([i, i + W]); }
  // The pairs in order of `apart`, in one pass: drop each into the bin of its whole number.
  const sorted = l => { const bins = Array.from({ length: 512 }, () => []); for (const q of l) bins[Math.min(511, apart(q[0], q[1]) | 0)].push(q); return bins; };
  const inside = new Float32Array(N), give = 260 * big;
  sorted(pairs).forEach((bin, step) => { for (const [i, j] of bin) { const a = find(i), c = find(j); if (a !== c && step <= Math.min(inside[a] + give / size[a], inside[c] + give / size[c])) inside[join(a, c)] = step; } });
  // Now whole areas. `borders` lists each pair of touching areas once, and how long their border is.
  const borders = () => { const all = new Map(); pairs = pairs.filter(([i, j]) => find(i) !== find(j)); for (const [i, j] of pairs) { const a = find(i), c = find(j), key = Math.min(a, c) * N + Math.max(a, c), q = all.get(key); if (q) q[2]++; else all.set(key, [a, c, 1]); } return [...all.values()]; };
  for (let turn = 0; turn < 3; turn++) for (const bin of sorted(borders())) for (const [i, j] of bin) { const a = find(i), c = find(j); if (a !== c && apart(a, c) < 25) join(a, c); }

  // TOO SMALL OR TOO THIN. An area's width is about twice its size over the length of its
  // border. Give each such area to the neighbour most like it. There is one exception. A thin
  // area whose color is not a mix of two neighbours is no soft rim, but something somebody
  // drew. If it is darker than what is around it, it is a line: keep it as ink. If it is
  // lighter, like the white of an eye, it is an area to color.
  const least = (7 * u * big / s) ** 2, ink = new Map(), mean = i => [0, 1, 2, 3].map(k => sum[i * 4 + k] / size[i]);
  const mixed = (c, l) => l.some((a, i) => l.some((b, j) => { if (j <= i) return false; const e = b.map((v, k) => v - a[k]), t = clamp(e.reduce((q, v, k) => q + v * (c[k] - a[k]), 0) / (e.reduce((q, v) => q + v * v, 0) || 1)); return Math.hypot(...c.map((v, k) => v - a[k] - t * e[k])) < 34; }));
  for (let turn = 0; turn < 4; turn++) {
    const all = new Map(); for (const [a, c, n] of borders()) for (const [i, j] of [[a, c], [c, a]]) { const q = all.get(i) || { rim: 0, next: [] }; q.rim += n; q.next.push([j, n]); all.set(i, q); }
    for (const [i, { rim, next }] of [...all].sort((a, c) => size[a[0]] - size[c[0]])) {
      if (find(i) !== i) continue; const wide = 2 * size[i] / rim, slim = wide < 4 && size[i] > 10 * wide * wide; if (!slim && size[i] >= least) continue;
      let to = -1, t = 1e9; for (const [j] of next) { const q = find(j), v = q === i ? 1e9 : apart(i, q); if (v < t) { t = v; to = q; } } if (to < 0) continue;
      if (slim && t > 60) {
        const mine = mean(i), most = next.filter(q => q[1] > rim * .15).map(q => mean(find(q[0])));
        if (!mixed(mine, most)) { const back = mean(to); if (mine[0] + mine[1] + mine[2] > back[0] + back[1] + back[2] - 60) continue; for (let q = 0; q < N; q++) if (find(q) === i) ink.set(q, [mine.map((v, k) => v - back[k]), back, t * t]); }
      }
      join(to, i);
    }
  }

  // Clear film stays clear and gets only the lines. Paper turns white.
  const [R, G, B] = C.ink, line = (i, c) => { const j = i * 4; if (p.solid) { d[j] = Math.min(d[j], 255 + (R - 255) * c); d[j + 1] = Math.min(d[j + 1], 255 + (G - 255) * c); d[j + 2] = Math.min(d[j + 2], 255 + (B - 255) * c); } else { d[j] = R; d[j + 1] = G; d[j + 2] = B; d[j + 3] = Math.max(d[j + 3], c * 255); } };
  d.fill(p.solid ? 255 : 0);
  // INKED LINES keep their exact shape. Go from the color beside the line toward the color of
  // the line: t is how far along a pixel is, `off` how far it strays from that path.
  for (const [q, [way, back, full]] of ink) {
    const X = q % W * s, Y = (q / W | 0) * s;
    for (let y = Math.max(0, Y - s); y < Math.min(h, Y + 2 * s); y++) for (let x = Math.max(0, X - s); x < Math.min(w, X + 2 * s); x++) {
      const i = (y * w + x) * 4, a = b[i + 3] / 255, v = [0, 1, 2].map(k => 255 + (b[i + k] - 255) * a - back[k]); v.push(b[i + 3] - back[3]);
      const t = v.reduce((n, c, k) => n + c * way[k], 0) / full, off = Math.sqrt(v.reduce((n, c, k) => n + (c - t * way[k]) ** 2, 0) / full), c = clamp((t - .4) * 2.4) * clamp(2.2 - 4 * off); if (c > 0) line(i >> 2, c);
    }
  }
  const label = Int32Array.from({ length: N }, (_, i) => find(i)), r = Math.max(1, 1.1 * u * p.strength);
  for (let pts of trace(label, W, H)) {
    // SMOOTH THE STAIRS. Move every point halfway to the middle of its two neighbours, a few
    // times over. Ends stay where they are, so lines that met still meet and no area leaks.
    const n = pts.length, loop = n > 3 && pts[0][0] === pts[n - 1][0] && pts[0][1] === pts[n - 1][1];
    for (let k = 0; k < 6; k++) pts = pts.map((q, i) => i && i < n - 1 ? [(pts[i - 1][0] + 2 * q[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * q[1] + pts[i + 1][1]) / 4] : q);
    if (loop && n < 8) continue;
    for (let i = 0; i < n - 1; i += 2) { const a = pts[i], c = pts[Math.min(n - 1, i + 2)]; capsuleCover(a[0] * s, a[1] * s, c[0] * s, c[1] * s, r, 1, w, h, (x, y, v) => line(y * w + x, v)); }
  }
}
