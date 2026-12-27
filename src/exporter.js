// exporter.js - the "Size and export" window: a frame over the whole stored picture, and
// what to do with it. Save it at any size, or make it the canvas. The arithmetic is in
// frame.js; here are only the drawing and the buttons.
import { $, el, icon, I, slider } from './ui.js';
import { around, canvasOf, corners, covered, frameIn, LEAST, pull, reshape, size, SIZES, zoomed } from './frame.js';
import { addDots, lookNow } from './patterns.js';
import { canvasBlob, saveFile, toCanvas } from './storage.js';
import { hex } from './colors.js';
import { FINISHES, isVintage, vintage } from './lofi.js';
import { SCREENS } from './screens.js';
import { PIXEL_SAVED } from './config.js';

const touchy = matchMedia('(pointer: coarse)').matches;
// Phones refuse canvases beyond about 16 million pixels, and pages this big paint slowly.
const MOST_OUT = touchy ? 16e6 : 64e6, MOST_PAGE = touchy ? 4.2e6 : 8.4e6, MOST_EDGE = 4096, TILES = 24;
// Start around the whole canvas, cutting nothing off, and never smaller than the picture
// being saved. Then the saved pixels are the ones on screen, at the same sharpness, with
// more of the page around them instead of a crop of the middle blown up.
const startFrame = (c, w, h) => { const fit = frameIn(c, w / h, 'fit'); return zoomed(fit, Math.max(1, w / fit.w)); };
const REST = { kind: 'hd', w: 1920, h: 1080, times: 2, outside: 'mirror', enlarge: 'smooth', look: 'screen', pixel: 2, screen: 'usual', dither: .8, scan: 0, paper: true, type: 'png', quality: 92, name: 'polibo' };

export class Exporter {
  constructor(g, app) { this.g = g; this.app = app; this.o = { ...REST }; this.chose = false; }
  get ratio() { return this.o.kind === 'free' ? 0 : this.o.w / this.o.h; }
  get out() { const f = this.f, o = this.o; return o.kind === 'free' ? [size(f.w * o.times), size(f.h * o.times)] : [o.w, o.h]; }

  open() {
    const g = this.g, c = g.canvas; g.cancel(); if (g.blast) g.freeze(); if (g.playing) g.stop(); g.settle(); this.whole = null; this.at = null;
    // The frame is remembered as long as page and canvas are the same ones.
    const key = JSON.stringify([g.w, g.h, c]); if (this.for !== key) { this.for = key; this.f = null; }
    if (!this.f) this.pick(this.suits()); else this.build();
  }
  // Choose a size. The frame takes its shape and goes around the canvas.
  pick(kind) {
    const o = this.o, c = this.g.canvas, was = this.f; o.kind = kind; if (kind === 'canvas') { o.w = size(c.w); o.h = size(c.h); } else if (SIZES[kind].length > 1) [, o.w, o.h] = SIZES[kind];
    if (kind !== 'free' || !was) { const own = kind === 'canvas' || kind === 'free'; this.f = { ...own ? frameIn(c, c.w / c.h, 'fit') : startFrame(c, o.w, o.h), rot: was?.rot || 0 }; }
    this.build();
  }
  // THE SIZE TO START FROM. An HD wallpaper is landscape, so over an upright phone canvas its
  // frame reaches far past the picture on both sides and is then shrunk to reach 1920: the
  // drawing arrives a third of the width it was painted at, ringed by mirrored copies. When
  // the remembered size leaves too little picture under the frame, start instead from the one
  // that keeps the most of it at the size it was painted: coverage times scale, so neither a
  // frame full of filler nor a shrunken one can win. A size you choose yourself is kept.
  suits() {
    const g = this.g, c = g.canvas, o = this.o; if (this.chose || covered(startFrame(c, o.w, o.h), g.w, g.h) >= .7) return o.kind;
    const score = ([, w, h]) => { const f = startFrame(c, w, h); return covered(f, g.w, g.h) * Math.min(1, w / f.w); };
    return Object.entries(SIZES).filter(([, s]) => s.length > 1).reduce((a, b) => score(b[1]) > score(a[1]) ? b : a)[0];
  }

