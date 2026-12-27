import { describe, expect, test } from 'vitest';
import { buildBlast, GROUPS, inPage, MODES, normalOf, paintBlast, pose } from '../src/blast.js';
import { Studio } from '../src/game.js';
import { finish } from '../src/autopilot.js';
import { LEVELS, parseLevel } from '../src/levels.js';
import { C } from '../src/colors.js';
import { flood } from '../src/raster.js';
import { drawStarter } from '../src/starter.js';
import { Page } from '../src/raster.js';
import { centroid } from '../src/math.js';

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]), modes = Object.keys(MODES);
const picture = o => { const g = new Studio({ w: 300, h: 200, ...o }); g.setPattern('quilt'); return g; };

describe.each(modes)('%s', mode => {
  test('at time 0 the pieces are exactly the picture, with no cracks', () => { const g = picture(), out = new Page(300, 200), b = buildBlast({ mode, w: 300, h: 200, x: 90, y: 70, seed: 4 }); out.data.fill(255); paintBlast(out, b, 0, g.page); let bad = 0; for (let i = 0; i < out.data.length; i++) if (out.data[i] !== g.page.data[i]) bad++; expect(bad).toBe(0); });
  test('the pieces cover the page once', () => { const b = buildBlast({ mode, w: 300, h: 200, x: 90, y: 70, seed: 4 }); expect(b.pieces.filter(p => !p.star && !p.extra && !p.copy).reduce((s, p) => { const c = inPage(p.pts.map(q => [q[0] + p.cx, q[1] + p.cy]), 300, 200); return s + (c.length > 2 ? centroid(c)[2] : 0); }, 0) / 60000).toBeCloseTo(1, 2); });
  test('left alone, it wipes the page, and one Undo brings the picture back', () => { const g = picture(), before = g.page.data.slice(); g.setTool('blast'); g.opts.blast.mode = mode; g.adv.blast.after = 'go'; g.down(100, 80); g.up(); for (let i = 0; i < 2000 && g.blast; i++) g.tick(1 / 60); expect(g.blast).toBe(null); expect(g.page.data.every(v => v === 255)).toBe(true); g.undo(); expect(same(before, g.page.data)).toBe(true); });
  test('freeze, paint on it, play, stop: the painting is untouched', () => {
    const g = picture(), before = g.page.data.slice(); g.setTool('blast'); g.opts.blast.mode = mode; g.down(150, 100); g.up(); while (g.blast.t < g.blast.b.end * .4) g.tick(1 / 60); g.down(1, 1); g.up();
    expect(g.live).toBeTruthy(); expect(same(before, g.page.data)).toBe(false); expect(g.page.data.some(v => v !== 255)).toBe(true);
    g.setTool('draw'); g.color = [1, 2, 3]; g.down(20, 20); g.move(280, 180); g.up(); const painted = g.page.data.slice();
    g.play(); expect(g.moving.over.data.some(v => v)).toBe(true); expect(g.moving.t).toBeCloseTo(g.live.t); const seen = new Set(); for (let i = 0; i < 200; i++) { g.tick(1 / 60); seen.add(g.moving.t.toFixed(2)); } expect(seen.size).toBeGreaterThan(20); g.stop();
    expect(same(painted, g.page.data)).toBe(true); g.undo(); g.undo(); expect(same(before, g.page.data)).toBe(true);
  });
  test('the slider only shows a moment until it is let go', () => {
    const g = picture(); g.explode(150, 100, mode, 3); g.blast.t = .4; g.freeze(); const still = g.page.data.slice(), n = g.undoStack.length; g.slide(.7);
    expect(g.moving.t).toBe(.7); expect(same(still, g.page.data)).toBe(true); g.land(); expect(g.moving).toBe(null); expect(g.live.t).toBe(.7); const landed = g.page.data.slice(); g.scrub(.7); expect(same(landed, g.page.data)).toBe(true); expect(g.undoStack.length).toBe(n);
    g.slide(.5); g.undo(); expect(g.sliding).toBe(null); g.redo(); expect(g.live.t).toBe(.5);
  });
  test('slide, keep going, freeze again: still one Undo', () => { const g = picture(), before = g.page.data.slice(), n = g.undoStack.length; g.explode(150, 100, mode, 3); for (let i = 0; i < 40; i++) g.tick(1 / 60); g.freeze(); const a = g.page.data.slice(), t = g.live.t; g.scrub(t * 1.5); g.scrub(t); expect(same(a, g.page.data)).toBe(true); g.resume(); for (let i = 0; i < 10; i++) g.tick(1 / 60); g.freeze(); expect(g.undoStack.length).toBe(n + 1); g.undo(); expect(same(before, g.page.data)).toBe(true); });
});
test('pieces launch within 75 degrees of up, at 70 to 180 units/s', () => { for (const mode of modes) for (const p of buildBlast({ mode, w: 720, h: 480, x: 300, y: 200 }).pieces) if (!p.star && !p.extra) { const v = Math.hypot(p.vx, p.vy); expect(v).toBeGreaterThan(69.9); expect(v).toBeLessThan(180.1); expect(Math.atan2(Math.abs(p.vx), -p.vy) * 180 / Math.PI).toBeLessThan(75.01); } });
test('the same recipe always gives the same explosion', () => { const a = buildBlast({ mode: 'glass', w: 300, h: 200, x: 50, y: 60, seed: 8 }), b = buildBlast({ mode: 'glass', w: 300, h: 200, x: 50, y: 60, seed: 8 }); a.pieces.forEach((p, i) => expect(pose(a, p, .9)?.x).toBe(pose(b, b.pieces[i], .9)?.x)); });
test('freeze switch off: tapping does not stop it', () => { const g = picture({ settings: { freeze: false } }); g.explode(100, 100, 'bricks', 1); g.tick(.05); g.down(10, 10); expect(g.blast).toBeTruthy(); });
test('explosions can be stacked', () => { const g = picture(); for (const m of modes) { g.explode(120, 90, m, 5); for (let i = 0; i < 20; i++) g.tick(1 / 60); g.freeze(); } expect(g.undoStack.length).toBe(modes.length + 1); });

