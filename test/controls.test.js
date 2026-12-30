import { describe, expect, test } from 'vitest';
import { REAL, WACKY } from '../src/brushes.js';
import { ADV, advDefaults, NEEDS, QUICK, SIZES, sizeOf, STAMP_SIZES } from '../src/config.js';
import { COLOR_MODES, goldenColor, modeLoop, PALETTE, SETS, tune } from '../src/colors.js';
import { buildBlast, GROUPS, MODES, pose } from '../src/blast.js';
import { Studio } from '../src/game.js';
import { roll } from '../src/presets.js';

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const make = (o = {}) => new Studio({ w: 240, h: 160, ...o });
const drag = (g, ...p) => { g.down(...p[0]); p.slice(1).forEach(q => g.move(...q)); g.up(); g.settle(); };
const ink = g => { let n = 0; for (let i = 0; i < g.page.data.length; i += 4) if (g.page.data[i] + g.page.data[i + 1] + g.page.data[i + 2] < 740) n++; return n; };
const hues = g => { const s = new Set(); for (let i = 0; i < g.page.data.length; i += 4) s.add([g.page.data[i] >> 4, g.page.data[i + 1] >> 4, g.page.data[i + 2] >> 4].join()); return s.size; };

describe('explosion controls', () => {
  const sliders = ADV.blast.filter(c => typeof c[3] === 'number'), lists = ADV.blast.filter(c => typeof c[3] === 'object');
  test.each(Object.keys(MODES))('%s survives every slider at both ends, and still ends on clean paper', mode => {
    for (const [k, , , a, b] of sliders) for (const v of [a, b]) {
      const bl = buildBlast({ mode, w: 300, h: 200, x: 100, y: 90, seed: 3, ctl: { [k]: v } }); expect(bl.pieces.length).toBeGreaterThan(0); expect(Number.isFinite(bl.end)).toBe(true);
      for (let i = 0; i <= 12; i++) for (const p of bl.pieces) { const s = pose(bl, p, bl.end * i / 12); if (s && ![s.x, s.y, s.rot, s.sx, s.sy, s.alpha].every(Number.isFinite)) throw new Error(`${k}=${v} gave a bad number`); }
    }
    const g = make(); g.setPattern('quilt'); g.setBlast(mode); g.adv.blast = Object.fromEntries(ADV.blast.map(c => [c[0], typeof c[3] === 'number' ? c[4] : Object.keys(c[3]).at(-1)])); g.explode(100, 80, mode, 4);
    for (let i = 0; i < 4000 && g.blast; i++) g.tick(.1); expect(g.blast).toBe(null); expect([...g.page.data.slice(0, 3)]).toEqual([20, 20, 22]); expect(new Set(g.page.data).size).toBeLessThan(4);
  });
  test('every piece color choice changes a frozen explosion, and none moves a piece', () => {
    for (const mode of Object.keys(MODES)) { const run = c => { const g = make(); g.setPattern('quilt'); g.setBlast(mode); g.adv.blast.color = c; g.explode(100, 80, mode, 4); g.blast.t = g.blast.b.end * .45; const at = g.blast.b.pieces.map(p => pose(g.blast.b, p, 1)?.x); g.freeze(); return [g.page.data, at]; }, [plain, at] = run('picture');
      for (const c of Object.keys(lists[0][3]).slice(1)) { const [d, b] = run(c); expect(same(plain, d), mode + ' ' + c).toBe(false); expect(b).toEqual(at); } }
  });
  test('controls leave a frozen explosion alone until you ask, and that is a step of its own', () => {
    const g = make(); g.setPattern('quilt'); const start = g.page.data.slice(); g.explode(100, 80, 'bricks', 4); g.blast.t = .8; g.freeze(); const plain = g.page.data.slice(), n = g.undoStack.length;
    Object.assign(g.adv.blast, { color: 'rainbow', swirl: 1, meet: 'multiply' }); g.settings.solid = true; g.settings.loScreen = 'dots'; g.emit('change'); expect(same(plain, g.page.data)).toBe(true);
    expect(g.retune()).toBe(true); expect(same(plain, g.page.data)).toBe(false); expect(g.undoStack.length).toBe(n + 1); g.undo(); expect(same(plain, g.page.data)).toBe(true); g.undo(); expect(same(start, g.page.data)).toBe(true); g.redo(); expect(same(plain, g.page.data)).toBe(true);
  });
  test('retuning after painting on top does nothing', () => { const g = make(); g.setPattern('quilt'); g.explode(100, 80, 'bricks', 4); g.blast.t = .5; g.freeze(); g.setTool('draw'); drag(g, [10, 10], [200, 100]); const p = g.page.data.slice(); g.adv.blast.force = 3; g.retune(); expect(same(p, g.page.data)).toBe(true); });
  test('bouncing pieces never go through the floor', () => { const b = buildBlast({ mode: 'bounce', w: 300, h: 200, x: 100, y: 90 }); for (let t = 0; t < b.end; t += .02) for (const p of b.pieces) { const s = pose(b, p, t); if (s) expect(s.y).toBeLessThanOrEqual(Math.max(p.cy, 200 - p.r * .4) + 1e-6); } });
  test('every mode is in a group besides All', () => { const g = new Set(Object.entries(GROUPS).filter(e => e[0] !== 'all').flatMap(e => e[1][1])); for (const m in MODES) expect(g.has(m), m).toBe(true); for (const m of g) expect(MODES[m], m).toBeTruthy(); });
});
describe('other tools', () => {
  const setups = { draw: () => {}, brush: g => { g.opts.brush.kind = 'drips'; }, spray: g => { g.size.spray = 5; }, fill: g => { g.opts.fill = { kind: 'mono', pattern: 'bricks' }; }, stamp: () => {}, erase: g => g.setPattern('quilt') };
  const live = { fill: ['opacity', 'scale', 'angle'] };
  for (const [tool, prep] of Object.entries(setups)) for (const [k, , def, a, b] of ADV[tool]) if (!['cycle', 'tint', 'meet', 'by', 'pull'].includes(k) && (!live[tool] || live[tool].includes(k))) test(`${tool}: ${k} does something and undoes`, () => {
    const run = v => { const g = make({ seed: 4 }); prep(g); if (['tturn', 'thin', 'follow', 'lay', 'gap', 'tvary', 'strew'].includes(k)) { g.opts[tool].tip = 'arrow'; if (tool === 'brush') g.opts.brush.kind = 'house'; } g.setTool(tool); const before = g.page.data.slice(); g.adv[tool][k] = v; drag(g, [50, 50], [90, 53], [120, 62], [150, 50], [190, 70]); const out = g.page.data.slice(); g.undo(); expect(same(before, g.page.data)).toBe(true); return out; };
    expect(same(run(def), run(k === 'follow' ? 'no' : k === 'lay' ? 'line' : def === b ? a : k === 'angle' ? 45 : b))).toBe(false);
  });
  for (const mode of ['mini', 'mega']) for (const kind of mode === 'mini' ? ['twirl', 'smear', 'scatter', 'blur'] : ['ripple', 'twist', 'wobble', 'many', 'frosted', 'hue']) test(`${mode} ${kind}: strength matters`, () => { const run = v => { const g = make(); g.setPattern('quilt'); g.tool = 'mix'; g.opts.mix = { mode, kind }; g.adv.mix.strength = v; drag(g, [60, 80], [140, 80]); return g.page.data; }; expect(same(run(1), run(3))).toBe(false); });
  test('two copies are mirror twins', () => { const g = make(); g.settings.grain = false; g.adv.draw.copies = 2; g.opts.draw.medium = 'marker'; drag(g, [30, 40], [80, 90]); for (let y = 0; y < 160; y++) for (let x = 0; x < 120; x++) expect(Math.abs(g.page.data[(y * 240 + x) * 4] - g.page.data[(y * 240 + 239 - x) * 4])).toBeLessThan(3); });
  test('a steady hand ignores small shakes', () => { const g = make(); g.adv.draw.steady = 20; g.down(100, 80); for (let i = 0; i < 30; i++) g.move(100 + (i % 2 ? 3 : -3), 80); expect(g.stroke.pts.length).toBe(2); g.up(); });
  test('cutting out a soft selection leaves a soft edge and nothing breaks', () => { const g = make(); g.setPattern('quilt'); g.tool = 'select'; g.opts.select.how = 'rect'; g.adv.select.soft = 20; drag(g, [40, 40], [120, 100]); g.usePicked('move'); const a = g.items[0].bmp.data.filter((_, i) => i % 4 === 3); expect(a.some(v => v > 20 && v < 235)).toBe(true); expect(Math.max(...a)).toBe(255); });
  test('fill tolerance lets paint cross a pale line', () => { const run = tol => { const g = make(); g.color = [200, 200, 200]; g.opts.draw = { medium: 'marker', style: 'solid', shape: 'line' }; drag(g, [0, 80], [240, 80]); g.setTool('fill'); g.adv.fill.tol = tol; g.color = [10, 10, 10]; drag(g, [20, 20]); return ink(g); }; expect(run(300)).toBeGreaterThan(run(40) * 1.7); });
  test('stickers keep their own controls', () => { const g = make(); g.adv.grab.alpha = .5; const it = g.addSticker('fish', 'hop'); expect(it.alpha).toBe(.5); expect(it.mspeed).toBe(1); });
});
describe('color', () => {
  test.each(Object.keys(COLOR_MODES).filter(m => m !== 'mine'))('color mode %s paints many colors with draw, brush, shape and fill', mode => {
    for (const f of [g => g.setTool('draw'), g => { g.setTool('brush'); }, g => { g.setTool('draw'); g.opts.draw.shape = 'rect'; g.opts.draw.filled = true; }, g => { g.setTool('fill'); g.opts.fill.kind = 'blend'; }]) { const g = make({ settings: { grain: false } }); g.opts.draw.medium = 'marker'; g.colorMode = mode; f(g); if (g.adv[g.tool].cycle) g.adv[g.tool].cycle = 90; const c = g.color; drag(g, [20, 30], [120, 90], [220, 130]); expect(hues(g)).toBeGreaterThan(5); expect(g.color).toBe(c); }
  });
  test('color loops close without a jump', () => { for (const m of ['rainbow', 'blend', 'shades', 'set', 'place']) { const l = modeLoop(m, [200, 60, 40], [30, 90, 160]); for (let k = 0; k < 3; k++) expect(Math.abs(l[k] - l[765 + k]), m).toBeLessThan(14); } });
  test('each color set is its own family; earthy is unchanged', () => { tune(); const base = JSON.stringify([PALETTE.colors, goldenColor(3)]), seen = new Set(); for (const s in SETS) { tune(1, 0, s); seen.add(JSON.stringify(PALETTE.colors)); expect(new Set(PALETTE.colors.map(String)).size, s).toBeGreaterThan(30); } expect(seen.size).toBe(Object.keys(SETS).length); tune(); expect(JSON.stringify([PALETTE.colors, goldenColor(3)])).toBe(base); });
  test('the defaults table matches the controls', () => { const d = advDefaults(); for (const t in ADV) for (const [k, , def, a, b] of ADV[t]) { expect(d[t][k]).toBe(def); if (typeof a === 'number') { expect(def).toBeGreaterThanOrEqual(a); expect(def).toBeLessThanOrEqual(b); } else expect(a[def]).toBeTruthy(); } });
});

