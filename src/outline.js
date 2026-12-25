// outline.js - finds the borders in a page of labels, and thins them out.
// Coloring pages use it to turn smooth areas into crude polygons, and the select tool
// uses it to draw the marching line around whatever is selected.
import { segDist } from './math.js';

// WALKING ALONG BORDERS. Between two neighbour pixels with different labels lies one
// tiny edge. Edges meet at pixel corners. A corner where exactly two edges meet is
// just the middle of a line. A corner with one, three or four is a place where lines
// start, end or cross. Walk from crossing to crossing and every border comes out once,
// shared by the areas on both sides. That is why no gap can open between them later.
export function trace(label, w, h) {
  const H = new Uint8Array((w + 1) * (h + 1)), V = new Uint8Array((w + 1) * (h + 1)), W = w + 1, out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (y && label[i] !== label[i - w]) H[y * W + x] = 1; if (x && label[i] !== label[i - 1]) V[y * W + x] = 1; }
  const right = k => H[k], down = k => V[k], left = k => k % W && H[k - 1], up = k => k >= W && V[k - W];
  const count = k => !!right(k) + !!down(k) + !!left(k) + !!up(k);
  const nodes = []; for (let k = 0; k < W * (h + 1); k++) if (H[k] || V[k] || left(k) || up(k)) { const n = count(k); if (n && n !== 2) nodes.push(k); }
  const isNode = new Set(nodes);
  const step = k => { if (H[k]) { H[k] = 0; return k + 1; } if (V[k]) { V[k] = 0; return k + W; } if (left(k)) { H[k - 1] = 0; return k - 1; } if (up(k)) { V[k - W] = 0; return k - W; } return -1; };
  const walk = k0 => { const pts = [[k0 % W, k0 / W | 0]]; let k = step(k0); while (k >= 0) { pts.push([k % W, k / W | 0]); if (isNode.has(k) || k === k0) break; k = step(k); } return pts; };
  for (const k of nodes) while (count(k)) out.push(walk(k));
  for (let k = 0; k < H.length; k++) while (H[k] || V[k]) out.push(walk(k));       // what is left are closed loops
  return out;
}

// FEWER CORNERS (Douglas and Peucker). Draw one straight line from start to end. If
// some point strays farther than `tol`, keep the worst one and do the same on both
// sides of it. Corners survive, small wiggles do not.
//
// One change to the textbook. On a flat roof every point is equally far away, and
// keeping just one of them makes the roof slope:
//      .------.            /`-.                .------.
//     /        \   one:   /    `-.     both:  /        \
// So keep the first and the last of the worst ones. If they are close, it is a peak, and
// the point halfway between them stands for both. Equal halves then stay equal.
export function thin(pts, tol, least = Infinity) {
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts.at(-1), closed = a[0] === b[0] && a[1] === b[1], d = pts.map(p => closed ? Math.hypot(p[0] - a[0], p[1] - a[1]) : segDist(...p, ...a, ...b)), far = Math.max(...d.slice(1, -1));
  // `least`: a line that bulges at least this much keeps a corner. Otherwise two borders
  // between the same two crossings could fall onto each other and close an area.
  if (far <= tol && !(far > least)) return [a, b];
  const near = far - Math.min(far * .1, tol * .12), last = pts.length - 1; let i = 1, j = last - 1; while (d[i] < near) i++; while (d[j] < near) j--;
  if (closed || Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) < tol * 1.7) i = j = (i + j) >> 1;
  if (far <= tol) return i === j ? [a, pts[i], b] : [a, pts[i], pts[j], b];
  const mid = i === j ? [pts[i]] : thin(pts.slice(i, j + 1), tol);
  return [...thin(pts.slice(0, i + 1), tol).slice(0, -1), ...mid, ...thin(pts.slice(j), tol).slice(1)];
}

// THINNING A LOOP EVENLY. A closed loop starts wherever the walk happened to begin, and
// that would decide which corners survive. Cut it instead in the middle of its top edge
// and the middle of its bottom edge, and thin the two sides alike. The two cuts are not
// real corners, so take them out again wherever the line runs straight through them.
export function thinEven(pts, tol, least) {
  const n = pts.length - 1; if (n < 8 || pts[0][0] !== pts[n][0] || pts[0][1] !== pts[n][1]) return thin(pts, tol, least);
  const middle = y => { const row = pts.slice(0, n).filter(p => p[1] === y).map(p => p[0]), mid = (Math.min(...row) + Math.max(...row)) / 2; let at = 0, best = Infinity; for (let i = 0; i < n; i++) if (pts[i][1] === y && Math.abs(pts[i][0] - mid) < best) { best = Math.abs(pts[i][0] - mid); at = i; } return at; };
  const ys = pts.map(p => p[1]), a = middle(Math.min(...ys)), b = middle(Math.max(...ys)), go = (i, j) => i <= j ? pts.slice(i, j + 1) : [...pts.slice(i, n), ...pts.slice(0, j + 1)];
  const one = thin(go(a, b), tol, 0), two = thin(go(b, a), tol, 0); let out = [...one, ...two.slice(1, -1)]; const cuts = [one[0], one.at(-1)];
  out = out.filter((p, i) => !cuts.includes(p) || out.length < 5 || segDist(...p, ...out[(i + out.length - 1) % out.length], ...out[(i + 1) % out.length]) > tol * .8);
  return [...out, out[0]];
}

// IS IT ROUND? A circle fills 79% of the box around it (pi / 4), a square all of it and a
// diamond half. Returns [cx, cy, rx, ry] for a loop that is about as full as a circle.
export function roundish(pts) {
  const n = pts.length - 1; if (n < 8 || pts[0][0] !== pts[n][0] || pts[0][1] !== pts[n][1]) return null;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); let area = 0;
  for (let i = 0; i < n; i++) area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  const full = Math.abs(area) / 2 / ((x1 - x0) * (y1 - y0) || 1); return full > .7 && full < .85 ? [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2] : null;
}
