import { expect, test } from 'vitest';
import { buildBlast, pose } from '../src/blast.js';
import { rotate } from '../src/math.js';

test('a domino tips over its own foot, away from the tap, and the next one follows', () => {
  const b = buildBlast({ mode: 'dominoes', w: 300, h: 200, x: 120, y: 90 }), row = b.pieces.filter(p => p.cy < 26 && p.cx > 120).sort((p, q) => p.cx - q.cx); expect(row.length).toBeGreaterThan(5);
  row.slice(1).forEach((p, i) => expect(p.delay).toBeGreaterThan(row[i].delay));
  for (const p of b.pieces) for (const a of [.1, .4, .9]) { const s = pose(b, p, p.delay + a), f = rotate(...p.foot, s.rot); expect(s.x + f[0]).toBeCloseTo(p.cx + p.foot[0]); expect(s.y + f[1]).toBeCloseTo(p.cy + p.foot[1]); expect(Math.sign(s.rot)).toBe(p.cx < 120 ? -1 : 1); }
});
