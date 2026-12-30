// raster.js - paint made of pixels. Works on plain arrays, so it runs in Node.
//
// A bitmap is { w, h, data }, 4 bytes per pixel: red, green, blue, alpha.
import { clamp } from './math.js';

export const bitmap = (w, h) => {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  return { w, h, data: new Uint8ClampedArray(w * h * 4) };
};
export const cloneBitmap = b => ({ w: b.w, h: b.h, data: b.data.slice() });

// Lay color over a pixel. "Over" compositing: result = paint*a + below*(1-a).
// When the pixel below is itself see-through, the total cover is a + b(1-a) and
// the color is the weighted average.
export function over(d, i, r, g, b, a) {
  if (a <= 0) return;
  if (a >= 1) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; return; }
  const ba = d[i + 3] / 255, oa = a + ba * (1 - a), k = a / oa;
  d[i] += (r - d[i]) * k; d[i + 1] += (g - d[i + 1]) * k; d[i + 2] += (b - d[i + 2]) * k;
  d[i + 3] = oa * 255;
}

// FILLING A POLYGON BY SCANLINES. For each row, find where the edges cross it,
// sort the crossings, and fill between odd and even ones (the even-odd rule).
// Four sub-rows per pixel, and exact left/right cover within a sub-row, give
// smooth edges. Testing every pixel against every edge would cost
// pixels x edges; this costs about pixels + edges x rows.
export function polyCover(pts, w, h, put) {
  let y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(h - 1, Math.floor(y1));
  const row = new Float32Array(w), S = 4;
  for (let y = y0; y <= y1; y++) {
    let lo = w, hi = -1;
    for (let s = 0; s < S; s++) {
      const sy = y + (s + .5) / S, xs = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[j];
        if (ay > sy !== by > sy) xs.push(ax + (sy - ay) * (bx - ax) / (by - ay));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = clamp(xs[k], 0, w), b = clamp(xs[k + 1], 0, w);
        if (b <= a) continue;
        const x0 = Math.floor(a), x1 = Math.min(w - 1, Math.floor(b));
        lo = Math.min(lo, x0); hi = Math.max(hi, x1);
        for (let x = x0; x <= x1; x++) row[x] += (Math.min(b, x + 1) - Math.max(a, x)) / S;
      }
    }
    for (let x = lo; x <= hi; x++) { if (row[x] > .004) put(x, y, Math.min(1, row[x])); row[x] = 0; }
  }
}

// Everything within r of the segment a-b: the exact path of a round brush.
// Cover fades over one pixel at the rim, or over `soft` pixels for fuzzy tools.
// `full(y, l, e)`, if given, takes each fully covered stretch whole, pixels l to e.
export function capsuleCover(ax, ay, bx, by, r, soft, w, h, put, full) {
  const R = r + 1, x0 = Math.max(0, Math.floor(Math.min(ax, bx) - R)), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + R));
  const y0 = Math.max(0, Math.floor(Math.min(ay, by) - R)), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + R));
  const f = Math.max(1, soft), dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  // segDist() written out, with a plain square root: hypot() is several times slower.
  const at = (x, y) => { const X = x + .5 - ax, Y = y + .5 - ay, t = len2 ? clamp((X * dx + Y * dy) / len2) : 0, u = X - t * dx, v = Y - t * dy; return (r + .5 - Math.sqrt(u * u + v * v)) / f; };
  for (let y = y0; y <= y1; y++) {
    // Only the part of the segment within R of this row can reach it, so start there and
    // not at the corner of the box, which a slanted line leaves mostly empty.
    let l = x0, e = x1; if (dy) { const p = clamp((y + .5 - ay - R) / dy), q = clamp((y + .5 - ay + R) / dy); l = Math.max(l, Math.floor(ax + Math.min(p * dx, q * dx) - R)); e = Math.min(e, Math.ceil(ax + Math.max(p * dx, q * dx) + R)); }
    // The shape has no dents, so in each row the fully covered part is one stretch. Walk
    // in from both sides until it is full, and skip the sums in the middle.
    for (; l <= e; l++) { const c = at(l, y); if (c >= 1) break; if (c > 0) put(l, y, c); }
    for (; e > l; e--) { const c = at(e, y); if (c >= 1) break; if (c > 0) put(e, y, c); }
    if (full) { if (l <= e) full(y, l, e); } else for (; l <= e; l++) put(l, y, 1);
  }
}

