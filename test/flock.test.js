import { expect, test } from 'vitest';
import { buildBlast, pose } from '../src/blast.js';

test('the two wings of a bird stay joined, whatever the sliders say', () => {
  for (const ctl of [{}, { force: 2, vtime: 1, vlife: 1 }, { gravity: 1, wind: 1 }]) {
    const b = buildBlast({ mode: 'flock', w: 300, h: 200, x: 120, y: 90, ctl }), pairs = b.pieces.filter(p => p.twin); expect(pairs.length).toBeGreaterThan(20);
    // Where each wing thinks the body is: undo its own offset.
    const body = (p, t) => { const s = pose(b, p, t); if (!s) return null; const x = p.wing[0] * s.sx, y = p.wing[1] * s.sy, c = Math.cos(s.rot), n = Math.sin(s.rot); return [s.x - x * c + y * n, s.y - x * n - y * c]; };
    for (const p of pairs) for (const t of [.2, .7, 1.4]) { const one = body(p, t), two = body(p.twin, t); expect(!one).toBe(!two); if (one) expect(Math.hypot(one[0] - two[0], one[1] - two[1])).toBeLessThan(1e-6); }
  }
});
