import { describe, expect, test } from 'vitest';
import { COOKIES, SHAPES, Studio, TOOLS } from '../src/game.js';
import { MEDIA, MOVING, REAL, SPRAY, STYLES, WACKY } from '../src/brushes.js';
import { capsuleCover, flood, polyCover } from '../src/raster.js';
import { MEGA, MINI } from '../src/mixers.js';
import { MONO, MULTI } from '../src/patterns.js';
import { inPoly, rng, segDist } from '../src/math.js';
import { ART, artBitmap, editGrid, EDITED, saveGrid } from '../src/art.js';

const make = o => new Studio({ w: 240, h: 160, ...o });
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const px = (g, x, y) => [...g.page.data.slice((y * g.w + x) * 4, (y * g.w + x) * 4 + 3)];
const drag = (g, ...p) => { g.down(...p[0]); p.slice(1).forEach(q => g.move(...q)); g.up(); };
const undoable = (g, act) => { const a = g.page.data.slice(); act(); g.settle(); const b = g.page.data.slice(); expect(same(a, b)).toBe(false); g.undo(); expect(same(a, g.page.data)).toBe(true); g.redo(); expect(same(b, g.page.data)).toBe(true); };

test('polygon fill matches a point-by-point count', () => { const r = rng(9), pts = Array.from({ length: 7 }, () => [r() * 60, r() * 60]); let a = 0, b = 0; polyCover(pts, 60, 60, (x, y, c) => a += c); for (let y = 0; y < 240; y++) for (let x = 0; x < 240; x++) if (inPoly((x + .5) / 4, (y + .5) / 4, pts)) b += 1 / 16; expect(a).toBeCloseTo(b, -1); });
test('a thick line matches a point-by-point count, with and without whole stretches', () => {
  const r = rng(4), w = 60, h = 50; for (let n = 0; n < 60; n++) {
    const a = [r() * 80 - 10, r() * 70 - 10], b = n % 5 ? [r() * 80 - 10, r() * 70 - 10] : a, R = r() * 14 + .3, soft = n % 3 ? 1 : R, one = new Float32Array(w * h), two = new Float32Array(w * h), want = new Float32Array(w * h);
    capsuleCover(...a, ...b, R, soft, w, h, (x, y, c) => one[y * w + x] += c); capsuleCover(...a, ...b, R, soft, w, h, (x, y, c) => two[y * w + x] += c, (y, l, e) => { for (let x = l; x <= e; x++) two[y * w + x] += 1; });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) want[y * w + x] = Math.max(0, Math.min(1, (R + .5 - segDist(x + .5, y + .5, ...a, ...b)) / Math.max(1, soft)));
    expect(one.every((v, i) => Math.abs(v - want[i]) < 1e-5)).toBe(true); expect(same(one, two)).toBe(true);
  }
});
test('flood fill matches a simple four-neighbour search', () => {
  const r = rng(2), w = 50, h = 40, d = new Uint8ClampedArray(w * h * 4).fill(255); for (let i = 0; i < w * h; i++) if (r() < .35) d[i * 4] = 0; d[(20 * w + 25) * 4] = 255;
  const { count } = flood({ w, h, data: d }, 25, 20, 10), seen = new Set([20 * w + 25]), q = [20 * w + 25]; while (q.length) { const i = q.pop(), x = i % w; for (const n of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (n >= 0 && n < w * h && !seen.has(n) && d[n * 4] === 255) { seen.add(n); q.push(n); } }
  expect(count).toBe(seen.size);
});
describe('every tool paints, undoes and redoes', () => {
  for (const m in MEDIA) for (const s in STYLES) test(`${m} ${s}`, () => { const g = make(); g.opts.draw = { medium: m, style: s, shape: 'free' }; undoable(g, () => drag(g, [20, 20], [200, 130])); });
  for (const s in SHAPES) for (const filled of [false, true]) test(`shape ${s} ${filled}`, () => { const g = make(); g.opts.draw = { medium: 'marker', style: 'solid', shape: s, filled }; undoable(g, () => { if (s === 'poly') { for (const p of [[20, 20], [180, 30], [100, 140], [21, 21]]) { g.down(...p); g.up(); } } else { drag(g, [30, 30], [200, 40], [190, 120]); if (s === 'curve') drag(g, [100, 20], [100, 10]); } }); });
  for (const k of [...Object.keys(REAL), ...Object.keys(WACKY)]) test(`brush ${k}`, () => { const g = make(); g.tool = 'brush'; g.opts.brush.kind = k; undoable(g, () => drag(g, [30, 90], [120, 70], [200, 90])); });
  for (const k of [...Object.keys(SPRAY), ...Object.keys(MOVING)]) test(`spray ${k}`, () => { const g = make(); g.tool = 'spray'; g.opts.spray.kind = k; undoable(g, () => drag(g, [60, 80], [180, 80])); });
  for (const k in MINI) test(`mini mixer ${k}`, () => { const g = make(); g.setPattern('quilt'); g.tool = 'mix'; g.opts.mix = { mode: 'mini', kind: k }; undoable(g, () => drag(g, [60, 80], [140, 80])); });
  for (const k in MEGA) test(`mega mixer ${k}`, () => { const g = make(); g.setPattern('pebbles'); g.tool = 'mix'; g.opts.mix = { mode: 'mega', kind: k }; undoable(g, () => drag(g, [60, 80])); });
  for (const [kind, set] of [['mono', MONO], ['multi', MULTI]]) for (const k in set) test(`fill ${k}`, () => { const g = make(); g.tool = 'fill'; g.opts.fill = { kind, pattern: k }; undoable(g, () => drag(g, [60, 80])); });
  for (const k in ART) test(`stamp ${k}`, () => { const g = make(); g.tool = 'stamp'; g.opts.stamp.name = k; undoable(g, () => drag(g, [60, 80])); });
  for (const t of ['round', 'square']) test(`eraser ${t}`, () => { const g = make(); g.setPattern('quilt'); g.tool = 'erase'; g.opts.erase.tip = t; undoable(g, () => drag(g, [20, 20], [200, 130])); expect(px(g, 110, 75)).toEqual([255, 255, 255]); });
});
test('see-through paint does not darken where a stroke crosses itself', () => { const g = make(); g.opts.draw = { medium: 'marker', style: 'glass', shape: 'free' }; g.settings.grain = false; drag(g, [20, 80], [220, 80], [120, 80], [120, 20], [120, 140]); expect(px(g, 120, 80)).toEqual(px(g, 60, 80)); });
test('a fast stroke has no gaps', () => { const g = make(); g.settings.grain = false; g.opts.draw.medium = 'marker'; drag(g, [10, 80], [230, 80]); for (let x = 10; x < 230; x++) expect(px(g, x, 80)).not.toEqual([255, 255, 255]); });
test('wacky paint lands the same at any frame rate', () => { const run = hz => { const g = make({ seed: 3 }); g.tool = 'brush'; g.opts.brush.kind = 'drips'; drag(g, [30, 40], [200, 40]); for (let i = 0; i < hz * 4; i++) g.tick(1 / hz); g.settle(); return g.page.data; }; expect(same(run(60), run(144))).toBe(true); });
test('Undo Guy: the second tap brings it back', () => { const g = make({ settings: { undoGuy: true } }); drag(g, [10, 10], [90, 90]); const p = g.page.data.slice(); g.undo(); g.undo(); expect(same(p, g.page.data)).toBe(true); });
test('cutting out lifts a piece, and flattening puts it back', () => { const g = make(); g.setPattern('quilt'); g.tool = 'select'; g.opts.select.how = 'rect'; drag(g, [40, 40], [120, 100]); g.usePicked('move'); expect(px(g, 80, 70)).toEqual([255, 255, 255]); expect(g.tool).toBe('grab'); g.flatten(); g.undo(); g.undo(); g.redo(); g.redo(); expect(px(g, 80, 70)).not.toEqual([255, 255, 255]); expect(g.items.length).toBe(0); });
test('every shape selects, fills the box you drag, and cuts', () => { for (const k in COOKIES) { const g = make(); g.setPattern('quilt'); g.tool = 'select'; Object.assign(g.opts.select, { how: 'shape', shape: k }); drag(g, [140, 100], [60, 40]); const { x0, y0, x1, y1 } = g.picked.box; for (const [v, w] of [[x0, 60], [y0, 40], [x1, 140], [y1, 100]]) expect(Math.abs(v - w), k).toBeLessThan(3); g.usePicked('move'); expect(g.items.length, k).toBe(1); } });
test('stickers move, turn, grow and stay on the page', () => { const g = make(); g.tool = 'grab'; const it = g.addSticker('fish'); drag(g, [120, 80], [9999, -50]); expect([g.sel.x, g.sel.y]).toEqual([240, 0]); g.undo(); expect(g.items[0].x).toBe(120); g.selected = it.id; const h = g.handles(g.sel).size; drag(g, h, [h[0] + 20, h[1] + 20]); expect(g.sel.w).toBeGreaterThan(it.w); g.copyItem(); g.paste(); expect(g.items.length).toBe(2); g.deleteItem(); expect(g.items.length).toBe(1); });
test('big eraser leaves stickers alone', () => { const g = make(); g.setPattern('quilt'); g.addSticker('bee'); g.bigErase(); expect(g.page.data.every(v => v === 255)).toBe(true); expect(g.items.length).toBe(1); });
test('edited stamps are used by the stamp tool', () => { const grid = editGrid('fish'); for (let i = 0; i < grid.data.length; i += 4) grid.data.set([9, 9, 9, 255], i); saveGrid('fish', grid); const g = make({ settings: { texStyle: 'none' } }); g.tool = 'stamp'; drag(g, [120, 80]); expect(px(g, 120, 80)).toEqual([9, 9, 9]); delete EDITED.fish; expect(artBitmap('fish', 32).w).toBe(32); });
test('no tool crashes on wild input', () => { const r = rng(77), g = make(); g.starter({ name: 'x', colors: {}, map: '\n....\n.aa.\n.aa.\n....' }); for (let i = 0; i < 900; i++) { const x = r() * 400 - 80, y = r() * 300 - 70, k = r(); if (k < .1) g.setTool(TOOLS[r() * TOOLS.length | 0]); else if (k < .2) g.up(); else if (k < .26) g.undo(); else if (k < .3) g.redo(); else if (k < .33) g.play(); else if (k < .36) g.cancel(); else if (k < .38) g.resume(); else if (k < .4) g.scrub(r() * 3); else if (k < .5) g.down(x, y); else if (k < .8) g.move(x, y); else g.tick(r() * .1); } expect(g.page.data.length).toBe(240 * 160 * 4); for (let i = 3; i < g.page.data.length; i += 4) if (g.page.data[i] !== 255) throw new Error('page became see-through'); });
