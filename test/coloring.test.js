import { expect, test } from 'vitest';
import { Studio } from '../src/game.js';
import { LEVELS } from '../src/levels.js';
import { colorPage } from '../src/autopilot.js';

const page = (g, reach = 'layer') => { g.setTool('mix'); g.opts.mix = { mode: 'mega', kind: 'coloring', reach }; g.down(5, 5); g.up(); };
const at = (d, w, x, y) => [...d.slice((y * w + x) * 4, (y * w + x) * 4 + 3)];
const paint = (g, x0, y0, x1, y1, c) => { const d = g.page.data; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.set([...c, 255], (y * g.w + x) * 4); };

test('a coloring page is white areas between lines that do not leak', () => {
  const g = new Studio({ w: 300, h: 240 }); paint(g, 0, 0, 300, 240, [40, 150, 255]); paint(g, 80, 60, 220, 180, [255, 200, 40]); page(g);
  const d = g.page.data; expect(at(d, 300, 150, 120)).toEqual([255, 255, 255]); expect(at(d, 300, 20, 20)).toEqual([255, 255, 255]); expect(Math.min(...Array.from({ length: 12 }, (_, i) => at(d, 300, 74 + i, 120)[0]))).toBeLessThan(80);
  g.setTool('fill'); g.opts.fill.kind = 'solid'; g.color = [255, 0, 0]; g.down(150, 120); g.up(); expect(at(g.page.data, 300, 150, 120)).toEqual([255, 0, 0]); expect(at(g.page.data, 300, 20, 20)).toEqual([255, 255, 255]);
});
test('an empty page stays empty, and an empty layer stays clear', () => {
  const g = new Studio({ w: 200, h: 150 }); page(g); expect(g.page.data.every(v => v === 255)).toBe(true); g.addLayer(); page(g); expect(g.page.data.every(v => v === 0)).toBe(true);
});
test('on all layers it reads the finished picture once, and one undo brings everything back', () => {
  const g = new Studio({ w: 300, h: 240 }); g.starter(LEVELS[3]); for (const _ of colorPage(g)); const was = g.layers.map(l => l.page.data.slice()); page(g, 'all');
  expect(g.layers[1].page.data.every(v => v === 0)).toBe(true); expect(g.layers[0].page.data.some(v => v < 60)).toBe(true); g.undo(); g.layers.forEach((l, i) => expect(l.page.data).toEqual(was[i]));
});
