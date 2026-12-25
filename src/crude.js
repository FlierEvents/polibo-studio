// crude.js - makes animals and things look cut out with scissors: few corners and
// straight edges, but upright and balanced.
//
// ROUGH BUT NOT LOPSIDED. Plain random nudges push the left eye up and the right one
// down, and the face looks broken. So a nudge is not drawn at random. It is looked up
// from how far a corner is from the middle line, and how high:
//      left  (cx - 7, y)  ->  nudge (-dx, dy)        right (cx + 7, y)  ->  (dx, dy)
// Both sides ask with the same numbers and get mirrored answers. A corner on the middle
// line only moves up or down. The same shape is also rough the same way every time.
import { hash2, TAU } from './math.js';

export const seedOf = name => [...name].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) >>> 0;

// AN ELLIPSE WITH FEW CORNERS. Walk round the circle in n equal steps instead of 48.
//     x = cx + rx cos(angle)      y = cy + ry sin(angle)
// Starting half a step from straight down gives a flat bottom to stand on and equal
// sides. A polygon inside a circle is smaller than it, so push the corners out to make
// up for it: a slice covers (sin s cos s) / s of its part, with s half a step.
// `corners` picks how many; 0 means few on small ovals and 8 on big ones. `point` starts at
// straight down instead, so it stands on a corner: 4 then make a diamond, not a square.
export function crudeOval(cx, cy, rx, ry, off, seed, mid = cx, corners = 0, point = false) {
  const size = Math.min(rx, ry), n = corners || (size < 1.6 ? 5 : size < 3 ? 6 : 8), s = Math.PI / n, out = 1 / Math.sqrt(Math.sin(s) * Math.cos(s) / s);
  const pts = Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + (point ? 0 : s) + i * 2 * s; return [cx + rx * out * Math.cos(a), cy + ry * out * Math.sin(a)]; });
  return nudge(pts, off, seed, mid, .07 * size);
}
// Nudge every corner, mirrored left and right of `mid`. Thin shapes get small nudges.
export function nudge(pts, off, seed, mid, most = .55) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), thin = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), by = Math.min(most, .07 * thin) * off;
  return pts.map(([x, y]) => { const d = Math.round(Math.abs(x - mid) * 10), h = Math.round(y * 10), side = d < 2 ? 0 : Math.sign(x - mid); return [x + side * (hash2(d + seed, h) - .5) * 2 * by, y + (hash2(d, h + seed) - .5) * 2 * by]; });
}
// Keep about n corners of a smooth outline.
export const fewer = (pts, n) => pts.length <= n ? pts : Array.from({ length: n }, (_, i) => pts[Math.round(i * pts.length / n) % pts.length]);
