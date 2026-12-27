// game.js - the Studio: every rule of the paint box, with no screen.
//
// main.js feeds it pointer events and time. It changes the page and reports what
// happened with events ('sound', 'change', 'freeze' ...). view.js only reads it.
// Positions are in page pixels. That split is why the tests can paint in Node.
import { advDefaults, BLAST, DEFAULTS, MAX_FRAME, SIZES, sizeOf, SLOW_GAP, STAMP_SIZES, STEP, UNDO_BYTES, UNDO_STEPS, UNIT_H } from './config.js';
import { bendThrough, bezier, clamp, mod, noise2, rng, rotate, TAU } from './math.js';
import { modeLoop, OWN_COLORS, PALETTE, pick, ramp } from './colors.js';
import { MONO, MULTI } from './patterns.js';
import { fewer, nudge, seedOf } from './crude.js';
import { fuse } from './blend.js';
import { thin, trace } from './outline.js';
import { bounds, differs, region } from './bucket.js';
import { edgeMap, penLoop, snap, wire } from './select.js';
import { bitmap, blit, capsuleCover, flood, over, Page, polyCover } from './raster.js';
import { ART, artBitmap } from './art.js';
import { NORMAL_GEO, OLD_GEO, roundCorners } from './geometry.js';
import { cloneSeg, drawFill, drawLine, MOVES, pitchColor, REAL, SMEAR, SOUNDART, sprayAt, WACKY } from './brushes.js';
import { mega, mini } from './mixers.js';
import { around, moved, seeThrough } from './frame.js';
import { bent, drag, inQuad, isConvex, isRect, middle, points, rectQuad, through, warpInto } from './free.js';
import { fresh, samePlace } from './wordart.js';
import { finish, isLofi, wholeLook } from './lofi.js';
import { layTip, tipOf } from './tips.js';
import { buildBlast, MODES, normalOf, paintBlast, timeline } from './blast.js';
import { LEVELS } from './levels.js';
import { drawStarter, isColored, liftLines } from './starter.js';
import { byId, composite, isPlain, makeLayer, mergeInto, MOST_LAYERS, pixelAt } from './layers.js';

const ART_NAMES = Object.keys(ART);

export const TOOLS = ['draw', 'brush', 'spray', 'sound', 'fill', 'mix', 'smear', 'stamp', 'clone', 'text', 'grab', 'cut', 'erase', 'blast', 'select'];
// Tools that paint on the page. While something is selected they only reach inside it.
const PAINTERS = ['draw', 'brush', 'spray', 'sound', 'fill', 'mix', 'smear', 'stamp', 'clone', 'erase'];
export const SHAPES = { free: 'Freehand', line: 'Line', curve: 'Curve', rect: 'Rectangle', oval: 'Oval', poly: 'Polygon' };
export const COOKIES = {   // cookie cutters: outlines around (0,0), about 1 wide each way
  heart: Array.from({ length: 48 }, (_, i) => { const t = i / 48 * TAU; return [Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 15]; }),
  star: Array.from({ length: 10 }, (_, i) => { const a = i * TAU / 10 - TAU / 4, r = i & 1 ? .45 : 1; return [r * Math.cos(a), r * Math.sin(a)]; }),
  // FOURIER SHAPES: a circle whose radius is nudged by cosine waves.
  flower: Array.from({ length: 72 }, (_, i) => { const a = i / 72 * TAU, r = .78 + .22 * Math.cos(6 * a); return [r * Math.cos(a), r * Math.sin(a)]; }),
  blob: Array.from({ length: 72 }, (_, i) => { const a = i / 72 * TAU, r = .8 + .12 * Math.cos(2 * a + 1) + .08 * Math.cos(3 * a) + .05 * Math.cos(5 * a + 2); return [r * Math.cos(a), r * Math.sin(a)]; }),
  gem: [[-.6, -.8], [.6, -.8], [1, -.2], [0, 1], [-1, -.2]]
};
// A cutter gets the same blunt corners as the stamps.
const CORNERS = { heart: 10, flower: 18, blob: 8 }, cookie = (name, off, soft) => off ? roundCorners(nudge(fewer(COOKIES[name], CORNERS[name] || 99).map(p => [p[0] * 16, p[1] * 16]), Math.min(2, off), seedOf(name) % 997, 0).map(p => [p[0] / 16, p[1] / 16]), soft * .3) : COOKIES[name];
export const MOTIONS = { hop: 'Hop', sway: 'Sway', spin: 'Spin', drift: 'Drift', pulse: 'Pulse', drive: 'Drive across' };

// Where a mover is while the picture plays: a pure function of time, starting
// and ending at rest, so pressing Play or Stop never makes it jump.
export function motion(it, t, w, u) {
  const o = { x: it.x, y: it.y, rot: it.rot, sx: 1, sy: 1 }; if (!it.motion) return o;
  t *= it.mspeed ?? 1; u *= it.msize ?? 1; const s = Math.sin, k = t * 2, z = it.msize ?? 1;
  if (it.motion === 'hop') { const p = mod(t * 1.5, 1), h = 4 * p * (1 - p); o.y -= 38 * u * h; o.sy = 1 - .16 * Math.min(1, z) * (1 - Math.min(1, h * 3)) * Math.min(1, t * 4); o.sx = 2 - o.sy; }
  if (it.motion === 'sway') o.rot += .3 * z * s(k * 1.6);
  if (it.motion === 'spin') o.rot += k;
  if (it.motion === 'drift') { o.x += 26 * u * s(k * .7); o.y += 16 * u * s(k * 1.4); }          // different speeds draw a figure 8
  if (it.motion === 'pulse') o.sx = o.sy = 1 + Math.min(.6, .18 * z) * s(k * 2);
  if (it.motion === 'drive') { const L = w + it.w * 2; o.x = mod(it.x + it.w + t * 70 * u / (z || 1) * (it.flip ? 1 : -1), L) - it.w; }  // wraps past the edge
  return o;
}

// A stand-in for real fonts when there is no browser: one block per letter.
const blockText = o => { const s = o.size, n = Math.max(1, ...o.text.split('\n').map(l => l.length)), rows = o.text.split('\n'), b = bitmap(n * s * .6, rows.length * s * 1.2);
  rows.forEach((l, j) => [...l].forEach((c, i) => c !== ' ' && polyCover([[i * .6 + .08, j * 1.2 + .2], [i * .6 + .52, j * 1.2 + .2], [i * .6 + .52, j * 1.2 + 1], [i * .6 + .08, j * 1.2 + 1]].map(p => [p[0] * s, p[1] * s]), b.w, b.h, (x, y, a) => b.data.set([...o.color, a * 255], (y * b.w + x) * 4))));
  return b; };

const grow = (b, x, y) => { if (!b) return { x0: x, y0: y, x1: x, y1: y }; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y > b.y1) b.y1 = y; return b; };      // rows arrive top to bottom
let nextId = 1;
export class Studio {
  constructor({ w, h, u, settings = {}, services = {}, seed = 7, calm = false, adv = {} }) {
    this.adv = advDefaults(); for (const t in adv) if (this.adv[t]) Object.assign(this.adv[t], adv[t]);
    this.blasts = {};      // the controls of every explosion but the chosen one, whose controls are in adv.blast
    this.colorMode = 'mine'; this.match = 'opposite'; this.mood = 'palette';      // which colors count as matching, and what the dice pick from
    this.keys = {}; this.zoom = 1;      // keys: which of Shift, Ctrl and Alt are down. zoom: how much larger the page is shown
    this.settings = { ...DEFAULTS, ...settings }; this.services = { text: blockText, words: (w, px) => blockText({ ...w, size: px, color: w.c1 }), ...services };
    this.calm = calm; this.rand = rng(seed); this.handlers = {};
    this.ink = null; this.tool = 'draw'; this.color = PALETTE.colors[12]; this.color2 = PALETTE.colors[19]; this.paper = 'drawing'; this.pageSound = null;
    this.shapes = { all: {}, each: {} };
    this.size = { draw: 2, brush: 3, spray: 3, mix: 4, stamp: 2, erase: 3, cut: 3, smear: 3, clone: 3 };
    this.opts = {
      draw: { medium: 'crayon', style: 'solid', shape: 'free', filled: false, tip: 'round' }, brush: { kind: 'house', tip: 'round', words: 'POLIBO ' }, spray: { kind: 'balls', mix: true },
      sound: { kind: 'ribbon', hands: true, gain: 1 }, fill: { kind: 'solid', pattern: 'dots', shape: 'linear', look: 'see', per: {} }, mix: { mode: 'mini', kind: 'twirl', reach: 'layer' }, smear: { kind: 'finger' }, clone: { from: 'now', follow: true, tip: 'round' },
      stamp: { name: 'fish', flip: false }, text: { font: 'system-ui', size: 36, bold: true, italic: false, underline: false, align: 'left', look: null },
      grab: { what: 'things', pull: 'keep' }, cut: { shape: 'free', keep: false, to: 'sticker' }, erase: { tip: 'round' }, select: { how: 'magnet', add: 'new' }, blast: { within: 'in', mode: 'firecracker', reach: 'layer', as: 'paint', onto: null }
    };
    this.resize(w, h, u);
  }
  on(name, f) { (this.handlers[name] ||= []).push(f); return this; }
  // SOMETHING HAPPENED. One event for anything that may be worth a sound: its type,
  // how fast or how big, and where (x across the page 0..1, `at` down it 0..1). The
  // rules never play sounds. They only say what happened, once.
  report(type, data = {}) { const [px, py] = data.p || this.hover || [this.w / 2, this.h / 2]; this.emit('event', { x: clamp(px / this.w), at: clamp(py / this.h), ...data, type }); }
  emit(name, data = {}) { for (const f of this.handlers[name] || []) f(data); }

  // Start a clean page of this size. A page with room past the edges of the screen passes
  // the unit of the part in view, so that a brush keeps its size on screen; see PAGE_MARGIN.
  resize(w, h, u = 0) {
    this.win = null; this.sized = false; this.w = Math.round(w); this.h = Math.round(h); this.u = u > 0 ? u : this.h / UNIT_H;
    this.shared = { base: new Uint8ClampedArray(this.w * this.h * 4).fill(255), mask: new Uint8Array(this.w * this.h) }; this.names = 1; this.pad = this.scratch = null; this.ink = null;
    this.layers = [makeLayer(1, 'Paper', this.w, this.h, true, this.shared)]; this.active = 1; this.pre = null; this.opts.blast.reach = this.opts.mix.reach = 'layer'; this.opts.blast.as = 'paint'; this.opts.fill.per = {};
    Object.assign(this, { items: [], sprites: [], actors: [], undoStack: [], redoStack: [], stroke: null, blast: null, live: null, playing: false, playT: 0, paused: false, selected: null, clip: null, level: null, regions: [], strokes: 0, speed: 0, travel: 0, rubbed: 0, hopped: null, canScrub: false, sliding: null, picked: null, nib: null, spare: null, cloneAt: null, cloneTo: null, picking: false, hover: null, acc: 0, open: false, free: null, also: [] });
    this.report('page', { level: 0 });
  }
  // THE CANVAS is the part of the page that is shown; see frame.js. Without a `win` of its
  // own it is the whole page.
  get canvas() { return this.win || { x: 0, y: 0, w: this.w, h: this.h }; }
  get center() { const c = this.canvas; return [c.x + c.w / 2, c.y + c.h / 2]; }
  // Show another part, and make the page bigger if that part reaches past it. Nothing is
  // ever cut off. One undo step: it keeps the old pages whole and simply puts them back.
  setCanvas(win) {
    this.cancel(); if (this.blast) this.freeze(); if (this.playing) this.stop(); this.settle(); this.tighten();
    const to = around(this, win), grows = to.w !== this.w || to.h !== this.h, whole = win.x === to.x && win.y === to.y && win.w === to.w && win.h === to.h, old = { items: this.items, live: this.live, layers: this.layers, active: this.active, patches: [], size: this.sizeNow(), heavy: grows ? this.layers.length * this.w * this.h * 4 : 0 };
    if (grows) {
      const { w, h } = this, ox = -to.x, oy = -to.y, W = to.w, H = to.h; this.shared = { base: new Uint8ClampedArray(W * H * 4), mask: new Uint8Array(W * H) }; this.w = W; this.h = H;
      this.layers = this.layers.map(l => { const n = { ...l, page: new Page(W, H, l.page.solid, this.shared) }; moved(l.page.data, w, h, ox, oy, W, H, n.page.data); if (n.words) n.words = { ...n.words, quad: n.words.quad.map(p => [p[0] + ox, p[1] + oy]) }; return n; });
      this.items = this.items.map(i => ({ ...i, x: i.x + ox, y: i.y + oy })); this.live = null; this.regions = this.regions.map(r => ({ ...r, seed: [r.seed[0] + ox, r.seed[1] + oy], spots: r.spots.map(i => ((i / w | 0) + oy) * W + i % w + ox) })); win = { ...win, x: win.x + ox, y: win.y + oy }; this.settled();
    }
    this.win = whole ? null : win; this.sized = true; this.undoStack.push(old); this.redoStack = []; this.report('door', { open: true }); this.emit('canvas'); this.emit('change'); this.emit('edited');
  }
  sizeNow() { return { w: this.w, h: this.h, shared: this.shared, win: this.win, regions: this.regions }; }
  // Everything that was made to measure for the old page.
  settled() { this.pad = this.spare = this.touch = this.scratch = this.aside = null; this.picked = this.nib = this.free = null; this.canScrub = false; this.cloneAt = this.cloneTo = null; this.boxKey = null; this.hover = null; this.selected = null; this.also = []; this.page.begin(); }
  // The page being painted: the chosen layer, or for a moment the scratch pad below.
  get layer() { return byId(this.layers, this.active) || this.layers[0]; }
  get page() { return this.scratch || this.layer.page; }
  get radius() { return sizeOf(SIZES, this.size[this.tool] ?? 2) / 2 * this.u * this.settings.toolScale; }
  // The shape of the tip in hand; null for the plain round one. See tips.js.
  get tip() { const o = this.opts[this.tool]; return ['draw', 'brush', 'erase', 'clone'].includes(this.tool) ? tipOf(o.tip, this.adv[this.tool]) : null; }
  get stampSize() { return sizeOf(STAMP_SIZES, this.size.stamp) * this.u * this.settings.toolScale; }

