import { describe, expect, test } from 'vitest';
import { backOf, buildBlast, dither, GROUPS, MODES, normalOf, pose, SKINS } from '../src/blast.js';
import { BLAST_DEFAULTS, FINE_CUT, LOFI, NEEDS, SECTIONS, ADV } from '../src/config.js';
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
  test('ordinary explosions stay smooth', () => { const soft = GROUPS.all[1].filter(m => !GROUPS.lofi[1].includes(m) && !GROUPS.blends[1].includes(m) && !GROUPS.melts[1].includes(m) && !GROUPS.retro[1].includes(m) && m !== 'sparkler' && !MODES[m].sheet); expect(soft.length).toBeGreaterThan(25); for (const m of soft) expect(normalOf(m), m).toEqual(BLAST_DEFAULTS); });
});
describe('melt and blend', () => {
  test.each(GROUPS.melts[1])('%s is smooth, keeps to its picture, and runs out', mode => { const n = normalOf(mode); expect(n.skin).toBe('off'); if (n.echo === 'stay') { expect(n.echoEnd).toBe('fade'); expect(n.meet).not.toBe('normal'); } const a = frozen(mode, {}, .4).page.data, b = frozen(mode, {}, .7).page.data; expect(same(a, b)).toBe(false); });
  test('a fading echo gets paler and is gone before the end', () => { const b = buildBlast({ mode: 'inkrun', w: 240, h: 160, x: 120, y: 80, ctl: normalOf('inkrun') }), p = b.pieces.find(q => q.echo); let last = 2; for (let i = 0; i < 40; i++) { const s = pose(b, p, b.end * i / 40), v = s ? s.alpha : 0; expect(v).toBeLessThanOrEqual(last); last = v; } expect(last).toBeLessThan(.05); });
});
describe('lo-fi blends', () => {
  test('the picture behind thins out in small dots until none are left', () => { const b = buildBlast({ mode: 'inverse', w: 240, h: 160, x: 120, y: 80, ctl: normalOf('inverse') }), p = b.pieces.find(q => q.echo); let last = 2; for (let i = 0; i < 40; i++) { const v = pose(b, p, b.end * i / 40)?.alpha ?? 0; expect(v).toBeLessThanOrEqual(last); last = v; } expect(last).toBeLessThan(.2); expect(b.pieces.filter(q => q.echo)).toHaveLength(1); });
  test.each(GROUPS.blends[1])('%s: every control it owns does something', mode => {
    const base = frozen(mode, {}, .55).page.data; for (const [k, v] of [['skin', 'off'], ['skinCell', 1], ['skinSteps', 7], ['skinBy', .3], ['echo', 'no'], ['echoLast', .2], ['echoEnd', 'fade'], ['echoScreen', 'slant'], ['meet', 'normal'], ['by', .3]]) expect(same(base, frozen(mode, { [k]: v }, .55).page.data), k).toBe(false);
  });
  test.each(GROUPS.all[1].filter(m => m === 'dissolve' || MODES[m].own?.order))('%s can leave in another order', m => expect(same(frozen(m).page.data, frozen(m, { order: 'slant' }).page.data)).toBe(false));
  test.each(['pixelrain', 'mosaic', 'glitch', 'inverse', 'plates', 'trails', 'interlace', 'dotscreen', 'blocksmear'])('%s: jerkiness matters', m => expect(same(frozen(m, {}, .62).page.data, frozen(m, { jerk: 3 }, .62).page.data)).toBe(false));
  test('the picture that stays behind only ever thins out, and is gone at the end', () => { const b = buildBlast({ mode: 'bricks', w: 240, h: 160, x: 120, y: 80, ctl: { echo: 'stay', echoLast: 1 } }), n = t => b.pieces.filter(p => p.echo && pose(b, p, t)).length; let last = Infinity; expect(n(0)).toBe(b.pieces.filter(p => p.echo).length); for (let i = 0; i <= 40; i++) { const k = n(b.end * i / 40); expect(k).toBeLessThanOrEqual(last); last = k; } expect(last).toBe(0); });
  test('Negative wave never blinks: a square turns once', () => { const b = buildBlast({ mode: 'negative', w: 240, h: 160, x: 120, y: 80, ctl: normalOf('negative') }); for (const p of b.pieces.filter(q => !q.echo).slice(0, 40)) { let was = 2, turns = 0, on = false; for (let t = 0; t < b.end; t += .01) { const s = pose(b, p, t); if (!s) break; if (s.moved !== on) { turns++; on = s.moved; } expect(s.sx).toBeLessThanOrEqual(was); was = s.sx; } expect(turns).toBeLessThanOrEqual(1); } });
  test('on clear film the stay-behind picture is blended as solid color', () => { const g = make(); g.setPattern('quilt'); g.addLayer(); const src = { w: 2, h: 1, see: true, under: new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]), data: new Uint8ClampedArray([200, 0, 0, 255, 9, 9, 9, 0]) }; const b = buildBlast({ mode: 'bricks', w: 240, h: 160, x: 1, y: 1, ctl: { echo: 'stay' } }); expect([...backOf(b, src, true)]).toEqual([200, 0, 0, 255, 40, 50, 60, 255]); });
});
describe('size and color of pixels and drips', () => {
  const built = (mode, ctl, o = {}) => buildBlast({ mode, w: 600, h: 480, x: 300, y: 200, seed: 5, ctl: { ...normalOf(mode), ...ctl }, ...o }), own = b => b.pieces.filter(p => !p.echo && !p.extra && !p.star), area = p => { let a = 0; p.pts.forEach((q, i) => { const r = p.pts[(i + 1) % p.pts.length]; a += q[0] * r[1] - q[1] * r[0]; }); return Math.abs(a) / 2; };
  const even = FINE_CUT.filter(m => { const g = make(); g.setTool('blast'); g.setBlast(m); return NEEDS.blast.mixed(g) && !MODES[m].strands; });
  test('every pixel and drip explosion has the detail control, unless it is one whole sheet or loose rubble', () => { for (const k of ['lofi', 'blends', 'melts']) for (const m of GROUPS[k][1]) expect(FINE_CUT.includes(m), m).toBe(!['stir', 'lava', 'exposure', 'zoomtrail'].includes(m)); });
  test.each(FINE_CUT.filter(m => !MODES[m].strands))('%s: more detail means more and smaller pieces, still covering the page once', m => {
    const n = [.25, 1, 4].map(detail => own(built(m, { detail }))); expect(n[0].length).toBeLessThan(n[1].length); expect(n[1].length).toBeLessThan(n[2].length); const copies = m === 'trails' ? 3 : 1;
    for (const l of n) expect(l.reduce((s, p) => s + area(p), 0) / (600 * 480 * copies)).toBeCloseTo(1, 2);
  });
  test.each(even)('%s: mixed sizes differ, and still cover the page once', m => {
    const l = own(built(m, { mixed: 1 })), a = l.map(area), copies = m === 'trails' ? 3 : 1; expect(a.reduce((s, v) => s + v, 0) / (600 * 480 * copies)).toBeCloseTo(1, 2); a.sort((p, q) => p - q); expect(a.at(-2) / a[a.length >> 2]).toBeGreaterThan(3);
  });
  test('the finest cut of the biggest page stays drawable', () => { for (const m of FINE_CUT) expect(own(buildBlast({ mode: m, w: 3440, h: 1440, x: 900, y: 700, ctl: { ...normalOf(m), detail: 4, mixed: 1, pieces: 2.5 } })).length, m).toBeLessThan(24000); });
  test.each(['pixelpop', 'drips', 'acid', 'plates', 'firecracker'])('%s: each change of color shows, and none of it at 0%', m => { const plain = frozen(m).page.data; for (const k of Object.keys(ADV.blast.find(c => c[0] === 'recolor')[3]).slice(1)) { expect(same(plain, frozen(m, { recolor: k }).page.data), k).toBe(false); expect(same(plain, frozen(m, { recolor: k, recolorBy: 0 }).page.data), k).toBe(true); } });
});
describe('drips', () => {
  test('Color drips: a streak only gets lower, and its top never passes its foot', () => { const m = 'colordrips'; const b = buildBlast({ mode: m, w: 240, h: 160, x: 120, y: 60, ctl: normalOf(m) }); for (const p of b.pieces.slice(0, 80)) { let foot = -1e9; for (let t = p.delay + .01; t < p.delay + p.life; t += .05) { const s = pose(b, p, t); if (!s) break; const low = s.y + p.tall / 2 * s.sy; expect(s.sy).toBeGreaterThanOrEqual(1 - 1e-9); expect(low).toBeGreaterThanOrEqual(foot - 1e-6); foot = low; } } });
  // Neighbours that fall nearly equally far draw a smooth edge; bars that part draw stairs.
  test.each(['drips', 'melt', 'inkrun', 'negmelt', 'acid'])('%s: thin strands, whose ends make a smooth curve even with uneven speed', m => {
    for (const extra of [{}, { vspeed: 1, vtime: .5, vlife: .5 }]) {
      const b = buildBlast({ mode: m, w: 720, h: 480, x: 360, y: 200, ctl: { ...normalOf(m), detail: .6, ...extra } }), l = b.pieces.filter(p => !p.echo), low = l.map(p => { const s = pose(b, p, 1.3); return s ? s.y + 240 * s.sy : null; }).filter(v => v !== null), jumps = low.slice(1).map((v, i) => Math.abs(v - low[i])).sort((a, c) => a - c);
      expect(l.length).toBe(720); expect(jumps[jumps.length >> 1]).toBeLessThan(6); expect(Math.max(...low) - Math.min(...low)).toBeGreaterThan(60);
    }
  });
  test('a change along the way starts from nothing', () => { for (const recolor of ['shift', 'negative']) { const run = (o, at) => frozen('colordrips', { recolor, ...o }, at).page.data; expect(same(run({ along: 'yes' }, .5), run({ along: 'no' }, .5))).toBe(false); let near = 0, all = 0; const plain = run({ recolorBy: 0 }, .12), a = run({ along: 'yes' }, .12), b = run({ along: 'no' }, .12); for (let i = 0; i < plain.length; i++) { near += Math.abs(a[i] - plain[i]); all += Math.abs(b[i] - plain[i]); } expect(near).toBeLessThan(all * .6); } });
});
describe('controls that know the mode', () => {
  test('each explosion has its own controls', () => {
    const g = make(); g.adv.blast.meet = 'screen'; expect(g.controlsFor('plates')).toMatchObject(normalOf('plates')); g.setBlast('plates'); expect(g.adv.blast).toEqual(normalOf('plates'));
    g.adv.blast.force = 2; g.setBlast('firecracker'); expect(g.adv.blast).toEqual({ ...BLAST_DEFAULTS, meet: 'screen' }); g.setBlast('plates'); expect(g.adv.blast).toEqual({ ...normalOf('plates'), force: 2 });
  });
  test('every control sits in exactly one group', () => { const all = SECTIONS.blast.flatMap(s => s[1]); expect(new Set(all).size).toBe(all.length); expect([...all].sort()).toEqual(ADV.blast.map(c => c[0]).sort()); for (const k of LOFI) expect(all).toContain(k); });
  test('Solid look keeps the pieces plain', () => { const g = make({ settings: { solid: true } }); g.setBlast('mosaic'); expect(g.blastControls.skin).toBe('off'); });
});
describe('sparkler', () => {
  const build = (ctl = {}, x = 300) => buildBlast({ mode: 'sparkler', w: 600, h: 480, x, y: 300, seed: 3, ctl: { ...normalOf('sparkler'), ...ctl } }), sparks = b => b.pieces.filter(p => p.extra), tiles = b => b.pieces.filter(p => !p.extra);
  test('the sparks go up, and the picture goes little by little', () => {
    const b = build(), up = sparks(b).filter(p => p.life > .5 && p.at === undefined); for (const p of up) expect(p.vy).toBeLessThan(0);
    const left = t => tiles(b).filter(p => p.delay + p.life > t).length / tiles(b).length; expect(left(.5)).toBeGreaterThan(.9); expect(left(1.7)).toBeGreaterThan(.3); expect(left(1.7)).toBeLessThan(.95); expect(left(b.end)).toBe(0);
  });
  test('it burns for as long as you say, and the streaks point where they fly', () => {
    for (const burn of [1, 6]) expect(Math.max(...tiles(build({ burn })).map(p => p.delay))).toBeCloseTo(burn, 0);
    const b = build(), p = sparks(b).find(p => p.life > 1 && p.at === undefined), at = t => { const s = pose(b, p, p.delay + t); return [s.x, s.y, s.rot]; }, a = at(.3), c = at(.31); expect(Math.cos(Math.atan2(c[1] - a[1], c[0] - a[0]) - a[2])).toBeGreaterThan(.99);
  });
  test('the picture goes in the order you pick', () => { const when = (eat, f) => { const l = tiles(build({ eat, rough: 0 })).filter(f); return l.reduce((s, p) => s + p.delay, 0) / l.length; }, top = p => p.cy < 100, foot = p => p.cy > 380; expect(when('up', foot)).toBeLessThan(when('up', top)); expect(when('down', top)).toBeLessThan(when('down', foot)); });
  test.each([['sparks', 2], ['fan', 200], ['jets', 4], ['fat', 3], ['tail', 3], ['glint', 0], ['crackle', 1], ['glow', 'rainbow'], ['lift', 1], ['rough', 0], ['burn', 2], ['turn', 90]])('%s shows', (k, v) => expect(same(frozen('sparkler', { [k]: v }).page.data, frozen('sparkler').page.data)).toBe(false));
});
