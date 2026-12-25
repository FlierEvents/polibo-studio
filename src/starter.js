// starter.js - turns a text drawing from levels.js into a coloring page.
import { C } from './colors.js';
import { parseLevel } from './levels.js';
import { capsuleCover, polyCover } from './raster.js';
import { clamp, hash2 } from './math.js';
import { crudeOval, seedOf } from './crude.js';
import { roundCorners } from './geometry.js';
import { roundish, thinEven, trace } from './outline.js';

// SMOOTH AREAS FROM BLOCKY LETTERS.
//
//   letters        soft votes            winner
//   a a b b    a: 1.0 .9 .5 .1 0      a a a|b b
//   a b b b    b: 0   .1 .5 .9 1      a a|b b b     the border becomes a curve
//
// Drawing each letter as a square would give stairs. Instead every page pixel
// asks its 4 x 4 nearest letters to vote, near ones counting more, and joins the
// letter with the most votes. The weights are the cubic B-spline: a smooth bump
// whose shifted copies always add up to 1, so no area gains or loses ground.
const bspline = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];

export function drawStarter(page, level, wonk = 1, soft = .6) {
  const { grid, eyes, w: gw, h: gh } = parseLevel(level), { w, h, data } = page;
  // Fit the whole drawing in the page, centered, with one spare letter all round.
  const cell = Math.min(w / (gw + 1), h / (gh + 1)), ox = (w - gw * cell) / 2, oy = (h - gh * cell) / 2;
  const ids = {}, letters = [];
  const cells = grid.map(r => r.map(c => ids[c] ??= letters.push(c) - 1));
  const label = new Uint8Array(w * h), votes = new Float32Array(letters.length);
  // Beyond the drawing, ground letters (level.spread) carry on to the edge of the
  // page and everything else turns into background, whatever the page's shape.
  const spread = letters.map(c => (level.spread || '').includes(c)), sky = ids['.'];
  const at = (i, j) => { const I = clamp(i, 0, gw - 1), J = clamp(j, 0, gh - 1), k = cells[J][I]; return I === i && J === j || spread[k] ? k : sky; };
  for (let y = 0; y < h; y++) {
    const v = (y + .5 - oy) / cell - .5, j = Math.floor(v), wy = bspline(v - j);
    for (let x = 0; x < w; x++) {
      const u = (x + .5 - ox) / cell - .5, i = Math.floor(u), wx = bspline(u - i);
      votes.fill(0);
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) votes[at(i + a - 1, j + b - 1)] += wx[a] * wy[b];
      let best = 0;
      for (let k = 1; k < votes.length; k++) if (votes[k] > votes[best]) best = k;
      label[y * w + x] = best;
    }
  }
  const line = Math.max(1.1, h / 480 * 1.3, cell * .055), ink = C.ink;
  const dot = (x, y, r) => capsuleCover(x, y, x, y, r, 1, w, h, (px, py, c) => {
    const i = (py * w + px) * 4;
    for (let k = 0; k < 3; k++) data[i + k] = Math.min(data[i + k], 255 + (ink[k] - 255) * c);
  });
  data.fill(255);
  const seed = seedOf(level.name) % 997;
  if (wonk) {
    // CRUDE POLYGONS. Follow each smooth border, keep only the corners it cannot do
    // without, push those a tiny bit, and join them with straight lines. The push is made
    // from the corner's height and its distance from the middle, as in crude.js, so a
    // drawing with equal halves keeps them. Where three borders meet, all three ask
    // about the same corner and move together, so nothing can leak.
    const push = Math.min(2, wonk) ** 3 * cell * .035, mid = w / 2, move = ([x, y]) => { const d = Math.abs(x - mid), side = d < 1 ? 0 : Math.sign(x - mid); return [x <= 0 || x >= w ? x : x + side * (hash2(d + seed, y) - .5) * push, y <= 0 || y >= h ? y : y + (hash2(d, y + seed) - .5) * push]; };
    const paths = trace(label, w, h), ends = new Map(); for (const p of paths) for (const q of [p[0], p.at(-1)]) ends.set(q.join(), (ends.get(q.join()) || 0) + 1);
    for (const path of paths) {
      const o = roundish(path), ring = o && crudeOval(...o, 0, seed), pts = (ring ? [...ring, ring[0]] : thinEven(path, cell * .26 * Math.min(1.5, wonk), cell * .12)).map(move), loop = path.length > 3 && path[0].join() === path.at(-1).join() && ends.get(path[0].join()) === 2;
      // Only corners along the way get round. The ends stay put, so borders still meet. A
      // loop that nothing else touches (two ends, both its own) has no ends to keep.
      const r = soft * (ring ? .9 * Math.min(o[2], o[3]) : cell * 1.3); if (r) { const smooth = roundCorners(pts.slice(0, loop ? -1 : undefined), r, loop); pts.length = 0; pts.push(...smooth); if (loop) pts.push(smooth[0]); }
      for (let i = 1; i < pts.length; i++) capsuleCover(...pts[i - 1], ...pts[i], line, 1, w, h, (px, py, c) => { const i = (py * w + px) * 4; for (let k = 0; k < 3; k++) data[i + k] = Math.min(data[i + k], 255 + (ink[k] - 255) * c); });
    }
  } else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (x + 1 < w && label[i] !== label[i + 1] || y + 1 < h && label[i] !== label[i + w]) dot(x + 1, y + 1, line);
  }
  for (const [x, y] of eyes) {
    const X = ox + (x + .5) * cell, Y = oy + (y + .5) * cell; if (!wonk) { dot(X, Y, cell * .42); continue; }
    polyCover(roundCorners(crudeOval(X, Y, cell * .46, cell * .46, 0, seed), soft * cell * .46), w, h, (px, py, c) => { const i = (py * w + px) * 4; for (let k = 0; k < 3; k++) data[i + k] = Math.min(data[i + k], 255 + (ink[k] - 255) * c); });
  }
  return findRegions(page, label, letters, level.colors);
}

