import { describe, expect, test } from 'vitest';
import { Studio } from '../src/game.js';

const make = () => new Studio({ w: 240, h: 160, settings: { grain: false } }), drag = (g, ...p) => { g.down(...p[0]); p.slice(1).forEach(q => g.move(...q)); g.up(); g.settle(); };
const alpha = g => g.page.data.filter((_, i) => i % 4 === 3);
// New words in the middle of the page, in squashed letters.
const write = g => { g.setTool('text'); Object.assign(g.opts.text, { font: 'Archivo', weight: 800, size: 60, bold: true, italic: false, underline: false, align: 'center' }); Object.assign(g.adv.text, { tall: .5, spacing: 0, leading: .9, outline: 0, shadow: 0 }); g.addText(...g.center); };

describe('textures inside words', () => {
  test('words become a locked, selected layer; paint, mixers and fills stay inside the letters', () => {
    const g = make(); g.setPattern('quilt'); const paper = g.layers[0].page.data.slice(); write(g); g.itemToLayer(); expect(g.items.length).toBe(0); expect(g.layers.length).toBe(2); expect(g.layer.lock).toBe(true); expect(g.picked).toBeTruthy(); const a = alpha(g), n = a.filter(v => v > 0).length; expect(n).toBeGreaterThan(100);
    for (const sel of [true, false]) { if (!sel) g.unpick(); for (const run of [() => { g.setTool('brush'); g.size.brush = 7; g.color = [20, 90, 200]; drag(g, [10, 80], [230, 80]); }, () => { g.setTool('fill'); g.color = [220, 60, 60]; const i = a.findIndex(v => v > 250); drag(g, [i % 240, i / 240 | 0]); }, () => { g.setTool('mix'); g.opts.mix = { mode: 'mega', kind: 'opposite', reach: 'layer' }; drag(g, [50, 50]); }]) { const before = g.page.data.slice(); run(); expect(alpha(g).every((v, i) => a[i] ? true : v === 0)).toBe(true); expect(g.page.data).not.toEqual(before); } }
    expect(g.layers[0].page.data).toEqual(paper); for (let i = 0; i < 12 && g.layers.length > 1; i++) g.undo(); expect(g.items.length).toBe(1);
  });
  test('an explosion inside the letters keeps out of the rest', () => { const g = make(); write(g); g.itemToLayer(); const a = alpha(g); g.explode(120, 80, 'bullseye', 3); g.blast.t = 1; g.freeze(); expect(alpha(g).every((v, i) => a[i] || !v)).toBe(true); });
  test('the lock lets an eraser through', () => { const g = make(); write(g); g.itemToLayer(); g.unpick(); g.setTool('erase'); g.size.erase = 7; const n = alpha(g).filter(v => v).length; drag(g, [20, 80], [220, 80]); expect(alpha(g).filter(v => v).length).toBeLessThan(n); });
  test('soft edges keep their softness when painted over', () => { const g = make(); g.addLayer(); for (let x = 60; x < 120; x++) for (let y = 60; y < 100; y++) g.page.data.set([200, 40, 40, x < 90 ? 90 : 255], (y * 240 + x) * 4); g.setLayer(g.active, { lock: true }); g.setTool('draw'); g.size.draw = 7; g.opts.draw.medium = 'marker'; g.color = [10, 200, 60]; drag(g, [40, 80], [200, 80]); const i = (80 * 240 + 70) * 4; expect(g.page.data[i + 3]).toBe(90); expect(g.page.data[i + 1]).toBeGreaterThan(150); expect(g.page.data[(80 * 240 + 130) * 4 + 3]).toBe(0); });
});
test('a sticker\'s shape can be selected without touching it', () => { const g = make(); g.setTool('grab'); g.addSticker('star', null, 120, 80); g.pickItem(); expect(g.items.length).toBe(1); expect(g.picked.mask[80 * 240 + 120]).toBeGreaterThan(200); expect(g.picked.mask[0]).toBe(0); });
test('words too wide for the page get smaller letters and land inside it', () => { const g = make(); write(g); const it = g.sel; it.text = 'A LONG LINE OF WORDS THAT GOES ON'; g.layoutText(it); expect(it.w).toBeGreaterThan(240); g.fitText(it); expect(it.size).toBeLessThan(60); expect(it.w).toBeLessThanOrEqual(240); expect(it.x - it.w / 2).toBeGreaterThanOrEqual(0); expect(it.x + it.w / 2).toBeLessThanOrEqual(240); const n = it.size; g.fitText(it); expect(it.size).toBe(n); });
