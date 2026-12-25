// layers.js - a stack of pages, and the arithmetic of looking down through it.
//
// Layer 0 is the paper: solid, never see-through. The others are clear film.
//   { id, name, page, visible, opacity, blend, mask }
// stack.js repeats composite() on the graphics card. Keep the two in step.
import { BLENDS } from './blend.js';
import { Page } from './raster.js';

export const MOST_LAYERS = 8;
export const makeLayer = (id, name, w, h, solid, shared) => ({ id, name, page: new Page(w, h, solid, shared), visible: true, opacity: 1, blend: 'normal', mask: null });
export const byId = (layers, id) => layers.find(l => l.id === id);
export const isPlain = l => l.visible && l.opacity === 1 && l.blend === 'normal' && !l.mask;

// A MASK decides, spot by spot, how much of a layer may show: 1 all, 0 nothing.
// Here a mask is not a separate picture. It is simply another layer, read as
// numbers, so painting, smearing or exploding that layer changes the mask at once.
// It works just as well while that layer is hidden.
//   shape   how much paint is there      bright  how light the paint is
//   dark    how dark it is               flip    1 - m, the inside-out mask
export const WAYS = { shape: 'is painted', bright: 'is bright', dark: 'is dark' };
export function maskAt(d, j, mask) {
  const a = d[j + 3] / 255; let m = a;
  if (mask.by !== 'shape') { const light = (.299 * d[j] + .587 * d[j + 1] + .114 * d[j + 2]) / 255; m = a * (mask.by === 'dark' ? 1 - light : light); }
  return mask.flip ? 1 - m : m;
}

// LOOKING DOWN THROUGH THE STACK. Start with white paper. For each layer, bottom to
// top, the blend mode B says what the two colors make together, and the paint's
// cover a says how far to go toward it:
//      a = paint x opacity x mask         out = below + (B(below, paint) - below) a
// With B = "just the paint" this is ordinary covering. Multiply, Difference and the
// rest only change where we are heading, never the way there.
export function composite(layers, w, h, out = new Uint8ClampedArray(w * h * 4), box = { x0: 0, y0: 0, x1: w - 1, y1: h - 1 }, upto = layers.length, ground = 255) {     // upto: only the lowest few. ground: how light the table under the picture is
  for (let y = box.y0; y <= box.y1; y++) { out.fill(ground, (y * w + box.x0) * 4, (y * w + box.x1 + 1) * 4); if (ground !== 255) for (let j = (y * w + box.x0) * 4 + 3; j <= (y * w + box.x1) * 4 + 3; j += 4) out[j] = 255; }
  for (const l of layers.slice(0, upto)) {
    if (!l.visible) continue;
    const s = l.page.data, m = l.mask && byId(layers, l.mask.id), md = m?.page.data, B = BLENDS[l.blend][1], normal = l.blend === 'normal';
    for (let y = box.y0; y <= box.y1; y++) for (let j = (y * w + box.x0) * 4, e = (y * w + box.x1) * 4; j <= e; j += 4) {
      if (!s[j + 3]) continue;
      const a = s[j + 3] / 255 * l.opacity * (m ? maskAt(md, j, l.mask) : 1);
      if (a <= 0) continue;
      for (let k = 0; k < 3; k++) { const b = out[j + k]; out[j + k] = b + ((normal ? s[j + k] : B(b, s[j + k])) - b) * a; }
    }
  }
  return out;
}
// The same for one pixel, for questions like "is this area colored yet?".
export function pixelAt(layers, i) {
  const j = i * 4, o = [255, 255, 255];
  for (const l of layers) { if (!l.visible) continue; const s = l.page.data, m = l.mask && byId(layers, l.mask.id), a = s[j + 3] / 255 * l.opacity * (m ? maskAt(m.page.data, j, l.mask) : 1); if (a > 0) for (let k = 0; k < 3; k++) o[k] += (BLENDS[l.blend][1](o[k], s[j + k]) - o[k]) * a; }
  return o;
}

// MERGING two films, where the lower one may be see-through too. Where there is
// nothing below, a blend mode has nothing to work on and the paint stays itself:
//      cover = a + b (1 - a)
//      color = [ a (1-b) paint  +  a b B(below, paint)  +  b (1-a) below ] / cover
export function mergeInto(low, top, layers) {
  const d = low.page.data, s = top.page.data, m = top.mask && byId(layers, top.mask.id), md = m?.page.data, B = BLENDS[top.blend][1];
  for (let j = 0; j < d.length; j += 4) {
    const a = s[j + 3] / 255 * top.opacity * (m ? maskAt(md, j, top.mask) : 1); if (a <= 0) continue;
    const b = d[j + 3] / 255, c = a + b * (1 - a);
    for (let k = 0; k < 3; k++) d[j + k] = (a * (1 - b) * s[j + k] + a * b * B(d[j + k], s[j + k]) + b * (1 - a) * d[j + k]) / c;
    d[j + 3] = c * 255;
  }
}
