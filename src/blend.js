// blend.js - blend modes: how a new color combines with the one below it.
// Pure number rules with no page and no tool inside, one channel at a time, so
// the clone stamp and the layers share one table.
//
// b = below, s = source on top, both 0..255. Several rules think in 0..1, where
// multiplying two numbers can only make them smaller (darker) or keep them.
export const BLENDS = {
  normal: ['Normal', (b, s) => s],
  multiply: ['Multiply', (b, s) => b * s / 255],                       // like two inks: always darker
  screen: ['Screen', (b, s) => 255 - (255 - b) * (255 - s) / 255],     // multiply the darkness instead: always lighter
  // Overlay multiplies dark spots and screens light ones, which adds contrast.
  // Both halves give the same answer at b = 127.5, so there is no jump.
  overlay: ['Overlay', (b, s) => b < 127.5 ? 2 * b * s / 255 : 255 - 2 * (255 - b) * (255 - s) / 255],
  darken: ['Darker of the two', (b, s) => Math.min(b, s)],
  lighten: ['Lighter of the two', (b, s) => Math.max(b, s)],
  difference: ['Difference', (b, s) => Math.abs(b - s)],
  glow: ['Glow', (b, s) => Math.min(255, b + s)],
  invert: ['Opposite of below', b => 255 - b]                          // the paint's color is ignored: it only marks where
};
// The same rules for the graphics card, in the same order, with colors from 0 to 1.
const CARD = { normal: 's', multiply: 'b * s', screen: '1.0 - (1.0 - b) * (1.0 - s)', overlay: 'mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(.5, b))', darken: 'min(b, s)', lighten: 'max(b, s)', difference: 'abs(b - s)', glow: 'min(vec3(1.0), b + s)', invert: '1.0 - b' };
export const BLEND_ORDER = Object.keys(BLENDS);
export const BLEND_GLSL = `
vec3 meet(int mode, vec3 b, vec3 s) {
  ${BLEND_ORDER.map((k, i) => `if (mode == ${i}) return ${CARD[k]};`).join('\n  ')}
  return s;
}`;
export const BLEND_NAMES = Object.fromEntries(Object.entries(BLENDS).map(([k, v]) => [k, v[0]]));

// What smears, erasers, mixers and explosions may do with the picture behind them.
// "Covers it" is how they always worked. "Shows through" makes the paint thinner.
const { normal, ...others } = BLEND_NAMES;
export const MEET_NAMES = { normal: 'Covers it', show: 'Lets it show through', ...others };

// FUSE: the last step of a destructive tool. The tool has worked on a spare copy of the
// layer (t). Now decide what really lands on the layer, spot by spot, from the layer as
// it was (b), the copy, and what lies behind (e). w = how firmly the tool touched here.
//   smears, mixers   color = t, moved toward Blend(e, t)
//   erasers          the paint that would vanish stays, but as Blend(e, b)
// Last, a selection lets the change through only inside: out = b + (new - b) x inside.
// Colors are averaged by how much paint they stand for, or clear spots would add black.
export function fuse(o) {
  const { out, tool, base, box, w, behind, inside, touch, rubs, meet, by, pull, solid } = o, show = meet === 'show', B = meet === 'normal' || show ? null : BLENDS[meet][1], c = [0, 0, 0], live = by > 0 && meet !== 'normal';
  for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
    const i = y * w + x, j = i * 4, m = inside ? inside[i] / 255 : 1; if (!m) { out[j] = base[j]; out[j + 1] = base[j + 1]; out[j + 2] = base[j + 2]; out[j + 3] = base[j + 3]; continue; }
    let a = tool[j + 3] / 255; const a0 = base[j + 3] / 255, k = touch ? touch[i] / 255 : 1, e = q => behind ? behind[j + q] : 255; for (let q = 0; q < 3; q++) c[q] = tool[j + q];
    if (live && rubs) {
      if (B && solid) { for (let q = 0; q < 3; q++) c[q] += (base[j + q] + (B(e(q), base[j + q]) - base[j + q]) * k - c[q]) * by * (k > 0 ? 1 : 0); }
      else if (B) { const stay = Math.max(0, a0 - a) * by, all = a + stay; if (all > 0) for (let q = 0; q < 3; q++) c[q] = (c[q] * a + B(e(q), base[j + q]) * stay) / all; a = all; }
    } else if (live) { const g = by * k; if (B) for (let q = 0; q < 3; q++) c[q] += (B(e(q), c[q]) - c[q]) * g; else if (solid) for (let q = 0; q < 3; q++) c[q] += (e(q) - c[q]) * g; else a *= 1 - g; }
    const n = m * (pull ? k : 1);
    if (n < 1) { const z = a0 + (a - a0) * n; if (z > 0) for (let q = 0; q < 3; q++) c[q] = (base[j + q] * a0 * (1 - n) + c[q] * a * n) / z; a = z; }
    out[j] = c[0]; out[j + 1] = c[1]; out[j + 2] = c[2]; out[j + 3] = a * 255;
  }
}

// MIXING TWO PAINTS. "Half black, half white" has no single answer:
//   screen  average the stored numbers: 128. Quick, but smears look muddy.
//   light   average the light itself. Stored numbers are roughly the square root
//           of light, so square, average, and take the root: 180, brighter.
//   paint   average the logarithms (a geometric mean). Pigments remove light by
//           multiplying, so dark paint wins, as it does on a real palette.
// Each way is "transform, average, transform back", so one table each way is enough.
const way = (f, g) => ({ to: Float32Array.from({ length: 256 }, (_, i) => f(i)), back: g });
export const MIXES = {
  light: way(v => (v / 255) ** 2.2, v => 255 * Math.max(0, v) ** (1 / 2.2)),
  screen: way(v => v, v => v),
  paint: way(v => Math.log(v + 8), v => Math.exp(v) - 8)
};