  // PAINT THAT CHANGES COLOR. The loop has 256 colors. Distance along the stroke,
  // divided by the cycle length and wrapped by mod(), says where in it we are.
  // "By place" uses the position on the page instead, so strokes line up.
  colorAt(run, x, y) {
    if (this.colorMode === 'mine') return this.color;
    const key = [this.colorMode, this.color, this.color2, PALETTE.colors[12], PALETTE.colors[13]].join();
    if (this.loopKey !== key) { this.loopKey = key; this.loop = modeLoop(this.colorMode, this.color, this.color2); }
    return pick(this.loop, mod((this.colorMode === 'place' ? x + y * .6 : run) / this.u / (this.adv[this.tool]?.cycle ?? 200), 1));
  }
  // COPIES AROUND THE MIDDLE. Each function moves a point to one copy. Two copies
  // are mirror twins (x flips); more are turned by equal shares of a circle.
  get fan() {
    const n = this.adv[this.tool]?.copies ?? 1, [cx, cy] = this.center;
    if (n < 2) return [p => p];
    if (n === 2) return [p => p, p => [2 * cx - p[0], p[1]]];
    return Array.from({ length: n }, (_, i) => p => { if (!i) return p; const q = rotate(p[0] - cx, p[1] - cy, i * TAU / n); return [cx + q[0], cy + q[1]]; });
  }
  get pen() { return { ...this.opts.draw, ...this.adv.draw }; }
  line(pts, r, close) { const o = this.pen; if (close) pts = [...pts, pts[0]]; for (const f of this.fan) drawLine(this, pts.map(f), r, o, 0, this.tip); }
  area(pts) { const o = this.pen; for (const f of this.fan) drawFill(this, pts.map(f), o); }
  get busy() { return !!(this.actors.length || this.sprites.length || this.blast); }

  // --- one undoable action ---
  begin(paint = PAINTERS.includes(this.tool), as = this.tool) {
    if (this.wording) { this.wording = false; this.commit(); }      // typing ends when something else begins
    if (this.playing) this.stop();
    if (this.blast) this.freeze();
    this.settle(); this.canScrub = false; this.tighten(); if (!this.freeing) this.free = null;
    const p = this.layer.page; p.begin(); p.rub = this.tool === 'erase' && !p.solid; this.pre = null;
    this.before = { items: this.items.map(i => ({ ...i })), live: this.live, layers: this.sheets(), active: this.active }; this.open = true;
    if (this.inking) { this.pad ??= new Page(this.w, this.h, false); this.pad.data.fill(0); this.pad.begin(); this.pad.fresh = null; this.inkFrom = this.ink === 'not' ? this.opposite() : byId(this.layers, this.ink).page.data; this.scratch = this.pad; }
    else if (paint && (this.picked || this.meets(as) || this.layer.lock && !p.solid)) this.workAside(as);
  }
  // SELECTIONS AND THE LAYER BEHIND. Both need to know what a tool did before it lands on
  // the layer. So the tool gets a spare copy of the layer to work on, exactly as if it
  // were the real one, and develop() passes its result through fuse() in blend.js.
  meets(t) { const a = this.adv[t]; return !!a && 'meet' in a && t !== 'blast' && (a.meet !== 'normal' && a.by > 0 || a.pull > 0 && !this.layer.page.solid); }
  underOf(id) { const i = this.layers.findIndex(l => l.id === id); return i > 0 ? composite(this.layers, this.w, this.h, undefined, undefined, i) : null; }
  workAside(as) {
    const p = this.layer.page, s = this.spare ??= new Page(this.w, this.h, true), a = this.adv[as] || {}, go = this.meets(as), pull = go && !p.solid ? a.pull || 0 : 0; s.solid = p.solid; s.data.set(p.data);
    const behind = go ? this.underOf(this.active) : null;
    // DRAG IT ALONG: slip the picture behind under the film's paint, so the tool picks up both.
    if (pull) for (let j = 0, d = s.data; j < d.length; j += 4) { const a0 = d[j + 3] / 255, more = (1 - a0) * pull, all = a0 + more; if (!more) continue; for (let k = 0; k < 3; k++) d[j + k] = (d[j + k] * a0 + behind[j + k] * more) / all; d[j + 3] = all * 255; }
    s.begin(); s.rub = as === 'erase' && !p.solid; s.fresh = null; if (go && (as === 'smear' || as === 'mix')) { this.touch ??= new Uint8Array(this.w * this.h); if (this.touch.length !== this.w * this.h) this.touch = new Uint8Array(this.w * this.h); this.touch.fill(as === 'mix' && this.opts.mix.mode === 'mega' ? 255 : 0); }
    this.aside = { as, behind, pull, meet: go ? a.meet : 'normal', by: go ? a.by : 0, rubs: as === 'erase' || as === 'cut' }; this.scratch = s;
  }
  // Remember how firmly a smear or mixer touched each spot, whatever color it left there.
  feel(a, b, r) { if (!this.aside || !this.scratch || !this.aside.by && !this.aside.pull) return; const t = this.touch; capsuleCover(...a, ...b, r, r * .5, this.w, this.h, (x, y, c) => { const i = y * this.w + x, v = c * 255; if (v > t[i]) t[i] = v; }); this.scratch.mark(Math.min(a[0], b[0]) - r - 1, Math.min(a[1], b[1]) - r - 1, Math.max(a[0], b[0]) + r + 1, Math.max(a[1], b[1]) + r + 1); }
  // The list of layers as it is now, without copying their paint. Undo keeps these.
  sheets() { return this.layers.map(l => ({ ...l, mask: l.mask && { ...l.mask } })); }