  // --- the picture that will be saved ---
  // Everything is one transform: put the frame's middle in the middle of the new picture,
  // turn it upright, and enlarge it to size.
  //      new = size / frame x turn(-rot) x (old - middle)
  render(W, H, small) {
    const g = this.g, o = this.o, f = this.f, see = !o.paper && o.type !== 'jpeg', from = small ? this.preview(see) : toCanvas(see ? g.bare() : g.composite()), c = el('canvas', { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true }), k = W / f.w, s = g.w / from.width;
    if (!see) { x.fillStyle = o.outside === 'color' ? hex(g.color) : '#fff'; x.fillRect(0, 0, W, H); }
    x.imageSmoothingEnabled = o.enlarge === 'smooth' || k < 1; x.imageSmoothingQuality = 'high';
    x.translate(W / 2, H / 2); x.rotate(-f.rot); x.scale(k, k); x.translate(-f.cx, -f.cy);
    // MIRRORED: lay copies of the page like tiles, every other one flipped, so that each
    // edge meets its own reflection and no seam shows. TILES only bounds the work: the frame
    // reaches a few pages out at most, and the copies together cover no more than the frame.
    let i0 = 0, i1 = 0, j0 = 0, j1 = 0; if (o.outside === 'mirror') { const p = corners(f), xs = p.map(q => q[0] / g.w), ys = p.map(q => q[1] / g.h); i0 = Math.max(-TILES, Math.floor(Math.min(...xs))); i1 = Math.min(TILES, Math.ceil(Math.max(...xs)) - 1); j0 = Math.max(-TILES, Math.floor(Math.min(...ys))); j1 = Math.min(TILES, Math.ceil(Math.max(...ys)) - 1); }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { x.save(); x.translate((i + (i & 1)) * g.w, (j + (j & 1)) * g.h); x.scale(i & 1 ? -1 : 1, j & 1 ? -1 : 1); x.drawImage(from, 0, 0, from.width * s, from.height * s); x.restore(); }
    // The look comes last, at the final size. Enlarging finished dots would smear them into stripes.
    if (isVintage(o.look) || !small && !see) { const d = x.getImageData(0, 0, W, H); if (this.wear({ w: W, h: H, data: d.data }, k, see)) x.putImageData(d, 0, 0); }
    return c;
  }
  // Put the chosen look on a finished picture. k: how much it was enlarged.
  wear(b, k = 1, film = false) {
    const g = this.g, o = this.o; if (isVintage(o.look)) { vintage(b, o, g.color, g.color2, Math.min(b.w, b.h) / 1080, film); return b; }
    if (o.look === 'solid' || g.settings.solid || film || lookNow(g.settings).texStyle === 'none') return null; return addDots(b, { ...g.settings, texSize: Math.max(1, Math.round((g.settings.texSize || 1) * k)) });
  }
  setLook(k) { const o = this.o; o.look = k; if (isVintage(k)) [, , o.screen, o.pixel, o.scan] = FINISHES[k]; }
  // A small copy of the whole page for the window. Made once, not on every move.
  preview(see) {
    const key = see ? 'bare' : 'whole'; this.whole ??= {}; if (this.whole[key]) return this.whole[key]; const g = this.g, big = toCanvas(see ? g.bare() : g.composite()), k = Math.min(1, 900 / Math.max(g.w, g.h)), c = el('canvas', { width: Math.max(1, Math.round(g.w * k)), height: Math.max(1, Math.round(g.h * k)) }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, c.width, c.height); return this.whole[key] = c;
  }
  async save() {
    const [W, H] = this.out, o = this.o, b = this.dlg.querySelector('#ex-save'); if (W * H > MOST_OUT) return; b.disabled = true; b.textContent = 'Working...'; await new Promise(r => setTimeout(r, 30));
    try { const c = this.render(W, H), blob = await canvasBlob(c, 'image/' + o.type, o.quality / 100), end = blob?.type === 'image/' + o.type ? o.type : 'png'; if (!blob) throw new Error('No picture'); await saveFile(`${(o.name.trim() || 'polibo').replace(/[^\p{L}\p{N} ._-]/gu, '')}-${W}x${H}.${end === 'jpeg' ? 'jpg' : end}`, blob); this.say('Saved.'); } catch { this.say('The picture was not saved. Try a smaller size.'); }
    b.disabled = false; b.textContent = 'Save picture';
  }
  // --- the canvas ---
  get canvasNeeds() { const g = this.g, c = canvasOf(this.f), to = around(g, c); return { c, to, ok: !this.f.rot && to.w * to.h <= MOST_PAGE && to.w <= MOST_EDGE && to.h <= MOST_EDGE }; }
  toCanvas() { const { c, ok } = this.canvasNeeds; if (!ok) return; this.g.setCanvas(c); this.f = null; this.dlg.close(); }
  everything() { const g = this.g; g.setCanvas({ x: 0, y: 0, w: g.w, h: g.h }); this.f = null; this.dlg.close(); }
  fresh() { const [W, H] = this.out, g = this.g; this.f = null; this.dlg.close(); this.app.newSized(W, H); g.emit('change'); }

