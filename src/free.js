// free.js - moving, stretching and bending a picture by its grab points. Pure math: no
// page, no screen.
//
// A picture's place is a QUAD: its four corners, clockwise from the top left.
//
//      0 --- 4 --- 1        8 = the turning knob, above side 4
//      |           |        corners 0..3 come first, then the middles 4..7
//      7           5        (4 top, 5 right, 6 bottom, 7 left)
//      |           |
//      3 --- 6 --- 2
import { rotate, TAU } from './math.js';

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const middle = q => [(q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4];
export const rectQuad = (x, y, w, h, rot = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add([x, y], rotate(a * w / 2, b * h / 2, rot)));
export const inQuad = (q, p) => { let s = 0; for (let i = 0; i < 4; i++) { const c = cross(sub(q[(i + 1) % 4], q[i]), sub(p, q[i])); if (c) { if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } } return true; };
// All nine grab points. The knob stands `out` away from the top side, pointing outward.
export function points(q, out) {
  const top = mid(q[0], q[1]), m = middle(q); let d = sub(top, m), l = Math.hypot(...d); if (l < 1e-6) { const e = sub(q[1], q[0]); d = [e[1], -e[0]]; l = Math.hypot(...d) || 1; }
  return [...q, top, mid(q[1], q[2]), mid(q[2], q[3]), mid(q[3], q[0]), add(top, d, out / l)];
}
// Bulging the same way at every corner? A quad that crosses itself has no inside.
export const isConvex = q => { let s = 0; for (let i = 0; i < 4; i++) { const c = cross(sub(q[(i + 1) % 4], q[i]), sub(q[(i + 2) % 4], q[(i + 1) % 4])); if (Math.abs(c) < 4) return false; if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } return true; };

// Drag grab point k (or 9 for the inside) from p0 to p. way: 'keep' the proportions,
// 'stretch', or 'free'. centered: grow from the middle. Always worked out from the quad as
// it was when the drag began, so rounding never piles up.
export function drag(q, k, p0, p, way = 'keep', { centered = false, steps = false } = {}) {
  const d = sub(p, p0), m = middle(q);
  if (k === 9) { const go = steps ? Math.abs(d[0]) > Math.abs(d[1]) ? [d[0], 0] : [0, d[1]] : d; return q.map(c => add(c, go)); }
  if (k === 8) {
    let a = Math.atan2(p[1] - m[1], p[0] - m[0]) - Math.atan2(p0[1] - m[1], p0[0] - m[0]); const now = Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]), part = steps ? TAU / 24 : TAU / 8, near = Math.round((now + a) / part) * part; if (steps || Math.abs(now + a - near) < .07) a = near - now;
    return q.map(c => add(m, rotate(...sub(c, m), a)));
  }
  let to = null;
  if (way === 'free') to = q.map((c, i) => (k < 4 ? i === k : i === k - 4 || i === (k - 3) % 4) ? add(c, d) : c);
  else {
    // SCALING ALONG ANY TWO DIRECTIONS. Write each corner as anchor + u e1 + v e2, where e1
    // and e2 are the sides that meet at the anchor. Then make u and v bigger or smaller.
    // Solving for u and v is two equations with two unknowns (Cramer's rule, two crosses).
    const corner = k < 4, far = corner ? q[(k + 2) % 4] : mid(q[(k - 2) % 4], q[(k - 1) % 4]), anchor = centered ? m : far, held = corner ? q[k] : mid(q[k - 4], q[(k - 3) % 4]);
    const e1 = corner ? sub(q[(k + 1) % 4], q[(k + 2) % 4]) : sub(held, far), e2 = corner ? sub(q[(k + 3) % 4], q[(k + 2) % 4]) : sub(q[(k - 3) % 4], q[k - 4]), det = cross(e1, e2); if (Math.abs(det) < 1e-6) return q;
    const uv = v => [cross(v, e2) / det, cross(e1, v) / det], was = sub(held, anchor), now = add(was, d), a = uv(was), b = uv(now), least = v => Math.max(.03, v); let su = a[0] ? least(b[0] / a[0]) : 1, sv = corner && a[1] ? least(b[1] / a[1]) : 1;
    if (corner && way === 'keep') su = sv = least(dot(now, was) / dot(was, was));
    to = q.map(c => { const [u, v] = uv(sub(c, anchor)); return add(add(anchor, e1, u * su), e2, v * sv); });
  }
  return isConvex(to) ? to : q;
}
export const isRect = q => { const a = sub(q[1], q[0]), b = sub(q[3], q[0]), c = sub(q[2], q[3]); return Math.abs(dot(a, b)) < .01 * Math.hypot(...a) * Math.hypot(...b) + 1e-6 && Math.hypot(...sub(a, c)) < .5; };

