// weaves.js - surfaces for exploding pieces, so debris looks like many materials.
//
// SIGNED DISTANCE. Each surface is one short formula of a point (x, y) on the piece,
// in units from its center. The answer is the distance to the nearest edge of the
// pattern: above 0 inside a mark, below 0 outside. Asking only "inside or not?" would
// give jagged edges. With a distance, a pixel half over the edge gets half a mark.
// Repeating is one mod(): a stripe every 6 units is the same question 6 units on.
//
//      mod(y, 6) - 3        -3 ... 0 ... 3 | -3 ... 0 ... 3      saw teeth
//      1.4 - |that|              one stripe     one stripe        above 0 near each 0
//
// Every row holds the same formula twice, for paintBlast() and for the graphics card.
import { mod } from './math.js';

const tooth = (v, n) => Math.abs(mod(v, n) - n / 2), { sin, hypot, min, abs, floor } = Math;
export const WEAVES = {
  plain: ['Plain', () => -9, '-9.0'],
  stripes: ['Stripes', (x, y) => 1.4 - tooth(y, 6), '1.4 - tooth(p.y, 6.0)'],
  checks: ['Checks', (x, y) => { const a = 2 - tooth(x, 8), b = 2 - tooth(y, 8); return a * b > 0 ? min(abs(a), abs(b)) : -min(abs(a), abs(b)); }, 'both(2.0 - tooth(p.x, 8.0), 2.0 - tooth(p.y, 8.0))'],
  hatch: ['Crosshatch', (x, y) => .6 - min(tooth(.7 * (x + y), 6), tooth(.7 * (x - y), 6)), '.6 - min(tooth(.7 * (p.x + p.y), 6.0), tooth(.7 * (p.x - p.y), 6.0))'],
  spots: ['Spots', (x, y) => 1.9 - hypot(mod(x, 7) - 3.5, mod(y, 7) - 3.5), '1.9 - length(mod(p, 7.0) - 3.5)'],
  waves: ['Waves', (x, y) => 1.1 - tooth(y + 1.7 * sin(x * .6), 5.5), '1.1 - tooth(p.y + 1.7 * sin(p.x * .6), 5.5)'],
  rings: ['Tree rings', (x, y) => .9 - tooth(hypot(x, y * 1.3) + sin(x * .4), 4.5), '.9 - tooth(length(vec2(p.x, p.y * 1.3)) + sin(p.x * .4), 4.5)'],
  // Speckle: give every 2.5 unit cell a shuffled whole number and mark the low ones.
  speckle: ['Speckle', (x, y) => { const i = floor(x / 2.5), j = floor(y / 2.5); return mod(i * i * 3 + j * 7 + i * j * 5 + j * j, 11) < 3.5 ? 9 : -9; }, 'speck(floor(p / 2.5))']
};
export const WEAVE_NAMES = Object.keys(WEAVES);
export const weaveAt = WEAVE_NAMES.map(k => WEAVES[k][1]);
export const WEAVE_GLSL = /* glsl */`
float tooth(float v, float n) { return abs(mod(v, n) - n * .5); }
float both(float a, float b) { float d = min(abs(a), abs(b)); return a * b > 0.0 ? d : -d; }
float speck(vec2 c) { return mod(c.x * c.x * 3.0 + c.y * 7.0 + c.x * c.y * 5.0 + c.y * c.y, 11.0) < 3.5 ? 9.0 : -9.0; }
float weave(int k, vec2 p) {
  ${WEAVE_NAMES.map((k, i) => `if (k == ${i}) return ${WEAVES[k][2]};`).join('\n  ')}
  return -9.0;
}`;
// Marks are darker on light colors and lighter on dark ones, so they always show.
// Blank paper stays blank.
export function weaveMark(c, on) { on *= Math.min(1, Math.max(0, (252 - min(c[0], c[1], c[2])) / 20)); const light = .3 * c[0] + .59 * c[1] + .11 * c[2] > 110; for (let k = 0; k < 3; k++) c[k] += ((light ? c[k] * .68 : c[k] + (255 - c[k]) * .3) - c[k]) * on; }
