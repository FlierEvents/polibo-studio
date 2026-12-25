// wordart.js - five looks for words, optical kerning, and warping. Pure functions; the
// drawing of letters, which needs a browser, is in words.js.
//
// A LOOK IS AN OPINION: one typeface, one way to bend, one style to start from. You decide
// only the size, the two colors, the style, how far it bends, and the room between letters.
//   font, weight   see textstyles.js        tall     letters squashed to this height
//   space          normal letter spacing    leading  distance between lines
//   warp           how it bends             style    what it starts with
export const LOOKS = {
  squash: { label: 'Squash', font: 'Archivo', weight: 900, tall: .52, space: -.045, leading: .84, size: 170, warp: 'bulge', by: .35, style: 'solid', sample: 'Aa' },
  puff: { label: 'Puff', font: 'Bagel Fat One', weight: 400, tall: 1, space: -.02, leading: .95, size: 110, warp: 'wave', by: .3, style: 'shadow', sample: 'Oh' },
  bits: { label: 'Bits', font: 'Pixelify Sans', weight: 700, tall: 1, space: .02, leading: .95, size: 110, warp: 'steps', by: .3, style: 'stack', sample: 'Go' },
  headline: { label: 'Headline', font: 'Abril Fatface', weight: 400, tall: 1, space: 0, leading: 1, size: 120, warp: 'arch', by: .3, style: 'solid', sample: 'Rg' },
  slash: { label: 'Slash', font: 'Knewave', weight: 400, tall: 1, space: 0, leading: .95, size: 120, warp: 'rush', by: .35, style: 'outline', sample: 'Wow' }
};
export const WORD_STYLES = { solid: 'Solid', outline: 'Outline', hollow: 'Hollow', shadow: 'Shadow', stack: 'Stacked', stripes: 'Stripes', fade: 'Fade' };
// The only things there are to set: [key, label, from, to, step, unit]
export const DIALS = [['size', 'Size', 20, 400, 2], ['warp', 'Warp', -1, 1, .05, '%'], ['kern', 'Kerning', 0, 1, .05, '%'], ['space', 'Letter spacing', -.2, .8, .01]];
export const fresh = (look, c1, c2) => ({ look, text: 'Hello', style: LOOKS[look].style, size: LOOKS[look].size, warp: LOOKS[look].by, kern: .7, space: 0, c1, c2 });

// KERNING BY EYE. Typefaces give every letter a box, and set boxes side by side. A V next to
// an A then seems to stand far away, because their slanted sides leave a hole between them.
//
//       box | box            by eye
//      \   /|  /\           \   //\
//       \ / | /  \           \ //  \
//        V  |/    \           V/    \
//
// So measure the hole instead: in each row, the way from the ink of one letter to the ink of
// the next, but no more than `cap`, since the eye does not look deep into an open C. The
// average of the rows is how far apart the two LOOK. `right` and `left` hold, for each row,
// the empty room between the ink and the edge of the box (Infinity: no ink in this row).
export function looksApart(right, left, cap) { let sum = 0, n = 0; for (let i = 0; i < right.length; i++) { const a = Math.min(cap, right[i]), b = Math.min(cap, left[i]); if (right[i] === Infinity && left[i] === Infinity) continue; sum += Math.min(cap, a + b); n++; } return n ? sum / n : cap; }
// The nearest the ink of the two comes, so that evening out never makes letters collide.
export function nearest(right, left) { let m = Infinity; for (let i = 0; i < right.length; i++) for (let k = -1; k < 2; k++) m = Math.min(m, right[i] + (left[i + k] ?? Infinity)); return m; }
// How much to move each letter: toward the average look, by `strength`.
export function kerning(pairs, strength, least = 0) {
  const seen = pairs.filter(p => p); if (!seen.length || !strength) return pairs.map(() => 0); const goal = seen.reduce((a, p) => a + p.apart, 0) / seen.length;
  return pairs.map(p => p ? Math.max(Math.min(0, least - p.near), (goal - p.apart) * strength) : 0);
}

