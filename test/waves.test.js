import { expect, test } from 'vitest';
import { buildBlast, normalOf } from '../src/blast.js';
import { changed, liquidAt, warp } from '../src/liquid.js';

const at = (mode, t, ctl = {}) => { const b = buildBlast({ mode, w: 300, h: 200, x: 140, y: 90, seed: 6, ctl: { ...normalOf(mode), ...ctl } }); return liquidAt(b, b.pieces.find(p => p.sheet), t * b.end); };
const each = f => { let n = 0, sum = 0; for (let y = 4; y < 200; y += 6) for (let x = 4; x < 300; x += 6) { n++; sum += f(x, y); } return sum / n; };

test('negative waves: in the end about half the page is negative, and nothing is before they arrive', () => {
  const share = t => { const L = at('negwaves', t), o = {}; return each((x, y) => { warp(L, x, y, L.a, o); return changed(L, o.far) > .5 ? 1 : 0; }); };
  expect(share(0)).toBe(0); expect(share(.05)).toBeLessThan(.2); expect(share(.99)).toBeGreaterThan(.35); expect(share(.99)).toBeLessThan(.65);
});
test('jelly bobs hard at first and settles, in its own colors', () => {
  const moved = t => { const L = at('jelly', t), o = {}; expect(L.flow).toBe(0); return each((x, y) => { warp(L, x, y, L.a, o); return Math.hypot(o.x - x, o.y - y); }); };
  const most = Math.max(...[.05, .1, .15, .2, .25].map(moved)); expect(most).toBeGreaterThan(3); expect(moved(.99)).toBeLessThan(most * .8); expect(moved(.99)).toBeGreaterThan(.5);
});
