import { describe, expect, it } from 'vitest';
import { Studio } from '../src/game.js';
import { BLENDS } from '../src/blend.js';
import { composite, maskAt, MOST_LAYERS, pixelAt } from '../src/layers.js';
import { MODES } from '../src/blast.js';
import { MEDIA, SMEAR } from '../src/brushes.js';
import { MEGA, MINI } from '../src/mixers.js';
import { LEVELS } from '../src/levels.js';
import { pack, unpack } from '../src/storage.js';

const RED = [200, 40, 40], BLUE = [30, 60, 200], make = (o = {}) => { const g = new Studio({ w: 180, h: 120, ...o }); g.u = .8; g.opts.draw.medium = 'marker'; return g; };
const flood = (g, id, c, a = 255, f = () => true) => { const d = g.layers.find(l => l.id === id).page.data; for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (f(x, y)) d.set([...c, a], (y * g.w + x) * 4); };
const near = (a, b, by = 12) => a.forEach((v, i) => expect(Math.abs(v - b[i]), a + ' and ' + b).toBeLessThanOrEqual(by));      // the marker is not quite opaque
const at = (g, x, y) => pixelAt(g.layers, y * g.w + x).map(Math.round), own = (g, x, y) => [...g.page.data.slice((y * g.w + x) * 4, (y * g.w + x) * 4 + 4)];
const line = (g, y = 60) => { g.down(20, y); for (let x = 30; x <= 160; x += 10) g.move(x, y); g.up(); }, all = g => g.composite().data;

describe('looking down through the stack', () => {
  it('agrees with the formula worked out one pixel at a time', () => {
    const g = make(), r = g.rng || Math.random; for (let i = 0; i < 4; i++) g.addLayer();
    g.layers.forEach((l, i) => { for (let j = 0; j < l.page.data.length; j++) if (i || j % 4 < 3) l.page.data[j] = (j * 7919 + i * 104729) % 256; });
    Object.keys(BLENDS).forEach((b, n) => { const l = g.layers[1 + n % 4]; l.blend = b; l.opacity = .3 + .07 * n; }); g.layers[2].mask = { id: 1, by: 'bright', flip: true }; g.layers[3].visible = false; g.layers[4].mask = { id: g.layers[3].id, by: 'shape', flip: false };
    const c = composite(g.layers, g.w, g.h); for (let i = 0; i < g.w * g.h; i += 97) pixelAt(g.layers, i).forEach((v, k) => expect(Math.abs(v - c[i * 4 + k])).toBeLessThanOrEqual(3));
  });
  it('masks read shape, light and dark, and flip to the exact opposite', () => {
    const d = [255, 255, 255, 128]; expect(maskAt(d, 0, { by: 'shape' })).toBeCloseTo(.502, 2); expect(maskAt(d, 0, { by: 'bright' })).toBeCloseTo(.502, 2); expect(maskAt(d, 0, { by: 'dark' })).toBeCloseTo(0, 5);
    for (const by of ['shape', 'bright', 'dark']) expect(maskAt([90, 10, 200, 77], 0, { by }) + maskAt([90, 10, 200, 77], 0, { by, flip: true })).toBeCloseTo(1, 9);
  });
  it('a hidden layer still works as a mask', () => {
    const g = make(), a = g.addLayer().id, b = g.addLayer().id; flood(g, a, RED); flood(g, b, [0, 0, 0], 255, x => x < 90); g.setLayer(b, { visible: false }); g.setLayer(a, { mask: { id: b, by: 'shape', flip: false } });
    expect(at(g, 20, 20)).toEqual(RED); expect(at(g, 150, 20)).toEqual([255, 255, 255]); g.setLayer(a, { mask: { id: b, by: 'shape', flip: true } }); expect(at(g, 20, 20)).toEqual([255, 255, 255]); expect(at(g, 150, 20)).toEqual(RED);
  });
  it('merging down keeps the picture, for every blend mode and with a mask', () => {
    for (const blend in BLENDS) { const g = make(), a = g.addLayer().id; flood(g, 1, [180, 150, 90]); flood(g, a, BLUE, 160, (x, y) => (x + y) % 3); g.setLayer(a, { blend, opacity: .7, mask: { id: 1, by: 'bright', flip: false } }); const was = all(g); g.mergeDown(); expect(g.layers.length).toBe(1); all(g).forEach((v, i) => { if (Math.abs(v - was[i]) > 1) throw new Error(blend + ' changed'); }); }
  });
});