// BENDING WORDS. Each bend is a rule about where to LOOK, not where to put: for every pixel
// of the new picture, which spot of the flat words shows here? Asking it this way round
// leaves no holes. u runs from -1 to 1 across the words, v from -1 to 1 down.
//
//   bulge   taller in the middle, or thinner        wave   a sine that slides letters up and down
//   steps   the same, but in stairs                 arch   the words lie on a circle
//   rush    small to large, climbing, as if they came toward you
export function bend(kind, a, w, h, steps = 5) {
  const flat = { w, h, from: (x, y) => [x, y] }; if (Math.abs(a) < .01) return flat;
  if (kind === 'bulge') { const s = u => a > 0 ? 1 + 1.1 * a * (1 - u * u) : 1 + .75 * a * (1 - u * u), H = h * Math.max(s(0), 1); return { w, h: H, from: (x, y) => [x, h / 2 + (y - H / 2) / s(2 * x / w - 1)] }; }
  if (kind === 'wave' || kind === 'steps') {
    const up = Math.min(h * .45, w * .2) * a, n = Math.max(2, steps), f = kind === 'wave' ? u => Math.sin((u + 1) * Math.PI) : u => { const i = Math.min(n - 1, Math.floor((u + 1) / 2 * n)); return n === 1 ? 0 : 1 - 2 * i / (n - 1); }, H = h + 2 * Math.abs(up);
    return { w, h: H, from: (x, y) => [x, y - Math.abs(up) - up * f(2 * x / w - 1)] };
  }
  if (kind === 'arch') {
    // The baseline becomes part of a circle of radius R with the same length, so letters
    // keep their width there: angle = length / R. The way back: the angle of a pixel seen
    // from the middle of the circle gives x, its distance gives y.
    const turn = Math.abs(a) * Math.PI * .95, R = Math.max(w / turn, h * .75), half = w / R / 2, out = R + h, W = 2 * (half < Math.PI / 2 ? out * Math.sin(half) : out), H = out - R * Math.cos(Math.min(Math.PI, half)), over = a < 0;
    return { w: W, h: H, from: (x, y) => { const Y = over ? H - y : y, dx = x - W / 2, dy = out - Y, r = Math.hypot(dx, dy), t = Math.atan2(dx, dy), v = out - r; return [w / 2 + t * R, over ? h - v : v]; } };
  }
  // rush: the letters grow along the way from 1 to 1 + g times their height, and the line
  // they stand on climbs. With a below 0 they shrink away instead.
  const g = 1.2 * Math.abs(a), climb = h * .4 * Math.abs(a), H = h * (1 + g) + climb;
  return { w, h: H, from: (x, y) => { const t = a > 0 ? x / w : 1 - x / w, s = 1 + g * t, foot = H - climb * t; return [x, h - (foot - y) / s]; } };
}
// Look every pixel up, mixing the four nearest. Colors count as much as they cover.
export function bendBitmap(src, kind, amount, steps) {
  const b = bend(kind, amount, src.w, src.h, steps), w = Math.max(1, Math.ceil(b.w)), h = Math.max(1, Math.ceil(b.h)), o = new Uint8ClampedArray(w * h * 4), S = src.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [sx, sy] = b.from(x + .5, y + .5), u = sx - .5, v = sy - .5; if (!(u > -1 && v > -1 && u < src.w && v < src.h)) continue; const i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j; let r = 0, g = 0, l = 0, a = 0;
    for (let c = 0; c < 4; c++) { const px = i + (c & 1), py = j + (c >> 1); if (px < 0 || py < 0 || px >= src.w || py >= src.h) continue; const k = (py * src.w + px) * 4, t = S[k + 3] * (c & 1 ? fx : 1 - fx) * (c >> 1 ? fy : 1 - fy); r += S[k] * t; g += S[k + 1] * t; l += S[k + 2] * t; a += t; }
    if (a < .5) continue; const k = (y * w + x) * 4; o[k] = r / a; o[k + 1] = g / a; o[k + 2] = l / a; o[k + 3] = a;
  }
  return { w, h, data: o };
}

// OTHER WORDS IN THE SAME PLACE. The old words filled a rectangle that was moved, turned or
// pulled into the corners `quad`. New words are wider or narrower. Put their rectangle around
// the old one's middle, and send its corners through the same rule that carried the old one
// (see `through` in free.js): they get the same turn, the same size of letters, the same slant.
export function samePlace(rule, old, now) { const mx = old.w / 2, my = old.h / 2, at = (x, y) => rule((mx + x) / old.w, (my + y) / old.h), a = now.w / 2, b = now.h / 2; return [at(-a, -b), at(a, -b), at(a, b), at(-a, b)]; }
