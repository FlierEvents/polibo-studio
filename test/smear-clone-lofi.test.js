import { describe, expect, test } from 'vitest';
import { BLENDS, MIXES } from '../src/blend.js';
import { ADV, PAGE_MARGIN, PIXEL, PIXEL_SAVED, SETTINGS } from '../src/config.js';
import { SMEAR } from '../src/brushes.js';
import { Studio } from '../src/game.js';
import { BAYER, blockSize, FINISHES, LOOKS, printOf } from '../src/lofi.js';
import { mega, mini } from '../src/mixers.js';
import { buildBlast, GROUPS, pose } from '../src/blast.js';

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const make = (o = {}) => new Studio({ w: 240, h: 160, settings: { texStyle: 'none' }, ...o });
const drag = (g, ...p) => { g.down(...p[0]); p.slice(1).forEach(q => g.move(...q)); g.up(); g.settle(); };
const px = (g, x, y) => [...g.page.data.slice((y * g.w + x) * 4, (y * g.w + x) * 4 + 3)];
const half = (g, l, r) => { for (let i = 0; i < g.page.data.length; i += 4) g.page.data.set((i / 4) % g.w < 120 ? l : r, i); };

describe('blend modes', () => {
  test('stay in range and keep their promises', () => { for (let b = 0; b <= 255; b += 15) for (let s = 0; s <= 255; s += 15) { for (const k in BLENDS) { const v = BLENDS[k][1](b, s); expect(v >= -1e-9 && v <= 255 + 1e-9, k).toBe(true); } expect(BLENDS.multiply[1](b, s)).toBeLessThanOrEqual(Math.min(b, s) + 1e-9); expect(BLENDS.screen[1](b, s)).toBeGreaterThanOrEqual(Math.max(b, s) - 1e-9); } });
  test('white is invisible in Multiply, black in Screen, Glow and Difference', () => { for (let b = 0; b < 256; b += 5) { expect(BLENDS.multiply[1](b, 255)).toBeCloseTo(b); for (const k of ['screen', 'glow', 'difference']) expect(BLENDS[k][1](b, 0)).toBeCloseTo(b); } });
  test('color mixing survives the round trip; light is brighter than average, paint darker', () => { for (const k in MIXES) for (let v = 0; v < 256; v++) expect(MIXES[k].back(MIXES[k].to[v])).toBeCloseTo(v, 1); const mid = k => MIXES[k].back((MIXES[k].to[0] + MIXES[k].to[255]) / 2); expect(mid('light')).toBeGreaterThan(mid('screen')); expect(mid('paint')).toBeLessThan(mid('screen')); });
});
describe('smear', () => {
  test.each(Object.keys(SMEAR))('%s changes the paint, and undo restores it', k => { const g = make(); g.setPattern('quilt'); const a = g.page.data.slice(); g.setTool('smear'); g.opts.smear.kind = k; drag(g, [50, 60], [120, 80], [190, 70]); expect(same(a, g.page.data)).toBe(false); g.undo(); expect(same(a, g.page.data)).toBe(true); });
  test('the finger carries color across an edge, less and less', () => { const g = make(); half(g, [180, 40, 40], [40, 60, 180]); g.setTool('smear'); g.size.smear = 5; drag(g, [90, 80], [200, 80]); const red = x => px(g, x, 80)[0]; expect(red(126)).toBeGreaterThan(110); expect(red(165)).toBeLessThan(red(126) - 20); expect(red(195)).toBeLessThan(red(165) - 15); });
  test('one fast drag and many tiny ones give the same smear', () => { const run = n => { const g = make(); half(g, [180, 40, 40], [40, 60, 180]); g.setTool('smear'); g.size.smear = 5; g.down(80, 80); for (let i = 1; i <= n; i++) g.move(80 + 100 * i / n, 80); g.up(); return g.page.data; }; const a = run(2), b = run(50); let worst = 0; a.forEach((v, i) => worst = Math.max(worst, Math.abs(v - b[i]))); expect(worst).toBeLessThan(30); });
  test('smearing one flat color leaves it alone', () => { for (const mix in MIXES) { const g = make(); half(g, [90, 120, 60], [90, 120, 60]); g.setTool('smear'); g.adv.smear.mix = mix; drag(g, [50, 60], [190, 100]); for (const v of [[60, 64], [120, 80], [180, 96]]) px(g, ...v).forEach((c, k) => expect(Math.abs(c - [90, 120, 60][k])).toBeLessThan(3)); } });
  test('"leave white paper out" never pulls white into the paint', () => { const run = paper => { const g = make(); half(g, [255, 255, 255], [40, 60, 180]); g.setTool('smear'); g.size.smear = 5; g.adv.smear.paper = paper; drag(g, [90, 80], [200, 80]); return px(g, 130, 80)[0]; }; expect(run('drag')).toBeGreaterThan(80); expect(run('skip')).toBeLessThan(46); });
  test('wet paint adds my color', () => { const g = make(); half(g, [250, 250, 200], [250, 250, 200]); g.setTool('smear'); g.opts.smear.kind = 'wet'; g.color = [20, 20, 200]; g.adv.smear.load = 1; drag(g, [30, 80], [210, 80]); expect(px(g, 180, 80)[0]).toBeLessThan(150); });
});
describe('clone stamp', () => {
  const ready = () => { const g = make(); g.setPattern('pebbles'); g.setTool('clone'); g.size.clone = 4; g.adv.clone.soft = 0; return g; };
  test('the first tap chooses, the next one copies exactly', () => { const g = ready(), a = g.page.data.slice(), n = g.undoStack.length; drag(g, [60, 80]); expect(same(a, g.page.data)).toBe(true); expect(g.undoStack.length).toBe(n); drag(g, [170, 80]); for (let y = 76; y < 84; y++) for (let x = 166; x < 174; x++) expect(px(g, x, y)).toEqual([...a.slice((y * 240 + x - 110) * 4, (y * 240 + x - 110) * 4 + 3)]); g.undo(); expect(same(a, g.page.data)).toBe(true); });
  test('it never copies its own fresh paint', () => { const g = ready(), a = g.page.data.slice(); drag(g, [100, 80]); drag(g, [110, 80], [200, 80]); expect(px(g, 180, 80)).toEqual([...a.slice((80 * 240 + 170) * 4, (80 * 240 + 170) * 4 + 3)]); });
  test('Alt picks a new source', () => { const g = ready(); drag(g, [60, 80]); g.down(30, 30, true); g.up(); expect(g.cloneAt).toEqual([30, 30]); expect(g.cloneTo).toBe(null); });
  test('it paints the picture from before the explosion back in', () => { const g = make(); g.setPattern('quilt'); const before = g.page.data.slice(); g.explode(120, 80, 'glass', 3); g.blast.t = .9; g.freeze(); g.setTool('clone'); g.opts.clone.from = 'before'; g.adv.clone.soft = 0; g.size.clone = 5; for (let y = 0; y <= 160; y += 10) drag(g, [-10, y], [250, y]); expect(same(before, g.page.data)).toBe(true); });
  test.each(ADV.clone.filter(c => !['steady'].includes(c[0])).map(c => [c[0], c]))('control: %s matters', (k, [, , def, a, b]) => { const run = v => { const g = ready(); g.adv.clone[k] = v; if (['tturn', 'follow', 'lay', 'gap', 'tvary', 'strew'].includes(k)) g.opts.clone.tip = 'arrow'; drag(g, [60, 60]); drag(g, [150, 90], [170, 90], [180, 110]); return g.page.data.slice(); }; expect(same(run(def), run(k === 'follow' ? 'no' : typeof a === 'object' ? Object.keys(a)[1] : k === 'angle' ? 45 : def === b ? a : b))).toBe(false); });
  test('mirror copies show a mirrored clone', () => { const g = ready(); g.adv.clone.copies = 2; drag(g, [60, 60]); drag(g, [50, 100]); for (let y = 97; y < 103; y++) for (let x = 47; x < 53; x++) px(g, x, y).forEach((v, i) => expect(Math.abs(v - px(g, 239 - x, y)[i])).toBeLessThan(3)); });
});
describe('lo-fi explosions', () => {
  const frozen = ctl => { const g = make(); g.setPattern('petals'); Object.assign(g.adv.blast, ctl); g.explode(100, 80, 'firecracker', 5); g.blast.t = 1; g.freeze(); return g; };
  test('the Bayer table holds every step once', () => expect([...BAYER].sort((a, b) => a - b)).toEqual(Array.from({ length: 16 }, (_, i) => i)));
  test('the menu and the inks agree', () => expect(Object.keys(ADV.blast.find(c => c[0] === 'look')[3])).toEqual(Object.keys(LOOKS)));
  test('big pixels really are flat blocks', () => { const g = new Studio({ w: 240, h: 1100 }); g.setPattern('petals'); g.adv.blast.pixel = PIXEL; g.explode(100, 80, 'firecracker', 5); g.blast.t = 1; g.freeze(); const s = blockSize(g.live.b, g.live.t); expect(s).toBe(4); for (let y = 0; y < 1100; y += 7) for (let x = 0; x < 240; x++) expect(px(g, x, y)).toEqual(px(g, x - x % s, y - y % s)); });
  test.each(['sixteen', 'eight', 'four', 'ink', 'two'])('%s uses only its own inks', look => { const g = frozen({ look }), inks = new Set(printOf(g.live.b.ctl).map(String)), seen = new Set(); for (let i = 0; i < g.page.data.length; i += 4) seen.add([...g.page.data.slice(i, i + 3)].join()); for (const c of seen) expect(inks.has(c), c).toBe(true); expect(seen.size).toBeGreaterThan(1); });
  test('pixels can grow or shrink over time', () => { const size = (when, t) => blockSize(buildBlast({ mode: 'bricks', w: 720, h: 480, x: 9, y: 9, ctl: { pixel: 30, when } }), t); expect(size('grow', 0)).toBe(1); expect(size('grow', 9)).toBe(30); expect(size('shrink', 0)).toBe(30); expect(size('shrink', 9)).toBe(1); });
  test('choppy motion holds each frame', () => { const b = buildBlast({ mode: 'bricks', w: 300, h: 200, x: 9, y: 9, ctl: { fps: 5 } }), p = b.pieces[3], at = t => { const s = pose(b, p, t); return s && s.y; }; expect(at(.61)).toBe(at(.79)); expect(at(.61)).not.toBe(at(.81)); });
  test('lo-fi off changes nothing, and lo-fi on changes the next one', () => { const a = frozen({}).page.data; expect(same(a, frozen({}).page.data)).toBe(true); expect(same(a, frozen({ pixel: 20, look: 'four' }).page.data)).toBe(false); });
  test('nothing is coarser than a 16-bit console', () => {
    for (const k of ['pixel', 'chunk', 'skinCell']) expect(ADV.blast.find(c => c[0] === k)[4], k).toBe(PIXEL); expect(SETTINGS.find(c => c[0] === 'loPixel')[5]).toBe(PIXEL); for (const f of Object.values(FINISHES)) expect(f[3] || 0).toBeLessThanOrEqual(PIXEL_SAVED); expect(480 / PIXEL / PAGE_MARGIN).toBeGreaterThanOrEqual(224); expect(1080 / PIXEL_SAVED).toBeGreaterThanOrEqual(224);
    // The widest run of one color, over a picture in which every spot differs from the next.
    const widest = p => { let most = 0; for (let y = 0; y < p.h; y += 7) for (let x = 0, n = 0; x < p.w; x++) { const i = (y * p.w + x) * 4; n = x && p.data[i] === p.data[i - 4] && p.data[i + 1] === p.data[i - 3] ? n + 1 : 1; if (x > 60 && x < 180) most = Math.max(most, n); } return most; }, slope = () => { const g = new Studio({ w: 240, h: 160, u: 2 }); for (let i = 0; i < 240 * 160; i++) g.page.data.set([i % 240, 255 - i % 240, i % 7 * 30, 255], i * 4); g.page.begin(); return g; };
    for (const detail of [.3, 1, 4]) { const a = slope(); mega(a.page, 'blocks', 2, { detail }); expect(widest(a.page)).toBe(4); const b = slope(); mini(b.page, 'blocks', 120, 80, 90, 0, 0, 2, { detail }); expect(widest(b.page)).toBeLessThanOrEqual(5); }
  });
  test('pixel modes keep the picture on their pieces', () => { for (const mode of GROUPS.lofi[1].filter(m => m !== 'glitch')) for (const p of buildBlast({ mode, w: 300, h: 200, x: 90, y: 80 }).pieces) if (!p.star && !p.extra && !p.echo) expect(p.chunk).toBeCloseTo(PIXEL * 200 / 480); });
});
