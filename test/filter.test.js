import { describe, expect, test } from 'vitest';
import { blur, REACH, WEIGHTS } from '../src/blur.js';
import { DEFAULTS } from '../src/config.js';
import { finish, LOOKS } from '../src/lofi.js';
import { BLURS, CELLS, SCREENS, SIDE, tableOf } from '../src/screens.js';
import { addDots } from '../src/patterns.js';
import { Studio } from '../src/game.js';

const flat = (w, h, f) => { const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) data.set(f(i % w, i / w | 0), i * 4); return { w, h, data }; };
const clay = [180, 90, 60], blue = [40, 90, 160];
const run = (p, s) => finish(p, { ...DEFAULTS, ...s }, clay, blue, 1);

describe('dither patterns', () => {
  test.each(Object.keys(SCREENS))('%s uses every level equally and gives an honest gray', name => {
    const t = tableOf(name); expect(t.length).toBe(CELLS); expect(Math.abs(t.reduce((a, b) => a + b) / CELLS - 127.5)).toBeLessThan(1);
    // The share of white spots must be the brightness of the gray.
    for (const v of [64, 128, 191]) { const p = run(flat(SIDE, SIDE, () => [v, v, v, 255]), { loScreen: name, loLook: 'two', loDither: 1 }); let on = 0; for (let i = 0; i < p.data.length; i += 4) on += p.data[i] > 128; expect(Math.abs(on / CELLS - v / 255), `${name} ${v}`).toBeLessThan(.16); }
  });
  test('every pattern looks different', () => expect(new Set(Object.keys(SCREENS).map(k => tableOf(k).join())).size).toBe(Object.keys(SCREENS).length));
  test('even grain has no clumps: the first spots keep their distance, unlike rough grain', () => {
    const gap = name => { const t = tableOf(name), on = [...t.keys()].filter(i => t[i] < 16); let sum = 0; for (const a of on) sum += Math.min(...on.filter(b => b !== a).map(b => { const dx = Math.abs(a % SIDE - b % SIDE), dy = Math.abs((a / SIDE | 0) - (b / SIDE | 0)); return Math.hypot(Math.min(dx, SIDE - dx), Math.min(dy, SIDE - dy)); })); return sum / on.length; };
    expect(gap('even')).toBeGreaterThan(gap('rough') * 1.4);
  });
  test('picking a pattern does something even with all colors', () => { const make = () => flat(64, 48, (x, y) => [x * 4, y * 5, 120, 255]), a = make().data; for (const k in SCREENS) expect(run(make(), { loScreen: k }).data, k).not.toEqual(a); });
});
describe('blur', () => {
  test('the weights add up to 1 and fall away from the middle', () => { expect(WEIGHTS.reduce((a, b) => a + b)).toBeCloseTo(1); for (let i = 1; i <= REACH; i++) expect(WEIGHTS[REACH + i]).toBeLessThan(WEIGHTS[REACH + i - 1]); });
  test.each(Object.keys(BLURS))('%s leaves one flat color alone', kind => { const p = flat(50, 40, () => [90, 140, 200, 255]); blur(p, kind, 15); for (let i = 0; i < p.data.length; i += 4) for (const [q, v] of [90, 140, 200, 255].entries()) expect(Math.abs(p.data[i + q] - v)).toBeLessThanOrEqual(1); });
  test('two passes match the full two-way sum', () => {
    const make = () => flat(40, 40, (x, y) => { const v = (x * 7 + y * 13) % 23 < 9 ? 230 : 20; return [v, v, v, 255]; }), src = make().data, p = make(); blur(p, 'soft', REACH);
    for (const [x, y] of [[20, 20], [15, 22], [24, 14]]) { let s = 0; for (let j = -REACH; j <= REACH; j++) for (let i = -REACH; i <= REACH; i++) s += src[((y + j) * 40 + x + i) * 4] * WEIGHTS[i + REACH] * WEIGHTS[j + REACH]; expect(Math.abs(p.data[(y * 40 + x) * 4] - s)).toBeLessThan(1.5); }
  });
  test('sideways never moves color up or down; glow only brightens, ink bleed only darkens', () => {
    const rows = flat(30, 30, (x, y) => y & 1 ? [255, 255, 255, 255] : [0, 0, 0, 255]), a = rows.data.slice(); blur(rows, 'side', 10); expect(rows.data).toEqual(a);
    for (const [kind, sign] of [['glow', 1], ['bleed', -1]]) { const p = flat(40, 40, x => x < 20 ? [200, 60, 60, 255] : [30, 90, 220, 255]), was = p.data.slice(); blur(p, kind, 8); let moved = 0; for (let i = 0; i < was.length; i++) { expect((p.data[i] - was[i]) * sign).toBeGreaterThanOrEqual(-1); moved += p.data[i] !== was[i]; } expect(moved).toBeGreaterThan(100); }
  });
  test('on clear film the color under clear spots never leaks out', () => { const p = flat(40, 40, x => x < 20 ? [200, 40, 40, 255] : [0, 255, 0, 0]); blur(p, 'soft', 8, 20, 20, true); for (let x = 0; x < 26; x++) { const i = (20 * 40 + x) * 4; if (p.data[i + 3] > 8) expect(p.data[i + 1]).toBeLessThan(70); } });
});
describe('Lo-fi settings', () => {
  test('are off to begin with and then change nothing', () => { const p = flat(30, 20, (x, y) => [x * 8, y * 9, 77, 255]), a = p.data.slice(); run(p, {}); expect(p.data).toEqual(a); });
  test('few colors really means few', () => { for (const [k, most] of [['four', 4], ['grays', 4], ['ink', 2], ['amber', 2], ['two', 2], ['eight', 8], ['sixteen', 16], ['web', 216], ['crush', 64]]) { expect(LOOKS[k]).toBeTruthy(); const p = run(flat(90, 60, (x, y) => [x * 2.8, y * 4.2, 255 - x * 2, 255]), { loLook: k, loScreen: 'dots' }), s = new Set(); for (let i = 0; i < p.data.length; i += 4) s.add(p.data[i] << 16 | p.data[i + 1] << 8 | p.data[i + 2]); expect(s.size, k).toBeLessThanOrEqual(most); expect(s.size, k).toBeGreaterThan(1); } });
  test('blur under the dots keeps them crisp, over the dots softens them', () => { const count = at => { const p = run(flat(90, 60, x => { const v = x < 45 ? 40 : 210; return [v, v, v, 255]; }), { loLook: 'two', loScreen: 'usual', loBlur: 4, loBlurAt: at }), s = new Set(); for (let i = 0; i < p.data.length; i += 4) s.add(p.data[i]); return s.size; }; expect(count('before')).toBe(2); expect(count('after')).toBeGreaterThan(8); });
  test('never touch the paint itself', () => { const g = new Studio({ w: 200, h: 120, settings: { loScreen: 'dots', loLook: 'two', loBlur: 5 } }); g.setPattern('quilt'); const h = new Studio({ w: 200, h: 120 }); h.setPattern('quilt'); expect(g.page.data).toEqual(h.page.data); });
});
describe('Solid look', () => {
  const noisy = { solid: true, texStrength: 1, bgDots: .4, loScreen: 'dots', loLook: 'full' };
  test('switches every dot and dither off, and gives them back', () => {
    const make = () => flat(40, 30, () => [180, 90, 60, 255]), a = make().data; expect(addDots(make(), { ...DEFAULTS, ...noisy }).data).toEqual(a); expect(addDots(make(), { ...DEFAULTS, ...noisy, solid: false }).data).not.toEqual(a);
  });
  test('few colors without dithering are flat areas', () => { const p = run(flat(40, 30, () => [120, 120, 120, 255]), { loLook: 'two' }); expect(new Set(p.data).size).toBeLessThanOrEqual(4); for (let i = 4; i < p.data.length; i++) expect(p.data[i]).toBe(p.data[i % 4]); });
  test('new explosions get plain pieces', () => { const g = new Studio({ w: 200, h: 120, settings: { solid: true } }); g.adv.blast.weave = 'mixed'; expect(g.blastControls).toMatchObject({ weave: 'plain', dither: 0 }); g.settings.solid = false; expect(g.blastControls.weave).toBe('mixed'); });
});

