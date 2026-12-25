import { describe, expect, test } from 'vitest';
import { ADV, SIZES, sizesOf, sizeOf, TURNS, UNIT_H } from '../src/config.js';
import { REAL } from '../src/brushes.js';
import { Page } from '../src/raster.js';
import { heading, mapOf, outAt, placed, swept, TIPS, tipOf, unionCover } from '../src/tips.js';
import { buildBlast, inPage, MODES, normalOf, paintBlast, pose } from '../src/blast.js';
import { centroid, inPoly, rotate } from '../src/math.js';
import { Studio } from '../src/game.js';

const names = Object.keys(TIPS), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const make = (w = 260, h = 200) => new Studio({ w, h, settings: { grain: false } });
const paint = g => { let n = 0; for (let i = 0; i < g.page.data.length; i += 4) if (g.page.data[i] + g.page.data[i + 1] + g.page.data[i + 2] < 740) n++; return n; };

describe('tip shapes', () => {
  test('there are plenty, each different and inside the circle', () => { expect(names.length).toBeGreaterThanOrEqual(30); expect(new Set(names.map(k => JSON.stringify(TIPS[k][1]))).size).toBe(names.length); for (const k of names) for (const q of TIPS[k][1]) for (const p of q) expect(Math.hypot(...p), k).toBeLessThan(1.22); });
  test('the plain round tip with untouched controls takes the old way', () => { expect(tipOf('round', {})).toBe(null); expect(tipOf('round', { thin: .5 })).not.toBe(null); expect(tipOf('star', {}).prints).toBe(true); });
  test.each(names)('%s: dragging it covers what 400 separate prints cover, and no more', k => {
    const polys = TIPS[k][1], W = 150, H = 110, a = [40, 40], b = [104, 66], one = new Float32Array(W * H), many = new Uint8Array(W * H); unionCover(swept(polys, a, b, 22, .4), W, H, (x, y, c) => { one[y * W + x] = c; });
    for (let i = 0; i <= 400; i++) { const q = placed(polys, a[0] + (b[0] - a[0]) * i / 400, a[1] + (b[1] - a[1]) * i / 400, 22, .4); for (const p of q) { const xs = p.map(v => v[0]), ys = p.map(v => v[1]); for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) if (!many[y * W + x] && inPoly(x + .5, y + .5, p)) many[y * W + x] = 1; } }
    let wrong = 0; for (let i = 0; i < W * H; i++) if (many[i] ? one[i] < .3 : one[i] > .7) wrong++; expect(wrong).toBeLessThan(12);
  });
  test('the outward map is 1 on the edge and grows outside', () => { for (const k of ['square', 'star', 'heart', 'flat', 'gear']) { const m = mapOf(tipOf(k, { thin: .99 })); for (const q of placed(TIPS[k][1], 0, 0, 1, 0).slice(0, 1)) { expect(outAt(m, 0, 0)).toBeLessThan(.3); expect(outAt(m, 1.35, 1.35)).toBeGreaterThan(1); } } });
  test('a turning tip never takes the long way round', () => { const st = {}; heading(st, [0, 0], [-10, 1], 4); const a = st.ang; heading(st, [0, 0], [-10, -1], 4); expect(Math.abs(st.ang - a)).toBeLessThan(.5); });
  test('every tip paints with every tool that has tips, also as a single tap, and undoes', () => {
    for (const k of names) for (const [tool, kind] of [['draw'], ['erase'], ...Object.keys(REAL).map(q => ['brush', q])]) { const g = make(); if (tool === 'erase') g.setPattern('quilt'); g.setTool(tool); g.opts[tool].tip = k; if (kind) g.opts.brush.kind = kind; g.size[tool] = 6; const a = g.page.data.slice();
      g.down(80, 90); g.up(); g.settle(); expect(same(a, g.page.data), `${k} ${tool} ${kind} tap`).toBe(false); g.down(60, 60); g.move(120, 80); g.move(200, 140); g.up(); g.settle(); g.undo(); g.undo(); expect(same(a, g.page.data)).toBe(true); }
  }, 120000);
  test('prints keep their distance however the pointer reports', () => { const run = n => { const g = make(400, 120); g.opts.draw.tip = 'star'; g.size.draw = 5; g.down(30, 60); for (let i = 1; i <= n; i++) g.move(30 + 340 * i / n, 60); g.up(); return g.page.data; }; expect(same(run(3), run(170))).toBe(true); });
});
describe('big brushes', () => {
  test('the biggest covers most of the page in one touch', () => { expect(SIZES.at(-1)).toBeGreaterThan(UNIT_H * .6); const g = make(480, 480); g.opts.draw.medium = 'marker'; g.size.draw = SIZES.length - 1; g.down(240, 240); g.up(); expect(paint(g) / 480 / 480).toBeGreaterThan(.35); });
  test('every brush at its biggest keeps up', () => { for (const [tool, kinds] of [['draw', ['']], ['brush', Object.keys(REAL)], ['erase', ['']], ['smear', ['finger', 'push', 'soften']], ['mix', ['twirl']]]) for (const k of kinds) { const g = make(1140, 590); g.setPattern('quilt'); g.setTool(tool); if (k) g.opts[tool].kind = k; g.size[tool] = sizesOf(tool).length - 1; const t = performance.now(); g.down(200, 300); for (let i = 1; i <= 60; i++) g.move(200 + i * 12, 300); g.up(); g.settle(); const ms = (performance.now() - t) / 60; if (ms > 16) console.log(tool, k, ms.toFixed(1), 'ms per move'); expect(ms, tool + k).toBeLessThan(80); } }, 120000);
  test('sizes never pass the end of the list', () => { for (const t of ['draw', 'smear', 'stamp', 'cut']) expect(sizeOf(sizesOf(t), sizesOf(t).length - 1)).toBe(sizesOf(t).at(-1)); });
});
describe('undo', () => {
  test('takes back 200 strokes one by one', () => { const g = make(), shots = []; for (let i = 0; i < 200; i++) { shots.push(i % 20 ? null : g.page.data.slice()); g.color = [i, 255 - i, 90]; g.down(10 + i, 20); g.move(240 - i, 180); g.up(); } for (let i = 199; i >= 0; i--) { expect(g.undo()).toBeTruthy(); if (shots[i]) expect(same(shots[i], g.page.data)).toBe(true); } for (let i = 0; i < 200; i++) g.redo(); expect(g.undoStack.length).toBe(200); });
  test('small steps are really small', () => { const p = new Page(640, 640), white = 640 * 640 * 4; p.begin(); for (let i = 0; i < 640; i++) { p.cover(i, i, 1, [0, 0, 0], 1); p.mark(i, i, i, i); } const before = p.base.slice(), s = p.squeeze({ id: 1, ...p.patch(p.base) }); expect(s.size).toBeLessThan(white / 100); expect(same(p.before(s), before)).toBe(true); const now = p.data.slice(); p.swap(s); expect(same(p.data, before)).toBe(true); p.swap(s); expect(same(p.data, now)).toBe(true); });
  test('freeze, slide, keep going, freeze again: still undoes to the start', () => { const g = make(); g.setPattern('petals'); const a = g.page.data.slice(); g.explode(120, 90, 'glass', 3); g.blast.t = .4; g.freeze(); g.scrub(1.1); g.resume(); for (let i = 0; i < 20; i++) g.tick(1 / 60); g.freeze(); g.down(10, 10); g.up(); g.undo(); g.undo(); expect(same(a, g.page.data)).toBe(true); });
});
describe('turned and varied explosions', () => {
  test.each(TURNS.filter(m => !MODES[m].stars && !MODES[m].sheet))('%s turned still covers the page once and starts out unbroken', mode => {
    const src = { w: 200, h: 140, data: new Uint8ClampedArray(200 * 140 * 4) }; for (let i = 0; i < 28000; i++) src.data.set([i % 251, (i * 7) % 253, (i / 200 | 0) % 256, 255], i * 4);
    for (const turn of [37, -90, 160]) { const b = buildBlast({ mode, w: 200, h: 140, x: 80, y: 60, seed: 4, ctl: { ...normalOf(mode), turn } }), area = b.pieces.filter(p => !p.copy && !p.echo && !p.extra).reduce((s, p) => { const c = inPage(p.pts.map(q => { const z = rotate(q[0], q[1], p.tilt); return [z[0] + p.cx, z[1] + p.cy]; }), 200, 140); return s + (c.length > 2 ? centroid(c)[2] : 0); }, 0); expect(area / 28000).toBeCloseTo(1, 1);
      const out = { w: 200, h: 140, data: new Uint8ClampedArray(28000 * 4).fill(255) }; paintBlast(out, b, 0, src); let bad = 0; for (let i = 0; i < out.data.length; i++) if (Math.abs(out.data[i] - src.data[i]) > 2) bad++; expect(bad, `${turn}`).toBeLessThan(60); }
  });
  test('rotation and variation reach every explosion', () => { const keys = ['roll', 'swirl', 'vturn', 'vtime', 'vspeed', 'vsize', 'vshade', 'vlife'], hits = {}; for (const mode in MODES) { const run = ctl => { const b = buildBlast({ mode, w: 200, h: 140, x: 80, y: 60, seed: 4, ctl: { ...normalOf(mode), ...ctl } }); return JSON.stringify(b.pieces.filter(p => !p.echo).filter((_, i, l) => i % Math.ceil(l.length / 90) === 0).map(p => { const s = pose(b, p, 1.05); return s && [s.x, s.y, s.rot, s.sx, s.mix].map(v => +v.toFixed(3)); })); }, base = run({}); hits[mode] = keys.filter(k => run({ [k]: 1 }) !== base).length; } for (const m in hits) expect(hits[m], m).toBeGreaterThanOrEqual(MODES[m].stars || MODES[m].sheet ? 3 : 6); });
  test('with reduced motion nothing swirls or rolls', () => { const run = ctl => { const b = buildBlast({ mode: 'bricks', w: 200, h: 140, x: 80, y: 60, calm: true, ctl }); return b.pieces.map(p => pose(b, p, 1)?.rot); }; expect(run({ swirl: 1, roll: 1 })).toEqual(run({})); });
});