// Group touching white pixels of one letter into areas, and choose the seed: the
// pixel deepest inside, where a tap is safest from the outline.
function findRegions(page, label, letters, colors) {
  const { w, h, data } = page, seen = new Uint8Array(w * h), depth = new Uint16Array(w * h), out = [];
  const white = i => data[i * 4] > 235;
  // DISTANCE TRANSFORM, two passes: depth = 1 + the smallest depth next door.
  // One sweep down-right and one up-left are enough for city-block distance.
  for (let i = 0; i < w * h; i++) if (white(i)) depth[i] = 1 + Math.min(i % w ? depth[i - 1] : 60000, i >= w ? depth[i - w] : 60000);
  for (let i = w * h - 1; i >= 0; i--) if (depth[i]) depth[i] = Math.min(depth[i], 1 + ((i + 1) % w ? depth[i + 1] : 60000), 1 + (i < w * (h - 1) ? depth[i + w] : 60000));
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !white(s)) continue;
    const stack = [s], px = []; seen[s] = 1;
    let seed = s;
    while (stack.length) {
      const i = stack.pop(); px.push(i);
      if (depth[i] > depth[seed]) seed = i;
      const x = i % w;
      for (const n of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
        if (n >= 0 && n < w * h && !seen[n] && white(n)) { seen[n] = 1; stack.push(n); }
    }
    if (px.length < h * h * 2e-4) continue;    // a sliver between two lines: ignore
    const letter = letters[label[seed]], step = Math.max(1, px.length / 60 | 0);
    out.push({ letter, color: colors[letter], seed: [seed % w, seed / w | 0], area: px.length, spots: px.filter((_, i) => i % step === 0) });
  }
  return out;
}

// An area counts as colored when most of a scattering of its pixels are no
// longer white, so coloring by hand counts as much as the fill bucket.
export const isColored = (r, at) => {
  let n = 0;
  for (const i of r.spots) if (Math.min(...at(i)) < 250) n++;
  return n > r.spots.length * .7;
};

// Lift the black lines off the white paper onto a clear film. A gray pixel is a mix
// of ink and paper, gray = 255 + (ink - 255) a, so a can be worked out, and laying
// the film back on white gives the very same picture. Now paint goes under the lines.
export function liftLines(from, film) {
  const s = from.data, d = film.data, ink = C.ink;
  for (let j = 0; j < s.length; j += 4) { const a = Math.min(1, (255 - s[j]) / (255 - ink[0])); if (a > 0) { d[j] = ink[0]; d[j + 1] = ink[1]; d[j + 2] = ink[2]; d[j + 3] = a * 255; } }
  from.data.fill(255); from.markAll(); film.markAll();
}
