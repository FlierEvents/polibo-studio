import { describe, expect, test } from 'vitest';
import { Studio } from '../src/game.js';
import { around, canvasOf, corners, covered, frameIn, pull, reshape, seeThrough, SIZES, zoomed } from '../src/frame.js';
import { composite } from '../src/layers.js';
import { pack, unpack } from '../src/storage.js';
import { FINISHES, isVintage, vintage } from '../src/lofi.js';

const page = { x: 0, y: 0, w: 200, h: 100 }, close = (a, b, by = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(by);
describe('frames', () => {
  test('HD wallpaper comes first', () => { expect(Object.values(SIZES)[0]).toEqual(['HD wallpaper', 1920, 1080]); });
  test('fill leaves nothing empty, fit cuts nothing off, for wide and tall shapes', () => { for (const [, w, h] of Object.values(SIZES).filter(s => s.length > 1)) { const r = w / h, a = frameIn(page, r), b = frameIn(page, r, 'fit'); close(a.w / a.h, r); close(b.w / b.h, r); expect(a.w <= 200.001 && a.h <= 100.001).toBe(true); expect(b.w >= 199.999 && b.h >= 99.999).toBe(true); expect(covered(a, 200, 100)).toBe(1); } });
  test('another shape keeps the area and the middle', () => { const f = frameIn(page, 2), n = reshape(f, .5); close(n.w * n.h, f.w * f.h, 1e-6); expect([n.cx, n.cy]).toEqual([f.cx, f.cy]); });
  test('pulling a corner leaves the opposite one where it is, also when turned', () => { for (const rot of [0, .4, -.7]) for (let k = 0; k < 4; k++) for (const ratio of [0, 1.5]) { const f = { cx: 100, cy: 50, w: 60, h: 40, rot }, far = corners(f)[(k + 2) % 4], to = corners({ ...f, w: 90, h: 70 })[k], n = pull(f, k, ...to, ratio), now = corners(n)[(k + 2) % 4]; close(now[0], far[0], 1e-6); close(now[1], far[1], 1e-6); if (ratio) close(n.w / n.h, ratio); } });
  test('it cannot be turned inside out or vanish', () => { const f = { cx: 100, cy: 50, w: 60, h: 40, rot: 0 }, n = pull(f, 2, -500, -500); expect(n.w).toBeGreaterThan(0); expect(zoomed(f, 0).w).toBeGreaterThan(0); });
  test('the page grows only on the side that needs it', () => { expect(around({ w: 200, h: 100 }, { x: -30, y: 10, w: 100, h: 50 })).toEqual({ x: -30, y: 0, w: 230, h: 100 }); expect(around({ w: 200, h: 100 }, { x: 10, y: 10, w: 50, h: 50 })).toEqual({ x: 0, y: 0, w: 200, h: 100 }); });
  test('white and black together tell how see-through a spot is', () => { const c = [180, 90, 30], a = .4, on = g => c.map(v => v * a + g * (1 - a)), o = seeThrough([...on(255), 255], [...on(0), 255]); c.forEach((v, k) => close(o[k], v, 3)); close(o[3], a * 255, 1.5); expect([...seeThrough([255, 255, 255, 255], [0, 0, 0, 255])]).toEqual([0, 0, 0, 0]); });
});

const make = () => { const g = new Studio({ w: 200, h: 140 }); g.addLayer(); g.opts.draw.medium = 'marker'; g.color = [200, 40, 40]; g.size.draw = 3; g.setTool('draw'); g.down(30, 70); g.move(170, 70); g.up(); return g; };
const px = (g, x, y) => [...g.composite().data.slice((y * g.w + x) * 4, (y * g.w + x) * 4 + 3)];
describe('the canvas inside the page', () => {
  test('cropping hides and never deletes', () => { const g = make(), was = g.page.data.slice(); g.setCanvas({ x: 50, y: 40, w: 80, h: 60 }); expect(g.canvas).toEqual({ x: 50, y: 40, w: 80, h: 60 }); expect([g.w, g.h]).toEqual([200, 140]); expect(g.page.data).toEqual(was); });
  test('a canvas past the edge makes the page bigger; paint, stickers and brush size stay', () => { const g = make(), u = g.u; g.addSticker('fish', null, 60, 50); g.setCanvas({ x: -40, y: -20, w: 260, h: 180 }); expect([g.w, g.h, g.u, g.win]).toEqual([260, 180, u, null]); expect(px(g, 140, 90)[1]).toBeLessThan(70); expect(px(g, 5, 5)).toEqual([255, 255, 255]); expect([g.items[0].x, g.items[0].y]).toEqual([100, 70]); });
  test('paint past the edge of a cropped canvas is kept', () => { const g = make(); g.setCanvas({ x: 50, y: 40, w: 80, h: 60 }); g.setTool('draw'); g.down(90, 50); g.move(190, 50); g.up(); expect(px(g, 180, 50)[1]).toBeLessThan(90); });
  test('undo and redo walk through size changes and strokes', () => {
    const g = make(), a = g.composite().data; g.setCanvas({ x: -40, y: -20, w: 300, h: 200 }); g.setTool('draw'); g.down(20, 20); g.move(250, 30); g.up(); const b = g.composite().data, size = [g.w, g.h];
    g.undo(); g.undo(); expect([g.w, g.h]).toEqual([200, 140]); expect(g.composite().data).toEqual(a); g.undo(); expect(px(g, 100, 70)).toEqual([255, 255, 255]); g.redo(); g.redo(); g.redo(); expect([g.w, g.h]).toEqual(size); expect(g.composite().data).toEqual(b);
  });
  test('every tool still works after growing', () => { const g = make(); g.setCanvas({ x: -40, y: -20, w: 300, h: 200 }); for (const t of ['brush', 'spray', 'fill', 'mix', 'smear', 'erase', 'stamp', 'select', 'cut', 'blast']) { g.setTool(t); g.down(30, 30); g.move(260, 170); g.up(); for (let i = 0; i < 30; i++) g.tick(1 / 30); } if (g.blast) g.freeze(); g.settle(); expect(g.composite().data.length).toBe(300 * 200 * 4); });
  test('coloring pages keep their areas', () => { const g = new Studio({ w: 300, h: 220 }); return import('../src/levels.js').then(({ LEVELS }) => { g.starter(LEVELS[0]); g.setCanvas({ x: -30, y: -10, w: 400, h: 300 }); const n = g.regions.length; g.colorNext([]); expect(g.done).toBeGreaterThan(0); expect(g.regions.length).toBe(n); }); });
  test('it is saved and opened again', () => { const g = make(); g.setCanvas({ x: 50, y: 40, w: 80, h: 60 }); const n = new Studio({ w: 90, h: 90 }); unpack(n, pack(g)); expect(n.canvas).toEqual(g.canvas); expect(n.u).toBe(g.u); expect(n.composite().data).toEqual(g.composite().data); const bad = pack(g); bad.win = { x: 190, y: 0, w: 80, h: 60 }; unpack(n, bad); expect(n.win).toBe(null); });
  test('new things land in the middle of what you see', () => { const g = make(); g.setCanvas({ x: 100, y: 0, w: 100, h: 60 }); const it = g.addSticker('fish'); expect([it.x, it.y]).toEqual([150, 30]); });
  test('without paper: clear where there is no paint, and laid on white it is the same picture', () => { const g = make(), b = g.bare(), all = g.composite().data; expect(b.data[3]).toBe(0); for (let i = 0; i < b.data.length; i += 4) { const a = b.data[i + 3] / 255; for (let k = 0; k < 3; k++) expect(Math.abs(b.data[i + k] * a + 255 * (1 - a) - all[i + k])).toBeLessThan(4); } expect(composite(g.layers, g.w, g.h)[3]).toBe(255); });
});

describe('looks for saving', () => {
  test.each(Object.keys(FINISHES).filter(isVintage))('%s: few colors, whole blocks, any size', k => { const [, , screen, pixel, scan] = FINISHES[k], w = 96, h = 64, b = { w, h, data: new Uint8ClampedArray(w * h * 4) }; for (let i = 0; i < w * h; i++) b.data.set([i % w * 2.6, (i / w | 0) * 4, 120, 255], i * 4); vintage(b, { look: k, screen, pixel, dither: .8, scan }, [200, 40, 40], [30, 60, 200], 1); const seen = new Set(); for (let i = 0; i < w * h; i++) seen.add(b.data.slice(i * 4, i * 4 + 3).join()); expect(seen.size).toBeLessThanOrEqual(k === 'mac' ? 216 : k === 'tv' ? 128 : 32); expect(seen.size).toBeGreaterThan(1); for (let y = 0; y + pixel <= h; y += pixel) for (let x = 0; x < w; x += pixel) expect(b.data[(y * w + x) * 4]).toBe(b.data[(y * w + Math.min(w - 1, x + pixel - 1)) * 4]); });
});
