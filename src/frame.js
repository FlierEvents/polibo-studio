// frame.js - sizes, shapes and crops. Pure arithmetic: no page and no screen.
//
// THREE RECTANGLES. They were one and the same once; now each has its own job.
//
//      +-- page ------------------------+     page     every pixel that is stored
//      |                                |
//      |      +-- canvas ------+        |     canvas   the part you see and paint on.
//      |      |     +- frame --|---+    |              Paint outside it is kept, just hidden
//      |      |     |          |   |    |
//      |      +-----|----------+   |    |     frame    the part that is saved as a picture,
//      |            +--------------+    |              at any size. It may even reach past
//      +--------------------------------+              the page
//
// All three are in page pixels. The page only ever grows: when the canvas is pulled past
// its edge, the page is made bigger to hold it.
export const SIZES = {
  hd: ['HD wallpaper', 1920, 1080], uhd: ['4K wallpaper', 3840, 2160], wide: ['Extra wide wallpaper', 3440, 1440], phone: ['Phone wallpaper', 1080, 2400], tablet: ['Tablet wallpaper', 2048, 2732],
  square: ['Square post', 1080, 1080], tall: ['Tall post', 1080, 1350], story: ['Story', 1080, 1920], banner: ['Banner', 1500, 500],
  letter: ['Letter paper, 300 dpi', 2550, 3300], a4: ['A4 paper, 300 dpi', 2480, 3508], card: ['Postcard', 1800, 1200], canvas: ['Same as my canvas'], own: ['My own size'], free: ['Any shape: drag the corners']
};
export const LEAST = 16, MOST_SIDE = 8192;
export const size = v => Math.min(MOST_SIDE, Math.max(LEAST, Math.round(+v) || LEAST));

// The biggest frame of this shape inside a rectangle ('fill': nothing empty), or the
// smallest one around it ('fit': nothing cut off). ratio = width / height.
export function frameIn(box, ratio, how = 'fill') {
  const wider = box.w / box.h > ratio, byHeight = how === 'fill' ? wider : !wider, h = byHeight ? box.h : box.w / ratio;
  return { cx: box.x + box.w / 2, cy: box.y + box.h / 2, w: h * ratio, h, rot: 0 };
}
// Give a frame another shape around the same middle, keeping its area. Keeping its width
// instead would make a tall frame shoot far out of the picture.
export const reshape = (f, ratio) => { const a = f.w * f.h, h = Math.sqrt(a / ratio); return { ...f, w: h * ratio, h }; };
export const corners = f => { const c = Math.cos(f.rot), s = Math.sin(f.rot); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = a * f.w / 2, y = b * f.h / 2; return [f.cx + x * c - y * s, f.cy + x * s + y * c]; }); };
// Pull corner k to a point. The opposite corner stays. Measured along the frame's own
// sides, so it also works while the frame is turned. ratio 0: any shape.
export function pull(f, k, x, y, ratio = 0) {
  const [ax, ay] = corners(f)[(k + 2) % 4], c = Math.cos(f.rot), s = Math.sin(f.rot), dx = x - ax, dy = y - ay, sx = k === 1 || k === 2 ? 1 : -1, sy = k > 1 ? 1 : -1;
  let w = Math.max(LEAST, (dx * c + dy * s) * sx), h = Math.max(LEAST, (-dx * s + dy * c) * sy); if (ratio) { h = Math.max(h, w / ratio); w = h * ratio; }
  const mx = w / 2 * sx, my = h / 2 * sy; return { ...f, w, h, cx: ax + mx * c - my * s, cy: ay + mx * s + my * c };
}
export const zoomed = (f, k) => ({ ...f, w: Math.max(LEAST, f.w * k), h: Math.max(LEAST, f.h * k) });
// Whole pixels, and the page that is needed to hold page and canvas together.
export function canvasOf(f) { const x = Math.round(f.cx - f.w / 2), y = Math.round(f.cy - f.h / 2); return { x, y, w: Math.max(LEAST, Math.round(f.w)), h: Math.max(LEAST, Math.round(f.h)) }; }
export function around(page, win) { const x = Math.min(0, win.x), y = Math.min(0, win.y); return { x, y, w: Math.max(page.w, win.x + win.w) - x, h: Math.max(page.h, win.y + win.h) - y }; }
// How much of the frame has picture under it, 0 to 1. A turned frame is measured by a grid of dots.
export function covered(f, w, h) { let n = 0; const c = Math.cos(f.rot), s = Math.sin(f.rot), N = 24; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = ((i + .5) / N - .5) * f.w, b = ((j + .5) / N - .5) * f.h, x = f.cx + a * c - b * s, y = f.cy + a * s + b * c; if (x >= 0 && y >= 0 && x <= w && y <= h) n++; } return n / N / N; }

// Move the stored pixels into a page of another size. (ox, oy): where the old corner lands.
export function moved(from, w, h, ox, oy, W, H, out) { for (let y = Math.max(0, -oy); y < Math.min(h, H - oy); y++) { const a = Math.max(0, -ox), b = Math.min(w, W - ox); if (b > a) out.set(from.subarray((y * w + a) * 4, (y * w + b) * 4), ((y + oy) * W + a + ox) * 4); } return out; }

// TWO PICTURES TELL HOW SEE-THROUGH A SPOT IS. Lay the film on white and on black.
//      on white:  W = c a + 255 (1 - a)        on black:  B = c a
// Subtract, and the paint's color c drops out:   W - B = 255 (1 - a).   So  a = 1 - (W - B) / 255,
// and then  c = B / a. That works for any stack of layers and blend modes.
export function seeThrough(white, black) {
  const o = new Uint8ClampedArray(white.length); for (let i = 0; i < o.length; i += 4) { const gap = Math.min(white[i] - black[i], white[i + 1] - black[i + 1], white[i + 2] - black[i + 2]), a = Math.min(1, Math.max(0, 1 - gap / 255)); if (a < .004) continue; for (let k = 0; k < 3; k++) o[i + k] = black[i + k] / a; o[i + 3] = a * 255; } return o;
}
