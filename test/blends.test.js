import { describe, expect, test } from 'vitest';
import { backOf, buildBlast, dither, GROUPS, MODES, normalOf, pose, refit, SKINS } from '../src/blast.js';
import { BLAST_DEFAULTS, LOFI, SECTIONS, ADV } from '../src/config.js';
import { Studio } from '../src/game.js';

const make = (o = {}) => new Studio({ w: 240, h: 160, settings: { texStyle: 'none' }, seed: 3, ...o });
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const frozen = (mode, ctl = {}, at = .5) => { const g = make(); g.setPattern('petals'); g.setBlast(mode); Object.assign(g.adv.blast, ctl); g.explode(120, 80, mode, 5); g.blast.t = g.blast.b.end * at; g.freeze(); return g; };

describe('dithered pieces', () => {
  test('white and black stay clean, a gray keeps its brightness, and only few shades are used', () => {
    for (let skin = 1; skin < SKINS.length; skin++) for (const steps of [2, 4]) { const ctl = { skinCell: 1, skinSteps: steps, skinBy: 1 }, at = v => { let sum = 0; const s = new Set(); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const c = dither([v, v, v], x + .5, y + .5, skin, ctl, 1)[0]; sum += c; s.add(Math.round(c)); } return [sum / 1024, s]; };
      expect(at(255)[0]).toBe(255); expect(at(0)[0]).toBe(0); expect(Math.abs(at(100)[0] - 100), SKINS[skin]).toBeLessThan(33); expect(at(100)[1].size).toBe(2); }
  });
  test.each(GROUPS.lofi[1])('%s is dithered by default, and can be switched off', mode => { expect(normalOf(mode).skin).not.toBe('off'); expect(same(frozen(mode).page.data, frozen(mode, { skin: 'off' }).page.data)).toBe(false); });
  test('ordinary explosions stay smooth', () => { const soft = GROUPS.all[1].filter(m => !GROUPS.lofi[1].includes(m) && !GROUPS.blends[1].includes(m) && !GROUPS.melts[1].includes(m) && !MODES[m].sheet); expect(soft.length).toBeGreaterThan(25); for (const m of soft) expect(normalOf(m), m).toEqual(BLAST_DEFAULTS); });
});
describe('melt and blend', () => {
  test.each(GROUPS.melts[1])('%s is smooth, keeps to its picture, and runs out', mode => { const n = normalOf(mode); expect(n.skin).toBe('off'); if (n.echo === 'stay') { expect(n.echoEnd).toBe('fade'); expect(n.meet).not.toBe('normal'); } const a = frozen(mode, {}, .4).page.data, b = frozen(mode, {}, .7).page.data; expect(same(a, b)).toBe(false); });
  test('a fading echo gets paler and is gone before the end', () => { const b = buildBlast({ mode: 'inkrun', w: 240, h: 160, x: 120, y: 80, ctl: normalOf('inkrun') }), p = b.pieces.find(q => q.fade); let last = 2; for (let i = 0; i < 40; i++) { const s = pose(b, p, b.end * i / 40), v = s ? s.alpha : 0; expect(v).toBeLessThanOrEqual(last); last = v; } expect(last).toBeLessThan(.05); });
});
describe('lo-fi blends', () => {
  test.each(GROUPS.blends[1])('%s: every control it owns does something', mode => {
    const base = frozen(mode, {}, .55).page.data; for (const [k, v] of [['skin', 'off'], ['skinCell', 6], ['skinSteps', 7], ['skinBy', .3], ['echo', 'no'], ['echoLast', .2], ['echoCell', 30], ['meet', 'normal'], ['by', .3]]) expect(same(base, frozen(mode, { [k]: v }, .55).page.data), k).toBe(false);
  });
  test.each(GROUPS.all[1].filter(m => m === 'dissolve' || MODES[m].own?.order))('%s can leave in another order', m => expect(same(frozen(m).page.data, frozen(m, { order: 'slant' }).page.data)).toBe(false));
  test.each(['pixelrain', 'mosaic', 'glitch', 'inverse', 'plates', 'trails', 'interlace', 'dotscreen', 'blocksmear'])('%s: jerkiness matters', m => expect(same(frozen(m, {}, .62).page.data, frozen(m, { jerk: 3 }, .62).page.data)).toBe(false));
  test('the picture that stays behind only ever thins out, and is gone at the end', () => { const b = buildBlast({ mode: 'bricks', w: 240, h: 160, x: 120, y: 80, ctl: { echo: 'stay', echoLast: 1 } }), n = t => b.pieces.filter(p => p.echo && pose(b, p, t)).length; let last = Infinity; expect(n(0)).toBe(b.pieces.filter(p => p.echo).length); for (let i = 0; i <= 40; i++) { const k = n(b.end * i / 40); expect(k).toBeLessThanOrEqual(last); last = k; } expect(last).toBe(0); });
  test('Negative wave never blinks: a square turns once', () => { const b = buildBlast({ mode: 'negative', w: 240, h: 160, x: 120, y: 80, ctl: normalOf('negative') }); for (const p of b.pieces.filter(q => !q.echo).slice(0, 40)) { let was = 2, turns = 0, on = false; for (let t = 0; t < b.end; t += .01) { const s = pose(b, p, t); if (!s) break; if (s.moved !== on) { turns++; on = s.moved; } expect(s.sx).toBeLessThanOrEqual(was); was = s.sx; } expect(turns).toBeLessThanOrEqual(1); } });
  test('on clear film the stay-behind picture is blended as solid color', () => { const g = make(); g.setPattern('quilt'); g.addLayer(); const src = { w: 2, h: 1, see: true, under: new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]), data: new Uint8ClampedArray([200, 0, 0, 255, 9, 9, 9, 0]) }; const b = buildBlast({ mode: 'bricks', w: 240, h: 160, x: 1, y: 1, ctl: { echo: 'stay' } }); expect([...backOf(b, src, true)]).toEqual([200, 0, 0, 255, 40, 50, 60, 255]); });
});
describe('controls that know the mode', () => {
  test('resting controls follow the mode, moved ones stay', () => { const g = make(); g.adv.blast.meet = 'screen'; g.setBlast('plates'); expect(g.adv.blast).toMatchObject({ meet: 'screen', skin: 'dots', echo: 'stay' }); g.setBlast('firecracker'); expect(g.adv.blast).toEqual({ ...BLAST_DEFAULTS, meet: 'screen' }); });
  test('there and back changes nothing, for every pair', () => { for (const a in MODES) for (const b in MODES) expect(refit(refit(normalOf(a), a, b), b, a)).toEqual(normalOf(a)); });
  test('every control sits in exactly one group', () => { const all = SECTIONS.blast.flatMap(s => s[1]); expect(new Set(all).size).toBe(all.length); expect([...all].sort()).toEqual(ADV.blast.map(c => c[0]).sort()); for (const k of LOFI) expect(all).toContain(k); });
  test('Solid look keeps the pieces plain', () => { const g = make({ settings: { solid: true } }); g.setBlast('mosaic'); expect(g.blastControls.skin).toBe('off'); });
});