// The autopilot colors every page, blows it up, freezes it, plays it, wipes it.
describe.each([['wide', 480, 200], ['desktop', 360, 230], ['phone', 200, 360]])('%s window', (_, w, h) => {
  test.each(LEVELS.map((l, i) => [l.name, l, modes[(i * 5 + w) % modes.length]]))('%s can be finished', (_, level, mode) => {
    const g = new Studio({ w, h, calm: false }); let cheers = 0; g.on('finished', () => cheers++); g.setBlast(mode); g.adv.blast.after = 'go'; const r = finish(g, level, mode);
    expect(r.colored).toBe(true); expect(cheers).toBe(1); expect(r.steady).toBe(true); expect(r.blank).toBe(true); expect(g.page.data.length).toBe(w * h * 4);
  });
  test.each(LEVELS.map(l => [l.name, l]))('%s has no leaks', (_, level) => { const p = new Page(w, h), regions = drawStarter(p, level); let sum = 0; for (const r of regions) { const { count } = flood(p, ...r.seed); expect(Math.abs(count / r.area - 1), r.letter).toBeLessThan(.12); sum += count; } expect(sum).toBeLessThan(w * h); });
});
test('every letter in a starter has a color, rows are equal', () => { for (const l of LEVELS) { const p = parseLevel(l); for (const r of p.grid) { expect(r.length, l.name).toBe(p.w); for (const c of r) expect(C[l.colors[c]], l.name + ' ' + c).toBeTruthy(); } } });

test('big rings only ever move outward, and an inner ring never catches an outer one', () => {
  const b = buildBlast({ mode: 'rings', w: 720, h: 480, x: 300, y: 200 }), far = p => Math.hypot(p.cx - 300, p.cy - 200), ring = b.pieces.filter((_, i) => i % 5 === 0).sort((a, c) => far(a) - far(c));
  for (let t = 0; t < b.end; t += .05) { let last = 0; for (const p of ring) { const s = pose(b, p, t); if (!s) continue; const d = Math.hypot(s.x - 300, s.y - 200); expect(d).toBeGreaterThan(far(p) - 1e-6); expect(d).toBeGreaterThan(last - 1); last = d; } }
});
test('a growing ring has no cracks between its blocks', () => { const w = 300, h = 200, src = new Page(w, h), out = new Page(w, h), b = buildBlast({ mode: 'rings', w, h, x: 150, y: 100 }); src.data.fill(0); for (let i = 3; i < src.data.length; i += 4) src.data[i] = 255; const b1 = { ...b, pieces: b.pieces.filter(p => Math.round(Math.hypot(p.cx - 150, p.cy - 100) / (27 * b.u) - .5) === 3) }; const t = b1.pieces[0].delay + .5; paintBlast(out, b1, t, src); const r = Math.hypot(b1.pieces[0].cx - 150, b1.pieces[0].cy - 100) * Math.exp(1.5 * .25); let light = 0, seen = 0; for (let a = 0; a < 6.28; a += .01) { const x = Math.floor(150 + r * Math.cos(a)), y = Math.floor(100 + r * Math.sin(a)); if (x < 0 || y < 0 || x >= w || y >= h) continue; seen++; if (out.data[(y * w + x) * 4] > 3) light++; } expect(seen).toBeGreaterThan(300); expect(light).toBe(0); });
// A layer that may have holes is painted in full, so it shows what the shortcut must give.
test.each(Object.keys(MODES).filter(m => MODES[m].stars))('%s: leaving out what later shapes cover changes nothing', mode => {
  const w = 300, h = 200, data = new Uint8ClampedArray(w * h * 4).map((_, i) => i % 4 === 3 ? 255 : i * 7 + (i / 1200 | 0) * 5);
  for (const own of [{}, { feather: 0 }, { feather: .4, edge: 'dots', glass: 'shift' }, { glass: 'poster', swirl: .5, meet: 'multiply', by: .6 }]) for (const t of [.3, .5, .7]) {
    const [a, b] = [false, true].map(see => { const out = { w, h, data: new Uint8ClampedArray(w * h * 4).fill(255) }, q = buildBlast({ mode, w, h, x: 110, y: 90, seed: 4, ctl: { ...normalOf(mode), ...own } }); paintBlast(out, q, q.end * t, { w, h, data, see }); return out.data; });
    expect(Buffer.compare(Buffer.from(a.buffer), Buffer.from(b.buffer))).toBe(0);
  }
});

test.each(GROUPS.retro[1])('1998 style, %s: starts in full color, moves in choppy steps and keeps hard edges', mode => {
  const g = picture(), b = buildBlast({ mode, w: 300, h: 200, x: 150, y: 100, seed: 4, ctl: normalOf(mode) }), at = t => { const out = new Page(300, 200); out.data.fill(255); paintBlast(out, b, t, g.page); return out.data; }, light = d => d.reduce((a, v) => a + v, 0) / d.length;
  expect(light(at(.09)) - light(g.page.data)).toBeLessThan(2.5); expect(same(at(.6), at(.65))).toBe(true); expect(same(at(.6), at(.7))).toBe(false); for (const p of b.pieces) for (const t of [.3, .8, 1.3]) { const s = pose(b, p, t); if (s) expect(s.alpha).toBe(1); }
});
