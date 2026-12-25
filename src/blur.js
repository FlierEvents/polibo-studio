// blur.js - softens a finished picture. filter.js does the same on the graphics card
// for the moving picture; this copy makes the frozen and the saved one.
//
// WEIGHTED AVERAGE. A blurred pixel is the average of its neighbours, and near ones
// count more. The weights follow a bell curve, w = e^(-2.4 (i/N)^2):
//
//        . : | : .          i = -N ... 0 ... N, spread over the blur's reach
//
// Equal weights would show a hard box around every dot.
//
// TWO CHEAP PASSES. A round blur 60 pixels wide has about 2800 neighbours per pixel.
// The bell curve has a gift: e^(-(x^2 + y^2)) = e^(-x^2) e^(-y^2), so blurring sideways
// and then up and down gives the same answer with 25 + 25 looks.
export const REACH = 12;
export const WEIGHTS = (() => { const w = Array.from({ length: 2 * REACH + 1 }, (_, i) => Math.exp(-2.4 * ((i - REACH) / REACH) ** 2)), s = w.reduce((a, b) => a + b); return w.map(v => v / s); })();
const near = v => Math.floor(v + .5);

// The passes of each kind of blur: which way to look for neighbours.
export const PASSES = { soft: ['x', 'y'], glow: ['x', 'y'], bleed: ['x', 'y'], side: ['x'], tall: ['y'], zoom: ['out'], spin: ['around'] };

// One pass, on colors already multiplied by alpha (see PREMULTIPLIED in shapes.js).
// r is the reach in pixels. "out" and "around" grow with the distance from (cx, cy),
// and reach r half a page height away: a camera rushing in, or a turning wheel.
function pass(s, w, h, way, r, cx, cy) {
  const o = new Uint8ClampedArray(s.length), looks = new Map();
  if (way === 'x' || way === 'y') {
    for (let i = -REACH; i <= REACH; i++) { const k = near(i * r / REACH); looks.set(k, (looks.get(k) || 0) + WEIGHTS[i + REACH]); }     // a small reach lands on the same pixel twice
    const K = [...looks.keys()], W = [...looks.values()], n = K.length, far = Math.max(...K);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const at = way === 'x' ? x : y, end = way === 'x' ? w - 1 : h - 1, step = way === 'x' ? 4 : w * 4, i = (y * w + x) * 4, safe = at >= far && at + far <= end; let a = 0, b = 0, c = 0, d = 0;
      for (let q = 0; q < n; q++) { let k = K[q]; if (!safe) k = Math.min(end, Math.max(0, at + k)) - at; const j = i + k * step, v = W[q]; a += s[j] * v; b += s[j + 1] * v; c += s[j + 2] * v; d += s[j + 3] * v; }
      o[i] = a; o[i + 1] = b; o[i + 2] = c; o[i + 3] = d;
    }
    return o;
  }
  const k = r / (h / 2) / REACH;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let dx = (x + .5 - cx) * k, dy = (y + .5 - cy) * k; if (way === 'around') [dx, dy] = [-dy, dx]; const i = (y * w + x) * 4; let a = 0, b = 0, c = 0, d = 0;
    for (let q = -REACH; q <= REACH; q++) { const j = (Math.min(h - 1, Math.max(0, near(y + dy * q))) * w + Math.min(w - 1, Math.max(0, near(x + dx * q)))) * 4, v = WEIGHTS[q + REACH]; a += s[j] * v; b += s[j + 1] * v; c += s[j + 2] * v; d += s[j + 3] * v; }
    o[i] = a; o[i + 1] = b; o[i + 2] = c; o[i + 3] = d;
  }
  return o;
}

export function blur(page, kind, r, cx = page.w / 2, cy = page.h / 2, film = false) {
  if (!(r > 0)) return; const { w, h, data: d } = page; let s = d;
  if (film) { s = new Uint8ClampedArray(d); for (let i = 0; i < s.length; i += 4) { const a = s[i + 3] / 255; s[i] *= a; s[i + 1] *= a; s[i + 2] *= a; } }
  let o = s; for (const way of PASSES[kind] || PASSES.soft) o = pass(o, w, h, way, r, cx, cy);
  // GLOW keeps the brighter of sharp and blurred, so light leaks into dark. INK BLEED
  // keeps the darker one. On clear film the sharp picture lies on its own blur.
  if (kind === 'glow' || kind === 'bleed') for (let i = 0; i < o.length; i += 4) for (let q = 0; q < (film ? 4 : 3); q++) o[i + q] = film ? s[i + q] + o[i + q] * (1 - s[i + 3] / 255) : kind === 'glow' ? Math.max(s[i + q], o[i + q]) : Math.min(s[i + q], o[i + q]);
  if (film) for (let i = 0; i < o.length; i += 4) { const a = o[i + 3] / 255; if (a) { o[i] /= a; o[i + 1] /= a; o[i + 2] /= a; } }
  d.set(o);
}