describe('tools on clear film', () => {
  it('drawing leaves the rest clear, and the eraser takes paint away again', () => {
    const g = make(); g.addLayer(); g.color = RED; g.size.draw = 5; line(g); near(own(g, 90, 60), [...RED, 255]); expect(own(g, 90, 10)[3]).toBe(0);
    g.setTool('erase'); g.size.erase = 5; line(g); expect(own(g, 90, 60)[3]).toBeLessThan(5); near(at(g, 90, 60), [255, 255, 255]);
  });
  it('soft edges never pick up a dark fringe from the clear spots', () => {
    for (const run of [g => { g.setTool('smear'); g.size.smear = 5; }, ...Object.keys(SMEAR).map(k => g => { g.setTool('smear'); g.opts.smear.kind = k; g.color = [250, 240, 90]; }), ...Object.keys(MINI).filter(k => !/shade|dark|ink|neg|inv/.test(k)).slice(0, 4).map(k => g => { g.setTool('mix'); g.opts.mix = { mode: 'mini', kind: k, reach: 'layer' }; })]) {
      const g = make(); g.addLayer(); flood(g, g.active, [250, 240, 90], 255, (x, y) => x > 60 && x < 110 && y > 40 && y < 80); run(g); const name = g.tool + (g.opts.smear.kind || '') + g.opts.mix.kind; line(g);
      const d = g.page.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40 && d[i] < 150) throw new Error(`${name} went dark: ${d.slice(i, i + 4)}`);
    }
  });
  it('every pencil and whole-page mixer runs on film and leaves the paper alone', () => {
    const g = make(); flood(g, 1, [240, 230, 200]); g.addLayer(); const paper = g.layers[0].page.data.slice();
    for (const k in MEDIA) { g.setTool('draw'); g.opts.draw.medium = k; line(g, 30); expect(g.page.data.some((v, i) => i % 4 === 3 && v > 0), k).toBe(true); }
    g.setTool('mix'); for (const k in MEGA) { g.opts.mix = { mode: 'mega', kind: k, reach: 'layer' }; g.down(50, 50); g.up(); } expect(g.layers[0].page.data).toEqual(paper);
  });
  it('fill finds outlines on another layer and pours underneath them', () => {
    const g = make(), ink = g.addLayer().id; flood(g, ink, [20, 20, 20], 255, (x, y) => { const r = Math.hypot(x - 90, y - 60); return r > 30 && r < 35; }); g.pickLayer(1); g.setTool('fill'); g.color = RED; g.down(90, 60); g.up();
    expect(at(g, 90, 60)).toEqual(RED); expect(own(g, 90 + 28, 60).slice(0, 3)).toEqual(RED); expect(at(g, 10, 10)).toEqual([255, 255, 255]); expect(g.layers[1].page.data[(60 * 180 + 90) * 4 + 3]).toBe(0);
  });
  it('scissors can put the piece on a new layer, cut or copied, as one step', () => {
    for (const keep of [false, true]) for (const picked of [false, true]) {
      const g = make(); flood(g, g.addLayer().id, BLUE); const from = g.active, was = all(g); if (picked) g.setPicked(new Uint8Array(g.w * g.h).fill(255)); g.setTool('cut'); Object.assign(g.opts.cut, { shape: 'rect', keep, to: 'layer' }); g.down(20, 20); g.move(70, 70); g.up();
      expect(g.items.length).toBe(0); expect(g.layers.length).toBe(3); expect(g.layers.indexOf(g.layer)).toBe(2); near(own(g, 45, 45), [...BLUE, 255], 1); expect(own(g, 120, 45)[3]).toBe(0); expect(all(g)).toEqual(was);
      const hole = () => g.layers.find(l => l.id === from).page.data[(45 * g.w + 45) * 4 + 3]; expect(hole()).toBe(keep ? 255 : 0); g.undo(); expect(g.layers.length).toBe(2); expect(g.active).toBe(from); expect(hole()).toBe(255); g.redo(); expect(g.layers.length).toBe(3); expect(hole()).toBe(keep ? 255 : 0);
    }
  });
  it('with no room for another layer the piece is a sticker', () => { const g = make(); while (g.addLayer()); flood(g, g.active, BLUE); g.setTool('cut'); Object.assign(g.opts.cut, { shape: 'rect', to: 'layer' }); g.opts.grab.what = 'layer'; g.down(20, 20); g.move(70, 70); g.up(); expect(g.items.length).toBe(1); expect(g.sel).toBeTruthy(); expect(g.opts.grab.what).toBe('things'); });
  it('what was cut or copied can be pasted on a new layer, where it came from', () => {
    const g = make(); flood(g, 1, BLUE, 255, x => x < 90); const was = all(g); g.setTool('cut'); g.opts.cut.shape = 'rect'; g.down(20, 20); g.move(70, 70); g.up(); g.copyItem(true); expect(g.items.length).toBe(0); g.pasteLayer(); expect(g.layers.length).toBe(2); expect(g.items.length).toBe(0); expect(all(g)).toEqual(was); g.undo(); expect(g.layers.length).toBe(1);
  });
  it('scissors lift paint off film and leave a clear hole', () => {
    const g = make(); g.addLayer(); flood(g, g.active, BLUE, 255, x => x < 100); g.setTool('cut'); g.opts.cut.shape = 'rect'; g.down(20, 20); g.move(70, 70); g.up(); expect(own(g, 45, 45)[3]).toBe(0); expect(g.items.length).toBe(1);
    g.undo(); expect(own(g, 45, 45)).toEqual([...BLUE, 255]);
  });
});