describe('softness', () => {
  const stroke = (kind, soft, tip = 'round') => { const g = make({ seed: 4, settings: { grain: false } }); g.setTool('brush'); g.opts.brush.kind = kind; g.opts.brush.tip = tip; g.size.brush = 5; g.adv.brush.soft = soft; drag(g, [50, 80], [100, 80], [190, 84]); return g; }, dark = g => { let n = 0; for (let i = 0; i < g.page.data.length; i += 4) n += 765 - g.page.data[i] - g.page.data[i + 1] - g.page.data[i + 2]; return n; };
  const kinds = [...Object.keys(REAL), ...Object.keys(WACKY)];
  test.each(kinds)('%s: the softness slider shows if, and only if, it does something; a soft brush still paints', kind => { const hard = stroke(kind, 0), soft = stroke(kind, 1); expect(!same(hard.page.data, soft.page.data)).toBe(NEEDS.brush.soft(hard)); expect(dark(soft)).toBeGreaterThan(dark(hard) * .12); });
  test.each(Object.keys(REAL))('%s is soft with a shaped tip too', kind => expect(same(stroke(kind, 0, 'star').page.data, stroke(kind, 1, 'star').page.data)).toBe(false));
  test('a soft stamp fades inward: nothing outside its outline, full color in the middle', () => { const run = soft => { const g = make(); g.setTool('stamp'); g.opts.stamp.name = 'star'; g.size.stamp = 5; g.adv.stamp.soft = soft; g.down(120, 80); g.up(); return g.page.data; }, a = run(0), b = run(.6); let more = 0, less = 0; for (let i = 0; i < a.length; i += 4) { more += b[i + 2] < a[i + 2] - 3; less += b[i + 2] > a[i + 2] + 3; } expect(more).toBe(0); expect(less).toBeGreaterThan(100); expect(Math.abs(b[(84 * 240 + 120) * 4 + 2] - a[(84 * 240 + 120) * 4 + 2])).toBeLessThan(4); });
  test('the dice give hard, soft and in-between edges', () => { const g = make(), seen = new Set(); g.setTool('brush'); for (let i = 0; i < 80; i++) { roll(g); if (NEEDS.brush.soft(g)) seen.add(Math.round(g.adv.brush.soft * 4)); } expect(seen.size).toBe(5); });
});
describe('sizes between the steps', () => {
  test('whole steps are unchanged, and the rest grows evenly', () => { for (const list of [SIZES, STAMP_SIZES]) { list.forEach((v, i) => expect(sizeOf(list, i)).toBe(v)); let last = 0; for (let i = 0; i <= (list.length - 1) * 10; i++) { const v = sizeOf(list, i / 10); expect(v).toBeGreaterThan(last); last = v; } } });
  test('every quick slider and every condition names a real control', () => { for (const [t, k] of Object.entries(QUICK)) expect(ADV[t].some(c => c[0] === k), t).toBe(true); for (const t in NEEDS) for (const k in NEEDS[t]) expect(ADV[t].some(c => c[0] === k), t + k).toBe(true); });
  test('the drip control shows for exactly the brushes that use it', () => { for (const k of [...Object.keys(REAL), ...Object.keys(WACKY)]) { const g = new Studio({ w: 160, h: 120 }); g.opts.brush.kind = k; expect(NEEDS.brush.reach(g), k).toBe(/brush\.reach/.test(String((REAL[k] || WACKY[k]).seg))); } });
});