// PERSPECTIVE. The rule that carries a unit square onto any quad is
//      x = (a u + b v + c) / (g u + h v + 1)      y = (d u + e v + f) / (g u + h v + 1)
// The division is what makes far parts smaller, as in a photo of a road. For each page
// pixel we need the way back, from (x, y) to (u, v), which is the inverse 3 x 3 matrix.
export function wayBack(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, z = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / z, h = (dx1 * sy - sx * dy1) / z;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0;
  return [e - f * h, c * h - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
}
// The same rule forwards: where does the spot (u, v) of the unit square land?
export function through(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, z = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / z, h = (dx1 * sy - sx * dy1) / z;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3; return (u, v) => { const n = g * u + h * v + 1; return [(a * u + b * v + x0) / n, (d * u + e * v + y0) / n]; };
}
// Half the size, each pixel the average of four. Shrinking far by looking at single pixels
// would skip thin lines, so shrink in halves first.
export function halved(b) { const w = Math.max(1, b.w >> 1), h = Math.max(1, b.h >> 1), o = new Uint8ClampedArray(w * h * 4), d = b.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, l = 0, a = 0; for (let k = 0; k < 4; k++) { const i = (Math.min(b.h - 1, y * 2 + (k >> 1)) * b.w + Math.min(b.w - 1, x * 2 + (k & 1))) * 4, n = d[i + 3]; r += d[i] * n; g += d[i + 1] * n; l += d[i + 2] * n; a += n; } const j = (y * w + x) * 4; if (a) { o[j] = r / a; o[j + 1] = g / a; o[j + 2] = l / a; } o[j + 3] = a / 4; } return { w, h, data: o }; }
const area = q => Math.abs(cross(sub(q[2], q[0]), sub(q[3], q[1]))) / 2;

// Draw src into the quad on dst, over what is there. Returns the box it touched.
export function warpInto(dst, src, q, mips = null) {
  let s = src, k = 0; const want = area(q); while (s.w > 2 && s.h > 2 && s.w * s.h > want * 3) { s = mips ? mips[k] ??= halved(s) : halved(s); k++; }
  const M = wayBack(q), xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.max(0, Math.floor(Math.min(...xs)) - 1), x1 = Math.min(dst.w - 1, Math.ceil(Math.max(...xs)) + 1), y0 = Math.max(0, Math.floor(Math.min(...ys)) - 1), y1 = Math.min(dst.h - 1, Math.ceil(Math.max(...ys)) + 1), { w, h, data: S } = s, D = dst.data, side = Math.sign(M[6] * middle(q)[0] + M[7] * middle(q)[1] + M[8]);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const X = x + .5, Y = y + .5, n = M[6] * X + M[7] * Y + M[8]; if (n * side <= 0) continue;
    const u = (M[0] * X + M[1] * Y + M[2]) / n * w - .5, v = (M[3] * X + M[4] * Y + M[5]) / n * h - .5; if (u <= -1 || v <= -1 || u >= w || v >= h) continue;
    const i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j; let r = 0, g = 0, b = 0, a = 0;
    for (let c = 0; c < 4; c++) { const px = i + (c & 1), py = j + (c >> 1); if (px < 0 || py < 0 || px >= w || py >= h) continue; const o = (py * w + px) * 4, t = S[o + 3] * (c & 1 ? fx : 1 - fx) * (c >> 1 ? fy : 1 - fy); r += S[o] * t; g += S[o + 1] * t; b += S[o + 2] * t; a += t; }
    if (a < .5) continue; const o = (y * dst.w + x) * 4, A = a / 255, under = D[o + 3] / 255 * (1 - A), all = A + under, t = A / all; D[o] += (r / a - D[o]) * t; D[o + 1] += (g / a - D[o + 1]) * t; D[o + 2] += (b / a - D[o + 2]) * t; D[o + 3] = all * 255;
  }
  return { x0, y0, x1, y1 };
}
// A new picture just big enough to hold src bent into the quad.
export function bent(src, q) { const x = Math.floor(Math.min(...q.map(p => p[0]))) - 1, y = Math.floor(Math.min(...q.map(p => p[1]))) - 1, w = Math.ceil(Math.max(...q.map(p => p[0]))) + 1 - x, h = Math.ceil(Math.max(...q.map(p => p[1]))) + 1 - y, b = { w, h, data: new Uint8ClampedArray(w * h * 4), brief: true }; warpInto(b, src, q.map(p => [p[0] - x, p[1] - y])); return { b, x: x + w / 2, y: y + h / 2 }; }
