// bucket.js - which pixels the paint bucket may fill. Pure functions, no page and no screen.
//
// WALLS. Tap a spot. Any pixel that differs too much from that spot is a wall, and paint
// spreads until it meets one. The question is: differs in WHICH picture?
//
//      everything you see     one picture, all layers flattened     what the eye expects
//      each layer             every layer on its own                an outline still stops the
//                                                                   paint when a layer above
//                                                                   covers it
//      layer A  |----|  |     a wall in A
//      layer B  |  |----|     or a wall in B
//      walls    |  | |  |     is a wall
import { flood } from './raster.js';

// How different two pixels are, 0 to 1020. Clear film has a color too, only nobody can see
// it. Comparing raw colors would find edges in empty film. So look at each as if it lay on
// white paper, and then compare the alphas as well, or white paint would be no edge at all.
// This way a pale line is a weak wall and a black one a strong wall, as the eye sees them.
export function differs(d, i, j) {
  const a = d[i + 3], b = d[j + 3]; if (a === 255 && b === 255) return Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
  const p = a / 255, q = b / 255, c = k => Math.abs((d[i + k] - 255) * p - (d[j + k] - 255) * q); return c(0) + c(1) + c(2) + Math.abs(a - b);
}
// planes: [{ data, tol }]. Each has a threshold of its own.
export function walls(planes, w, h, seed) {
  const wall = new Uint8Array(w * h); for (const { data, tol } of planes) for (let i = 0; i < wall.length; i++) if (!wall[i] && differs(data, i * 4, seed * 4) > tol) wall[i] = 1; return wall;
}

// HOW FAR IS THE NEAREST MARKED PIXEL? Measuring from every pixel to every mark would take
// hours. Instead pass the news on: "I am 3 away, so you, my neighbour, are at most 4."
// One sweep down and one sweep up reach everyone. A step counts 1, a diagonal step 1.41.
export function distance(marked, w, h, what = 1) {
  const d = new Float32Array(w * h), D = Math.SQRT2; for (let i = 0; i < d.length; i++) d[i] = marked[i] === what ? 0 : 1e9;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { let v = d[i]; if (!v) continue; if (x) v = Math.min(v, d[i - 1] + 1); if (y) { v = Math.min(v, d[i - w] + 1); if (x) v = Math.min(v, d[i - w - 1] + D); if (x < w - 1) v = Math.min(v, d[i - w + 1] + D); } d[i] = v; }
  for (let y = h - 1, i = d.length - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) { let v = d[i]; if (!v) continue; if (x < w - 1) v = Math.min(v, d[i + 1] + 1); if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + D); if (x) v = Math.min(v, d[i + w - 1] + D); } d[i] = v; }
  return d;
}

// CLOSING GAPS. A hand-drawn outline often has a hole, and paint runs out through it.
// Think of a ball that is too fat for the hole: let its middle roll only where the nearest
// wall is more than r away. It cannot leave.
//
//      ________            ________
//     |  ....  |          |########|
//     |  ....             |########:      : where two floods meet
//     |  ....  |          |########|
//      --------            --------
//      where the ball       after the race
//      can roll
//
// But it cannot reach the corners either. So the ball's area and all other open areas now
// spread at the same time and the same speed, and stop where they meet. That is a race, and
// in the hole it ends in the middle.
export function closeGaps(wall, w, h, seed, r) {
  const d = distance(wall, w, h), next = [-1, 1, -w, w], near = (i, k) => { const x = i % w, j = i + next[k]; return k === 0 && !x || k === 1 && x === w - 1 || j < 0 || j >= d.length ? -1 : j; };
  // Tapped close to a line? Walk to where there is more room. Slanted steps matter: in a
  // corner, going only sideways or only down never gets away from both walls.
  let s = seed; for (let go = true; go && d[s] <= r;) { go = false; const x = s % w, y = s / w | 0; let best = s; for (let Y = Math.max(0, y - 1); Y <= Math.min(h - 1, y + 1); Y++) for (let X = Math.max(0, x - 1); X <= Math.min(w - 1, x + 1); X++) if (d[Y * w + X] > d[best]) best = Y * w + X; if (best !== s) { s = best; go = true; } }
  const R = Math.min(r, d[s] - .01), own = flood({ w, h }, s % w, s / w | 0, 0, i => d[i] > R).mask, queue = new Int32Array(w * h); let end = 0;
  for (let i = 0; i < own.length; i++) { own[i] = own[i] === 1 ? 1 : d[i] > R ? 2 : 0; if (own[i]) queue[end++] = i; }
  for (let q = 0; q < end; q++) { const i = queue[q]; for (let k = 0; k < 4; k++) { const j = near(i, k); if (j >= 0 && !own[j] && !wall[j]) { own[j] = own[i]; queue[end++] = j; } } }
  // What was tapped belongs to it in any case.
  if (own[seed] !== 1) own[seed] = 1; for (let i = 0; i < own.length; i++) if (own[i] === 2) own[i] = 0; return own;
}

// The whole answer: 1 fill, 2 the soft rim of an outline, 0 leave alone. gap and grow in pixels.
export function region(planes, w, h, x, y, { gap = 0, every = false, grow = 0 } = {}) {
  x |= 0; y |= 0; const seed = y * w + x, wall = walls(planes, w, h, seed);
  let mask = every ? wall.map(v => 1 - v) : gap > 0 ? closeGaps(wall, w, h, seed, gap / 2) : flood({ w, h }, x, y, 0, i => !wall[i]).mask;
  if (grow) { for (let i = 0; i < mask.length; i++) if (mask[i] === 2) mask[i] = 0; const d = distance(mask, w, h, grow > 0 ? 1 : 0); mask = mask.map((v, i) => grow > 0 ? +(d[i] <= grow) : +(d[i] > -grow)); }
  // Outlines have soft edges. One more pixel all round, so no pale line is left beside them.
  else if (every || gap > 0) for (let i = 0; i < mask.length; i++) if (!mask[i] && (i % w && mask[i - 1] === 1 || i % w < w - 1 && mask[i + 1] === 1 || mask[i - w] === 1 || mask[i + w] === 1)) mask[i] = 2;
  return { mask, ...bounds(mask, w, h) };
}
export function bounds(mask, w, h) {
  const box = { x0: w, y0: h, x1: -1, y1: -1 }; let count = 0; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (mask[i]) { count += mask[i] === 1; if (x < box.x0) box.x0 = x; if (x > box.x1) box.x1 = x; if (y < box.y0) box.y0 = y; box.y1 = y; } return { box, count };
}
