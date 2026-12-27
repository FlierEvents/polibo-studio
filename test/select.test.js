import { describe, expect, it } from 'vitest';
import { ART, outlines, paintOf } from '../src/art.js';
import { MODES } from '../src/blast.js';
import { BLENDS, MEET_NAMES } from '../src/blend.js';
import { PALETTE, toOklab, tune, C } from '../src/colors.js';
import { Studio } from '../src/game.js';
import { pixelAt } from '../src/layers.js';
import { LEVELS } from '../src/levels.js';
import { rng } from '../src/math.js';
import { thin, trace } from '../src/outline.js';
import { Page } from '../src/raster.js';
import { edgeMap, penLoop, wire } from '../src/select.js';
import { drawStarter } from '../src/starter.js';

const RED = [200, 40, 40], BLUE = [30, 60, 200], make = (o = {}) => { const g = new Studio({ w: 240, h: 160, ...o }); g.u = .5; g.opts.draw.medium = 'marker'; return g; };
const flood = (g, id, c, f = () => true) => { const d = g.layers.find(l => l.id === id).page.data; for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (f(x, y)) d.set([...c, 255], (y * g.w + x) * 4); };
const at = (g, x, y) => pixelAt(g.layers, y * g.w + x).map(Math.round), drag = (g, ...p) => { g.down(...p[0]); for (const q of p.slice(1)) g.move(...q); g.up(); };
const box = (g, a, b) => { g.setTool('select'); g.opts.select.how = 'rect'; drag(g, a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b); }, size = g => g.picked ? g.picked.mask.reduce((a, v) => a + v / 255, 0) : 0;