  // PAINTING WITH ANOTHER LAYER. The brush should lay down that layer's picture, as
  // if it were scraping the film between them clear. Teaching this to forty tools one by
  // one would be hopeless. So for one stroke every tool paints as usual, but on a clear
  // scratch pad. All we take from the pad is HOW MUCH paint is where, its alpha:
  //      pad alpha x hidden picture  ->  goes over the real layer
  // The hidden layer needs no visibility, and "opposite" is the same trick with an
  // inside-out copy of what is on screen.
  get inking() { return !!this.ink && this.ink !== this.active && (this.ink === 'not' || !!byId(this.layers, this.ink)) && ['draw', 'brush', 'spray', 'stamp', 'fill'].includes(this.tool); }
  opposite() { const d = composite(this.layers, this.w, this.h); for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; } return d; }
  develop() {
    const f = this.scratch?.fresh; if (!f) return; this.scratch.fresh = null; const inside = this.picked?.mask;
    if (this.aside) {
      const p = this.layer.page, q = this.aside, feels = q.by || q.pull; fuse({ out: p.data, tool: this.scratch.data, base: p.base, box: f, w: this.w, ...q, inside, solid: p.solid, touch: q.as === 'erase' ? p.solid ? this.scratch.mask : null : feels && (q.as === 'smear' || q.as === 'mix') ? this.touch : null });
      if (this.layer.lock && !p.solid && q.as !== 'erase' && q.as !== 'cut') this.keepInside(p, f);
      return p.mark(f.x0, f.y0, f.x1, f.y1);
    }
    const p = this.layer.page, d = p.data, b = p.base, s = this.pad.data, c = this.inkFrom;
    for (let y = f.y0; y <= f.y1; y++) for (let j = (y * this.w + f.x0) * 4, e = (y * this.w + f.x1) * 4; j <= e; j += 4) {
      d[j] = b[j]; d[j + 1] = b[j + 1]; d[j + 2] = b[j + 2]; d[j + 3] = b[j + 3]; over(d, j, c[j], c[j + 1], c[j + 2], s[j + 3] / 255 * c[j + 3] / 255 * (inside ? inside[j >> 2] / 255 : 1));
    }
    if (this.layer.lock && !p.solid) this.keepInside(p, f);
    p.mark(f.x0, f.y0, f.x1, f.y1);
  }
  // PAINT ONLY ON WHAT IS THERE. The colors may change, but how much paint each spot holds
  // may not: put the old amount back. Clear spots stay clear, and soft edges stay soft.
  keepInside(p, f) { const d = p.data, b = p.base; for (let y = f.y0; y <= f.y1; y++) for (let j = (y * this.w + f.x0) * 4, e = (y * this.w + f.x1) * 4; j <= e; j += 4) { d[j + 3] = b[j + 3]; if (!b[j + 3]) { d[j] = b[j]; d[j + 1] = b[j + 1]; d[j + 2] = b[j + 2]; } } }
  get fullBox() { return { x0: 0, y0: 0, x1: this.w - 1, y1: this.h - 1 }; }
  // One layer's part of an undo step that changes the whole page: how all of it looked before.
  wholePatch(l, px = l.page.data.slice()) { return { id: l.id, ...this.fullBox, px }; }
  commit() {
    if (!this.open) return; this.open = false; this.develop(); this.scratch = this.aside = null;
    // Usually one layer changed, and its rectangle is enough. Actions that touch
    // several layers have put their own before-pictures into `pre`.
    const miss = this.missed(); if (miss) { this.pre = null; this.emit('missed', miss); if (miss.why !== 'hidden') { this.progress(); this.emit('change'); return; } }
    const b = this.before, p = byId(this.layers, b.active)?.page, patches = this.pre || (p?.box ? [{ id: b.active, ...p.patch(p.base) }] : []); this.pre0 = this.pre; this.pre = null;
    if (!patches.length && JSON.stringify([b.items, b.layers], slim) === JSON.stringify([this.items, this.layers], slim)) return;
    // A frozen explosion may still be moved back and forth, which repaints everything. So
    // its step stays complete until the next action begins; others are packed at once.
    const loose = !!this.pre0; this.undoStack.push({ patches: loose ? patches : patches.map(q => this.pack(q)), ...b }); this.loose = loose ? this.undoStack.at(-1) : null; this.redoStack = []; this.strokes++;
    let bytes = 0;      // forget the oldest steps when memory runs high
    for (let i = this.undoStack.length - 1; i >= 0; i--) { bytes += this.undoStack[i].patches.reduce((a, q) => a + (q.size ?? q.px.length), 0) + (this.undoStack[i].heavy || 0); if (bytes > (this.undoBytes ?? UNDO_BYTES) || this.undoStack.length - i > UNDO_STEPS) { this.undoStack.splice(0, i + 1); break; } }
    this.progress(this.tool !== 'blast' && !this.wiping); this.emit('change'); this.emit('edited');
  }
  // WHY DID NOTHING HAPPEN? Paint can miss: the layer is hidden, a selection keeps it out,
  // the layer only takes paint where there is some, or it has nothing here to mix. A tool
  // that silently does nothing looks broken, so find the reason and say it.
  missed() {
    const l = this.layer, p = l.page; if (this.wording || this.freeing || this.pre || !PAINTERS.includes(this.tool)) return null; if (!l.visible && !this.layers.some(q => q.visible && q.mask?.id === l.id)) return p.box ? { why: 'hidden', layer: l } : null;
    const box = p.box || (this.tool === 'mix' && this.opts.mix.mode === 'mega' ? this.fullBox : null); if (!box) return null;
    const { x0, y0, x1, y1 } = box, a = new Uint32Array(p.data.buffer), b = new Uint32Array(p.base.buffer); let paint = p.solid; for (let y = y0; y <= y1; y++) for (let i = y * p.w + x0, e = y * p.w + x1; i <= e; i++) { if (a[i] !== b[i] && (a[i] >>> 24 || b[i] >>> 24)) return null; if (!paint && p.data[i * 4 + 3] > 8) paint = true; }
    if (JSON.stringify(this.before.items, slim) !== JSON.stringify(this.items, slim)) return null; if (this.picked) return { why: 'picked', layer: l }; if (l.lock && !paint) return { why: 'lock', layer: l }; if (paint || !['mix', 'smear', 'erase'].includes(this.tool)) return null;
    return { why: 'empty', layer: l, other: this.layerAt((x0 + x1) >> 1, (y0 + y1) >> 1) };
  }
  // The highest layer you can see with paint at this spot, not counting the one in hand.
  layerAt(x, y) { const i = (clamp(y, 0, this.h - 1) * this.w + clamp(x, 0, this.w - 1)) * 4 + 3; return this.layers.findLast(l => l.visible && l !== this.layer && l.page.data[i] > 40) || null; }
  // THE WHOLE LAYER AGAIN: no selection, no half-drawn outline, and paint may go anywhere.
  wholeLayer() { this.cancel(); const had = this.picked || this.nib || this.layer.lock; this.unpick(); if (this.layer.lock) this.setLayer(this.active, { lock: false }); if (!had) this.report('nothing'); this.emit('change'); }
  pack(q) { const p = byId(this.layers, q.id)?.page; return p && p.w * p.h * 4 === p.data.length && q.x1 < p.w && q.y1 < p.h ? p.squeeze(q) : q; }
  tighten() { if (this.loose) { this.loose.patches = this.loose.patches.map(q => this.pack(q)); this.loose = null; } }
  // Let every moving bit of paint finish at once, then close the action.
  settle() {
    this.land();
    for (let n = 0; (this.actors.length || this.sprites.length) && n < 2000; n++) this.stepPaint(STEP);
    if (this.open && !this.stroke) this.commit();
  }
  trade(from, to) {
    if (this.playing) this.stop();
    if (this.blast) this.freeze();
    this.settle(); this.tighten(); this.free = null; const e = from.pop(); if (!e) return false;
    for (const q of e.patches) (byId(this.layers, q.id) || byId(e.layers, q.id))?.page.swap(q);
    const now = { items: this.items, live: this.live, layers: this.layers, active: this.active, ...e.size && { size: this.sizeNow(), heavy: e.heavy } }; if (e.size) Object.assign(this, e.size); this.items = e.items; this.live = e.live; this.layers = e.layers; this.active = e.active; to.push({ patches: e.patches, ...now }); if (e.size) { this.settled(); this.emit('canvas'); }
    if (this.ink && this.ink !== 'not' && !byId(this.layers, this.ink)) this.ink = null;
    this.selected = null; this.canScrub = false; this.poly = this.bend = null; this.progress(); this.emit('change'); this.emit('edited'); return true;
  }
  undo() { if (this.settings.undoGuy && this.guy) { this.guy = false; return this.redo(); } const ok = this.trade(this.undoStack, this.redoStack); this.guy = ok; this.report(ok ? 'switch' : 'nothing', { on: false, what: 'undo' }); return ok; }
  redo() { const ok = this.trade(this.redoStack, this.undoStack); this.report(ok ? 'switch' : 'nothing', { on: true, what: 'redo' }); return ok; }

  // --- pointer ---
  down(x, y, alt = false) {
    this.hover = [x, y]; this.was = [x, y]; this.speed = this.travel = 0; if (this.paused) return;
    if (this.blast) { if (this.settings.freeze) this.freeze(); return; }    // tap = stop the explosion here
    if (this.playing) this.stop();
    this.guy = false; this.shut = false; this.began = this.undoStack.length;
    const t = this.tool, st = { p: [x, y], start: [x, y], pts: [[x, y]] };
    if (t === 'draw' && this.bend) { this.stroke = { ...this.bend, bending: true }; return this.move(x, y); }
    if (t === 'draw' && this.opts.draw.shape === 'poly' || (t === 'cut' && this.opts.cut.shape === 'poly') || (t === 'select' && this.opts.select.how === 'poly' && !this.keys.ctrl)) return this.polyTap(x, y);
    if (t === 'grab' || t === 'text' && this.hit(x, y)) return this.grabDown(x, y);
    if (t === 'text') { const l = this.wordsAt(x, y); if (l) { this.pickLayer(l.id); this.emit('words'); return; } if (this.opts.text.look) { this.addWords(this.opts.text.look, x, y); return; } }
    if (t === 'text') return this.addText(x, y);
    if (t === 'blast') return this.explode(x, y);
    if (t === 'select') { if (this.opts.select.how === 'wand') return this.wand(x, y, { add: this.keys.ctrl || this.keys.shift || this.keys.alt || this.opts.select.add !== 'new' }); if (this.keys.ctrl && this.opts.select.how !== 'pen') return this.wand(x, y, { add: true }); return this.pickDown(x, y); }
    if (t === 'cut') { if (COOKIES[this.opts.cut.shape]) { const s = sizeOf(SIZES, this.size.cut) * 3 * this.u; return this.cutOut(cookie(this.opts.cut.shape, this.settings.wonk, this.settings.soft).map(p => rotate(p[0] * s, p[1] * s, this.adv.cut.angle * Math.PI / 180)).map(p => [x + p[0], y + p[1]])); } this.stroke = st; return; }
    if (t === 'clone') {
      // The first tap (or Alt and tap) chooses what to copy. Later ones paint.
      const back = this.opts.clone.from === 'before' && this.live;
      if (!back && (alt || this.picking || !this.cloneAt)) { this.cloneAt = [x, y]; this.cloneTo = null; this.picking = false; this.report('corner', { i: 4 }); this.emit('change'); return; }
      if (!this.cloneTo || !this.opts.clone.follow) this.cloneTo = [x, y];
      st.src = back && this.wasHere || this.composite();
    }
    this.begin(); this.stroke = st;
    if (t === 'fill') this.fillAt(x, y, st);
    else if (t === 'mix' && this.opts.mix.mode === 'mega') { this.megaMix(); this.report('mega', { strength: this.adv.mix.strength }); this.stroke = null; this.commit(); return; }
    else if (t === 'stamp') this.stampAt(x, y);
    else if (t !== 'sound') this.dab(st, [x, y], [x, y]);
    if (!['fill', 'stamp', 'sound', 'spray'].includes(t)) this.report('touch', { what: t === 'draw' ? this.opts.draw.medium : t, color: t === 'erase' ? [255, 255, 255] : this.color, size: this.size[t] ?? 2 });
    this.develop();
  }
  move(x, y) { this.shift(x, y); this.develop(); }
  shift(x, y) {
    this.hover = [x, y]; const st = this.stroke;
    if (!st) { if (this.bend) this.bendTo(x, y); return; }
    if (st.grab) return this.grabMove(x, y);
    if (this.tool === 'select') return this.pickMove(x, y);
    const a = st.p, b = [x, y];
    if (st.bending) return this.bendTo(x, y);
    if (this.tool === 'fill') { if (st.fill && this.opts.fill.kind === 'blend') this.pour(st, x, y); return; }
    if (this.tool === 'cut') { st.p = b; if (this.opts.cut.shape === 'free') st.pts.push(b); return; }
    if (this.tool === 'sound') { st.p = b; return; }
    if (this.tool === 'stamp') { if (Math.hypot(x - a[0], y - a[1]) > this.stampSize * .9 * this.adv.stamp.gap) { this.stampAt(x, y); st.p = b; } return; }
    // STEADY HAND. The brush hangs on a string of length L behind the pointer. It
    // moves only when the string is tight, and only straight toward the pointer,
    // so small shakes never reach it.   brush o~~~~L~~~~> pointer
    const L = (this.adv[this.tool]?.steady || 0) * this.u, free = this.tool !== 'draw' || this.opts.draw.shape === 'free';
    if (L && free) { const d = Math.hypot(x - a[0], y - a[1]); if (d <= L) return; const k = 1 - L / d; b[0] = a[0] + (x - a[0]) * k; b[1] = a[1] + (y - a[1]) * k; }
    // A HUGE BRUSH COVERS A MILLION PIXELS. Pens report hundreds of tiny moves a second; for
    // a brush this wide, wait until they add up to something you could see. See SLOW_GAP.
    const gap = free && this.radius > 45 * this.u ? SLOW_GAP[this.tool] : 0; if (gap && Math.hypot(b[0] - a[0], b[1] - a[1]) < this.radius * gap) { st.late = b; return; } st.late = null;
    this.dab(st, a, b); st.p = b; st.far = true;
  }
  up() {
    const st = this.stroke; this.stroke = null;
    if (!st) return;
    if (st.layer) { this.stroke = st; this.freeStep(); this.stroke = null; this.commit(); this.report('place', { size: .5, speed: this.speed }); this.emit('change'); return; }
    if (st.grab) { const it = this.sel; if (it && st.moved) this.report('place', { size: it.h / this.h, speed: this.speed }); this.commit(); return; }
    if (this.tool === 'select') return this.pickUp(st);
    if (this.tool === 'cut') return this.cutOut(this.cutPath(st));
    if (st.late) this.dab(st, st.p, st.late); else if (!st.far && this.tip?.follow && (this.tool !== 'draw' || this.opts.draw.shape === 'free')) { st.tap = true; this.dab(st, st.p, st.p); }
    if (this.tool === 'draw') {
      const o = this.opts.draw;
      if (o.shape === 'curve' && !st.bending) { if (Math.hypot(st.p[0] - st.start[0], st.p[1] - st.start[1]) > 3) { this.bend = { start: st.start, end: st.p, pts: [] }; this.report('corner', { i: 2 }); return; } }
      if (st.bending) this.bend = null;
      if (o.shape === 'free' && o.filled && st.pts.length > 2) this.area(st.pts);
    }
    if (!this.actors.length && !this.sprites.length) this.commit();   // else tick() commits when the paint is still
    else if (!this.settings.settle) this.settle();
  }
  // A second finger came down to zoom: whatever the first one started never happened.
  abort() { const n = this.began ?? this.undoStack.length; this.poly = this.bend = null; if (this.stroke) this.up(); if (this.blast) this.freeze(); this.settle(); while (this.undoStack.length > n) { this.undo(); this.redoStack.pop(); } }
  // Esc or a tool change: drop anything half made.
  cancel() { this.poly = null; if (this.bend || this.stroke) { const had = this.stroke; this.bend = this.stroke = null; if (had?.grab) this.commit(); } this.settle(); }

  setTool(t) { if (t === this.tool) return; this.free = null; this.also = []; if (this.bend) this.bend = null; this.cancel(); if (t !== 'select') this.nib = null; this.tool = t; this.report('tool', { i: TOOLS.indexOf(t) }); if (t !== 'grab' && t !== 'text') this.selected = null; this.emit('change'); }

  // WHICH PIXEL TO COPY. Undo the copy's move, mirror, turn and resize, in reverse
  // order:  source = start + turn(-angle) (spot - first touch) / size
  cloneSource(x, y) {
    if (this.opts.clone.from === 'before' && this.live) return [x, y];      // straight through to the picture before the bang
    const a = this.adv.clone, [dx, dy] = rotate(x - this.cloneTo[0], y - this.cloneTo[1], -a.angle * Math.PI / 180);
    return [this.cloneAt[0] + (a.flip === 'yes' ? -dx : dx) / a.scale, this.cloneAt[1] + dy / a.scale];
  }
  // Put down paint between two pointer positions with the current tool.
  dab(st, a, b) {
    const r = this.radius, p = this.page;
    if (this.tool === 'draw') return this.drawShape(st, a, b, r);
    if (['brush', 'spray', 'erase', 'smear', 'clone'].includes(this.tool)) {
      // Every copy keeps its own private state, or their bristles would mix.
      const fan = this.fan;
      // Copy i is undone by turning on to a full circle, which is copy n - i. A mirror
      // undoes itself. The clone stamp needs that to ask what copy 0 would show.
      st.twins ??= fan.map((f, i) => [f, { src: st.src, undo: fan.length > 2 ? fan[(fan.length - i) % fan.length] : f }]);
      const many = this.colorMode !== 'mine' && this.tool !== 'erase' && this.tool !== 'clone', mine = this.color, d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = many ? Math.max(1, Math.ceil(d / (6 * this.u))) : 1;
      try { for (let i = 0; i < n; i++) {
        const p = q => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q], from = n > 1 ? p(i / n) : a, to = n > 1 ? p((i + 1) / n) : b;
        if (many) { st.run = (st.run ?? 0) + d / n; this.color = mine; const c = this.colorAt(st.run, ...to); this.color = c; }
        for (const [f, own] of st.twins) { own.tap = st.tap; this.lay(own, f(from), f(to), r); if (this.tool === 'smear') this.feel(f(from), f(to), Math.max(4 * this.u, r * 1.6)); }
        this.color = mine;
      } } finally { this.color = mine; }
      return;
    }
    if (this.tool === 'mix') { // work along the path in small steps so a fast drag is not patchy
      const R = Math.max(10 * this.u, r * 2.4), d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.min(24, Math.max(1, Math.ceil(d / (R * .25))));
      for (let i = 1; i <= n; i++) mini(p, this.opts.mix.kind, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, R, (b[0] - a[0]) / n, (b[1] - a[1]) / n, this.u, this.adv.mix);
      this.feel(a, b, R);
    }
  }
  lay(st, a, b, r) {
    const p = this.page;
    if (this.tool === 'smear') return SMEAR[this.opts.smear.kind].seg(this, st, a, b, Math.max(4 * this.u, r * 1.6));
    if (this.tool === 'clone') return cloneSeg(this, a, b, Math.max(2, r * 1.6), (x, y) => this.cloneSource(...st.undo([x, y])), st.src, st);
    if (this.tool === 'brush') { st.amount = this.adv.brush.amount; return (REAL[this.opts.brush.kind] || WACKY[this.opts.brush.kind]).seg(this, st, a, b, Math.max(1.5, r)); }
    if (this.tool === 'spray') { st.gone = (st.gone ?? 1e9) + Math.hypot(b[0] - a[0], b[1] - a[1]); const gap = Math.max(5 * this.u, r * .55) / this.adv.spray.amount; let n = 0; while (st.gone >= gap && n++ < 12 * Math.max(1, this.adv.spray.amount)) { sprayAt(this, st, b[0], b[1], Math.max(8 * this.u, r * 1.6)); st.gone = st.gone > 1e8 ? 0 : st.gone - gap; } return; }
    if (this.tool === 'erase') {
      const white = [255, 255, 255], { opacity, soft } = this.adv.erase;
      const tip = this.tip; if (!tip) return drawLineRaw(this, a, b, r, white, { opacity, soft });
      return layTip(this, st, tip, a, b, r, soft, (x, y, c) => p.cover(x, y, c, white, opacity));
    }
  }
  drawShape(st, a, b, r) {
    const o = this.opts.draw, [x0, y0] = st.start, [x1, y1] = b;
    if (o.shape === 'free') { st.pts.push(b); const run = st.run || 0, pen = this.pen, tip = this.tip, own = st.own ??= []; this.fan.forEach((f, i) => { const q = own[i] ??= {}; q.tap = st.tap; st.run = drawLine(this, [f(a), f(b)], r, pen, run, tip, q); }); return; }
    this.page.revert();        // the shape is redrawn whole from a clean page each move
    if (o.shape === 'line' || o.shape === 'curve') return this.line([st.start, b], r);
    const pts = o.shape === 'rect' ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => p.map(Math.round))
      : Array.from({ length: 64 }, (_, i) => [(x0 + x1) / 2 + (x1 - x0) / 2 * Math.cos(i * TAU / 64), (y0 + y1) / 2 + (y1 - y0) / 2 * Math.sin(i * TAU / 64)]);
    if (o.filled) this.area(pts);
    this.line(pts, r, true);
  }
  bendTo(x, y) {
    const b = this.stroke?.bending ? this.stroke : this.bend, r = this.radius, o = this.opts.draw;
    const pts = bezier(b.start, bendThrough(b.start, b.end, [x, y]), b.end);
    this.page.revert(); if (o.filled) this.area(pts); this.line(pts, r);
  }
  polyTap(x, y) {
    if (!this.poly) { this.poly = [[x, y]]; this.report('corner', { i: 0 }); this.emit('change'); return; }
    const near = Math.hypot(x - this.poly[0][0], y - this.poly[0][1]) < 14 * this.u;
    if (near && this.poly.length > 2 || Math.hypot(x - this.poly.at(-1)[0], y - this.poly.at(-1)[1]) < 3 * this.u) return this.closePoly();
    this.poly.push([x, y]); this.report('corner', { i: this.poly.length % 12 });
  }
  closePoly() {
    const pts = this.poly; this.poly = null; this.shut = true; if (!pts || pts.length < 3) return;      // shut: the double-click that closed it is not a double-click on a color
    if (this.tool === 'cut') return this.cutOut(pts);
    if (this.tool === 'select') { this.nib = null; this.pickLoop(pts); return this.emit('change'); }
    this.report('door', { open: false }); this.begin(); if (this.opts.draw.filled) this.area(pts); this.line(pts, this.radius, true); this.commit();
  }

  // --- fill buckets ---
  // Which layers may stop the paint, and how different a color may be on each.
  fillLayer(id) { const l = byId(this.layers, id), q = this.opts.fill.per[id] || {}; return { on: q.on ?? !!l?.visible, tol: q.tol ?? this.adv.fill.tol, own: q.tol !== undefined }; }
  setFillLayer(id, q) { this.opts.fill.per[id] = { ...this.opts.fill.per[id], ...q }; }
  fillAt(x, y, st) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const a = this.adv.fill, how = this.layers.length > 1 ? this.opts.fill.look : 'see', before = l => l.id === this.active && !this.scratch ? l.page.base : l.page.data, every = a.where === 'every', gap = a.gap * this.u, grow = Math.round(a.grow * this.u);
    // Look for outlines in everything you can see, but pour onto this layer. That is
    // how color can go underneath line art. With only paper, both are the same.
    const own = this.layers.every(l => l.id === this.active ? isPlain(l) && l.page.solid : !l.visible) && !this.scratch, look = own ? this.page.base : composite(this.layers, this.w, this.h);
    if (how === 'see' && !every && !gap && !grow) st.fill = flood({ w: this.w, h: this.h, data: look }, x, y, a.tol);
    else st.fill = region(how === 'see' ? [{ data: look, tol: a.tol }] : how === 'own' ? [{ data: before(this.layer), tol: a.tol }] : this.layers.map(l => ({ data: before(l), ...this.fillLayer(l.id) })).filter(l => l.on), this.w, this.h, x, y, { gap, every, grow });
    if (a.soft) { const c = Float32Array.from(st.fill.mask, v => v ? 1 : 0); soften(c, this.w, this.h, a.soft * this.u); Object.assign(st.fill, bounds(c.map(v => v > .004 ? 1 : 0), this.w, this.h), { cover: c }); }
    st.fill.raw = how !== 'see'; st.fill.look = look; st.fill.own = own; st.fill.under = this.layers.slice(this.layers.indexOf(this.layer) + 1).some(l => l.visible); this.pour(st, x, y); this.report('fill', { size: st.fill.count / (this.w * this.h), color: this.color });
  }
  pour(st, x, y) {
    const { mask, box, look, own, under, cover, raw } = st.fill, o = this.opts.fill, adv = this.adv.fill, { w, u, page: { data: d, base: b } } = this, c1 = this.color, c2 = this.color2;
    const s0 = (Math.floor(st.start[1]) * w + Math.floor(st.start[0])) * 4, seed = [look[s0], look[s0 + 1], look[s0 + 2]];
    let at;
    // Turn and resize a pattern by turning and resizing the question instead:
    // rotate the pixel's position back, divide by the scale, then look it up.
    const co = Math.cos(adv.angle * Math.PI / 180) / u / adv.scale, si = Math.sin(adv.angle * Math.PI / 180) / u / adv.scale;
    if (o.kind === 'solid') at = () => c1;
    else if (o.kind === 'mono') { const f = MONO[o.pattern] || MONO.dots; at = (px, py) => f(px * co + py * si, py * co - px * si) ? c1 : c2; }
    else if (o.kind === 'multi') { const f = MULTI[o.pattern] || MULTI.quilt; at = (px, py) => f(px * co + py * si, py * co - px * si); }
    else {
      // BLEND. The drag from the first touch is a vector v. A pixel's place in the
      // blend is its shadow on v, one dot product: s = (p - start).v / |v|^2.
      const lut = st.ramp ??= this.colorMode === 'mine' ? ramp(c1, c2) : modeLoop(this.colorMode, c1, c2), out = [0, 0, 0], [sx, sy] = st.start;
      let vx = x - sx, vy = y - sy; if (Math.hypot(vx, vy) < 6 * u) { vx = 0; vy = Math.max(40 * u, box.y1 - sy); }
      const L = vx * vx + vy * vy, R = Math.sqrt(L), turn = Math.atan2(vy, vx), fold = q => this.colorMode === 'mine' ? 1 - Math.abs(2 * q - 1) : q;   // out and back, so a full turn has no seam
      at = (px, py) => { let q = o.shape === 'radial' ? Math.hypot(px - sx, py - sy) / R : o.shape === 'fan' ? fold(mod((Math.atan2(py - sy, px - sx) - turn) / TAU, 1)) : o.shape === 'diamond' ? (Math.abs(px - sx) + Math.abs(py - sy)) / R : o.shape === 'waves' ? .5 - .5 * Math.cos(Math.PI * ((px - sx) * vx + (py - sy) * vy) / L + .6 * noise2(px / u / 40, py / u / 40)) : ((px - sx) * vx + (py - sy) * vy) / L;
        // Repeat by folding: there and back again, so stripes join without a jump.
        if (adv.bands > 1) q = 1 - Math.abs(mod(q * adv.bands, 2) - 1);
        const k = (clamp(q) * 255 | 0) * 3; out[0] = lut[k]; out[1] = lut[k + 1]; out[2] = lut[k + 2]; return out; };
    }
    for (let py = box.y0; py <= box.y1; py++) for (let px = box.x0; px <= box.x1; px++) {
      const i = py * w + px, m = mask[i]; if (cover ? cover[i] < .004 : !m) continue;
      const j = i * 4, c = at(px, py);
      if (cover || raw) {
        d[j] = b[j]; d[j + 1] = b[j + 1]; d[j + 2] = b[j + 2]; d[j + 3] = b[j + 3]; let a = cover ? cover[i] : 1;
        if (!cover && m === 2 && differs(b, j, s0) > 40) {      // the rim of an outline on this very layer
          if (!this.page.solid) { const k = b[j + 3] / 255, p = adv.opacity * (1 - k), sum = k + p; if (sum) { for (let q = 0; q < 3; q++) d[j + q] = (b[j + q] * k + c[q] * p) / sum; d[j + 3] = sum * 255; } continue; }     // clear film: slide the color in underneath
          a = differs(b, j, s0) < 380 ? Math.min(1, (b[j] + b[j + 1] + b[j + 2] + 1) / (b[s0] + b[s0 + 1] + b[s0 + 2] + 1)) : 0;
        }
        over(d, j, c[0], c[1], c[2], a * adv.opacity); continue;
      }
      if (!own) {     // the rim goes fully under a layer above, or fades out by the outline's shadow
        const near = Math.abs(look[j] - seed[0]) + Math.abs(look[j + 1] - seed[1]) + Math.abs(look[j + 2] - seed[2]), lit = (look[j] + look[j + 1] + look[j + 2] + 1) / (seed[0] + seed[1] + seed[2] + 1);
        const a = m === 1 || under ? 1 : near < 380 ? Math.min(1, lit) : 0;
        d[j] = b[j]; d[j + 1] = b[j + 1]; d[j + 2] = b[j + 2]; d[j + 3] = b[j + 3]; over(d, j, c[0], c[1], c[2], a * adv.opacity); continue;
      }
      if (m === 1) { d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; }
      else if (Math.abs(b[j] - seed[0]) + Math.abs(b[j + 1] - seed[1]) + Math.abs(b[j + 2] - seed[2]) < 380)
        // SOFT RIM. This pixel is a mix of the old area color and an outline. The
        // share of light it lost, b / seed, is the outline's shadow: keep that
        // share of the new color. Plain filling would leave a pale halo here.
        for (let k = 0; k < 3; k++) d[j + k] = c[k] * Math.min(1, b[j + k] / Math.max(1, seed[k]));
    }
    if (own && adv.opacity < 1) for (let py = box.y0; py <= box.y1; py++) for (let px = box.x0; px <= box.x1; px++) { const j = (py * w + px) * 4; if (mask[j >> 2]) for (let k = 0; k < 3; k++) d[j + k] = b[j + k] + (d[j + k] - b[j + k]) * adv.opacity; }
    this.page.mark(box.x0, box.y0, box.x1, box.y1);
  }
  // YOU CHOSE A COLOR, so that is what comes out of the tool next: no more rainbow, and no
  // more paint taken from another layer.
  ownColor() { if (OWN_COLORS.includes(this.colorMode)) this.colorMode = 'mine'; this.ink = null; }
  dropper(x, y, slot = 1) { const i = (clamp(y | 0, 0, this.h - 1) * this.w + clamp(x | 0, 0, this.w - 1)) * 4, c = this.composite(), got = [c.data[i], c.data[i + 1], c.data[i + 2]]; if (slot === 2) this.color2 = got; else { this.color = got; this.ownColor(); } this.report('color', { color: got }); this.emit('change'); }

  // --- stamps, sprites and workers ---
  stampBmp(bmp, x, y, w, h, rot = 0, flip = false, alpha = 1) {
    const b = blit(this.page, bmp, x, y, w, h, rot, flip, alpha); this.page.mark(b.x0, b.y0, b.x1, b.y1);
  }
  // The colors a new stamp or sticker should wear: see paintOf() in art.js. On a color
  // loop each one starts a bit farther on than the last.
  look(x = this.w / 2, y = this.h / 2) { const mode = this.colorMode; this.lookRun = mode === 'mine' || mode === 'blend' ? 0 : ((this.lookRun ?? 0) + 1) % 8; return { mode, c1: [...this.color], c2: [...this.color2], run: mode === 'place' ? Math.round(mod((x + y * .6) / this.u / 400, 1) * 16) / 16 : this.lookRun / 8 }; }
  // New colors for the sticker in your hand.
  relook() { if (this.sel?.art) this.edit(i => i.look = this.look(i.x, i.y)); }
  stampAt(x, y) {
    this.report('stamp', { i: ART_NAMES.indexOf(this.opts.stamp.name), size: Math.min(1, this.stampSize / this.h * 2), speed: this.speed });
    const a = this.adv.stamp, full = this.stampSize, s = full * (1 - a.vary * this.rand()), bmp = feathered(artBitmap(this.opts.stamp.name, s, a.tint === 'own' ? null : this.look(x, y), this.shapeOf(this.opts.stamp.name)), a.soft), z = s * bmp.w / Math.max(4, Math.round(s)), rot = a.angle * Math.PI / 180 + (this.rand() - .5) * TAU * a.turn, fan = this.fan;
    fan.forEach((f, i) => { const [px, py] = f([x, y]), twin = fan.length === 2 && i === 1; this.stampBmp(bmp, px, py, z, z, twin ? -rot : rot + (fan.length > 2 ? i * TAU / fan.length : 0), this.opts.stamp.flip !== twin, a.opacity); });
  }
  sprite(s) { this.sprites.push({ rot: 0, flip: false, alpha: 1, t: 0, scale: 1, scaleX: 1, seed: this.rand() * 9, ...s, x0: s.x, y0: s.y, rot0: s.rot || 0 }); }
  actor(step) { this.actors.push(step); }
  stepPaint(dt) {
    this.actors = this.actors.filter(f => f(dt));
    let done = false;
    for (const s of this.sprites) {
      s.t += dt; MOVES[s.move](s, Math.min(s.t, s.ttl), Math.min(1, s.t / s.ttl), this.u);
      if (s.t >= s.ttl) { s.dead = done = true; this.report('dry', { move: s.move, i: this.dried = (this.dried ?? 0) + 1, p: [s.x, s.y] }); this.stampBmp(s.bmp, s.x, s.y, s.w, s.h, s.rot, s.flip, s.alpha); }   // it dries where it is
    }
    if (done) this.sprites = this.sprites.filter(s => !s.dead);
    this.develop();
  }

  // --- floating items: stickers, movers, text, cut-outs ---
  addItem(it) { this.begin(false); const i = { id: nextId++, rot: 0, flip: false, x: this.center[0], y: this.center[1], ...this.adv.grab, ...it }; this.items.push(i); this.selected = i.id; this.opts.grab.what = 'things'; this.commit(); this.report('place', { size: i.type === 'text' ? .15 : i.h / this.h, p: [i.x, i.y] }); return i; }
  addSticker(name, mot = null, x, y) { const s = 90 * this.u; const it = { type: mot ? 'mover' : 'sticker', art: name, motion: mot, w: s, h: s, look: this.look(x, y), geo: this.shapeOf(name) }; if (x !== undefined) Object.assign(it, { x, y }); return this.addItem(it); }
  addText(x, y) { const o = this.opts.text; const it = this.addItem({ type: 'text', x, y, w: 1, h: 1, text: 'Hello', ...o, color: this.color, ...this.adv.text, fresh: true }); this.layoutText(it); this.emit('editText', { item: it }); return it; }
  layoutText(it) { delete it.quad; delete it.raw; const old = it.bmp?.base || 0; it.bmp = this.services.text({ ...it, size: it.size * this.u }); const k = old ? it.h / old : 1; it.bmp.base = it.bmp.h; it.w = it.bmp.w * k; it.h = it.bmp.h * k; }
  get sel() { return this.items.find(i => i.id === this.selected); }
  // THE GEOMETRY OF ANIMALS AND THINGS. Three layers of numbers, later ones winning: the
  // normal ones, those for all shapes, those for this one. Only differences are stored.
  shapeOf(name) { return { ...NORMAL_GEO, ...this.shapes.all, ...this.shapes.each[name] }; }
  setShape(name, k, v) {
    if (!name) { if (v === NORMAL_GEO[k]) delete this.shapes.all[k]; else this.shapes.all[k] = v; return; }
    const own = this.shapes.each[name] ??= {}, usual = this.shapes.all[k] ?? NORMAL_GEO[k]; if (v === usual) delete own[k]; else own[k] = v;
    if (!Object.keys(own).length) delete this.shapes.each[name];
  }
  // A placed sticker carries its own numbers. A bent one is bent again to the same corners.
  reshape(it, k, v) { const q = it.quad && this.quadOf(it); it.geo = { ...OLD_GEO, ...it.geo, [k]: v }; delete it.raw; if (q) { delete it.bmp; this.bendItem(it, q); } }
  // A placed sticker keeps the picture it was placed with. The settings for colors and
  // crudeness, and the stamp editor, only change what is made afterwards.
  itemBitmap(it) {
    if (it.bmp) return it.bmp; const size = Math.min(256, Math.max(32, 2 ** Math.ceil(Math.log2(it.w)))), look = it.tint === 'own' ? null : it.look, key = [it.id, it.art, size, JSON.stringify(look), JSON.stringify(it.geo)].join(), kept = this.pictures ??= new Map();
    let b = kept.get(key); if (!b) { if (kept.size > 800) kept.delete(kept.keys().next().value); kept.set(key, b = artBitmap(it.art, size, look, it.geo || OLD_GEO)); } return b;
  }
  edit(f) { const it = this.sel; if (!it) return; this.begin(); f(it); this.commit(); }
  // Turn the tap by the opposite of the item's angle; then the test is a plain box.
  hit(x, y) { return this.items.findLast(i => { const [a, b] = rotate(x - i.x, y - i.y, -i.rot); return Math.abs(a) < i.w / 2 + 6 * this.u && Math.abs(b) < i.h / 2 + 6 * this.u; }); }
  // GRAB POINTS (free.js has the math). A sticker is a turned rectangle until a corner is
  // pulled on its own; from then on it also keeps its four corners, and the untouched
  // picture, so bending it again never wears it out.
  quadOf(it) { return it.quad ? it.quad.map(p => [it.x + p[0], it.y + p[1]]) : rectQuad(it.x, it.y, it.w, it.h, it.rot); }
  handles(it) { const p = points(this.quadOf(it), 22 * this.u); return { size: p[2], turn: p[8], all: p }; }
  // Outside the frame a point is easy to hit. Inside, it reaches at most a quarter of the
  // short side, so even a thin word keeps a middle to hold it by.
  pointAt(q, x, y) {
    const side = Math.min(...q.map((a, i) => Math.hypot(a[0] - q[(i + 1) % 4][0], a[1] - q[(i + 1) % 4][1]))), wide = 14 * this.u / Math.max(1, this.zoom), near = inQuad(q, [x, y]) ? Math.min(wide, side / 4) : wide, p = points(q, 22 * this.u);
    for (const k of [8, 2, 0, 1, 3, 4, 5, 6, 7]) if (Math.hypot(x - p[k][0], y - p[k][1]) < near) return k; return inQuad(q, [x, y]) ? 9 : -1; }
  get way() { const w = this.opts.grab.pull; return this.keys.ctrl ? 'free' : this.keys.shift && w === 'keep' ? 'stretch' : w; }
  // Give a sticker new corners.
  bendItem(it, q, bend) {
    if (!bend && !it.quad && isRect(q)) { const m = middle(q); Object.assign(it, { x: m[0], y: m[1], w: Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), h: Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), rot: Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) }); return; }
    if (!it.raw) { let b = this.itemBitmap(it); if (it.flip) { const f = bitmap(b.w, b.h); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) f.data.set(b.data.subarray((y * b.w + x) * 4, (y * b.w + x) * 4 + 4), (y * b.w + b.w - 1 - x) * 4); b = f; } it.raw = b; }
    const n = bent(it.raw, q); Object.assign(it, { bmp: n.b, x: n.x, y: n.y, w: n.b.w, h: n.b.h, rot: 0, flip: false, quad: q.map(p => [p[0] - n.x, p[1] - n.y]) });
  }
  // Would a drag from here move the view instead of something on the page?
  pans(x, y) { if (this.tool !== 'grab' || this.keys.ctrl) return false; const o = this.opts.grab.what; if (o === 'view') return true; if (o === 'layer') { const q = this.layerQuad(); return !q || this.pointAt(q, x, y) < 0; } return !(this.sel && this.pointAt(this.quadOf(this.sel), x, y) >= 0) && !this.hit(x, y); }
  grabDown(x, y) {
    if (this.tool === 'grab' && this.opts.grab.what === 'layer') return this.layerDown(x, y);
    let k = -1, it = this.sel; if (it && !this.keys.ctrl) k = this.pointAt(this.quadOf(it), x, y); if (k === 9 && this.hit(x, y) !== it && !this.also.includes(this.hit(x, y)?.id)) k = -1;
    if (k < 0) {
      it = this.hit(x, y); k = 9; if (!it) { this.selected = null; this.also = []; this.emit('change'); return; }
      // Ctrl and click collects several things, which then move, and leave, together.
      if (this.keys.ctrl) { const has = this.also.includes(it.id) || it.id === this.selected; if (has) { this.also = this.also.filter(i => i !== it.id); if (it.id === this.selected) this.selected = this.also.pop() ?? null; } else { if (this.selected) this.also.push(this.selected); this.selected = it.id; } this.report('pick', { i: this.also.length }); this.emit('change'); return; }
      if (this.also.includes(it.id)) { this.also = [...this.also.filter(i => i !== it.id), this.selected]; } else this.also = [];
    }
    if (it.id !== this.selected) this.report('pick', { i: Math.max(0, ART_NAMES.indexOf(it.art)), size: it.h / this.h });
    this.begin(); this.selected = it.id; this.stroke = { grab: true, k, p: [x, y], it: { ...it }, q: this.quadOf(it), rest: this.items.filter(i => this.also.includes(i.id)).map(i => ({ id: i.id, x: i.x, y: i.y })) }; this.emit('change');
  }
  grabMove(x, y) {
    const st = this.stroke, { p, k, it: o } = st; st.moved = true; if (st.layer) { st.to = [x, y]; st.dirty = true; return; } const it = this.sel; if (!it) return;
    if (k === 9) {
      let dx = x - p[0], dy = y - p[1]; if (this.keys.shift) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0;
      const over = [o.x + dx < 0, o.x + dx > this.w, o.y + dy < 0, o.y + dy > this.h].indexOf(true); if (over >= 0 && st.wall !== over) this.report('bounce', { what: 'wall', i: over, speed: this.speed }); st.wall = over; it.x = clamp(o.x + dx, 0, this.w); it.y = clamp(o.y + dy, 0, this.h);
      for (const r of st.rest) { const i = this.items.find(q => q.id === r.id); if (i) { i.x = clamp(r.x + it.x - o.x, 0, this.w); i.y = clamp(r.y + it.y - o.y, 0, this.h); } } return;
    }
    const way = this.way, q = drag(st.q, k, p, [x, y], way, { centered: this.keys.alt, steps: this.keys.shift }); this.bendItem(it, q, way === 'free' && k < 8);
  }
  // THE WHOLE LAYER, or the selected part of it, by the same grab points. On the first pull
  // the paint is lifted out: `src` is that paint, `rest` the layer without it. Every move
  // lays src back into its new corners, always from the untouched copy, so ten small pulls
  // look as good as one. Painting, or any other action, lets go of it.
  layerBox() {
    const key = [this.active, this.undoStack.length, this.redoStack.length, this.strokes, this.w, this.h].join() + (this.picked ? 'p' + this.picked.box.x0 + ',' + this.picked.box.y0 + ',' + this.picked.box.x1 : ''); if (this.boxKey === key) return this.boxNow; this.boxKey = key;
    const p = this.layer.page, m = this.picked?.mask; let b = null; if (p.solid && !m) b = this.fullBox; else for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const i = y * this.w + x; if (p.data[i * 4 + 3] > 8 && (!m || m[i] > 8)) b = grow(b, x, y); } return this.boxNow = b;
  }
  layerQuad() { if (this.free) return this.free.quad; const b = this.layerBox(); return b && [[b.x0, b.y0], [b.x1 + 1, b.y0], [b.x1 + 1, b.y1 + 1], [b.x0, b.y1 + 1]]; }
  liftLayer() {
    if (this.free) return this.free; const b = this.layerBox(), p = this.layer.page, m = this.picked?.mask; if (!b) return null; const src = bitmap(b.x1 - b.x0 + 1, b.y1 - b.y0 + 1), rest = p.data.slice(), quad = this.layerQuad();
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const n = (y + b.y0) * this.w + x + b.x0, i = n * 4, j = (y * src.w + x) * 4, k = m ? m[n] / 255 : 1; if (!k) continue; src.data[j] = rest[i]; src.data[j + 1] = rest[i + 1]; src.data[j + 2] = rest[i + 2]; src.data[j + 3] = rest[i + 3] * k; if (p.solid) for (let c = 0; c < 3; c++) rest[i + c] += (255 - rest[i + c]) * k; else rest[i + 3] *= 1 - k; }
    this.picked = null; return this.free = { src, rest, quad, mips: [], words: m ? null : this.layer.words && { box: b, quad: this.layer.words.quad } };
  }
  layerDown(x, y) {
    if (this.keys.ctrl && this.pointAt(this.layerQuad() || rectQuad(-99, -99, 1, 1), x, y) in { '-1': 1, 9: 1 }) { const i = ((y | 0) * this.w + (x | 0)) * 4, l = this.layers.findLast(q => q.visible && q.page.data[i + 3] > 40); if (l) { this.pickLayer(l.id); this.emit('change'); } return; }
    const q = this.layerQuad(), k = q ? this.pointAt(q, x, y) : -1; if (k < 0) return; if (!this.liftLayer()) return;
    this.freeing = true; this.begin(false); this.freeing = false; this.stroke = { grab: true, layer: true, k, p: [x, y], q }; this.report('pick', { i: 4, size: .5 }); this.emit('change');
  }
  layLayer(quad) { const f = this.free, p = this.layer.page; if (!f) return; f.quad = quad; p.data.set(f.rest); warpInto(p, f.src, quad, f.mips); p.markAll();
    // Words remember where they were pulled to, so that other words can go to the same place.
    if (f.words) { const go = through(quad), { box: b } = f.words; this.layer.words = { ...this.layer.words, bang: null, quad: f.words.quad.map(q => go((q[0] - b.x0) / (b.x1 + 1 - b.x0), (q[1] - b.y0) / (b.y1 + 1 - b.y0))) }; }
  }
  freeStep() { const st = this.stroke; if (!st?.layer || !st.dirty) return; st.dirty = false; this.layLayer(drag(st.q, st.k, st.p, st.to, this.way, { centered: this.keys.alt, steps: this.keys.shift })); }
  // Buttons for the layer: each is one step. f gets the corners and the middle.
  layerSet(f) { const q = this.layerQuad(); if (!q || !this.liftLayer()) { this.report('nothing'); return; } this.freeing = true; this.begin(false); this.freeing = false; this.layLayer(f(q, middle(q))); this.commit(); this.report('switch', { on: true }); this.emit('change'); }
  flipItem() { this.edit(i => { if (i.quad) this.bendItem(i, i.quad.map(p => [i.x - p[0], i.y + p[1]]), true); else i.flip = !i.flip; }); this.report('switch', { on: !!this.sel?.flip }); }
  frontItem() { this.edit(i => { this.items.splice(this.items.indexOf(i), 1); this.items.push(i); }); }
  deleteItem() { if (!this.sel) return; this.begin(); this.items = this.items.filter(i => i.id !== this.selected && !this.also.includes(i.id)); this.selected = null; this.also = []; this.commit(); this.report('trash'); }
  copyItem(cut) { if (!this.sel) return; this.clip = { ...this.sel }; if (cut) this.deleteItem(); this.emit('change'); }
  paste(x, y) { if (!this.clip) return; const c = { ...this.clip }; delete c.id; this.addItem({ ...c, x: x ?? clamp(c.x + 24 * this.u, 0, this.w), y: y ?? clamp(c.y + 24 * this.u, 0, this.h) }); }
  // A new layer, right above the one in hand, with just this sticker painted on it.
  sheetFor(it) {
    const l = makeLayer(++this.names, 'Cutout ' + this.names, this.w, this.h, false, this.shared); blit(l.page, this.itemBitmap(it), it.x, it.y, it.w, it.h, it.rot, it.flip, it.alpha ?? 1); l.page.markAll();
    this.layers.splice(this.layers.indexOf(this.layer) + 1, 0, l); return l;
  }
  // Pasted where it came from, so it lies exactly over the original.
  pasteLayer() {
    if (!this.clip || this.layers.length >= MOST_LAYERS) { this.report('nothing'); return; }
    this.layerDo(() => { this.active = this.sheetFor(this.clip).id; }, ['door', { open: true }]); this.selected = null; this.also = []; this.tool = 'grab'; this.opts.grab.what = 'layer'; this.emit('change');
  }
  drawItems(dst, items = this.items) { for (const i of items) blit(dst, this.itemBitmap(i), i.x, i.y, i.w, i.h, i.rot, i.flip, i.alpha ?? 1); }
  flatten(all = true) { const list = all ? this.items : this.items.filter(i => i === this.sel || this.also.includes(i.id)); if (!list.length) return; this.begin(false); this.drawItems(this.page, list); this.page.markAll(); this.items = this.items.filter(i => !list.includes(i)); this.selected = null; this.commit(); this.report('shove'); }
  // The picture with nothing behind it: no paper, only paint.
  bare() { const film = this.layers.map(l => l.page.solid ? { ...l, visible: false } : l), on = v => { const c = { w: this.w, h: this.h, data: composite(film, this.w, this.h, undefined, undefined, film.length, v) }; this.drawItems(c); return c.data; }; return { w: this.w, h: this.h, data: seeThrough(on(255), on(0)) }; }
  composite() { const c = { w: this.w, h: this.h, data: composite(this.layers, this.w, this.h) }; this.drawItems(c); return c; }

  // --- scissors ---
  cutPath(st) {
    const [x0, y0] = st.start, [x1, y1] = st.p, s = this.opts.cut.shape;
    if (s === 'rect') return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    if (s === 'oval') return Array.from({ length: 64 }, (_, i) => [(x0 + x1) / 2 + (x1 - x0) / 2 * Math.cos(i * TAU / 64), (y0 + y1) / 2 + (y1 - y0) / 2 * Math.sin(i * TAU / 64)]);
    return st.pts;
  }
  cutOut(pts) {
    if (pts.length < 3) return; const cover = new Float32Array(this.w * this.h); let box = null;
    polyCover(pts, this.w, this.h, (x, y, c) => { cover[y * this.w + x] = c; box = grow(box, x, y); });
    if (!box || box.x1 - box.x0 < 2 || box.y1 - box.y0 < 2) return;
    const own = this.opts.cut.to === 'layer' && this.layers.length < MOST_LAYERS;      // no room for another layer: a sticker, then
    this.begin(true, 'cut'); if (own) this.pre = [this.wholePatch(this.layer)]; const it = this.lift(cover, box, !this.opts.cut.keep, this.adv.cut.feather), l = own && this.sheetFor(it); if (!own) this.items.push(it);
    this.commit(); this.tool = 'grab'; this.opts.grab.what = own ? 'layer' : 'things'; if (own) this.active = l.id; else this.selected = it.id; this.emit('change'); this.report('snip');
  }
  // Copy the covered part of the page into a sticker, and maybe clear it. `cover` runs from
  // 0 to 1 and covers the whole page; `box` is the part of it that matters.
  lift(cover, box, clear, feather = 0) {
    const pad = Math.ceil(feather * this.u), x0 = Math.max(0, box.x0 - pad), y0 = Math.max(0, box.y0 - pad), b = bitmap(Math.min(this.w - 1, box.x1 + pad) - x0 + 1, Math.min(this.h - 1, box.y1 + pad) - y0 + 1), d = this.page.data, part = new Float32Array(b.w * b.h);
    for (let y = 0; y < b.h; y++) part.set(cover.subarray((y + y0) * this.w + x0, (y + y0) * this.w + x0 + b.w), y * b.w); if (feather) soften(part, b.w, b.h, feather * this.u);
    part.forEach((c, k) => {
      if (!c) return; const x = k % b.w + x0, y = (k / b.w | 0) + y0, i = (y * this.w + x) * 4, j = k * 4;
      b.data[j] = d[i]; b.data[j + 1] = d[i + 1]; b.data[j + 2] = d[i + 2]; b.data[j + 3] = c * d[i + 3];
      if (clear) { if (this.page.solid) for (let k = 0; k < 3; k++) d[i + k] += (255 - d[i + k]) * c; else d[i + 3] *= 1 - c; }
    });
    if (clear) this.page.mark(x0, y0, x0 + b.w, y0 + b.h);
    return { id: nextId++, type: 'cut', bmp: b, x: x0 + b.w / 2, y: y0 + b.h / 2, w: b.w, h: b.h, rot: 0, flip: false };
  }

  // --- selecting ---
  // A selection is a picture of numbers, 0 outside to 255 inside, so it can have any shape,
  // holes and soft edges. `loops` is its outline, only for show.
  pickDown(x, y) {
    const how = this.opts.select.how; if (how === 'pen') return this.penDown(x, y);
    const st = this.stroke = { p: [x, y], start: [x, y], pts: [[x, y]] };
    if (how === 'magnet') { const c = this.composite(); st.map = edgeMap(c.data, this.w, this.h, Math.max(1, Math.round(1.6 * this.u))); st.from = snap(st.map, x, y, this.adv.select.reach * this.u); st.first = st.from; st.done = [st.from]; st.live = []; }
  }
  pickMove(x, y) {
    const st = this.stroke; if (st.nib) return this.penMove(x, y); st.p = [x, y]; if (Math.hypot(x - st.start[0], y - st.start[1]) > 4 * this.u) st.far = true; if (this.opts.select.how === 'free') st.pts.push([x, y]); if (!st.map) return;
    const a = this.adv.select, u = this.u; let path = wire(st.map, st.from, snap(st.map, x, y, a.reach * u), a.magnet);
    // COOLING. Once the wire is long, its first half is surely right: fix it and go on
    // from there. The search stays small, and a late slip cannot bend the early part.
    if (Math.hypot(x - st.from[0], y - st.from[1]) > 60 * u) { const n = path.length >> 1; st.done.push(...path.slice(1, n + 1)); st.from = path[n]; path = path.slice(n); if (n < 1) { st.done.push([x, y]); st.from = [x, y]; path = []; } this.report('corner', { i: st.done.length % 12 }); }
    st.live = path;
  }
  pickPath(st) {
    const how = this.opts.select.how, [x0, y0] = st.start; let [x1, y1] = st.p; if (how === 'magnet') return [...st.done, ...st.live]; if (how === 'free') return st.pts;
    // Perfect square or circle: the longer side counts, in the direction you drag.
    if (this.adv.select.even === 'even') { const s = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); x1 = x0 + (x1 < x0 ? -s : s); y1 = y0 + (y1 < y0 ? -s : s); }
    return how === 'oval' ? Array.from({ length: 72 }, (_, i) => [(x0 + x1) / 2 + (x1 - x0) / 2 * Math.cos(i * TAU / 72), (y0 + y1) / 2 + (y1 - y0) / 2 * Math.sin(i * TAU / 72)]) : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  }
  pickUp(st) {
    if (st.nib) return this.penUp();
    if (!st.far) { if (this.opts.select.add === 'new' && !this.keys.shift && !this.keys.alt) this.unpick(); return; }       // a plain tap lets go
    const pts = this.pickPath(st); if (st.map) pts.push(...wire(st.map, pts.at(-1), st.first, this.adv.select.magnet));
    this.pickLoop(pts);
  }
  // Join a new outline to what was selected before.
  pickLoop(pts, add = this.keys.shift ? 'more' : this.keys.alt ? 'less' : this.opts.select.add) {
    if (pts.length < 3) return; const c = new Float32Array(this.w * this.h); polyCover(pts, this.w, this.h, (x, y, v) => c[y * this.w + x] = v);
    if (this.adv.select.soft) soften(c, this.w, this.h, this.adv.select.soft * this.u);
    const old = add !== 'new' && this.picked?.mask, m = new Uint8Array(this.w * this.h); for (let i = 0; i < m.length; i++) m[i] = 255 * (add === 'less' ? old ? old[i] / 255 * (1 - c[i]) : 0 : old ? Math.max(old[i] / 255, c[i]) : c[i]);
    this.setPicked(m); this.report('snip');
  }
  // PICK BY COLOR. Double-click: the area of one color around that spot. Ctrl and click: add
  // such an area, or take it away if it was selected. Ctrl and double-click: that color
  // everywhere. How different a color may be is "Color reach" in the controls.
  wand(x, y, { add = false, every = false } = {}) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; this.nib = null; this.stroke = null;
    const { data: d } = this.composite(), tol = this.adv.select.tol, m = new Uint8Array(this.w * this.h), i = (y * this.w + x) * 4;
    if (every) for (let j = 0; j < m.length; j++) { const k = j * 4, e = Math.abs(d[k] - d[i]) + Math.abs(d[k + 1] - d[i + 1]) + Math.abs(d[k + 2] - d[i + 2]); m[j] = e <= tol ? 255 : e <= tol + 40 ? 255 - (e - tol) / 40 * 255 : 0; }
    else { const f = flood({ w: this.w, h: this.h, data: d }, x, y, tol).mask; for (let j = 0; j < m.length; j++) m[j] = f[j] === 1 ? 255 : f[j] ? 160 : 0; }
    const old = add && this.picked?.mask, less = old && old[y * this.w + x] > 127; if (old) for (let j = 0; j < m.length; j++) m[j] = less ? Math.min(old[j], 255 - m[j]) : Math.max(old[j], m[j]);
    this.setPicked(m); this.report('snip');
  }
  // The shape of one sticker or of words.
  pickItem(it = this.sel) { if (!it) return; const c = { w: this.w, h: this.h, data: new Uint8ClampedArray(this.w * this.h * 4) }; this.drawItems(c, [{ ...it, alpha: 1 }]); this.nib = null; const m = new Uint8Array(this.w * this.h); for (let i = 0; i < m.length; i++) m[i] = c.data[i * 4 + 3]; this.setPicked(m); this.report('snip'); }
  // TEXTURES INSIDE WORDS. Things float above every layer, so paint can only lie under them.
  // Give the thing a layer of its own instead, lock that layer to its paint, and select it:
  // then every brush, mixer, fill and explosion stays inside the letters.
  itemToLayer(it = this.sel) {
    if (!it || this.layers.length >= MOST_LAYERS) { this.report('nothing'); return; } const name = it.type === 'text' ? '“' + it.text.trim().split('\n')[0].slice(0, 14) + '”' : it.art ? it.art[0].toUpperCase() + it.art.slice(1) : 'Cutout';
    this.layerDo(() => { const l = makeLayer(++this.names, name, this.w, this.h, false, this.shared); l.lock = true; blit(l.page, this.itemBitmap(it), it.x, it.y, it.w, it.h, it.rot, it.flip, it.alpha ?? 1); l.page.markAll(); this.layers.push(l); this.active = l.id; this.items = this.items.filter(i => i.id !== it.id); this.selected = null; this.also = []; }, ['door', { open: true }]);
    this.pickPaint(); this.setTool('brush');
  }
  // FIT ON THE PAGE. A line of type twice as wide as the page needs letters half the size:
  // width grows in step with letter size, so the new size is size * room / width. Changing
  // the letters, not stretching their picture, keeps them sharp.
  fitText(it) {
    const c = this.canvas, by = Math.min(1, c.w * .94 / it.w, c.h * .94 / it.h); if (by === 1) return;
    it.size = Math.max(6, Math.floor(it.size * by)); this.layoutText(it);
    it.x = clamp(it.x, c.x + Math.min(it.w, c.w) / 2, c.x + c.w - Math.min(it.w, c.w) / 2);
  }
  // --- word layers ---
  // Ordinary paint on a layer of its own, plus a note of what it says: `words`. Brushes,
  // mixers, explosions and the grab points treat it like any other paint. Change the note,
  // and the layer is drawn again from it, at the same place, just as turned and pulled. If
  // an explosion was the last thing that happened to it, the new words explode the same way.
  get words() { return this.layer.words || null; }
  wordsAt(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null; return this.layers.findLast(l => l.words && l.visible && inQuad(l.words.quad, [x, y])) || null; }
  addWords(look, x = this.center[0], y = this.center[1], text = 'Hello') {      // the middle, unless told otherwise
    if (this.layers.length >= MOST_LAYERS) { this.report('nothing'); this.emit('full'); return null; } this.opts.text.look = look;
    const l = this.layerDo(() => {
      const l = makeLayer(++this.names, '', this.w, this.h, false, this.shared), w = { ...fresh(look, this.color, this.color2), text }; let b = this.services.words(w, w.size * this.u); const c = this.canvas, k = Math.min(1, c.w * .9 / b.w, c.h * .9 / b.h); if (k < 1) { w.size = Math.max(20, Math.floor(w.size * k)); b = this.services.words(w, w.size * this.u); }
      w.quad = rectQuad(clamp(x, c.x + Math.min(b.w, c.w) / 2, c.x + c.w - Math.min(b.w, c.w) / 2), clamp(y, c.y + Math.min(b.h, c.h) / 2, c.y + c.h - Math.min(b.h, c.h) / 2), b.w / (b.scale || 1), b.h / (b.scale || 1)); w.box = { w: b.w / (b.scale || 1), h: b.h / (b.scale || 1) }; l.words = w; l.name = nameFor(text); warpInto(l.page, b, w.quad); l.page.markAll(); this.layers.splice(this.layers.indexOf(this.layer) + 1, 0, l); this.active = l.id; return l;
    }, ['place', { size: .4 }]); this.setTool('text'); this.emit('words', { fresh: true }); return l;
  }
  // `done` closes the undo step, so a dragged slider is one step.
  setWords(change, done = true) {
    if (!this.words) return; if (!this.wording) { this.cancel(); this.begin(false); this.wording = true; } const l = this.layer, was = l.words, w = { ...was, ...change }; if (change.text !== undefined) l.name = nameFor(w.text);
    // Words that were pulled larger are drawn larger, not stretched: count how many page
    // pixels one pixel of the flat words covers now.
    if (change.size !== undefined) w.want = w.size;
    // Typing more may not push the words off the canvas: use smaller letters, and go back to
    // the size you chose as soon as they fit again. Words pulled out of shape are left alone.
    if (change.size === undefined && isRect(was.quad)) { const c = this.canvas, part = Math.hypot(was.quad[1][0] - was.quad[0][0], was.quad[1][1] - was.quad[0][1]) / was.box.w, want = w.want ?? w.size, full = this.services.words({ ...w, size: want }, want * this.u * .5), wide = full.w / (full.scale || 1) * 2 * part; w.want = want; w.size = Math.max(12, Math.min(want, Math.floor(want * c.w * .94 / wide))); }
    const grown = Math.sqrt(Math.abs(shoelace(was.quad)) / Math.max(1, was.box.w * was.box.h)), k = clamp(grown, .25, 6), b = this.services.words(w, w.size * this.u * k), s = k * (b.scale || 1), box = { w: b.w / s, h: b.h / s }, quad = samePlace(through(was.quad), was.box, box);
    w.box = box; w.quad = quad.every(p => p.every(Number.isFinite)) && isConvex(quad) ? quad : was.quad; l.words = w; const p = l.page; p.data.fill(0); warpInto(p, b, w.quad); p.markAll();
    const bl = this.live, q = bl?.parts.length === 1 && bl.parts[0].id === l.id && w.bang === bl.b.seed && bl.parts[0]; if (q) this.bake({ ...bl, parts: [{ ...q, src: { ...q.src, data: p.data.slice() } }] }, bl.t);
    if (done) { this.wording = false; this.commit(); this.report('letter', { i: w.text.length % 32 }); } this.emit('change');
  }
  // Everything painted on one layer.
  pickPaint(id = this.active) { const d = byId(this.layers, id)?.page.data; if (!d) return; this.nib = null; const m = new Uint8Array(this.w * this.h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3]; this.setPicked(m); this.report('snip'); }
  setPicked(mask) {
    this.land();
    this.canScrub = false;      // the explosion's slider gives way to the selection's buttons
    const w = this.w, h = this.h, on = new Uint8Array(w * h); let box = null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = mask[y * w + x]; if (v) box = grow(box, x, y); on[y * w + x] = v > 127 ? 1 : 0; }
    // One empty row all round, so an outline that touches the page's edge still closes.
    const W = w + 2, wide = new Uint8Array(W * (h + 2)); for (let y = 0; y < h; y++) wide.set(on.subarray(y * w, y * w + w), (y + 1) * W + 1);
    this.picked = box && { mask, box, loops: trace(wide, W, h + 2).map(l => thin(l.map(p => [p[0] - 1, p[1] - 1]), .8)).filter(l => l.length > 3) }; this.emit('change');
  }
  unpick() { if (!this.picked && !this.nib) return; this.picked = this.nib = null; this.report('switch', { on: false }); this.emit('change'); }
  pickAll() { this.nib = null; this.setPicked(new Uint8Array(this.w * this.h).fill(255)); this.report('snip'); }
  pickRest() { this.nib = null; this.setPicked(this.picked ? this.picked.mask.map(v => 255 - v) : new Uint8Array(this.w * this.h).fill(255)); this.report('switch', { on: true }); }
  // --- the curve pen ---
  penDown(x, y) {
    const n = this.nib ??= { nodes: [], closed: false }, near = p => Math.hypot(p[0] - x, p[1] - y) < 11 * this.u; this.stroke = { nib: true, p: [x, y], start: [x, y] };
    for (let i = 0; i < n.nodes.length; i++) { const q = n.nodes[i]; if (q.out) for (const s of [1, -1]) if (near([q.p[0] + q.out[0] * s, q.p[1] + q.out[1] * s]) && !near(q.p)) { n.grab = { i, arm: s }; return; } }
    const i = n.nodes.findIndex(q => near(q.p));
    if (i === 0 && !n.closed && n.nodes.length > 2) { n.closed = true; n.grab = { i, shut: true }; this.report('door', { open: false }); return; }
    if (i >= 0) { n.grab = { i }; return; }
    if (n.closed) { this.nib = { nodes: [], closed: false }; return this.penDown(x, y); }      // away from the shape: start a new one
    n.nodes.push({ p: [x, y] }); n.grab = { i: n.nodes.length - 1, fresh: true }; this.report('corner', { i: n.nodes.length % 12 }); this.emit('change');
  }
  penMove(x, y) {
    const n = this.nib, k = n?.grab; if (!k) return; const q = n.nodes[k.i], far = Math.hypot(x - this.stroke.start[0], y - this.stroke.start[1]); if (!k.moved && far < 4 * this.u) return; k.moved = true;
    if (k.arm) q.out = [(x - q.p[0]) * k.arm, (y - q.p[1]) * k.arm]; else if (k.fresh) q.out = [x - q.p[0], y - q.p[1]]; else if (!k.shut) q.p = [x, y];
  }
  penUp() {
    const n = this.nib, k = n?.grab; if (!k) return; n.grab = null;
    if (!k.moved && !k.fresh && !k.shut && !k.arm) { const q = n.nodes[k.i]; if (q.out || q.corner) { delete q.out; q.corner = !q.corner; } else q.corner = true; }        // tap a node: round or sharp
    if (n.closed) this.pickLoop(penLoop(n.nodes, true, this.adv.select.curve), 'new'); this.emit('change');
  }
  // Turn the biggest outline into a few nodes you can pull about.
  penFrom() {
    const loops = this.picked?.loops; if (!loops?.length) return; const l = loops.reduce((a, b) => b.length > a.length ? b : a), pts = thin(l, 3.2 * this.u).slice(0, -1); if (pts.length < 3) return;
    this.opts.select.how = 'pen'; this.nib = { nodes: pts.map(p => ({ p })), closed: true }; this.report('corner', { i: 5 }); this.emit('change');
  }
  penRedo() { if (this.nib?.closed) this.pickLoop(penLoop(this.nib.nodes, true, this.adv.select.curve), 'new'); }
  // What you can do with it.
  usePicked(what) {
    const q = this.picked; if (!q) { this.report('nothing'); return; } const { box } = q, cover = Float32Array.from(q.mask, v => v / 255);
    if (what === 'copy') { this.clip = this.lift(cover, box, false); delete this.clip.id; this.report('pick', { i: 3, size: .4 }); this.emit('change'); return; }
    if (what === 'cut' || what === 'move') {
      this.picked = null; this.nib = null; this.begin(true, 'cut'); const it = this.lift(cover, box, true); if (what === 'cut') { this.clip = { ...it }; delete this.clip.id; } else this.items.push(it); this.commit();
      if (what === 'move') { this.tool = 'grab'; this.opts.grab.what = 'things'; this.selected = it.id; } this.report('snip'); this.emit('change'); return;
    }
    if (what === 'layer') {
      if (this.layers.length >= MOST_LAYERS) { this.report('nothing'); return; } const from = this.layer.page.data;
      this.layerDo(() => { const l = makeLayer(++this.names, 'Cutout ' + this.names, this.w, this.h, false, this.shared), d = l.page.data; d.set(from); for (let i = 0; i < cover.length; i++) d[i * 4 + 3] *= cover[i]; this.layers.splice(this.layers.indexOf(this.layer) + 1, 0, l); this.active = l.id; }, ['door', { open: true }]); this.unpick(); return;
    }
    if (what === 'erase') { this.begin(true, 'erase'); this.page.wipe(); if (this.page.solid) this.page.mask.fill(255); this.commit(); this.report('shove'); return; }
    if (what === 'fill') {      // whatever the Fill tool is set to; blends run across the selection
      this.begin(true, 'fill'); const st = { start: [box.x0, box.y0], fill: { mask: Uint8Array.from(q.mask, v => v ? 1 : 0), box, look: this.page.base, own: false, under: true } }; this.pour(st, box.x1, box.y1); this.commit(); this.report('fill', { size: (box.x1 - box.x0) * (box.y1 - box.y0) / (this.w * this.h), color: this.color });
    }
  }

  // --- whole-page actions ---
  bigErase() { this.begin(true, 'erase'); this.page.wipe(); this.wiping = true; this.commit(); this.wiping = false; this.report('shove'); }
  setBackground(bmp) { this.begin(true, 'page'); this.page.wipe(); const c = this.canvas, k = Math.max(c.w / bmp.w, c.h / bmp.h); blit(this.page, bmp, ...this.center, bmp.w * k, bmp.h * k); this.page.markAll(); this.commit(); }
  // Something to try a tool on: a full-page pattern, or simple shapes on empty paper.
  tryPage(name) {
    if (name !== 'shapes') return this.setPattern(name); this.begin(true, 'page'); this.page.wipe(); const side = Math.min(this.w / 3, this.h / 2) * .92, list = ['fish', 'house', 'butterfly', 'tree', 'frog', 'heart'], tall = this.h > this.w;
    list.forEach((n, i) => { const across = tall ? 2 : 3, down = 6 / across, size = Math.min(this.w / across, this.h / down) * .9, b = artBitmap(n, Math.round(size), { mode: 'rainbow', c1: this.color, c2: this.color2, run: i / 6 }, this.shapeOf(n)); blit(this.page, b, this.w * (i % across + .5) / across, this.h * ((i / across | 0) + .5) / down, size, size); });
    this.page.markAll(); this.commit();
  }
  setPattern(name) { this.begin(true, 'page'); const d = this.page.data; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const j = (y * this.w + x) * 4; d.set(MULTI[name](x / this.u, y / this.u), j); d[j + 3] = 255; } this.page.markAll(); this.commit(); }
  starter(level) { const { settings, u } = this; this.resize(this.w, this.h, u); this.settings = settings; this.level = level; this.regions = drawStarter(this.page, level, settings.wonk, settings.soft); this.opts.blast.reach = this.opts.mix.reach = 'all'; this.opts.blast.as = 'paint';
    const lines = makeLayer(++this.names, 'Lines', this.w, this.h, false, this.shared); liftLines(this.page, lines.page); this.layers.push(lines); this.page.begin(); this.done = 0; this.report('page', { level: Math.max(0, LEVELS.indexOf(level)) }); this.emit('change'); this.emit('edited'); }
  progress(aloud = false) {
    if (!this.regions.length) return; const n = this.regions.filter(r => isColored(r, i => pixelAt(this.layers, i))).length;
    const all = this.regions.length, up = n > this.done; if (n === all && up) this.emit('finished', { level: this.level });
    if (up && aloud) this.report(n === all ? 'won' : 'region', { done: n, total: all, color: this.color }); this.done = n;
  }
  // "Color it for me": fill the next white area with the color its level suggests.
  colorNext(colors) { const r = this.regions.find(q => !isColored(q, i => pixelAt(this.layers, i))); if (!r) return false; const keep = [this.tool, this.color, this.opts.fill.kind], ink = this.ink, look = this.opts.fill.look, adv = this.adv.fill; this.cancel(); this.ink = null; this.opts.fill.look = 'see'; this.adv.fill = { ...adv, where: 'touching', gap: 0, grow: 0, soft: 0 }; this.tool = 'fill'; this.color = colors[r.color] || PALETTE.colors[5]; this.opts.fill.kind = 'solid'; this.down(...r.seed); this.up(); [this.tool, this.color, this.opts.fill.kind] = keep; this.ink = ink; this.opts.fill.look = look; this.adv.fill = adv; this.emit('change'); return true; }

  // --- explosions ---
  explode(x, y, mode = this.opts.blast.mode, seed = this.rand() * 1e9 | 0) {
    this.begin(false); const ctl = this.controlsFor(mode), o = this.opts.blast, copy = p => ({ w: this.w, h: this.h, data: p.data.slice(), see: !p.solid });
    // AN EMPTY LAYER has nothing to blow up. So what goes off there is a copy of the picture you
    // see: the pieces land on this layer, and the layers below stay whole.
    const p = this.layer.page, seen = p.solid || p.data.some((v, i) => i % 4 === 3 && v) ? null : composite(this.layers, this.w, this.h);
    let targets = o.reach === 'all' ? this.layers.filter(l => l.visible) : [this.layer], mask = null;
    if (o.as !== 'paint') mask = this.blastMask(); if (mask) ctl.cut = true;
    if (mask) targets = [mask];
    this.pre = targets.map(l => this.wholePatch(l));
    if (mask) { if (MODES[mode].stars) mask.page.data.fill(0); else mask.page.data.set(seen || p.data); mask.page.markAll(); }
    else if (seen && o.reach !== 'all') { p.data.set(seen); if (this.picked) this.picked.mask.forEach((v, i) => { p.data[i * 4 + 3] = v; }); }
    // Stickers float above every layer, so they go down with the highest one hit.
    if (!mask && this.settings.blastItems && targets.length && !this.picked) { const p = targets.at(-1).page; this.drawItems(p); p.markAll(); this.items = []; this.selected = null; }
    this.blast = { b: buildBlast({ mode, w: this.w, h: this.h, x, y, seed, calm: this.calm, ctl }), t: 0, parts: targets.map(l => ({ id: l.id, under: mask ? null : this.underOf(l.id), src: mask ? { ...copy(l.page), see: !this.layer.page.solid || MODES[mode].stars } : copy(l.page) })) }; for (const q of this.blast.parts) q.src.under = q.under;
    // EXPLODING ONLY WHAT IS SELECTED. Two ways. Staying inside: blow up the whole layer, but
    // let the explosion show only through the selection, like a window. Flying out: cut the
    // selected paint loose, blow up just that, and let the pieces cross the rest.
    if (this.picked && !mask) { const m = this.picked.mask.slice(), out = o.within === 'out' && !MODES[mode].stars; for (const q of this.blast.parts) {
      const d = q.src.data, rest = d.slice(), solid = !q.src.see; q.how = out ? 'out' : 'in'; q.mask = m; q.rest = rest; if (!out) { const s = q.shown = new Uint8Array(m.length * 4); for (let i = 0; i < m.length; i++) { s[i * 4] = m[i]; s[i * 4 + 3] = 255; } } if (!out) continue; const src = d.slice();
      for (let i = 0; i < m.length; i++) { const k = m[i] / 255, j = i * 4; src[j + 3] = d[j + 3] * k; if (solid) for (let c = 0; c < 3; c++) rest[j + c] += (255 - rest[j + c]) * k; else rest[j + 3] *= 1 - k; } q.src = { w: this.w, h: this.h, data: src, see: true, under: rest };
    } }
    this.clearParts(this.blast);       // clean paper, or nothing, waits underneath
    this.arm(); const c = this.ownControls(mode); this.emit('blast', { mode }); this.report('blast', { mode, p: [x, y], speed: BLAST.wave * Math.sqrt(c.force * c.wave) }); this.emit('change');
  }
  // WHO LEAVES WHEN. The list of piece departures is known as soon as the picture is
  // cut up. tick() walks along it with the explosion's own clock, so the reports
  // follow slow motion, a freeze and "keep going" without any extra bookkeeping.
  arm() { const bl = this.blast; bl.list = timeline(bl.b); bl.next = bl.t ? bl.list.findIndex(q => q.t > bl.t) : 0; if (bl.next < 0) bl.next = bl.list.length; bl.group = {}; bl.quiet = 0; }
  crackle(dt) {
    const bl = this.blast, list = bl.list; if (!list) return; bl.quiet += dt;
    for (; bl.next < list.length && list[bl.next].t <= bl.t; bl.next++) { const q = list[bl.next], g = bl.group[q.kind] ??= { count: 0, x: 0, y: 0, speed: 0, size: 0 }; g.count++; g.x += q.x; g.y += q.y; g.speed += q.speed; g.size += q.size; g.color = q.color; }
    if (bl.quiet < .07) return;           // hundreds leave at once: report them in handfuls
    for (const kind in bl.group) { const q = bl.group[kind], n = q.count; bl.quiet = 0; this.report(kind, { mode: bl.b.mode, count: n, p: [q.x / n, q.y / n], speed: q.speed / n, size: q.size / n, color: q.color }); }
    bl.group = {};
  }
  // The explosion's own copy of the controls, so a frozen or saved one keeps its look.
  controlsFor(mode) { return { ...this.ownControls(mode), ...this.settings.solid && { weave: 'plain', dither: 0, screen: 'usual', skin: 'off' }, c1: this.color, c2: this.color2 }; }
  get blastControls() { return this.controlsFor(this.opts.blast.mode); }
  // Each explosion has controls of its own. One you have not changed yet has its normal ones.
  ownControls(mode) { return mode === this.opts.blast.mode ? this.adv.blast : this.blasts[mode] ?? normalOf(mode); }
  setBlast(mode) { const next = { ...this.ownControls(mode) }; this.blasts[this.opts.blast.mode] = this.adv.blast; this.adv.blast = next; this.opts.blast.mode = mode; }
  // Does the paper behind this explosion count as "nothing"? On film, white does.
  isFilm(b, page, part) { return part?.how === 'out' || !page.solid && b.ctl.behind === 'white'; }
  clearParts(bl) { for (const q of bl.parts) { const p = byId(this.layers, q.id)?.page; if (!p) continue; if (q.how) { p.data.set(this.within(q, null, bl.b, p)); p.markAll(); continue; } if (this.isFilm(bl.b, p)) p.data.fill(0); else { const d = p.data, c = bl.b.paper; for (let i = 0; i < d.length; i += 4) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } } p.markAll(); } }

  // AN EXPLOSION AS A MASK. The picture you explode stays whole. A hidden copy of it is
  // blown up on a layer of its own, and another layer is told to show only where that
  // copy still is (its pieces are flying windows), or only where it is NOT (the pieces
  // uncover it as they leave). Growing circles and stars start from an empty copy, so
  // the mask is the shapes alone, in turns open and closed.
  blastMask() {
    const o = this.opts.blast, others = this.layers.filter(l => l.id !== this.active && !l.burst), onto = byId(others, o.onto) || others.findLast(l => !l.visible) || others.at(-1); if (!onto) return null;
    let m = this.layers.find(l => l.burst && l.id !== this.active);
    if (!m) { if (this.layers.length >= MOST_LAYERS) return null; m = makeLayer(++this.names, 'Blast mask', this.w, this.h, false, this.shared); m.burst = true; this.layers.push(m); }
    m.visible = false; o.onto = onto.id; onto.visible = true; onto.mask = { id: m.id, by: 'shape', flip: o.as === 'uncover' };
    // Something can only be seen over the picture if it lies above it.
    const from = this.layers.indexOf(onto), at = this.layers.indexOf(this.layer); if (from < at && !onto.page.solid) { this.layers.splice(from, 1); this.layers.splice(this.layers.indexOf(this.layer) + 1, 0, onto); }
    return m;
  }
  // Controls never touch what is already on the page. To give a frozen explosion the
  // present controls you ask for it, and it is a step of its own that Undo takes back. The
  // seed is the same, so it is still the same bang, only stronger or more colorful.
  retune() {
    this.land(); if (!this.canScrub || !this.live) return false; if (this.playing) this.stop(); const old = this.live, { b, t, parts } = old;
    const nb = buildBlast({ ...b, u: undefined, ctl: { ...this.controlsFor(b.mode), cut: b.ctl.cut } });
    this.begin(false); this.pre = parts.map(q => byId(this.layers, q.id)).filter(Boolean).map(l => this.wholePatch(l));
    this.bake({ ...old, b: nb }, Math.min(t / b.end, .98) * nb.end); this.commit(); this.canScrub = true; this.emit('change'); return true;
  }
  // LO-FI AND BLUR ON THE WHOLE PICTURE, or on the selected part. One step, like any paint.
  treat() {
    const s = this.settings; if (!isLofi(wholeLook(s, this.color, this.color2))) return false; this.begin(false); const mask = this.picked?.mask, seen = this.layers.filter(l => l.visible);
    this.pre = seen.map(l => this.wholePatch(l));
    seen.forEach((l, k) => {
      const d = l.page.data, was = this.pre[k].px; finish(l.page, s, this.color, this.color2, this.u, !l.page.solid, Math.max(2, Math.round(1.4 * this.u)));      // a dither dot never smaller than two pixels, or it turns to gray mush
      if (mask) for (let i = 0; i < d.length; i++) { const m = mask[i >> 2] / 255; if (m < 1) d[i] = was[i] + (d[i] - was[i]) * m; } l.page.markAll();
    });
    this.commit(); this.report('mega', { strength: 1 }); return true;
  }
  // STOP PARTWAY. Whatever is on screen at this instant becomes ordinary paint, and
  // we also keep the recipe (source picture, pieces, time) so Play can move it.
  freeze(t = this.blast?.t) {
    const bl = this.blast; if (!bl) return; this.blast = null;
    this.bake(bl, t); this.commit(); this.canScrub = true;
    this.report('freeze', { far: t / bl.b.end, p: [bl.b.x, bl.b.y] }); this.emit('freeze', { t }); this.emit('change');
  }
  // One frame of an explosion in a selection, laid together with what lies around it.
  // frame = null: the moment after the last piece has gone.
  within(q, frame, b, page) {
    const o = new Uint8ClampedArray(q.rest), film = this.isFilm(b, page, q), c = b.paper; if (q.how === 'out' && !frame) return o;
    for (let i = 0; i < q.mask.length; i++) {
      const j = i * 4; if (q.how === 'out') { over(o, j, frame[j], frame[j + 1], frame[j + 2], frame[j + 3] / 255); continue; }
      const k = q.mask[i] / 255; if (!k) continue; const a1 = (frame ? frame[j + 3] : film ? 0 : 255) / 255 * k, a0 = o[j + 3] / 255 * (1 - k), a = a0 + a1; if (a) for (let n = 0; n < 3; n++) o[j + n] = (o[j + n] * a0 + (frame ? frame[j + n] : c[n]) * a1) / a; o[j + 3] = a * 255;
    }
    return o;
  }
  bake(bl, t) {
    this.clearParts(bl); const parts = [];
    for (const q of bl.parts) { const p = byId(this.layers, q.id)?.page; if (!p) continue; if (q.how) { const film = this.isFilm(bl.b, p, q), f = { w: this.w, h: this.h, data: new Uint8ClampedArray(p.data.length) }; if (!film) for (let i = 0; i < f.data.length; i += 4) { f.data[i] = bl.b.paper[0]; f.data[i + 1] = bl.b.paper[1]; f.data[i + 2] = bl.b.paper[2]; f.data[i + 3] = 255; } paintBlast(f, bl.b, t, q.src, film); p.data.set(this.within(q, f.data, bl.b, p)); }
      else paintBlast(p, bl.b, t, q.src, this.isFilm(bl.b, p)); p.markAll(); parts.push({ ...q, still: p.data.slice() }); }
    this.live = { b: bl.b, t, parts }; for (const l of this.layers) if (l.words && parts.length === 1 && parts[0].id === l.id && !parts[0].how) l.words = { ...l.words, bang: bl.b.seed };
  }
  // The picture this layer had before the last bang.
  get wasHere() { return this.live.parts.find(q => q.id === this.active)?.src; }
  // Right after a freeze you may still slide to another moment. It rewrites the
  // same undo step, so one Undo always returns to the picture before the bang.
  scrub(t) { this.sliding = null; if (!this.canScrub || !this.live) return; if (this.playing) this.stop(); this.bake(this.live, clamp(t, 0, this.live.b.end * .98)); this.emit('edited'); }
  // WHILE THE SLIDER MOVES the graphics card shows the moment, like a running explosion.
  // Working out every pixel takes far longer, so that waits until the slider is let go.
  slide(t) { if (!this.canScrub || !this.live) return; if (this.playing) this.stop(); this.sliding = clamp(t, 0, this.live.b.end * .98); }
  land() { if (this.sliding !== null) this.scrub(this.sliding); }
  resume() {
    this.land(); if (!this.canScrub || !this.live) return; if (this.playing) this.stop();
    const { b, t, parts } = this.live, e = this.undoStack.pop();
    this.loose = null; this.pre = e.patches.map(q => { const l = byId(this.layers, q.id); return l ? this.wholePatch(l, l.page.before(q)) : q; }); this.before = { items: e.items, live: e.live, layers: e.layers, active: e.active }; this.open = true; this.canScrub = false; this.live = e.live;
    this.blast = { b, t, parts }; this.clearParts(this.blast); this.arm(); this.report('resume', { mode: b.mode, p: [b.x, b.y] }); this.emit('change');
  }

  // --- play the picture ---
  play() {
    if (this.blast) this.freeze(); this.settle(); this.canPlayBlast = !!(this.live && this.settings.liveBlast);
    this.overlays = null;
    if (this.canPlayBlast) {
      // Paint added after the freeze must stay put while the pieces move. Compare
      // the page with how it looked at the freeze: whatever differs was painted
      // later, and floats on top. Rubbed-out spots are white paint, so holes stay
      // holes. For film, stack.js makes the same comparison on the graphics card.
      this.overlays = this.live.parts.map(q => {
        const p = byId(this.layers, q.id)?.page, o = bitmap(this.w, this.h); if (!p?.solid) return null; const d = p.data, s = q.still;
        for (let i = 0; i < d.length; i += 4) if (d[i] !== s[i] || d[i + 1] !== s[i + 1] || d[i + 2] !== s[i + 2] || d[i + 3] !== s[i + 3]) { o.data[i] = d[i]; o.data[i + 1] = d[i + 1]; o.data[i + 2] = d[i + 2]; o.data[i + 3] = 255; }
        return o;
      });
    }
    this.playing = true; this.playT = 0; this.hopped = null; this.selected = null; this.report('switch', { on: true, what: 'play' }); this.emit('play'); this.emit('change');
  }
  stop() { if (!this.playing) return; this.playing = false; this.playT = 0; this.overlays = null; this.report('switch', { on: false, what: 'play' }); this.emit('stop'); this.emit('change'); }
  // The frozen moment is where the swing starts and ends: cos(0) = 1. Halfway
  // round, cos = -1 and the pieces are all back in place as the whole picture.
  get liveT() { return this.live.t * (.5 + .5 * Math.cos(this.playT * Math.PI / Math.max(.8, this.live.t * 1.3))); }
  // What the screen should show moving: the explosion, its time, and for every layer
  // it plays on, the picture it is cut from and the paint added since.
  get moving() {
    const slides = this.sliding !== null, bl = this.blast || (slides || this.playing && this.canPlayBlast ? this.live : null); if (!bl) return null;
    const parts = bl.parts.map((q, i) => ({ ...q, over: this.blast || slides ? null : this.overlays[i], still: this.blast || slides ? null : q.still })).filter(q => byId(this.layers, q.id));
    return parts.length ? { b: bl.b, t: this.blast ? bl.t : slides ? this.sliding : this.liveT, parts, src: parts[0].src, over: parts[0].over } : null;
  }

  // A whole-page mixer on one layer or on all of them. All layers share one `base`
  // copy, so each has to take its own turn with it.
  megaMix() {
    const { kind, reach } = this.opts.mix, all = reach === 'all' && this.layers.length > 1; if (!all) return mega(this.page, kind, this.u, this.adv.mix);
    this.pre = []; for (const l of this.layers.filter(q => q.visible)) { l.page.begin(); this.pre.push(this.wholePatch(l)); mega(l.page, kind, this.u, this.adv.mix); l.page.markAll();
      if (this.picked || this.meets('mix')) fuse({ out: l.page.data, tool: l.page.data.slice(), base: l.page.base, box: this.fullBox, w: this.w, behind: this.underOf(l.id), inside: this.picked?.mask, meet: this.adv.mix.meet, by: this.adv.mix.by, solid: l.page.solid }); }
  }

  // --- layers ---
  // Each of these is one undoable action. The list order is bottom to top; the paper
  // always stays at the bottom, because everything else is film and needs something
  // to lie on.
  layerDo(f, data, paint = false) { this.cancel(); this.begin(paint, 'page'); const r = f(); this.commit(); if (data) this.report(...data); this.emit('change'); return r; }
  pickLayer(id) { if (id === this.active || !byId(this.layers, id)) return; this.cancel(); if (this.blast) this.freeze(); this.active = id; this.canScrub = false; if (this.ink === id) this.ink = null; this.report('pick', { i: this.layers.findIndex(l => l.id === id), size: .3 }); this.emit('change'); }
  addLayer(copy = false) {
    if (this.layers.length >= MOST_LAYERS) { this.report('nothing'); return null; }
    return this.layerDo(() => { const from = this.layer, l = makeLayer(++this.names, copy ? from.name + ' copy' : 'Layer ' + this.names, this.w, this.h, false, this.shared); if (copy) { l.page.data.set(from.page.data); Object.assign(l, { opacity: from.opacity, blend: from.blend, mask: from.mask && { ...from.mask } }); }
      this.layers.splice(this.layers.indexOf(from) + 1, 0, l); this.active = l.id; return l; }, ['door', { open: true }]);
  }
  deleteLayer(id = this.active) {
    const i = this.layers.findIndex(l => l.id === id); if (i < 1) { this.report('nothing'); return; }
    this.layerDo(() => { this.layers.splice(i, 1); this.unmask(id); if (this.active === id) this.active = this.layers[i - 1].id; if (this.ink === id) this.ink = null; }, ['trash']);
  }
  unmask(id) { for (const l of this.layers) if (l.mask?.id === id) l.mask = null; }
  shiftLayer(by) { const i = this.layers.indexOf(this.layer), to = i + by; if (i < 1 || to < 1 || to >= this.layers.length) { this.report('nothing'); return; } this.layerDo(() => { const [l] = this.layers.splice(i, 1); this.layers.splice(to, 0, l); }, ['switch', { on: by > 0 }]); }
  mergeDown() {
    const i = this.layers.indexOf(this.layer); if (i < 1) { this.report('nothing'); return; }
    this.layerDo(() => { const top = this.layers[i], low = this.layers[i - 1], p = low.page; this.pre = [this.wholePatch(low)]; if (top.visible) mergeInto(low, top, this.layers); p.markAll(); this.layers.splice(i, 1); this.unmask(top.id); if (this.ink === top.id) this.ink = null; this.active = low.id; }, ['shove']);
  }
  // Sliders send many values and then `done`: keep it one undo step.
  setLayer(id, props, done = true) { if (!this.setting) { this.cancel(); this.begin(false); this.setting = true; } const l = byId(this.layers, id); if (l) { Object.assign(l, props); } if (done) { this.setting = false; this.commit(); } this.emit('change'); }
  // INSIDE OUT. Swap painted and empty: cover becomes 1 - cover. New paint takes the
  // current color. On a layer used as a mask this turns the mask itself inside out.
  swapPaint() {
    if (this.layer.page.solid) { this.report('nothing'); return; }
    this.layerDo(() => { const p = this.page, d = p.data, c = this.color; for (let i = 0; i < d.length; i += 4) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255 - d[i + 3]; } p.markAll(); }, ['mega', { strength: 1 }], true);
  }
  // Pick up another layer as paint. Choosing it again puts it down.
  paintWith(id) { this.ink = this.ink === id ? null : id; if (this.ink && !['draw', 'brush', 'spray', 'stamp', 'fill'].includes(this.tool)) this.setTool('brush'); this.report('corner', { i: this.ink ? 6 : 1 }); this.emit('change'); }

  // --- sound art ---
  hear(level, pitch) { this.sound = { level, pitch }; }
  soundStep(dt) {
    const o = this.opts.sound, adv = this.adv.sound; if (this.tool !== 'sound' || !this.sound || this.blast || this.playing) return;
    // Smoothing: each step keeps `calm` of the old loudness and takes the rest from
    // the new one, a running average that forgets the past exponentially.
    this.loud = (this.loud ?? 0) * adv.calm + Math.min(1, this.sound.level * adv.sense) * (1 - adv.calm);
    const s = { level: this.loud, pitch: this.sound.pitch && this.sound.pitch * 2 ** (adv.pitch / 12) };
    const on = this.listening && s.level > .04 && (o.hands || this.stroke);
    if (!on) { this.quiet = (this.quiet ?? 0) + dt; if (this.quiet > .6 && this.sst) { this.sst = null; if (!this.stroke) this.commit(); } return; }
    this.quiet = 0; if (!this.sst) { if (!this.open) this.begin(); this.sst = {}; }
    let b = this.stroke?.p;
    if (o.hands) { this.wander = (this.wander ?? 0) + dt * (.35 + s.level) * adv.wander; const k = this.wander; b = [this.w * (.5 + .44 * Math.sin(k * .9)), this.h * (.5 + .42 * Math.sin(k * 1.31 + 1))]; }
    SOUNDART[o.kind].draw(this, this.sst, this.sst.p || b, b, s.level, pitchColor(s.pitch)); this.sst.p = b;
  }

  // HOW FAST IS THE HAND? Pointer events come unevenly and carry no speed. Compare
  // the position once per tick instead, and smooth it: move a share of the way to
  // the new reading, a bigger share after a longer tick.
  pace(dt) {
    if (!this.hover || dt <= 0) return; this.was ??= this.hover; const d = Math.hypot(this.hover[0] - this.was[0], this.hover[1] - this.was[1]) / this.u; this.was = [...this.hover];
    this.speed += (d / dt - this.speed) * (1 - Math.exp(-dt * 18)); this.rubbed += dt;
    const t = this.tool, rubs = ['draw', 'brush', 'erase', 'smear', 'clone', 'spray', 'cut'].includes(t) || t === 'mix' && this.opts.mix.mode === 'mini';
    if (!this.stroke || this.stroke.grab || !rubs) return; this.travel += d;
    if (this.travel > 9 && this.rubbed > .07) { this.report('rub', { what: t === 'draw' ? this.opts.draw.medium : t, speed: this.speed }); this.travel = this.rubbed = 0; }
  }
  // While the picture plays: hoppers land, and a frozen blast swings back together.
  beat() {
    const n = this.items.map(i => i.motion === 'hop' ? Math.floor(this.playT * (i.mspeed ?? 1) * 1.5) : 0), w = this.canPlayBlast ? Math.floor((this.playT / Math.max(.8, this.live.t * 1.3) + 1) / 2) : 0;
    if (this.hopped) { this.items.forEach((i, k) => n[k] > this.hopped[k] && this.report('hop', { i: k, p: [i.x, i.y] })); if (w > this.swung) this.report('swing', { p: [this.live.b.x, this.live.b.y] }); } this.hopped = n; this.swung = w;
  }

  // --- time ---
  // FIXED TIME STEP. Real time arrives in uneven frames, 60 or 144 a second. Save
  // it up and spend it in equal steps, so drips and sparks land in the same place
  // on every screen. Cap it, or a long pause would demand a huge catch-up.
  tick(dt) { this.freeStep();
    if (this.paused) return; dt = Math.min(dt, MAX_FRAME);
    this.pace(dt); if (this.playing) { this.playT += dt * this.settings.speed; this.beat(); }
    if (this.blast) { this.blast.t += dt * this.settings.blastSpeed; this.crackle(dt);
      if (this.blast.t >= this.blast.b.end * .999 && MODES[this.blast.b.mode].sheet && this.blast.b.ctl.after === 'stay') this.freeze(this.blast.b.end * .999);      // liquid paint comes to rest
      else if (this.blast.t >= this.blast.b.end) { const { mode, x, y, ctl } = this.blast.b; this.report('gone', { mode, p: [x, y], speed: BLAST.wave * Math.sqrt(ctl.force * ctl.wave) }); this.blast = null; this.live = null; this.commit(); this.emit('blastEnd'); this.emit('change'); } }
    this.acc += dt * this.settings.speed;
    while (this.acc >= STEP) { this.acc -= STEP; if (this.actors.length || this.sprites.length) { this.stepPaint(STEP); if (!this.actors.length && !this.sprites.length && !this.stroke) this.commit(); } this.soundStep(STEP); }
  }
}
const nameFor = t => '“' + (t.trim().split('\n')[0].slice(0, 14) || 'Words') + '”';
// The area inside a loop of points: add up the cross products of neighbours, take half.
const shoelace = q => q.reduce((a, p, i) => { const n = q[(i + 1) % q.length]; return a + p[0] * n[1] - n[0] * p[1]; }, 0) / 2;
const slim = (k, v) => k === 'bmp' || k === 'raw' || k === 'page' || k === 'fresh' ? undefined : v;
const drawLineRaw = (g, a, b, r, col, o) => { drawLine({ page: g.page, w: g.w, h: g.h, u: g.u, color: col, settings: { grain: false } }, [a, b], r, { medium: 'marker', style: 'solid', plain: true, ...o }); };

