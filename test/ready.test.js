import { expect, test } from 'vitest';
import { ADV, NEEDS } from '../src/config.js';
import { buildBlast, MODES, paintBlast } from '../src/blast.js';
import { Studio } from '../src/game.js';
import { BRUSHED, PAGED } from '../src/menus.js';
import { BLASTS, BRUSH, PAGE, readyFor, readyNow, rollReady, useReady } from '../src/ready.js';

const W = 240, H = 180;
const make = (t, w = W) => { const g = new Studio({ w, h: H }); g.setTool(t); return g; };
// A colorful page with shapes, so that both recoloring and moving show.
const scene = (d, w = W) => { for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, on = Math.hypot(x % 60 - 30, y % 60 - 30) < 18; d[i] = on ? 210 : 60 + x * 120 / w; d[i + 1] = on ? 90 + y / 2 : 150; d[i + 2] = on ? 50 : 200 - y / 2; d[i + 3] = 255; } };
const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) n += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24; return n / (a.length / 4); };
const fits = (t, k, v) => { const [, , , a, b] = ADV[t].find(c => c[0] === k); return typeof a === 'object' ? Object.hasOwn(a, v) : v >= a && v <= b; };
const distinct = (...views) => { const l = Object.keys(views[0]); for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) expect(Math.max(...views.map(v => differ(v[l[i]], v[l[j]]))), `${l[j]} and ${l[i]} look the same`).toBeGreaterThan(.002); };

test('every explosion and effect has a few presets', () => {
  expect(Object.keys(BLASTS).sort()).toEqual(Object.keys(MODES).sort()); expect(Object.keys(PAGE).sort()).toEqual([...PAGED].sort()); expect(Object.keys(BRUSH).sort()).toEqual([...BRUSHED].sort());
  for (const set of [BLASTS, PAGE, BRUSH]) for (const [k, l] of Object.entries(set)) expect(Object.keys(l).length, k).toBeGreaterThanOrEqual(3);
});
test.each(Object.keys(BLASTS))('explosion %s: presets use controls that work and look different', mode => {
  const g = make('blast'), shots = {}; g.setBlast(mode); const src = { w: W, h: H, data: new Uint8ClampedArray(W * H * 4) }; scene(src.data);
  for (const [name, ctl] of Object.entries(readyFor(g))) {
    useReady(g, name); expect(readyNow(g)).toBe(name);
    for (const [k, v] of Object.entries(BLASTS[mode][name] || {})) { expect(fits('blast', k, v), `${name}: ${k} ${v}`).toBe(true); expect(NEEDS.blast[k]?.(g) ?? true, `${name}: ${k} does nothing here`).toBe(true); }
    const b = buildBlast({ mode, w: W, h: H, x: 110, y: 90, seed: 4, ctl: { ...g.controlsFor(mode), ...ctl } }), out = { w: W, h: H, data: new Uint8ClampedArray(src.data.length) };
    for (let i = 0; i < out.data.length; i += 4) { out.data.set(b.paper, i); out.data[i + 3] = 255; } paintBlast(out, b, MODES[mode].peek || .5, src); shots[name] = out.data;
  }
  distinct(shots);
});
// Seen twice: close up, with as many pixels per unit as a real page, for fine textures; and
// as a whole small page, for mirrors and bends. A difference in either view counts.
test.each([...Object.keys(PAGE).map(k => ['mega', k]), ...Object.keys(BRUSH).map(k => ['mini', k])])('effect %s %s: presets look different', (mode, kind) => {
  const views = [[960, 2], [W, H / 480]].map(([w, u]) => {
    const g = make('mix', w), shots = {}; Object.assign(g.opts.mix, { mode, kind }); g.u = u;
    for (const name of Object.keys(readyFor(g))) {
      useReady(g, name); expect(readyNow(g)).toBe(name); for (const [k, v] of Object.entries(g.adv.mix)) expect(fits('mix', k, v), `${name}: ${k} ${v}`).toBe(true);
      scene(g.page.data, w); g.page.markAll(); g.down(80, 80); if (mode === 'mini') { g.move(110, 95); g.move(140, 90); } g.up(); shots[name] = g.page.data.slice();
    }
    return shots;
  });
  distinct(...views);
});
test('the dice picks a named preset, never the same twice, and keeps the kind', () => {
  for (const t of ['blast', 'mix']) { const g = make(t), was = JSON.stringify(g.opts[t]); let last; for (let i = 0; i < 30; i++) { const k = rollReady(g); expect(k).not.toBe(last); expect(k).not.toBe('Normal'); expect(readyNow(g)).toBe(k); last = k; } expect(JSON.stringify(g.opts[t])).toBe(was); }
});
test('other tools have none', () => { for (const t of ['draw', 'select', 'text']) expect(readyFor(make(t))).toBe(null); });
