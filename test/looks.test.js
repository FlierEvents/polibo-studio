import { describe, expect, it } from 'vitest';
import { buildBlast, MODES, paintBlast, splitUp } from '../src/blast.js';
import { ADV, LOFI, SECTIONS } from '../src/config.js';
import { centroid, rng, voronoi } from '../src/math.js';
import { addDots } from '../src/patterns.js';
import { Page } from '../src/raster.js';
import { WEAVE_NAMES, weaveAt } from '../src/weaves.js';

const area = p => centroid(p)[2], sum = l => l.reduce((a, p) => a + area(p), 0);
describe('debris', () => {
  it('every way of splitting still fills the page exactly, with convex parts', () => {
    const r = rng(3), cells = voronoi(Array.from({ length: 60 }, () => [r() * 700, r() * 480]), 700, 480);
    for (const shape of ['mixed', 'chunks', 'splinters', 'wedges', 'crumbs']) {
      const parts = splitUp(cells, shape, 1, rng(9)); expect(sum(parts), shape).toBeCloseTo(700 * 480, 1); if (shape !== 'chunks') expect(parts.length).toBeGreaterThan(cells.length * 1.5);
      for (const p of parts) { let l = 0, q = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length], c = p[(i + 2) % p.length], z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (z > 1e-6) l++; if (z < -1e-6) q++; }); expect(Math.min(l, q), shape).toBe(0); }
    }
  });
  it('the default mix has long, thin, small and big pieces and many surfaces', () => {
    const b = buildBlast({ mode: 'firecracker', w: 720, h: 480, x: 360, y: 240, seed: 4 }), long = b.pieces.map(p => { const w = p.pts.map(q => Math.hypot(...q)); return Math.max(...w) ** 2 / (p.r * p.r); });
    expect(long.filter(v => v > 1.6).length).toBeGreaterThan(20); expect(long.filter(v => v < .7).length).toBeGreaterThan(20); expect(new Set(b.pieces.map(p => p.weave)).size).toBe(WEAVE_NAMES.length);
  });
  it('surfaces only appear once a piece has left', () => {
    const src = new Page(200, 140), out = new Page(200, 140); for (let i = 0; i < src.data.length; i += 4) src.data.set([200, 120, 60, 255], i);
    for (const mode in MODES) { if (MODES[mode].stars) continue; paintBlast(out, buildBlast({ mode, w: 200, h: 140, x: 90, y: 60, ctl: { weave: 'checks' } }), 0, src); expect(out.data.every((v, i) => v === src.data[i]), mode).toBe(true); }
  });
  it('surface marks cover some but never all of a piece', () => { for (const k in weaveAt) { let n = 0; for (let y = -20; y < 20; y += .5) for (let x = -20; x < 20; x += .5) n += weaveAt[k](x, y) > 0; const s = n / 6400; if (WEAVE_NAMES[k] === 'plain') expect(s).toBe(0); else { expect(s, WEAVE_NAMES[k]).toBeGreaterThan(.1); expect(s, WEAVE_NAMES[k]).toBeLessThan(.7); } } });
});
describe('dots', () => {
  const T = { texStyle: 'dots', texSize: 1, texStrength: .3 }, flat = c => { const p = new Page(12, 8); for (let i = 0; i < p.data.length; i += 4) p.data.set([...c, 255], i); return p; };
  it('one square in every two by two, in straight rows, and always opaque', () => { for (const texSize of [1, 2]) { const p = addDots(flat([200, 90, 60]), { ...T, texSize }); for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) { const i = (y * 12 + x) * 4; expect(p.data[i] < 200).toBe(!(x / texSize & 1) && !(y / texSize & 1)); expect(p.data[i + 3]).toBe(255); } } });
  it('dark on light, light on dark, and none on white paper', () => { expect(addDots(flat([150, 150, 150]), T).data[0]).toBeLessThan(150); expect(addDots(flat([20, 20, 20]), T).data[0]).toBeGreaterThan(20); expect(addDots(flat([255, 255, 255]), T).data.every(v => v === 255)).toBe(true); });
});
describe('the control table', () => {
  it('names every group and every key that exists', () => { for (const t in ADV) { expect(SECTIONS[t], t).toBeTruthy(); const keys = ADV[t].map(c => c[0]); for (const [, list] of SECTIONS[t]) for (const k of list) expect(keys, t + '.' + k).toContain(k); } });
  it('explosions start with no lo-fi effect at all', () => { const d = Object.fromEntries(ADV.blast.map(c => [c[0], c[2]])); expect([d.pixel, d.look, d.chunk, d.fps, d.scan]).toEqual([0, 'full', 0, 0, 0]); expect(LOFI.every(k => k in d)).toBe(true); });
});
