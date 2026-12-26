import { expect, test } from 'vitest';
import { GROUPS, MODES } from '../src/blast.js';
import { across, BRUSHED, familyOf, folded, SHARED, BLAST_KIN, BRUSH_KIN, PAGED, PAGE_KIN } from '../src/menus.js';
import { MEGA, MINI } from '../src/mixers.js';

const every = families => Object.values(families).flatMap(f => Object.keys(f[1]));
test('every relative exists and is in one family', () => {
  for (const [families, all] of [[BLAST_KIN, MODES], [BRUSH_KIN, MINI], [PAGE_KIN, MEGA]]) { const l = every(families); expect(new Set(l).size).toBe(l.length); for (const k of l) expect(all[k], k).toBeTruthy(); }
});
test('every explosion and mixer can still be reached', () => {
  const reach = (keys, families) => new Set(folded(keys, families, '').flatMap(q => q.label ? Object.keys(families[familyOf(families, q.key)][1]) : [q.key]));
  expect([...reach(GROUPS.all[1], BLAST_KIN)].sort()).toEqual(Object.keys(MODES).sort());
  expect([...reach(BRUSHED, BRUSH_KIN)].sort()).toEqual(Object.keys(MINI).filter(k => k !== 'smear').sort());
  expect([...reach(PAGED, PAGE_KIN)].sort()).toEqual(Object.keys(MEGA).sort());
});
test('no two buttons in a list say the same', () => {
  for (const [keys, families, name] of [...Object.values(GROUPS).map(g => [g[1], BLAST_KIN, k => MODES[k].label]), [BRUSHED, BRUSH_KIN, k => MINI[k][0]], [PAGED, PAGE_KIN, k => MEGA[k][0]]]) { const l = folded(keys, families, '').map(q => q.label || name(q.key)); expect(new Set(l).size).toBe(l.length); }
});
test('a family shows the relative in use, else the last one used in this list, else its first', () => {
  const of = (keys, now, last) => folded(keys, BLAST_KIN, now, last).find(q => q.label === 'Pixel burst')?.key;
  expect(of(GROUPS.all[1], 'inverse')).toBe('inverse'); expect(of(GROUPS.all[1], 'glass', { burst: 'inverse' })).toBe('inverse'); expect(of(GROUPS.all[1], 'glass')).toBe('pixelpop');
  expect(of(GROUPS.blends[1], 'glass', { burst: 'pixelpop' })).toBe('inverse');
});
test('brush and whole page call the same effect the same, and keep it', () => {
  const name = (k, families, all) => families[familyOf(families, k)]?.[0] || all[k][0];
  for (const [a, b] of Object.entries(SHARED)) { expect(name(a, BRUSH_KIN, MINI)).toBe(name(b, PAGE_KIN, MEGA)); expect(across(a, 'mega')).toBe(b); expect(across(b, 'mini', a)).toBe(a); }
  expect(across('scatter', 'mega')).toBe('mirror'); expect(across('kaleido', 'mini', 'scatter')).toBe('scatter');
});