describe('Apply to the picture', () => {
  const make = () => { const g = new Studio({ w: 200, h: 140, settings: { loLook: 'two', loScreen: 'dots' } }); g.setPattern('quilt'); return g; };
  test('nothing changes until you apply; one Undo takes it back', () => { const g = make(), a = g.page.data.slice(); g.settings.loBlur = 8; expect(g.page.data).toEqual(a); g.settings.loBlur = 0; expect(g.treat()).toBe(true); expect(new Set(new Uint32Array(g.page.data.buffer)).size).toBe(2); g.undo(); expect(g.page.data).toEqual(a); });
  test('with everything off it does nothing', () => { const g = new Studio({ w: 80, h: 60 }), n = g.undoStack.length; expect(g.treat()).toBe(false); expect(g.undoStack.length).toBe(n); });
  test('stays inside a selection', () => { const g = make(), a = g.page.data.slice(); g.setTool('select'); g.opts.select.how = 'rect'; g.down(20, 20); g.move(90, 90); g.up(); g.treat(); for (const [x, y, same] of [[150, 100, true], [5, 5, true]]) { const i = (y * 200 + x) * 4; expect([...g.page.data.slice(i, i + 4)]).toEqual([...a.slice(i, i + 4)]); } expect(g.page.data).not.toEqual(a); });
  test('placed stickers keep their look when the settings change', () => { const g = make(), it = g.addSticker('fish'), a = g.itemBitmap(it); g.setShape(null, 'corners', 3); g.setShape('fish', 'round', 0); expect(g.itemBitmap(it)).toBe(a); const next = g.addSticker('fish'); expect(next.geo).toMatchObject({ corners: 3, round: 0 }); expect(g.itemBitmap(next).data).not.toEqual(a.data); });
});