// FLOOD FILL. The textbook version calls itself on four neighbours and runs out
// of stack on a big page. This one fills whole horizontal runs and keeps a list
// of runs still to visit. `tol` lets it accept slightly different colors, and
// the last step grows the area one pixel so no pale halo is left beside
// smooth-edged lines.
export function flood({ w, h, data: d }, sx, sy, tol = 40, fits = null) {     // fits(i): your own rule instead of comparing colors
  sx |= 0; sy |= 0;
  const mask = new Uint8Array(w * h), box = { x0: sx, y0: sy, x1: sx, y1: sy };
  const s = (sy * w + sx) * 4, r = d?.[s], g = d?.[s + 1], b = d?.[s + 2];
  const ok = i => {
    if (mask[i]) return false; if (fits) return fits(i);
    const j = i * 4;
    return Math.abs(d[j] - r) + Math.abs(d[j + 1] - g) + Math.abs(d[j + 2] - b) <= tol;
  };
  const stack = [sx, sy];
  let count = 0;
  while (stack.length) {
    const y = stack.pop(); let x = stack.pop();
    const row = y * w;
    if (!ok(row + x)) continue;
    while (x > 0 && ok(row + x - 1)) x--;
    const left = x;
    let up = false, down = false;
    for (; x < w && ok(row + x); x++) {
      mask[row + x] = 1; count++;
      if (y > 0) { const o = ok(row - w + x); if (o && !up) stack.push(x, y - 1); up = o; }
      if (y < h - 1) { const o = ok(row + w + x); if (o && !down) stack.push(x, y + 1); down = o; }
    }
    if (left < box.x0) box.x0 = left; if (x - 1 > box.x1) box.x1 = x - 1;
    if (y < box.y0) box.y0 = y; if (y > box.y1) box.y1 = y;
  }
  box.x0 = Math.max(0, box.x0 - 1); box.y0 = Math.max(0, box.y0 - 1);
  box.x1 = Math.min(w - 1, box.x1 + 1); box.y1 = Math.min(h - 1, box.y1 + 1);
  for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
    const i = y * w + x;
    if (!mask[i] && (x && mask[i - 1] === 1 || x < w - 1 && mask[i + 1] === 1 ||
        y && mask[i - w] === 1 || y < h - 1 && mask[i + w] === 1)) mask[i] = 2;
  }
  return { mask, box, count };
}

export function sample(b, x, y, out) {      // bilinear: blend the 4 nearest pixels
  x -= .5; y -= .5;
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, d = b.data;
  out[0] = out[1] = out[2] = out[3] = 0;
  for (let k = 0; k < 4; k++) {
    const px = xi + (k & 1), py = yi + (k >> 1);
    if (px < 0 || py < 0 || px >= b.w || py >= b.h) continue;
    const i = (py * b.w + px) * 4, a = d[i + 3] * (k & 1 ? u : 1 - u) * (k >> 1 ? v : 1 - v);
    out[0] += d[i] * a; out[1] += d[i + 1] * a; out[2] += d[i + 2] * a; out[3] += a;
  }
  if (out[3] > 0) { out[0] /= out[3]; out[1] /= out[3]; out[2] /= out[3]; }
  return out;
}

// DRAW A TURNED, RESIZED PICTURE. Pushing each source pixel to its new place
// leaves holes when it grows. So go the other way: for every page pixel, undo
// the turn and the scaling to find which source pixel lands there. The inverse
// of a rotation is the rotation by the opposite angle.
export function blit(dst, src, cx, cy, w, h, rot = 0, flip = false, alpha = 1, mul = null) {
  const c = Math.cos(rot), s = Math.sin(rot), hw = w / 2, hh = h / 2;
  const ex = Math.abs(hw * c) + Math.abs(hh * s) + 1, ey = Math.abs(hw * s) + Math.abs(hh * c) + 1;
  const x0 = Math.max(0, Math.floor(cx - ex)), x1 = Math.min(dst.w - 1, Math.ceil(cx + ex));
  const y0 = Math.max(0, Math.floor(cy - ey)), y1 = Math.min(dst.h - 1, Math.ceil(cy + ey)), px = [0, 0, 0, 0];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + .5 - cx, dy = y + .5 - cy;
    let u = (dx * c + dy * s) / w; const v = (-dx * s + dy * c) / h;
    if (u < -.51 || u > .51 || v < -.51 || v > .51) continue;
    if (flip) u = -u;
    sample(src, (u + .5) * src.w, (v + .5) * src.h, px);
    if (px[3] < 1) continue;
    const m = mul ? mul(x, y) : 1;
    over(dst.data, (y * dst.w + x) * 4, px[0] * m, px[1] * m, px[2] * m, px[3] / 255 * alpha);
  }
  return { x0, y0, x1, y1 };
}