// SOFT EDGE. A box blur replaces each value by the average of its neighbours. Two
// quick passes, along rows and then columns, equal one slow square average. A
// running sum makes each pass cost the same however wide the blur is.
// A stamp whose edge fades inward. Blur how solid it is, on a page with room around it: on the
// outline that gives one half, deep inside 1. Stretch it so that the outline becomes 0.
const fades = new WeakMap();
function feathered(b, soft) {
  if (!soft) return b; const had = fades.get(b); if (had?.soft === soft) return had.out;
  const r = Math.max(1, Math.round(soft * b.w * .16)), w = b.w + 2 * r, out = { w, h: w, data: new Uint8ClampedArray(w * w * 4) }, a = new Float32Array(w * w);
  for (let y = 0; y < b.h; y++) { out.data.set(b.data.subarray(y * b.w * 4, (y + 1) * b.w * 4), ((y + r) * w + r) * 4); for (let x = 0; x < b.w; x++) a[(y + r) * w + x + r] = b.data[(y * b.w + x) * 4 + 3] / 255; }
  soften(a, w, w, r); for (let i = 0; i < w * w; i++) out.data[i * 4 + 3] *= clamp(2 * a[i] - 1);
  fades.set(b, { soft, out }); return out;
}
function soften(a, w, h, r) {
  r = Math.max(1, Math.round(r / 2)); const line = new Float32Array(Math.max(w, h));
  const pass = (n, at) => { let sum = 0; for (let i = 0; i < n; i++) line[i] = a[at(i)]; for (let i = -r; i < n; i++) { if (i + r < n) sum += line[i + r]; if (i - r > 0) sum -= line[i - r - 1]; if (i >= 0) a[at(i)] = clamp(sum / (2 * r + 1)); } };
  for (let k = 0; k < 2; k++) { for (let y = 0; y < h; y++) pass(w, i => y * w + i); for (let x = 0; x < w; x++) pass(h, i => i * w + x); }
}
