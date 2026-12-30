import { expect, test } from 'vitest';
import { ADV } from '../src/config.js';
import { Studio } from '../src/game.js';
import { MODES } from '../src/blast.js';
import { cleanPresets, hasPresets, nameOf, put, roll, same, take } from '../src/presets.js';

const make = t => { const g = new Studio({ w: 160, h: 120 }); g.setTool(t); return g; }, tools = Object.keys(ADV).filter(hasPresets);
const others = (g, t) => JSON.stringify([g.color, g.color2, g.colorMode, Object.entries(g.adv).filter(q => q[0] !== t), Object.entries(g.opts).filter(q => q[0] !== t), Object.entries(g.size).filter(q => q[0] !== t)]);

test('painting tools have presets, and the ones that work on the picture do not', () => { expect(tools).toHaveLength(11); for (const t of ['select', 'grab', 'text']) expect(hasPresets(t)).toBe(false); });
test.each(tools)('%s: a roll changes only that tool and can be taken back', t => {
  const g = make(t), was = take(g), rest = others(g, t); let changed = 0;
  for (let i = 0; i < 80; i++) {
    roll(g); changed += !same(take(g), was); expect(others(g, t)).toBe(rest); expect(g.size[t] ?? null).toBe(was.size); expect(nameOf(t, take(g))).toBeTruthy();
    for (const [k, , , a, b] of ADV[t]) { const v = g.adv[t][k]; if (typeof a === 'object') expect(Object.hasOwn(a, v), k + ' ' + v).toBe(true); else { expect(v, k).toBeGreaterThanOrEqual(a); expect(v, k).toBeLessThanOrEqual(b); } }
    const saved = JSON.parse(JSON.stringify({ [t]: [take(g)] })); expect(same(cleanPresets(saved)[t][0], take(g))).toBe(true);
  }
  expect(changed).toBeGreaterThan(60); put(g, was); expect(same(take(g), was)).toBe(true);
});
test('every rolled setup paints', () => { for (const t of tools) for (let i = 0; i < 12; i++) { const g = make(t); g.page.data.fill(120); roll(g); g.down(40, 40); g.move(90, 70); g.move(120, 80); g.up(); for (let n = 0; n < 20; n++) g.tick(1 / 30); } });
test('a recalled setup brings back kind, size and controls', () => {
  const g = make('blast'), k = Object.keys(MODES).at(-1); g.setBlast(k); g.adv.blast.force = 2; g.adv.blast.pixel = 1.5; const p = take(g); g.setBlast('firecracker'); g.adv.blast.force = .5; put(g, p); expect([g.opts.blast.mode, g.adv.blast.force, g.adv.blast.pixel]).toEqual([k, 2, 1.5]);
  g.setTool('brush'); g.size.brush = 5; const q = take(g); g.size.brush = 1; put(g, q); expect(g.size.brush).toBe(5);
});
test('a preset does not carry the layers of another picture', () => { const g = make('blast'); g.opts.blast.reach = 'all'; const p = take(g); g.opts.blast.reach = 'layer'; put(g, p); expect(g.opts.blast.reach).toBe('layer'); });
test('a stamp remembers its shape', () => { const g = make('stamp'); g.setShape('fish', 'line', 2.5); const p = take(g); g.setShape('fish', 'line', 1.2); put(g, p); expect(g.shapeOf('fish').line).toBe(2.5); });
test('old or broken presets do no harm', () => {
  expect(cleanPresets(null).brush).toEqual([]); expect(cleanPresets({ brush: [{ opts: { kind: 'gone' }, adv: {} }, null, 7] }).brush).toEqual([]);
  const [p] = cleanPresets({ brush: [{ opts: { kind: 'house', tip: 'round', words: '' }, size: 3, adv: { amount: 999 } }] }).brush; expect(p.adv.amount).toBe(1); expect(p.adv.copies).toBe(1);
});