describe('crude shapes', () => {
  it('stamps have few corners, are the same every time, and as tidy as you like', () => { for (const k in ART) { if (k === 'bubble') continue; for (const p of outlines(k)) expect(p.corners.length, k).toBeLessThan(22); expect(outlines(k)).toEqual(outlines(k)); } expect(outlines('fish', { corners: 9 })[2].corners.length).toBe(9); });
  it('stamps stay near their tidy selves', () => { for (const k in ART) { const a = outlines(k, { round: 0, corners: 16, rough: 0 }), b = outlines(k); a.forEach((p, i) => { const c = l => [0, 1].map(q => (Math.min(...l.map(v => v[q])) + Math.max(...l.map(v => v[q]))) / 2), A = c(p.pts), B = c(b[i].pts); expect(Math.hypot(A[0] - B[0], A[1] - B[1]), k + i).toBeLessThan(4.1); }); } });
  it('crude coloring pages keep every area of the smooth ones', () => { for (const l of LEVELS) for (const [w, h] of [[720, 480], [480, 720], [900, 400]]) { const area = q => drawStarter(new Page(w, h), l, q).map(r => r.letter).sort().join(''); expect(area(1), l.name).toBe(area(0)); } });
});
describe('balance', () => {
  it('faces and bodies with equal halves keep them', () => { for (const [name, parts] of [['frog', [[0, 1], [3, 4], [5, 6], [7, 8]]], ['butterfly', [[0, 1], [2, 3], [4, 5]]], ['beetle', [[6, 7], [8, 9]]]]) { const o = outlines(name); for (const [a, b] of parts) { const flip = o[a].pts.map(p => [32 - p[0], p[1]]); for (const q of flip) expect(Math.min(...o[b].pts.map(p => Math.hypot(p[0] - q[0], p[1] - q[1]))), name + a).toBeLessThan(.01); } } });
  it('a flat edge stays level and nothing leans', () => { for (const k of ['house', 'car', 'boat', 'pine']) for (const p of outlines(k, { rough: 1 })) { const t = ART[k][p.at]; if (t[0] !== 'p') continue; p.corners.forEach((q, i) => expect(Math.hypot(q[0] - t[2 + i * 2], q[1] - t[3 + i * 2]), k).toBeLessThan(.8)); } const flat = [[0, 10], [3, 3], ...Array.from({ length: 30 }, (_, i) => [5 + i, 0]), [37, 3], [40, 10]], q = thin(flat, 2); expect(q.filter(p => p[1] === 0).length).toBe(2); });
  it('coloring pages leak nothing, however crude or round', () => { for (const l of LEVELS) for (const [v, soft] of [[.5, .6], [1, 1], [1.5, .3], [2, 1]]) expect(drawStarter(new Page(720, 480), l, v, soft).length, l.name + v + soft).toBe(drawStarter(new Page(720, 480), l, 0).length); });
});
describe('outlines', () => {
  it('every border edge is walked exactly once', () => { const r = rng(5), w = 30, h = 20, l = Uint8Array.from({ length: w * h }, () => r() * 3 | 0); let edges = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) edges += (x && l[y * w + x] !== l[y * w + x - 1]) + (y && l[y * w + x] !== l[y * w + x - w]); expect(trace(l, w, h).reduce((a, p) => a + p.length - 1, 0)).toBe(edges); });
  it('thinning never strays farther than asked', () => { const p = Array.from({ length: 200 }, (_, i) => [i, 20 * Math.sin(i / 20)]), q = thin(p, 1); expect(q.length).toBeLessThan(40); for (const a of p) { let d = 1e9; for (let i = 1; i < q.length; i++) { const [x0, y0] = q[i - 1], [x1, y1] = q[i], t = Math.max(0, Math.min(1, ((a[0] - x0) * (x1 - x0) + (a[1] - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2))); d = Math.min(d, Math.hypot(a[0] - x0 - t * (x1 - x0), a[1] - y0 - t * (y1 - y0))); } expect(d).toBeLessThan(1.001); } });
});
describe('stamps follow your colors', () => {
  it('my color gives shades of it, two colors uses both, and eyes stay', () => { const hue = c => { const [, a, b] = toOklab(c); return Math.atan2(b, a); }, m = paintOf('frog', { mode: 'mine', c1: RED, c2: BLUE, run: 0 }); expect(m.ink).toBeUndefined(); expect(m.white).toBeUndefined(); for (const k in m) expect(Math.abs(hue(m[k]) - hue(RED))).toBeLessThan(.25); expect(new Set(Object.values(m).map(String)).size).toBe(2); const two = paintOf('fish', { mode: 'blend', c1: RED, c2: BLUE, run: 0 }), hs = Object.values(two).map(hue); expect(Math.max(...hs) - Math.min(...hs)).toBeGreaterThan(1); });
  it('stickers take a new color when you pick one, or keep their own', () => { const g = make(); g.color = RED; const it = g.addSticker('fish'), a = g.itemBitmap(it); g.color = BLUE; g.relook(); const b = g.itemBitmap(g.sel); expect(b).not.toBe(a); g.edit(i => i.tint = 'own'); expect(g.itemBitmap(g.sel)).not.toBe(b); });
  it('named colors move with the color set, and come back', () => { const was = JSON.stringify(C); tune(1, 0, 'ocean'); for (const k of ['clay', 'brick', 'ochre', 'moss']) { const [, a, b] = toOklab(C[k]), h = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; expect(h, k).toBeGreaterThan(140); expect(h, k).toBeLessThan(300); } tune(); expect(JSON.stringify(C)).toBe(was); expect(PALETTE.colors.length).toBe(36); });
});
describe('selecting', () => {
  it('box, oval and lasso cover what they should; add and take away combine', () => { const g = make(); box(g, [40, 40], [100, 90]); expect(size(g)).toBeCloseTo(3000, -1); g.opts.select.add = 'more'; box(g, [80, 40], [140, 90]); expect(size(g)).toBeCloseTo(5000, -1); g.opts.select.add = 'less'; box(g, [40, 40], [60, 90]); expect(size(g)).toBeCloseTo(4000, -1); g.opts.select.add = 'new'; g.opts.select.how = 'oval'; drag(g, [40, 40], [70, 60], [100, 80]); expect(size(g)).toBeCloseTo(Math.PI * 30 * 20, -2); g.down(5, 5); g.up(); expect(g.picked).toBe(null); });
  it('paint, erase and fill stay inside it, on paper and on film', () => {
    for (const film of [false, true]) { const g = make(); if (film) g.addLayer(); flood(g, g.active, BLUE); const was = g.page.data.slice(); box(g, [60, 40], [120, 100]); g.color = RED;
      for (const f of [() => { g.setTool('draw'); g.size.draw = 5; drag(g, [20, 70], [120, 70], [220, 70]); }, () => { g.setTool('erase'); drag(g, [20, 60], [220, 60]); }, () => { g.setTool('fill'); drag(g, [90, 90]); }, () => { g.setTool('smear'); drag(g, [20, 60], [90, 75], [220, 60]); }, () => g.setPattern('quilt'), () => g.bigErase()]) {
        const old = g.page.data.slice(); f(); const d = g.page.data; let same = 0; for (let i = 0; i < d.length; i += 4) { const x = i / 4 % 240, y = i / 960 | 0; if (x < 59 || x > 121 || y < 39 || y > 101) { if (d[i] !== was[i] || d[i + 3] !== was[i + 3]) throw new Error('leaked at ' + x + ',' + y); } else if (d[i] !== old[i] || d[i + 3] !== old[i + 3]) same++; } expect(same).toBeGreaterThan(50); } }
  });
  it('cut, paste, move, fill, erase and new layer', () => {
    const g = make(); flood(g, 1, BLUE); box(g, [60, 40], [120, 100]); g.usePicked('copy'); expect(at(g, 90, 70)).toEqual(BLUE); expect(g.clip.w).toBe(60); g.color = RED; g.opts.fill.kind = 'solid'; g.usePicked('fill'); expect(at(g, 90, 70)).toEqual(RED); expect(at(g, 30, 70)).toEqual(BLUE);
    g.usePicked('erase'); expect(at(g, 90, 70)).toEqual([255, 255, 255]); g.undo(); expect(at(g, 90, 70)).toEqual(RED); g.usePicked('layer'); expect(g.layers.length).toBe(2); expect(g.page.data[(70 * 240 + 90) * 4 + 3]).toBe(255); expect(g.page.data[(70 * 240 + 30) * 4 + 3]).toBe(0);
    g.pickLayer(1); box(g, [60, 40], [120, 100]); g.usePicked('move'); expect(g.tool).toBe('grab'); expect(g.sel.type).toBe('cut'); expect(g.layers[0].page.data[(70 * 240 + 90) * 4 + 1]).toBe(255); g.paste(); expect(g.items.length).toBe(2);
  });
  it('invert, select all and a soft edge', () => { const g = make(); box(g, [60, 40], [120, 100]); const n = size(g); g.pickRest(); expect(size(g)).toBeCloseTo(240 * 160 - n, 0); g.pickAll(); expect(size(g)).toBe(240 * 160); expect(g.picked.loops.length).toBe(1); g.adv.select.soft = 10; box(g, [60, 40], [120, 100]); expect([...g.picked.mask].some(v => v > 40 && v < 200)).toBe(true); });
  it('the magnet finds a circle even when the hand is sloppy', () => {
    const g = make(); flood(g, 1, BLUE, (x, y) => Math.hypot(x - 120, y - 80) < 45); g.setTool('select'); g.opts.select.how = 'magnet'; g.adv.select.reach = 18; const pts = Array.from({ length: 50 }, (_, i) => { const a = i / 49 * Math.PI * 2, r = 45 + 4 * Math.sin(i * 2.1); return [120 + r * Math.cos(a), 80 + r * Math.sin(a)]; }); drag(g, ...pts);
    let bad = 0; for (let y = 0; y < 160; y++) for (let x = 0; x < 240; x++) bad += (g.picked.mask[y * 240 + x] > 127) !== (Math.hypot(x - 120, y - 80) < 45); expect(bad / (Math.PI * 45 * 45)).toBeLessThan(.06);
  });
  it('the wire prefers a longer walk along an edge to a short cut', () => { const p = new Page(200, 120); for (let y = 0; y < 120; y++) for (let x = 0; x < 200; x++) if (Math.hypot(x - 100, y - 100) < 60) p.data.set([0, 0, 0, 255], (y * 200 + x) * 4); const w = wire(edgeMap(p.data, 200, 120, 2), [41, 95], [159, 95], .9); expect(Math.min(...w.map(q => q[1]))).toBeLessThan(48); });
  it('the curve pen draws round shapes from four taps and sharp ones on request', () => {
    const N = [[120, 40], [160, 80], [120, 120], [80, 80]].map(p => ({ p })), area = l => Math.abs(l.reduce((a, p, i) => { const q = l[(i + 1) % l.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2); expect(area(penLoop(N, true, 1))).toBeGreaterThan(4300); expect(area(penLoop(N, true, 1))).toBeLessThan(5500); expect(area(penLoop(N, true, 0))).toBeCloseTo(3200, 0);
    const g = make(); g.setTool('select'); g.opts.select.how = 'pen'; for (const n of N) { g.down(...n.p); g.up(); } g.down(120, 40); g.up(); expect(g.picked).toBeTruthy(); const n = size(g); g.down(160, 80); g.move(180, 80); g.up(); expect(size(g)).toBeGreaterThan(n + 100); g.down(180, 80); g.up(); expect(g.nib.nodes[1].corner).toBe(true);
    box(g, [60, 40], [120, 100]); g.penFrom(); expect(g.nib.closed).toBe(true); expect(g.nib.nodes.length).toBe(4);
  });
});
describe('mixing with the layer behind', () => {
  const two = () => { const g = make(); flood(g, 1, [200, 180, 60]); g.addLayer(); flood(g, g.active, [90, 200, 220]); return g; };
  it('off changes nothing, whatever the amount', () => { for (const t of ['smear', 'mix', 'erase']) { const run = by => { const g = two(); g.setTool(t); g.opts.mix.kind = 'scatter'; g.adv[t].by = by; drag(g, [60, 80], [180, 80]); return g.page.data; }; expect(run(0)).toEqual(run(1)); } });
  it('an eraser can leave its strokes blended instead of gone', () => { for (const meet of ['multiply', 'difference', 'invert']) { const g = two(); g.setTool('erase'); g.size.erase = 5; g.adv.erase.meet = meet; drag(g, [60, 80], [180, 80]); const want = [200, 180, 60].map((b, k) => BLENDS[meet][1](b, [90, 200, 220][k])); at(g, 120, 80).forEach((v, k) => expect(Math.abs(v - want[k]), meet).toBeLessThan(12)); expect(at(g, 120, 20)).toEqual([90, 200, 220]); g.undo(); expect(at(g, 120, 80)).toEqual([90, 200, 220]); } });
  it('smears and mixers do the same where they touched, and can drag the back along', () => {
    for (const t of ['smear', 'mix']) { const g = two(); g.setTool(t); g.size[t] = 5; g.adv[t].meet = 'multiply'; drag(g, [60, 80], [120, 80], [180, 80]); at(g, 120, 80).forEach((v, k) => expect(Math.abs(v - [200, 180, 60][k] * [90, 200, 220][k] / 255), t).toBeLessThan(14)); expect(at(g, 120, 8)).toEqual([90, 200, 220]); g.adv[t].meet = 'show'; g.adv[t].by = .5; drag(g, [60, 140], [180, 140]); expect(g.page.data[(140 * 240 + 120) * 4 + 3]).toBeLessThan(200); }
    const g = make(); flood(g, 1, RED, x => x < 120); g.addLayer(); g.setTool('smear'); g.size.smear = 5; g.adv.smear.pull = 1; drag(g, [80, 80], [110, 80], [160, 80]); expect(g.page.data[(80 * 240 + 126) * 4 + 3]).toBeGreaterThan(100); expect(g.layers[0].page.data[(80 * 240 + 126) * 4 + 1]).toBe(255);
  });
  it('explosions blend with the layers below, and every kind survives every setting', () => { const g = two(); g.setBlast('glass'); g.adv.blast.meet = 'multiply'; g.adv.blast.weave = 'plain'; g.setTool('blast'); g.explode(120, 80, 'glass', 4); g.blast.t = .6; g.freeze(); const d = g.page.data; let hit = 0; for (let i = 0; i < d.length; i += 4) hit += d[i + 3] === 255 && Math.abs(d[i] - 71) < 3 && Math.abs(d[i + 1] - 141) < 3; expect(hit).toBeGreaterThan(800); for (const m in MODES) for (const meet of ['show', 'invert']) { const q = two(); q.setBlast(m); q.adv.blast.meet = meet; q.adv.blast.by = .6; q.explode(120, 80, m, 4); q.blast.t = .4; q.freeze(); } expect(Object.keys(MEET_NAMES).length).toBe(Object.keys(BLENDS).length + 1); }, 60000);
});