describe('painting with a hidden layer', () => {
  it('lays down that layer spot by spot, with any brush, and nothing else', () => {
    const g = make(), pic = g.addLayer().id; for (let y = 0; y < 120; y++) for (let x = 0; x < 180; x++) g.page.data.set([x, y * 2, 90, 255], (y * 180 + x) * 4);
    g.setLayer(pic, { visible: false }); g.pickLayer(1); g.setTool('draw'); g.size.draw = 5; g.paintWith(pic); line(g);
    near(at(g, 90, 60), [90, 120, 90]); near(at(g, 140, 60), [140, 120, 90]); expect(at(g, 90, 10)).toEqual([255, 255, 255]);
    g.undo(); expect(at(g, 90, 60)).toEqual([255, 255, 255]); g.redo(); near(at(g, 90, 60), [90, 120, 90]);
    g.paintWith(pic); expect(g.ink).toBe(null);
  });
  it('the opposite of the picture is exactly 255 minus what is on screen', () => {
    const g = make(); flood(g, 1, [200, 100, 30]); g.setTool('draw'); g.size.draw = 5; g.paintWith('not'); line(g); near(at(g, 90, 60), [55, 155, 225]); expect(at(g, 90, 10)).toEqual([200, 100, 30]);
  });
  it('is put down when its layer goes away', () => { const g = make(), a = g.addLayer().id; g.pickLayer(1); g.paintWith(a); g.deleteLayer(a); expect(g.ink).toBe(null); line(g); });
});