// RUNS: count, color, count, color ... or the plain pixels when that is no longer.
function pack(t) { let runs = 1; for (let i = 1; i < t.length; i++) if (t[i] !== t[i - 1]) runs++; if (runs * 2 >= t.length) return t; const o = new Uint32Array(runs * 2); let k = 0; for (let i = 0; i < t.length;) { let n = i + 1; while (n < t.length && t[n] === t[i]) n++; o[k++] = n - i; o[k++] = t[i]; i = n; } return o; }
function unpack({ w, h, d }) { if (d.length === w * h) return d; const o = new Uint32Array(w * h); for (let k = 0, i = 0; k < d.length; k += 2) { o.fill(d[k + 1], i, i + d[k]); i += d[k]; } return o; }

// THE PAGE. Every action follows one pattern:
//   begin()  remember the whole page in `base`
//   ...draw, marking the changed rectangle...
//   commit() keep only that rectangle of `base` as the undo step
//
// `mask` holds how much each pixel has been covered by THIS stroke, and only
// ever grows. The pixel is always recomputed as base + mask * color. Without it,
// a see-through marker would get darker wherever one stroke crosses itself, and
// at every joint between two segments.
export class Page {
  // solid: paper, always opaque. Otherwise clear film, where alpha says how much
  // paint is there. Only one page is painted at a time, so all layers can share one
  // `base` and one `mask` (shared) instead of keeping five megabytes each.
  constructor(w, h, solid = true, shared = null) {
    this.w = w; this.h = h; this.solid = solid;
    this.data = new Uint8ClampedArray(w * h * 4); if (solid) this.data.fill(255);
    this.ints = new Uint32Array(this.data.buffer);      // the same pixels, four bytes at a time
    this.base = shared ? shared.base : this.data.slice();
    this.mask = shared ? shared.mask : new Uint8Array(w * h);
    this.rub = false;      // true while an eraser works on film: remove paint, add none
    this.box = null;       // changed since begin()
    this.fresh = { x0: 0, y0: 0, x1: w - 1, y1: h - 1 }; // changed since the screen last looked
  }
  mark(x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(this.w - 1, Math.ceil(x1)); y1 = Math.min(this.h - 1, Math.ceil(y1));
    if (x1 < x0 || y1 < y0) return;
    for (const k of ['box', 'fresh']) {
      const b = this[k];
      this[k] = b ? { x0: Math.min(b.x0, x0), y0: Math.min(b.y0, y0), x1: Math.max(b.x1, x1), y1: Math.max(b.y1, y1) } : { x0, y0, x1, y1 };
    }
  }
  wipe() { this.data.fill(this.solid ? 255 : 0); this.markAll(); }
  markAll() { this.mark(0, 0, this.w, this.h); }
  begin() { this.rub = false; this.foldX = null; this.done?.fill(0); this.base.set(this.data); this.mask.fill(0); this.box = null; }
  // Put the page back as it was at begin(). Shape tools do this on every move, so
  // the preview is drawn by the same code as the final shape.
  revert() {
    if (!this.box) return;
    const { x0, y0, x1, y1 } = this.box, w = this.w;
    for (let y = y0; y <= y1; y++) {
      this.data.set(this.base.subarray((y * w + x0) * 4, (y * w + x1 + 1) * 4), (y * w + x0) * 4);
      this.mask.fill(0, y * w + x0, y * w + x1 + 1); this.done?.fill(0, y * w + x0, y * w + x1 + 1);
    }
    const f = this.box; this.box = null; this.mark(f.x0, f.y0, f.x1, f.y1); this.box = null;
  }
  // True once per stroke for each pixel: its paint has been worked out in full, and going
  // over it again cannot change it. Big brushes pass over the same spot dozens of times.
  first(i) { const d = this.done ??= new Uint8Array(this.w * this.h); if (d[i]) return false; d[i] = 1; return true; }
  // Raise this stroke's cover at (x, y) and repaint the pixel from base.
  cover(x, y, c, col, opacity) {
    const i = y * this.w + x, m = Math.round(clamp(c) * 255);
    if (m <= this.mask[i]) return;
    this.mask[i] = m;
    const a = m / 255 * opacity, j = i * 4, d = this.data, b = this.base, under = b[j + 3];
    if (this.rub) { d[j + 3] = under * (1 - a); return; }
    if (under < 255) {     // see-through below: the "over" rule from over(), starting from base
      const c = a + under / 255 * (1 - a), t = c > 0 ? a / c : 0;
      d[j] = b[j] + (col[0] - b[j]) * t; d[j + 1] = b[j + 1] + (col[1] - b[j + 1]) * t; d[j + 2] = b[j + 2] + (col[2] - b[j + 2]) * t; d[j + 3] = c * 255; return;
    }
    d[j] = b[j] + (col[0] - b[j]) * a; d[j + 1] = b[j + 1] + (col[1] - b[j + 1]) * a; d[j + 2] = b[j + 2] + (col[2] - b[j + 2]) * a;
  }
  patch(from) {   // copy the changed rectangle out of `from`
    const { x0, y0, x1, y1 } = this.box, W = x1 - x0 + 1, out = new Uint8ClampedArray(W * (y1 - y0 + 1) * 4);
    for (let y = y0; y <= y1; y++) out.set(from.subarray((y * this.w + x0) * 4, (y * this.w + x1 + 1) * 4), (y - y0) * W * 4);
    return { ...this.box, px: out };
  }
  // A SMALL UNDO STEP. Cut the rectangle into tiles of 64 x 64 and keep only those that
  // really changed: a long diagonal line touches a fifth of the box around it. Then store
  // runs, "300 times white", wherever that is shorter than the pixels themselves.
  squeeze(p) {
    if (p.tiles) return p; const T = 64, W = p.x1 - p.x0 + 1, px = new Uint32Array(p.px.buffer, p.px.byteOffset, p.px.byteLength >> 2), now = new Uint32Array(this.data.buffer, this.data.byteOffset, this.data.length >> 2), tiles = []; let size = 0;
    for (let y = p.y0; y <= p.y1; y += T) for (let x = p.x0; x <= p.x1; x += T) {
      const w = Math.min(T, p.x1 - x + 1), h = Math.min(T, p.y1 - y + 1), t = new Uint32Array(w * h); let differs = false;
      for (let j = 0; j < h; j++) { const a = (y + j - p.y0) * W + x - p.x0, b = (y + j) * this.w + x; for (let i = 0; i < w; i++) { const v = px[a + i]; t[j * w + i] = v; if (v !== now[b + i]) differs = true; } }
      if (differs) { const d = pack(t); size += d.length * 4; tiles.push({ x, y, w, h, d }); }
    }
    return { id: p.id, x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1, tiles, size };
  }
  // The whole page as it was before step p, which has not been undone.
  before(p) { const d = this.data.slice(); if (p.tiles) { const v = new Uint32Array(d.buffer); for (const t of p.tiles) { const q = unpack(t); for (let j = 0; j < t.h; j++) v.set(q.subarray(j * t.w, (j + 1) * t.w), (t.y + j) * this.w + t.x); } } else { const W = (p.x1 - p.x0 + 1) * 4; for (let y = p.y0; y <= p.y1; y++) d.set(p.px.subarray((y - p.y0) * W, (y - p.y0 + 1) * W), (y * this.w + p.x0) * 4); } return d; }
  swap(p) {       // trade a rectangle with the page; doing it twice is undo + redo
    if (p.tiles) {
      const v = new Uint32Array(this.data.buffer, this.data.byteOffset, this.data.length >> 2); p.size = 0;
      for (const t of p.tiles) { const q = unpack(t), old = new Uint32Array(t.w * t.h); for (let j = 0; j < t.h; j++) { const at = (t.y + j) * this.w + t.x; old.set(v.subarray(at, at + t.w), j * t.w); v.set(q.subarray(j * t.w, (j + 1) * t.w), at); } t.d = pack(old); p.size += t.d.length * 4; }
      return this.mark(p.x0, p.y0, p.x1, p.y1);
    }
    const W = (p.x1 - p.x0 + 1) * 4;
    for (let y = p.y0; y <= p.y1; y++) {
      const at = (y * this.w + p.x0) * 4, k = (y - p.y0) * W, now = this.data.slice(at, at + W);
      this.data.set(p.px.subarray(k, k + W), at); p.px.set(now, k);
    }
    this.mark(p.x0, p.y0, p.x1, p.y1);
  }
}
