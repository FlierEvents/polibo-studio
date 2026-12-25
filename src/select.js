// select.js - the math behind the select tool. Pure functions, no page and no screen.
import { clamp } from './math.js';

// WHERE ARE THE EDGES? Lay a coarse grid over the picture, look up how light each spot
// is, and ask how fast that changes from left to right and from top to bottom. The two
// changes are the legs of a right triangle and its long side is the edge strength.
// Channels are compared too, so red beside equally light green still counts.
export function edgeMap(data, w, h, cell) {
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell), pick = (i, j) => (Math.min(h - 1, (clamp(j, 0, gh - 1) + .5) * cell | 0) * w + Math.min(w - 1, (clamp(i, 0, gw - 1) + .5) * cell | 0)) * 4, e = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const l = pick(i - 1, j), r = pick(i + 1, j), t = pick(i, j - 1), b = pick(i, j + 1); let s = 0;
    for (let k = 0; k < 3; k++) s = Math.max(s, Math.hypot(data[r + k] - data[l + k], data[b + k] - data[t + k]));
    e[j * gw + i] = Math.min(1, s / 130);
  }
  return { e, gw, gh, cell };
}
// The strongest edge near a point. Nearer ones win ties: strength x (1 - half the way).
export function snap(map, x, y, reach) {
  const { e, gw, gh, cell } = map, I = x / cell | 0, J = y / cell | 0, R = Math.ceil(reach / cell); let best = .12, out = [x, y];
  for (let j = Math.max(0, J - R); j <= Math.min(gh - 1, J + R); j++) for (let i = Math.max(0, I - R); i <= Math.min(gw - 1, I + R); i++) { const d = Math.hypot(i - I, j - J) / (R + 1), v = d > 1 ? 0 : e[j * gw + i] * (1 - d / 2); if (v > best) { best = v; out = [(i + .5) * cell, (j + .5) * cell]; } }
  return out;
}
// THE MAGNET ("live wire"). Treat the picture as hills and valleys: strong edges are
// valley floors, cheap to walk, and flat color is high ground, expensive. The cheapest
// walk from a to b then runs along the edge by itself, round corners and all.
//
// DIJKSTRA'S SHORTEST PATH. Always step on from the cheapest spot reached so far. When
// it is b's turn, no cheaper way can exist, because every other open spot already costs
// more. A heap (a half-sorted tree in an array) hands over the cheapest spot quickly.
export function wire(map, a, b, strength = .8) {
  const { e, gw, gh, cell } = map, to = p => [clamp(p[0] / cell | 0, 0, gw - 1), clamp(p[1] / cell | 0, 0, gh - 1)], [ax, ay] = to(a), [bx, by] = to(b), room = Math.max(14, Math.hypot(ax - bx, ay - by) / 2 | 0);       // search a bit beyond the two ends
  const x0 = Math.max(0, Math.min(ax, bx) - room), y0 = Math.max(0, Math.min(ay, by) - room), W = Math.min(gw - 1, Math.max(ax, bx) + room) - x0 + 1, H = Math.min(gh - 1, Math.max(ay, by) + room) - y0 + 1;
  if (W * H > 90000 || strength <= 0) return [a, b];
  const cost = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H), heap = [], S = (ay - y0) * W + ax - x0, E = (by - y0) * W + bx - x0;
  const push = (c, i) => { let k = heap.push([c, i]) - 1; while (k && heap[(k - 1) >> 1][0] > heap[k][0]) { const p = (k - 1) >> 1; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let k = 0; ;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  cost[S] = 0; push(0, S);
  while (heap.length) {
    const [c, i] = pop(); if (done[i]) continue; done[i] = 1; if (i === E) break; const x = i % W, y = i / W | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy, n = Y * W + X; if (!dx && !dy || X < 0 || Y < 0 || X >= W || Y >= H || done[n]) continue;
      const v = c + (dx && dy ? Math.SQRT2 : 1) * (1.03 - strength * e[(Y + y0) * gw + X + x0]) ** 2; if (v < cost[n]) { cost[n] = v; from[n] = i; push(v, n); }
    }
  }
  const out = [b]; for (let i = from[E]; i >= 0 && i !== S; i = from[i]) out.push([(i % W + x0 + .5) * cell, ((i / W | 0) + y0 + .5) * cell]); out.push(a); return out.reverse();
}

// THE CURVE PEN. A node is a point with two handles. Between two nodes runs a cubic
// Bezier curve: it leaves toward the first handle and arrives from the second one.
//      p(t) = (1-t)^3 a + 3(1-t)^2 t h1 + 3(1-t) t^2 h2 + t^3 b
// A node you only tapped gets handles of its own: parallel to the line between its two
// neighbours, longer on the side where the next node is farther away. Then the curve passes through every node with no
// kink (a Catmull-Rom spline). auto = 0 gives straight lines, and so does a corner node.
export function handles(nodes, i, closed, auto) {
  const n = nodes.length, q = nodes[i], at = k => closed ? nodes[(k + n) % n] : nodes[clamp(k, 0, n - 1)];
  if (q.out) return [[q.p[0] - q.out[0], q.p[1] - q.out[1]], [q.p[0] + q.out[0], q.p[1] + q.out[1]]];
  if (q.corner || !auto) return [q.p, q.p];
  const a = at(i - 1).p, b = at(i + 1).p, l1 = Math.hypot(q.p[0] - a[0], q.p[1] - a[1]), l2 = Math.hypot(b[0] - q.p[0], b[1] - q.p[1]), L = l1 + l2 || 1, tx = (b[0] - a[0]) * auto * .4 / L, ty = (b[1] - a[1]) * auto * .4 / L;
  return [[q.p[0] - tx * l1, q.p[1] - ty * l1], [q.p[0] + tx * l2, q.p[1] + ty * l2]];
}
export function penLoop(nodes, closed, auto, steps = 14) {
  const n = nodes.length, out = n ? [nodes[0].p] : [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = nodes[i].p, b = nodes[(i + 1) % n].p, h1 = handles(nodes, i, closed, auto)[1], h2 = handles(nodes, (i + 1) % n, closed, auto)[0];
    for (let s = 1; s <= steps; s++) { const t = s / steps, r = 1 - t, A = r * r * r, B = 3 * r * r * t, C = 3 * r * t * t, D = t * t * t; out.push([A * a[0] + B * h1[0] + C * h2[0] + D * b[0], A * a[1] + B * h1[1] + C * h2[1] + D * b[1]]); }
  }
  if (closed) out.pop(); return out;
}