describe('undo knows about layers', () => {
  it('walks every layer action back and forward again', () => {
    const g = make(), seen = [], state = () => JSON.stringify([g.layers.map(({ page, ...l }) => [l, [...page.data].reduce((a, v, i) => (a * 31 + v + i) % 1e9, 7)]), g.active]);
    const acts = [() => line(g), () => g.addLayer(), () => { g.color = RED; line(g, 40); }, () => g.addLayer(true), () => g.setLayer(g.active, { blend: 'multiply' }), () => g.setLayer(g.active, { mask: { id: 1, by: 'dark', flip: true } }), () => g.shiftLayer(-1), () => g.swapPaint(), () => g.mergeDown(), () => g.addLayer(), () => g.deleteLayer(), () => g.setLayer(1, { visible: false })];
    seen.push(state()); for (const f of acts) { f(); seen.push(state()); }
    for (let i = seen.length - 2; i >= 0; i--) { g.undo(); expect(state(), 'undo ' + i).toBe(seen[i]); } g.guy = false; for (let i = 1; i < seen.length; i++) { g.redo(); expect(state(), 'redo ' + i).toBe(seen[i]); }
  });
  it('a dragged slider is one step', () => { const g = make(); const n = g.undoStack.length; for (let i = 9; i > 3; i--) g.setLayer(1, { opacity: i / 10 }, false); g.setLayer(1, { opacity: .3 }); expect(g.undoStack.length).toBe(n + 1); g.undo(); expect(g.layers[0].opacity).toBe(1); });
  it('the paper can neither be deleted nor moved, and there is a limit', () => { const g = make(); g.deleteLayer(1); g.shiftLayer(1); expect(g.layers.length).toBe(1); for (let i = 0; i < 12; i++) g.addLayer(); expect(g.layers.length).toBe(MOST_LAYERS); expect(g.layers[0].page.solid).toBe(true); });
});

const bang = (g, mode, t = .7) => { g.setTool('blast'); g.explode(90, 60, mode, 5); while (g.blast && g.blast.t < t) g.tick(1 / 60); g.freeze(); };
describe('explosions and layers', () => {
  it('blow up one layer and show the one behind through the gaps', () => {
    const g = make(); flood(g, 1, RED); g.addLayer(); flood(g, g.active, BLUE); bang(g, 'firecracker', 1);
    const d = all(g); let red = 0, blue = 0; for (let i = 0; i < d.length; i += 4) { if (Math.abs(d[i] - 200) < 3 && d[i + 2] < 45) red++; if (d[i + 2] > 100 && d[i] < 60) blue++; } expect(red).toBeGreaterThan(500); expect(blue).toBeGreaterThan(500);
    expect(g.layers[0].page.data[0]).toBe(200); g.undo(); expect(at(g, 90, 60)).toEqual(BLUE);
  });
  it('run to the end, every kind leaves a clear layer over untouched paper', () => {
    for (const mode in MODES) { const g = make(); g.setBlast(mode); g.adv.blast.after = 'go'; flood(g, 1, RED); g.addLayer(); flood(g, g.active, BLUE, 255, x => x > 40); g.setTool('blast'); g.explode(90, 60, mode, 5); while (g.blast) g.tick(1 / 20); const d = g.page.data; let left = 0; for (let i = 3; i < d.length; i += 4) left += d[i] > 0; expect(left, mode).toBe(0); expect(at(g, 90, 60)).toEqual(RED); }
  }, 60000);
  it('on an empty layer a copy of the picture goes off, and the layers below stay whole', () => {
    for (const [mode, as] of [['firecracker', 'paint'], ['popart', 'paint'], ['drips', 'paint'], ['firecracker', 'window']]) {
      const g = make(); flood(g, 1, RED, 255, (x, y) => y < 60); if (as === 'window') { flood(g, g.addLayer().id, BLUE); g.setLayer(g.active, { visible: false }); } const top = g.addLayer().id, paper = g.layers[0].page.data.slice(), was = all(g); g.opts.blast.as = as; bang(g, mode, .5);
      expect(g.layers[0].page.data, mode).toEqual(paper); expect(all(g), mode + as).not.toEqual(was); expect(g.active).toBe(top); if (as === 'paint') expect(g.page.data.some((v, i) => i % 4 === 3 && v)).toBe(true);
      g.undo(); expect(all(g)).toEqual(was); expect(g.page.data.every(v => v === 0)).toBe(true);
    }
  });
  it('on an empty layer the stickers go off too', () => { const g = make(); flood(g, 1, RED); g.addLayer(); g.addSticker('fish', null, 90, 60); bang(g, 'firecracker', .5); expect(g.items.length).toBe(0); g.undo(); expect(g.items.length).toBe(1); });
  it('on an empty layer with a selection, only the selected part goes off', () => {
    for (const within of ['in', 'out']) { const g = make(); flood(g, 1, RED); g.addLayer(); g.setPicked(new Uint8Array(g.w * g.h).map((_, i) => i % g.w < 60 ? 255 : 0)); g.opts.blast.within = within; bang(g, 'firecracker', .05); expect(own(g, 170, 60)[3], within).toBe(0); expect(g.page.data.some((v, i) => i % 4 === 3 && v), within).toBe(true); }
  });
  it('all layers together stay apart as layers, and one undo brings all back', () => {
    const g = make(); flood(g, 1, RED); g.addLayer(); flood(g, g.active, BLUE, 255, x => x > 90); const was = all(g); g.opts.blast.reach = 'all'; bang(g, 'glass'); expect(g.live.parts.length).toBe(2); expect(all(g)).not.toEqual(was); g.undo(); expect(all(g)).toEqual(was);
  });
  it('as a mask: the picture stays whole and the hidden layer shows through the pieces', () => {
    for (const mode of ['firecracker', 'glass', 'popart', 'neon']) for (const as of ['window', 'uncover']) {
      const g = make(); flood(g, 1, RED); const x = g.addLayer().id; flood(g, x, BLUE); g.setLayer(x, { visible: false }); g.pickLayer(1); g.opts.blast.as = as; bang(g, mode, .9);
      const d = all(g); let blue = 0, red = 0; for (let i = 0; i < d.length; i += 4) { blue += d[i + 2] > 120; red += d[i] > 150; } expect(blue, mode + as).toBeGreaterThan(100); expect(red, mode + as).toBeGreaterThan(100);
      expect(g.layers[0].page.data[0]).toBe(200); expect(g.layers.find(l => l.id === x).mask.flip).toBe(as === 'uncover');
      const n = g.live.t; g.scrub(.2); g.scrub(n); g.resume(); while (g.blast) g.tick(1 / 20); expect(at(g, 90, 60), mode + as + ' end').toEqual(as === 'uncover' ? BLUE : RED);
      g.undo(); expect(g.layers.length).toBe(2); expect(at(g, 90, 60)).toEqual(RED); g.guy = false; g.redo(); expect(g.layers.length).toBe(3);
    }
  });
  it('a mask flies in Play too', () => { const g = make(); flood(g, 1, RED); flood(g, g.addLayer().id, BLUE); g.pickLayer(1); g.opts.blast.as = 'window'; bang(g, 'glass'); g.play(); g.tick(.1); expect(g.moving.parts[0].id).toBe(g.layers.find(l => l.burst).id); expect(g.moving.t).toBeLessThan(g.live.t); g.stop(); });
});