  // --- the window ---
  say(t) { const n = this.dlg.querySelector('#ex-note'); if (n) n.textContent = t; }
  build() {
    const o = this.o, g = this.g, y = this.dlg?.scrollTop || 0, again = f => { f?.(); this.draw(); }, field = (label, e, cls = '') => el('label.field' + cls, {}, el('span', {}, label), e);
    const choice = (id, list, v, f) => el('select', { id, onchange: e => { f(e.target.value); } }, ...list.map(([k, l]) => el('option', { value: k, selected: k === v }, l))), number = (id, v, f, label) => el('input', { id, type: 'number', min: LEAST, max: 8192, value: v, ariaLabel: label, onchange: e => { f(size(e.target.value)); } }), check = (id, v, f) => el('input', { id, type: 'checkbox', checked: v, onchange: e => again(() => f(e.target.checked)) }), line = (t, f, id) => el('button.line', { id, onclick: f }, t);
    const range = (id, label, min, max, step, value, f, show) => { const out = el('output', {}, show(value)), s = slider({ id, min, max, step, value, ariaLabel: label, oninput: () => { f(+s.value); out.textContent = show(+s.value); this.draw(); } }); return el('div.field', {}, el('label', { htmlFor: id }, label), s, out); };
    this.board = el('canvas', { id: 'ex-board', tabIndex: 0 }); this.board.setAttribute('aria-label', 'The whole picture with the frame. Arrow keys move the frame, plus and minus resize it.'); this.wire(this.board);
    const wh = (i, v) => { const n = [o.w, o.h]; n[i] = v; o.kind = 'own'; this.chose = true; [o.w, o.h] = n; this.f = { ...reshape(this.f, o.w / o.h) }; this.build(); };
    const canSee = o.type !== 'jpeg', d = $('#export'); this.dlg = d;
    d.replaceChildren(el('div.exhead', {}, el('h2', {}, 'Size and export'), el('button.icon', { title: 'Close', ariaLabel: 'Close', onclick: () => d.close() }, icon(I.close))), el('div.exgrid', {},
      el('div', {}, this.board, el('p', { id: 'ex-info' }), el('div.row', {}, line('Fill', () => { this.f = frameIn(g.canvas, this.f.w / this.f.h); this.build(); }, 'ex-fill'), line('Show all', () => { this.f = frameIn({ x: 0, y: 0, w: g.w, h: g.h }, this.f.w / this.f.h, 'fit'); this.build(); }, 'ex-fit'), line('Turn it on its side', () => { this.chose = true; if (o.kind === 'free') this.f = { ...this.f, w: this.f.h, h: this.f.w }; else { [o.w, o.h] = [o.h, o.w]; o.kind = 'own'; this.f = { ...frameIn(g.canvas, o.w / o.h), rot: this.f.rot }; } this.build(); }, 'ex-side'))),
      el('div', {},
        field('Size', choice('ex-size', Object.entries(SIZES).map(([k, [l, w, h]]) => [k, w ? `${l}, ${w} × ${h}` : l]), o.kind, k => { this.chose = true; this.pick(k); }), '.choice'),
        o.kind === 'free' ? range('ex-times', 'Enlarge', .5, 6, .5, o.times, v => o.times = v, v => v + '×') : el('div.field.wh', {}, el('span', {}, 'Pixels'), el('div.row', {}, number('ex-w', o.w, v => wh(0, v), 'Width in pixels'), '×', number('ex-h', o.h, v => wh(1, v), 'Height in pixels'))),
        range('ex-turn', 'Straighten', -45, 45, .5, this.f.rot * 180 / Math.PI, v => { this.f = { ...this.f, rot: v * Math.PI / 180 }; }, v => (+v).toFixed(1) + '°'),
        field('Look', choice('ex-look', Object.entries(FINISHES).map(([k, [l]]) => [k, l]), o.look, k => { this.setLook(k); this.build(); }), '.choice'),
        ...isVintage(o.look) ? [range('ex-pixel', 'Pixel size', 1, PIXEL_SAVED, 1, o.pixel, v => o.pixel = v, v => v), field('Dithering', choice('ex-dither', Object.entries(SCREENS), o.screen, v => again(() => o.screen = v)), '.choice'), range('ex-strong', 'Strength', 0, 1, .05, o.dither, v => o.dither = v, v => Math.round(v * 100) + '%'), range('ex-scan', 'Scan lines', 0, .6, .05, o.scan, v => o.scan = v, v => Math.round(v * 100) + '%')] : [],
        field('Past the edge', choice('ex-out', [['mirror', 'Mirror the picture'], ['white', 'White'], ['color', 'My color']], o.outside, v => again(() => o.outside = v)), '.choice'),
        field('Enlarging', choice('ex-big', [['smooth', 'Smooth'], ['crisp', 'Crisp pixels']], o.enlarge, v => again(() => o.enlarge = v)), '.choice'),
        field('File', choice('ex-type', [['png', 'PNG, best quality'], ['jpeg', 'JPEG, small'], ['webp', 'WebP, small']], o.type, v => { o.type = v; this.build(); }), '.choice'),
        ...o.type === 'png' ? [] : [range('ex-q', 'Quality', 30, 100, 1, o.quality, v => o.quality = v, v => v + '%')],
        ...canSee ? [field('White paper', check('ex-paper', o.paper, v => o.paper = v), '.switch')] : [],
        field('Name', el('input', { id: 'ex-name', type: 'text', value: o.name, maxLength: 60, oninput: e => o.name = e.target.value }), '.choice'))),
      el('div.row.end', {}, el('p', { id: 'ex-note', role: 'status' }), el('button.big', { id: 'ex-save', onclick: () => this.save() }, 'Save picture')),
      el('details.card', { open: this.more, ontoggle: e => this.more = e.target.open }, el('summary', {}, el('span.name', {}, 'Change my canvas')), el('p', {}, 'The canvas is the part you see and paint on. What lies outside is kept, only hidden. Pull the frame past the edge and the picture grows.'),
        el('div.row', {}, line('Use the frame as my canvas', () => this.toCanvas(), 'ex-canvas'), ...g.win ? [line('Show the whole picture', () => this.everything(), 'ex-all')] : [], line('New empty picture at this size', () => this.fresh(), 'ex-new')), el('p', { id: 'ex-why' })));
    if (!d.open) d.showModal(); d.scrollTop = y; this.draw();
  }
  draw() {
    const g = this.g, f = this.f, o = this.o, c = this.board, dpr = Math.min(2, devicePixelRatio || 1), W = c.clientWidth || 320, H = c.clientHeight || 240; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    // Room for the page and the frame. While a finger is down the scale stays, or the frame would run away from it.
    if (!this.at || !this.holding) { const p = [[0, 0], [g.w, g.h], ...corners(f)], xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, k = Math.min((W - 28) / w, (H - 28) / h); this.at = { k, x: (W - w * k) / 2 - x0 * k, y: (H - h * k) / 2 - y0 * k }; }
    const { k, x: X, y: Y } = this.at, x = c.getContext('2d'), S = p => [p[0] * k + X, p[1] * k + Y], q = corners(f).map(S), see = !o.paper && o.type !== 'jpeg'; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); x.globalAlpha = .4; x.drawImage(this.preview(see), X, Y, g.w * k, g.h * k); x.globalAlpha = 1; x.strokeStyle = '#0003'; x.lineWidth = 1; x.strokeRect(X - .5, Y - .5, g.w * k + 1, g.h * k + 1);
    // Inside the frame: exactly what will be saved, made by the same code, only smaller.
    const w = Math.max(1, Math.round(f.w * k * dpr)), h = Math.max(1, Math.round(f.h * k * dpr)); if (w * h < 9e6) { const pic = this.render(w, h, true), m = S([f.cx, f.cy]); x.save(); x.translate(...m); x.rotate(f.rot); if (see) { x.fillStyle = '#fff'; x.fillRect(-f.w * k / 2, -f.h * k / 2, f.w * k, f.h * k); x.fillStyle = '#ddd'; for (let j = 0; j < f.h * k / 8; j++) for (let i = j & 1; i < f.w * k / 8; i += 2) x.fillRect(-f.w * k / 2 + i * 8, -f.h * k / 2 + j * 8, Math.min(8, f.w * k - i * 8), Math.min(8, f.h * k - j * 8)); } x.drawImage(pic, -f.w * k / 2, -f.h * k / 2, f.w * k, f.h * k); x.restore(); }
    if (g.win) { const a = g.win; x.setLineDash([4, 4]); x.strokeStyle = '#0009'; x.strokeRect(a.x * k + X, a.y * k + Y, a.w * k, a.h * k); x.setLineDash([]); }
    x.lineWidth = 2; x.strokeStyle = '#1b1b1a'; x.beginPath(); q.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.stroke(); for (const p of q) { x.fillStyle = '#fff'; x.beginPath(); x.arc(...p, 7, 0, 7); x.fill(); x.stroke(); }
    const [ow, oh] = this.out, full = covered(f, g.w, g.h), up = ow / f.w, big = ow * oh > MOST_OUT; this.dlg.querySelector('#ex-info').textContent = `${ow} × ${oh} pixels${up > 1.05 ? `, enlarged ${up.toFixed(1)}×` : ''}${full < .995 ? `. ${Math.round((1 - full) * 100)}% lies past the picture's edge` : ''}`;
    this.dlg.querySelector('#ex-save').disabled = big; if (big) this.say('This device cannot make a picture that big.'); else if (this.dlg.querySelector('#ex-note').textContent.startsWith('This device')) this.say('');
    const n = this.canvasNeeds; this.dlg.querySelector('#ex-canvas').disabled = !n.ok; this.dlg.querySelector('#ex-new').disabled = ow * oh > MOST_PAGE || ow > MOST_EDGE || oh > MOST_EDGE; this.dlg.querySelector('#ex-why').textContent = f.rot ? 'A canvas cannot be tilted. Set Straighten to 0 to use the frame.' : !n.ok ? 'That is more than this device can paint on quickly. Make the frame smaller.' : '';
  }
  // Drag inside to move, a corner to resize, the wheel or two fingers to zoom.
  wire(c) {
    const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left - this.at.x) / this.at.k, (e.clientY - r.top - this.at.y) / this.at.k]; }, fingers = new Map(); let grab = null, wide = 0;
    const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
    c.addEventListener('pointerdown', e => { e.preventDefault(); c.focus({ preventScroll: true }); c.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); this.holding = true; if (fingers.size === 2) { grab = null; wide = spread(); return; } const p = at(e), i = corners(this.f).findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) * this.at.k < 22); grab = { i, p, f: this.f }; });
    c.addEventListener('pointermove', e => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) { const n = spread(); this.f = zoomed(this.f, n / wide); wide = n; return this.queue(); } if (!grab) return; const p = at(e); this.f = grab.i >= 0 ? pull(grab.f, grab.i, ...p, this.ratio) : { ...grab.f, cx: grab.f.cx + p[0] - grab.p[0], cy: grab.f.cy + p[1] - grab.p[1] }; this.queue(); });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, e => { fingers.delete(e.pointerId); grab = null; if (!fingers.size) { this.holding = false; this.draw(); } });
    c.addEventListener('wheel', e => { e.preventDefault(); this.f = zoomed(this.f, Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .003)); this.queue(); }, { passive: false });
    c.addEventListener('keydown', e => { const s = this.f.w * (e.shiftKey ? .1 : .01), m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (m) this.f = { ...this.f, cx: this.f.cx + m[0], cy: this.f.cy + m[1] }; else if (e.key === '+' || e.key === '=') this.f = zoomed(this.f, 1.05); else if (e.key === '-') this.f = zoomed(this.f, .95); else return; e.preventDefault(); this.queue(); });
  }
  queue() { if (this.waiting) return; this.waiting = true; requestAnimationFrame(() => { this.waiting = false; if (this.dlg.open) this.draw(); }); }
}
