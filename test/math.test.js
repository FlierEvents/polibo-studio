import { describe, expect, test } from 'vitest';
import * as M from '../src/math.js';
import { ramp, toOklab, oklab, PALETTE } from '../src/colors.js';

test('mod wraps negatives into range', () => { expect(M.mod(-1, 8)).toBe(7); expect(M.mod(17, 8)).toBe(1); });
test('seeded random repeats and stays in 0..1', () => { const a = M.rng(5), b = M.rng(5); for (let i = 0; i < 500; i++) { const v = a(); expect(v).toBe(b()); expect(v >= 0 && v < 1).toBe(true); } });
test('golden sequence never clumps', () => { const v = Array.from({ length: 100 }, (_, i) => M.golden(i)).sort((a, b) => a - b); for (let i = 1; i < 100; i++) expect(v[i] - v[i - 1]).toBeGreaterThan(.004); });
test('rotation keeps length and undoes itself', () => { const p = M.rotate(3, 4, 1.1), q = M.rotate(...p, -1.1); expect(Math.hypot(...p)).toBeCloseTo(5); expect(q[0]).toBeCloseTo(3); expect(q[1]).toBeCloseTo(4); });
test('segment distance matches brute force', () => {
  const r = M.rng(1); for (let k = 0; k < 200; k++) { const [px, py, ax, ay, bx, by] = Array.from({ length: 6 }, () => r() * 100); let best = 1e9; for (let i = 0; i <= 4000; i++) best = Math.min(best, Math.hypot(px - M.lerp(ax, bx, i / 4000), py - M.lerp(ay, by, i / 4000))); expect(M.segDist(px, py, ax, ay, bx, by)).toBeCloseTo(best, 1); }
});
test('bent line passes under the pointer', () => { const a = [0, 0], b = [100, 0], m = [40, 70]; const p = M.bezier(a, M.bendThrough(a, b, m), b, 32)[16]; expect(p[0]).toBeCloseTo(40); expect(p[1]).toBeCloseTo(70); });
describe('thrown pieces', () => {
  test('formula matches tiny Euler steps', () => { for (const [v0, g, k] of [[-180, 440, .9], [120, 0, .9], [0, 440, .5]]) { let x = 0, v = v0; const dt = 1e-5; for (let i = 0; i < 150000; i++) { v += (g - k * v) * dt; x += v * dt; } expect(M.thrown(v0, g, k, 1.5)).toBeCloseTo(x, 1); } });
  test('no air gives the school formula', () => expect(M.thrown(-100, 440, 0, 1)).toBe(120));
});
describe('Voronoi cells', () => {
  const r = M.rng(3), seeds = Array.from({ length: 80 }, () => [r() * 300, r() * 200]), cells = M.voronoi(seeds, 300, 200);
  test('areas add up to the whole page', () => expect(cells.reduce((s, c) => s + M.centroid(c)[2], 0)).toBeCloseTo(60000, 3));
  test('each point belongs to its nearest seed', () => { for (let i = 0; i < 1000; i++) { const p = [r() * 300, r() * 200]; let n = 0; seeds.forEach((s, j) => { if (Math.hypot(s[0] - p[0], s[1] - p[1]) < Math.hypot(seeds[n][0] - p[0], seeds[n][1] - p[1])) n = j; }); expect(M.inPoly(...p, cells[n])).toBe(true); } });
});
test('centroid of a square', () => expect(M.centroid([[0, 0], [10, 0], [10, 10], [0, 10]])).toEqual([5, 5, 100]));
test('pitch finder hears a buzzy voice, not its overtones', () => { for (const hz of [98, 220, 440, 700]) { const b = Float32Array.from({ length: 2048 }, (_, i) => .5 * Math.sin(M.TAU * hz * i / 44100) + .4 * Math.sin(M.TAU * 3 * hz * i / 44100)); expect(Math.abs(M.pitchOf(b, 44100) / hz - 1)).toBeLessThan(.03); } });
test('twelve semitones double the pitch', () => expect(M.semitone(12) / M.semitone(0)).toBeCloseTo(2));
test('OKLab round trip', () => { for (const c of [[200, 90, 40], [12, 200, 180], [128, 128, 128]]) { const o = oklab(...toOklab(c)); c.forEach((v, i) => expect(Math.abs(v - o[i])).toBeLessThanOrEqual(1)); } });
test('a blend gets lighter evenly', () => { const l = ramp([20, 20, 60], [250, 240, 180]); for (let i = 16; i < 256; i += 16) expect(toOklab([...l.slice(i * 3, i * 3 + 3)])[0]).toBeGreaterThan(toOklab([...l.slice(i * 3 - 48, i * 3 - 45)])[0]); });
test('palette neighbours look clearly different', () => { for (let i = 0; i < 35; i++) { if (i % 12 === 11) continue; const a = toOklab(PALETTE.colors[i]), b = toOklab(PALETTE.colors[i + 1]); expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThan(.035); } });