describe('coloring pages and files', () => {
  it('lines lie on their own layer, and the paper below starts white', () => { const g = make({ w: 300, h: 200 }); g.starter(LEVELS[0]); expect(g.layers.map(l => l.name)).toEqual(['Paper', 'Lines']); expect(g.layers[0].page.data.every(v => v === 255)).toBe(true); expect(all(g).some(v => v < 60)).toBe(true); expect(g.active).toBe(1); });
  it('a saved picture comes back with layers, masks and a live explosion', () => {
    const g = make(); flood(g, 1, RED); const a = g.addLayer().id; flood(g, a, BLUE, 255, x => x > 60); g.setLayer(a, { blend: 'multiply', opacity: .8 }); g.pickLayer(1); g.opts.blast.as = 'window'; bang(g, 'glass'); const was = all(g), h = make({ w: 60, h: 60 }); unpack(h, structuredClone(pack(g)));
    expect(all(h)).toEqual(was); expect(h.layers.length).toBe(3); h.play(); h.tick(.05); expect(h.moving).toBeTruthy(); h.stop(); h.addLayer(); expect(new Set(h.layers.map(l => l.id)).size).toBe(4);
  });
  it('a file from before layers opens as paper', () => { const g = make(); unpack(g, { v: 1, w: 50, h: 40, page: new Uint8ClampedArray(8000).fill(90), items: [], edited: {}, live: null }); expect(g.layers.length).toBe(1); expect(g.page.data[0]).toBe(90); expect(g.page.solid).toBe(true); });
});
