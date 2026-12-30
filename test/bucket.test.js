import { describe, expect, test } from 'vitest';
import { Studio } from '../src/game.js';
import { closeGaps, differs, distance, region } from '../src/bucket.js';

const RED = [200, 40, 40], BLACK = [20, 20, 20];
const make = () => { const g = new Studio({ w: 200, h: 140 }); g.u = 1; g.setTool('fill'); g.color = RED; return g; };
const put = (g, id, c, f) => { const d = g.layers.find(l => l.id === id).page.data; for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (f(x, y)) d.set([...c, 255], (y * g.w + x) * 4); };
const tap = (g, x, y) => { g.down(x, y); g.up(); }, px = (g, x, y) => [...g.page.data.slice((y * g.w + x) * 4, (y * g.w + x) * 4 + 4)], filled = (g, x, y) => { const p = px(g, x, y); return p[3] > 200 && Math.abs(p[0] - 200) < 9 && Math.abs(p[1] - 40) < 9; };
const wallAt = q => x => x >= q && x < q + 4;

describe('which layers stop the paint', () => {
  // A line on layer A, hidden from view by white paint on layer B above it.
  const covered = () => { const g = make(), a = g.addLayer().id, b = g.addLayer().id, c = g.addLayer().id; put(g, a, BLACK, wallAt(60)); put(g, b, [255, 255, 255], () => true); put(g, b, BLACK, wallAt(130)); return { g, a, b, c }; };
  test('what you see: a covered line does not count', () => { const { g } = covered(); tap(g, 20, 70); expect(filled(g, 100, 70)).toBe(true); expect(filled(g, 170, 70)).toBe(false); });
  test('edges on each layer: the covered line counts too', () => { const { g } = covered(); g.opts.fill.look = 'each'; tap(g, 20, 70); expect(filled(g, 20, 70)).toBe(true); expect(filled(g, 100, 70)).toBe(false); });
  test('only the layers you choose count', () => { const { g, a, b } = covered(); g.opts.fill.look = 'each'; g.setFillLayer(a, { on: false }); tap(g, 20, 70); expect(filled(g, 100, 70)).toBe(true); expect(filled(g, 170, 70)).toBe(false); g.undo(); g.setFillLayer(b, { on: false }); tap(g, 20, 20); expect(filled(g, 170, 20)).toBe(true); });
  test('a hidden layer counts when you choose it, and not before', () => { const { g, a } = covered(); g.opts.fill.look = 'each'; g.setLayer(a, { visible: false }); tap(g, 20, 70); expect(filled(g, 100, 70)).toBe(true); g.undo(); g.setFillLayer(a, { on: true }); tap(g, 20, 70); expect(filled(g, 100, 70)).toBe(false); });
  test('this layer only: lines elsewhere do not matter', () => { const { g, c } = covered(); g.opts.fill.look = 'own'; put(g, c, BLACK, wallAt(150)); tap(g, 20, 70); expect(filled(g, 140, 70)).toBe(true); expect(filled(g, 175, 70)).toBe(false); });
  test('every layer has a threshold of its own', () => { const { g, a } = covered(); g.opts.fill.look = 'each'; put(g, a, [225, 225, 225], (x, y) => wallAt(60)(x)); const none = g.fillLayer(a); expect(none.own).toBe(false); g.setFillLayer(a, { tol: 400 }); tap(g, 20, 70); expect(filled(g, 100, 70)).toBe(true); g.undo(); g.setFillLayer(a, { tol: 10 }); tap(g, 20, 70); expect(filled(g, 100, 70)).toBe(false); g.setFillLayer(a, { tol: undefined }); expect(g.fillLayer(a)).toEqual(none); });
  test('one undo takes it back, and a new page forgets the choices', () => { const { g, a } = covered(), was = g.page.data.slice(); g.opts.fill.look = 'each'; g.setFillLayer(a, { on: false }); tap(g, 20, 70); g.undo(); expect(g.page.data).toEqual(was); g.resize(200, 140); expect(g.opts.fill.per).toEqual({}); });
  test('a soft line on clear film gets the color in under its rim, with no hole', () => { const g = make(), a = g.addLayer().id; put(g, a, BLACK, wallAt(60)); const d = g.page.data; for (let y = 0; y < g.h; y++) d[(y * g.w + 59) * 4 + 3] = 128; g.opts.fill.look = 'own'; tap(g, 20, 70); expect(px(g, 59, 70)[3]).toBe(255); });
});
describe('thresholds and gaps', () => {
  test('empty film is the same everywhere, whatever color it hides', () => { expect(differs([255, 0, 0, 0, 0, 255, 9, 0], 0, 4)).toBe(0); expect(differs([0, 0, 0, 0, 255, 255, 255, 255], 0, 4)).toBe(255); });
  test('the distance to the nearest mark is right within 9%', () => { const w = 60, m = new Uint8Array(w * w); m[30 * w + 30] = 1; const d = distance(m, w, w); for (let y = 0; y < w; y += 3) for (let x = 0; x < w; x += 3) { const r = Math.hypot(x - 30, y - 30); expect(Math.abs(d[y * w + x] - r)).toBeLessThanOrEqual(r * .09 + 1e-6); } });
  // A box outline with an 8 pixel hole in its right side.
  const box = (g, hole = 8) => put(g, 1, BLACK, (x, y) => x >= 40 && x < 120 && y >= 30 && y < 110 && !(x >= 44 && x < 116 && y >= 34 && y < 106) && !(x >= 110 && Math.abs(y - 70) < hole / 2));
  test('paint runs out through a hole, unless gaps are closed', () => { const g = make(); box(g); tap(g, 80, 70); expect(filled(g, 180, 20)).toBe(true); g.undo(); g.adv.fill.gap = 14; tap(g, 80, 70); expect(filled(g, 180, 20)).toBe(false); for (const [x, y] of [[80, 70], [45, 35], [45, 104], [113, 35], [113, 104]]) expect(filled(g, x, y), 'corner ' + [x, y]).toBe(true); });
  test('from outside, the box stays empty', () => { const g = make(); box(g); g.adv.fill.gap = 14; tap(g, 180, 20); expect(filled(g, 80, 70)).toBe(false); expect(filled(g, 38, 20)).toBe(true); });
  test('tapping close to a line works too', () => { const g = make(); box(g); g.adv.fill.gap = 14; tap(g, 46, 36); expect(filled(g, 80, 70)).toBe(true); expect(filled(g, 180, 20)).toBe(false); });
  test('an area narrower than the gap is still filled', () => { const wall = new Uint8Array(100 * 20).fill(1); for (let x = 5; x < 95; x++) for (let y = 8; y < 12; y++) wall[y * 100 + x] = 0; const own = closeGaps(wall, 100, 20, 9 * 100 + 50, 10); expect(own.reduce((a, b) => a + b)).toBe(90 * 4); });
  test('everywhere: the same color on the far side as well', () => { const g = make(); put(g, 1, BLACK, wallAt(100)); tap(g, 20, 70); expect(filled(g, 180, 70)).toBe(false); g.undo(); g.adv.fill.where = 'every'; tap(g, 20, 70); expect(filled(g, 180, 70)).toBe(true); expect(px(g, 102, 70).slice(0, 3)).toEqual(BLACK); });
  test('grow goes under the line, shrink keeps away from it, soft fades', () => {
    const reach = (k, v) => { const g = make(); put(g, 1, BLACK, x => x >= 100); g.adv.fill[k] = v; tap(g, 20, 70); let x = 0; while (x < 199 && filled(g, x, 70)) x++; return [x, g]; };
    expect(reach('grow', 10)[0]).toBeGreaterThanOrEqual(109); expect(Math.abs(reach('grow', -10)[0] - 90)).toBeLessThanOrEqual(1); const g = reach('soft', 12)[1], v = [80, 90, 96, 99].map(x => px(g, x, 70)[1]); expect(v[0]).toBeLessThan(60); expect(v[3]).toBeGreaterThan(v[0] + 40);
  });
  test('with nothing changed the bucket is the old one', () => { const g = make(); box(g, 0); const d = g.page.data, r = region([{ data: d.slice(), tol: 40 }], g.w, g.h, 80, 70); tap(g, 80, 70); for (let i = 0; i < r.mask.length; i++) if (r.mask[i] === 1) expect(d[i * 4 + 1]).toBe(40); expect(r.count).toBe(72 * 72); });
  test('coloring pages ignore these controls when they color by themselves', () => { const g = make(); const keep = g.adv.fill; g.adv.fill.gap = 30; g.opts.fill.look = 'own'; expect(g.colorNext([])).toBe(false); expect(g.adv.fill).toBe(keep); expect(g.opts.fill.look).toBe('own'); });
  test('blends and patterns follow the new area', () => { const g = make(); g.addLayer(); put(g, 1, BLACK, wallAt(100)); g.opts.fill.look = 'each'; g.opts.fill.kind = 'blend'; g.down(10, 70); g.move(90, 70); g.up(); expect(px(g, 20, 70)[3]).toBe(255); expect(px(g, 20, 70)).not.toEqual(px(g, 85, 70)); expect(px(g, 150, 70)[3]).toBe(0); });
});
describe('selecting', () => {
  const sel = how => { const g = make(); g.setTool('select'); g.opts.select.how = how; return g; }, on = (g, x, y) => g.picked?.mask[y * g.w + x] > 127;
  test('polygon: corners, closed by tapping the first', () => { const g = sel('poly'); for (const p of [[30, 30], [150, 30], [90, 120]]) tap(g, ...p); expect(g.picked).toBeFalsy(); tap(g, 32, 31); expect(on(g, 90, 60)).toBe(true); expect(on(g, 35, 110)).toBe(false); expect(g.poly).toBe(null); });
  test('polygon: add and take away', () => { const g = sel('poly'), tri = (...q) => { for (const p of q) tap(g, ...p); g.closePoly(); }; tri([10, 10], [90, 10], [90, 130], [10, 130]); g.opts.select.add = 'more'; tri([110, 10], [190, 10], [190, 130], [110, 130]); expect(on(g, 50, 60) && on(g, 150, 60)).toBe(true); g.opts.select.add = 'less'; tri([10, 10], [90, 10], [90, 130], [10, 130]); expect(on(g, 50, 60)).toBe(false); expect(on(g, 150, 60)).toBe(true); });
  test('by color: one tap selects a patch; Add joins another', () => { const g = sel('wand'); put(g, 1, BLACK, wallAt(100)); tap(g, 20, 70); expect(on(g, 20, 20)).toBe(true); expect(on(g, 180, 20)).toBe(false); g.opts.select.add = 'more'; tap(g, 180, 70); expect(on(g, 20, 20) && on(g, 180, 20)).toBe(true); });
  test('by color: Add never removes, Take away never adds, and Shift and Alt do the same', () => {
    for (const keys of [false, true]) {
      const g = sel('wand'), as = k => { if (keys) g.keys = { more: { shift: true }, less: { alt: true } }[k]; else g.opts.select.add = k; }; put(g, 1, BLACK, wallAt(100));
      as('less'); tap(g, 20, 70); expect(g.picked).toBeFalsy(); as('more'); tap(g, 20, 70); tap(g, 20, 70); expect(on(g, 20, 20)).toBe(true); expect(on(g, 180, 20)).toBe(false); as('less'); tap(g, 180, 70); expect(on(g, 20, 20)).toBe(true); expect(on(g, 180, 20)).toBe(false);
      as('more'); tap(g, 180, 70); as('less'); tap(g, 20, 70); expect(on(g, 20, 20)).toBe(false); expect(on(g, 180, 20)).toBe(true);
    }
  });
  test('perfect squares and circles, in any direction', () => { for (const how of ['rect', 'oval']) for (const to of [[150, 60], [30, 60]]) { const g = sel(how); g.adv.select.even = 'even'; g.down(90, 40); g.move(...to); g.up(); const { box } = g.picked; expect(Math.abs((box.x1 - box.x0) - (box.y1 - box.y0)), how).toBeLessThanOrEqual(1); } });
});
describe('nothing happened? say why', () => {
  const miss = g => { const all = []; g.on('missed', m => all.push(m)); return all; };
  test('mixing outside the selection says so, and Whole layer lets it work', () => {
    const g = make(), all = miss(g); put(g, 1, BLACK, x => x % 20 < 10); g.setPicked(new Uint8Array(200 * 140).map((_, i) => i % 200 < 30 ? 255 : 0)); g.setTool('mix'); const n = g.undoStack.length, was = g.page.data.slice(); g.down(150, 70); g.move(160, 75); g.up(); expect(all.map(m => m.why)).toEqual(['picked']); expect(g.undoStack.length).toBe(n);
    g.wholeLayer(); expect(g.picked).toBe(null); g.down(150, 70); g.move(160, 75); g.up(); expect(all.length).toBe(1); expect(g.page.data).not.toEqual(was);
  });
  test('an empty layer names the one that has paint there', () => { const g = make(), all = miss(g); put(g, 1, BLACK, x => x % 20 < 10); g.addLayer(); g.setTool('mix'); Object.assign(g.opts.mix, { mode: 'mega', kind: 'mirror' }); tap(g, 100, 70); expect(all[0]).toMatchObject({ why: 'empty', other: { id: 1 } }); });
  test('a hidden layer still takes the paint, but you hear about it', () => { const g = make(), all = miss(g), a = g.addLayer().id; g.setLayer(a, { visible: false }); g.setTool('draw'); g.down(20, 20); g.move(90, 90); g.up(); expect(all[0].why).toBe('hidden'); expect(g.page.data.some(v => v)).toBe(true); });
  test('Whole layer also lets paint out of the shapes, in one undo step', () => { const g = make(), a = g.addLayer().id; g.setLayer(a, { lock: true }); const all = miss(g); g.setTool('draw'); g.down(20, 20); g.move(90, 90); g.up(); expect(all[0].why).toBe('lock'); g.wholeLayer(); expect(g.layer.lock).toBe(false); g.undo(); expect(g.layer.lock).toBe(true); });
  test('ordinary strokes stay quiet', () => { const g = make(), all = miss(g); for (const t of ['draw', 'brush', 'fill', 'smear', 'mix', 'erase', 'stamp']) { g.setTool(t); g.down(40, 40); g.move(120, 90); g.up(); g.settle(); } expect(all).toEqual([]); });
});
