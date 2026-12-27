// ui.js - buttons, trays and dialogs. It reads and sets the Studio's options and
// never paints. Little preview pictures are drawn by the real tools, so a
// preview cannot show something the tool does not do.
import { isNative } from './native.js';
import { install } from './offline.js';
import { WHOLE } from './liquid.js';
import { finish, isLofi, wholeLook } from './lofi.js';
import { placed, TIP_NAMES, TIPS } from './tips.js';
import { fontsReady, TEXT_STYLES } from './textstyles.js';
import { DIALS, fresh, LOOKS, WORD_STYLES } from './wordart.js';
import { drawWords } from './words.js';
import { FINISHES } from './lofi.js';
import { ADV, DEFAULTS, detailOf, NAME, NEEDS, PAGE_SHAPES, quickOf, SECTIONS, SETTINGS, sizeOf, sizesOf, STAMP_SIZES } from './config.js';
import { C, COLOR_MODES, fromPick, hex, mainColors, MATCHES, matches, MOODS, PALETTE, paletteName, paletteOf, rollColor, SETS, shade, toPick, tune, unhex } from './colors.js';
import { ART, artBitmap, clearArt, editGrid, EDITED, FOLDERS, geoOf, saveGrid } from './art.js';
import { GEO, GEO_KEYS, GEO_LOOKS, NORMAL_GEO, OLD_GEO } from './geometry.js';
import { clearSolids, MEDIA, MOVING, REAL, SMEAR, SOUNDART, SPRAY, STYLES, WACKY } from './brushes.js';
import { FAMILIES, MEGA, mega, mini, MINI } from './mixers.js';
import { across, BRUSHED, familyOf, folded, BLAST_KIN, BRUSH_KIN, PAGED, PAGE_KIN } from './menus.js';
import { MONO, MULTI, PAPERS } from './patterns.js';
import { buildBlast, GROUPS, MODES, normalOf, paintBlast } from './blast.js';
import { COOKIES, MOTIONS, SHAPES, Studio } from './game.js';
import { LEVELS } from './levels.js';
import { bitmap, cloneBitmap } from './raster.js';
import { BLEND_NAMES } from './blend.js';
import { MOST_LAYERS, WAYS } from './layers.js';
import { TUNES } from './sound.js';
import { half, hasPresets, nameOf, put as putSetup, roll, same, take, tame } from './presets.js';
import { readyFor, readyNow, rollReady, useReady } from './ready.js';
import { loadMine, loadPresets, saveMine, savePresets, toCanvas } from './storage.js';

export const $ = s => document.querySelector(s);
// Small helper to make an element: el('button.on', { onclick }, child, child)
export function el(tag, props = {}, ...kids) { const [t, ...cls] = tag.split('.'), e = document.createElement(t); e.className = cls.join(' '); for (const [k, v] of Object.entries(props)) k in e && k !== 'style' ? e[k] = v : e.setAttribute(k, v); e.append(...kids.filter(k => k != null)); return e; }
export const icon = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = d; return s; };
export const I = {
  // ways to select, and how a new outline joins the old one
  p_rect: '<path stroke-dasharray="3.4 2.6" d="M4 5h16v14H4z"/>', p_oval: '<circle stroke-dasharray="3.4 2.6" cx="12" cy="12" r="8.500"/>', p_poly: '<path stroke-dasharray="3.4 2.6" d="M5 18L4 8l9-4 7 7-3 9z"/><path class="f" d="M2.500 6.500h3v3h-3zM11.500 2.500h3v3h-3zM18.500 9.500h3v3h-3zM15.500 18.500h3v3h-3zM3.500 16.500h3v3h-3z"/>',
  p_free: '<path d="M9 16c-9-2-7-12 3-12s12 9 3 11c-4 1-7-1-6-2.500s4 .5 2 4c-1 2-3 3.500-5 3.500"/>', p_magnet: '<path d="M5 4v8a7 7 0 0 0 14 0V4h-4.500v8a2.500 2.500 0 0 1-5 0V4z M5 8h4.500 M14.500 8H19"/>', p_pen: '<path d="M4 19C5 7 19 17 20 5"/><path class="f" d="M2.500 17.500h3v3h-3zM18.500 3.500h3v3h-3z"/><path d="M4 19V9 M20 5v10"/><circle class="f" cx="4" cy="8" r="1.500"/><circle class="f" cx="20" cy="16" r="1.500"/>', p_wand: '<path d="M4 20L14 10 M17 3v4 M15 5h4 M20 10v4 M18 12h4 M9 3v4 M7 5h4"/>',
  p_new: '<path d="M5 5h14v14H5z"/>', p_more: '<path d="M4 4h10v6h6v10H10v-6H4z M15 3.500h6 M18 .5v6"/>', p_less: '<path d="M4 4h16v10H14v6H4z M15 19h6"/>',
  solid: '<path d="M4 4h16v16H4z"/><path class="f" d="M4 4h8v16H4z M14 6h2v2h-2z M17 9h2v2h-2z M14 12h2v2h-2z M17 15h2v2h-2z"/>',
  draw: '<path d="M4 20l1-5L16 4l4 4L9 19z M14 6l4 4"/>', brush: '<path d="M20 3L10 13"/><path class="f" d="M10 12c3 1 3 5 0 7s-6 1-7 2c1-2 0-4 1-6s4-4 6-3z"/>', spray: '<path d="M8 9h8v12H8z M10 9V6h4v3"/><path class="f" d="M5 3h2v2H5zM2 5h2v2H2zM5 7h2v2H5z"/>',
  sound: '<path d="M9 4h6v9a3 3 0 0 1-6 0z M5 11a7 7 0 0 0 14 0 M12 18v3"/>', fill: '<path d="M5 11l7-7 8 8-7 7z M5 11h14"/><path class="f" d="M21 15c2 3 1 5 0 5s-2-2 0-5z"/>', mix: '<path d="M5 6h11v6H9z M9 12v4 M7 16h4v5H7z M16 8h4"/>',  smear: '<path d="M13 3a2 2 0 0 1 2 2v6l3 2c1 1 1 3 0 5l-1 2H10l-4-6c-1-2 1-3 2-2l3 2V5a2 2 0 0 1 2-2z M2 21h5 M3 18h2"/>', clone: '<rect x="3" y="9" width="11" height="11" rx="1"/><path d="M9 9V4h11v11h-6 M6 14.500h5 M8.500 12v5"/>',
  stamp: '<path d="M9 13c0-4-2-4-2-7a5 5 0 0 1 10 0c0 3-2 3-2 7z M4 13h16v4H4z M5 21h14"/>', text: '<path d="M5 6V4h14v2 M12 4v16 M9 20h6"/>',
  select: '<path stroke-dasharray="3.500 2.800" d="M5 5l9-2 6 6-2 9-8 3-6-6z"/><path class="f" d="M12 11l8 4-3.500 1L15 20z"/>',
  grab: '<path d="M7 12V6a1.5 1.5 0 0 1 3 0V4a1.500 1.500 0 0 1 3 0v1a1.500 1.500 0 0 1 3 0v3a1.500 1.500 0 0 1 3 0v6c0 4-2 7-6 7s-5-2-7-5l-2-4a1.500 1.500 0 0 1 3-1z"/>', cut: '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8 16L17 3 M16 16L7 3"/>', erase: '<path d="M3 16l9-11 8 6-8 10H7z M8 10l8 7"/>', blast: '<circle class="f" cx="10" cy="15" r="7"/><path d="M14 9l3-4 3 1 M20 2v1 M23 4h-1 M22 8l-1-1"/>',
  home: '<rect x="3" y="4" width="8" height="7" rx="1.500"/><rect x="14" y="4" width="7" height="7" rx="1.500"/><rect x="3" y="14" width="8" height="6" rx="1.500"/><rect x="14" y="14" width="7" height="6" rx="1.500"/>',
  keep: '<path d="M6 4h12v16l-6-5-6 5z"/>',
  match: '<circle cx="12" cy="12" r="8.500"/><circle class="f" cx="12" cy="3.500" r="3"/><circle class="f" cx="12" cy="20.500" r="3"/><path d="M12 8v8"/>',
  undo: '<path d="M9 5L4 10l5 5 M4 10h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="M15 5l5 5-5 5 M20 10H10a6 6 0 0 0 0 12h3"/>', library: '<path d="M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M16.500 13v7 M13 16.500h7"/>', files: '<path d="M5 3h10l4 4v14H5z M8 3v6h7V3 M8 21v-7h8v7"/>', play: '<path class="f" d="M7 4l13 8-13 8z"/>', stop: '<path class="f" d="M6 6h12v12H6z"/>', pause: '<path class="f" d="M6 4h4v16H6zM14 4h4v16h-4z"/>', record: '<circle cx="12" cy="12" r="9"/><circle class="f" cx="12" cy="12" r="5"/>', hold: '<path class="f" d="M6 4h4v16H6zM14 4h4v16h-4z"/>', full: '<path d="M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5"/>', layers: '<path d="M12 3l9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5"/>', eye: '<path d="M2 12c4-7 16-7 20 0-4 7-16 7-20 0z"/><circle class="f" cx="12" cy="12" r="3"/>', shut: '<path d="M2 11c4 6 16 6 20 0 M6 15l-2 3 M12 16v3 M18 15l2 3"/>', drop: '<path d="M13 7l4 4 M11 9l4 4-8 8H3v-4z M14 6l2-2a2.500 2.500 0 0 1 4 4l-2 2"/>', swap: '<path d="M4 8h13l-3-3 M20 16H7l3 3"/>', dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle class="f" cx="9" cy="9" r="1.6"/><circle class="f" cx="15" cy="15" r="1.6"/><circle class="f" cx="15" cy="9" r="1.6"/><circle class="f" cx="9" cy="15" r="1.6"/>', reset: '<path d="M5 12a7 7 0 1 0 2.500-5.400 M4 4v4.500h4.500"/>', back: '<path d="M10 6l-6 6 6 6 M4 12h16"/>', close: '<path d="M6 6l12 12 M18 6L6 18"/>', plus: '<path d="M12 5v14 M5 12h14"/>', settings: '<path d="M4 7h9 M17 7h3 M4 17h3 M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
};
const TOOL = { draw: ['Draw', 'D'], brush: ['Brush', 'B'], spray: ['Spray', 'S'], sound: ['Sound', 'A'], fill: ['Fill', 'F'], mix: ['Effects', 'M'], smear: ['Smear', 'W'], stamp: ['Stamp', 'R'], clone: ['Clone', 'N'], text: ['Text', 'T'], select: ['Select', 'V'], wand: ['Wand', null, 'Magic wand: select everything of one color'], grab: ['Grab', 'G'], cut: ['Cut', 'X'], erase: ['Erase', 'E'], blast: ['Explode', 'K'] };
export const KEYS = Object.fromEntries(Object.entries(TOOL).filter(([, v]) => v[1]).map(([k, v]) => [v[1].toLowerCase(), k]));
// Quickest first. V walks through them.
// Buttons that are really one way of selecting, given a place of their own in the toolbar.
// They put the Select tool into that mode, and light up for as long as it is in it.
const PICK_TOOLS = { wand: 'wand' };
const PICKS = { rect: 'Box', oval: 'Circle', poly: 'Polygon', free: 'Lasso', magnet: 'Magnetic', pen: 'Curve', wand: 'By color' }, JOIN = { new: 'New selection', more: 'Add to it (Shift)', less: 'Take away (Alt)' };
const HINT = { select: { poly: 'Tap corners. Tap the first one, or double-click, to close', wand: 'Tap a color to select that patch. Ctrl and double-click takes it everywhere', magnet: 'Drag along an edge, or double-click a color', free: 'Draw around something, or double-click a color', rect: 'Drag a box, or double-click a color', oval: 'Drag an oval', pen: 'Tap to add points, drag one to bend. Tap the first to close' }, draw: { free: 'Drag to draw', line: 'Drag out a line', curve: 'Drag a line, let go, then bend it', rect: 'Drag a rectangle', oval: 'Drag an oval', poly: 'Tap corners. Tap the first one again to close' }, brush: 'Drag to paint', spray: 'Hold and drag to spray', sound: 'Make some noise', fill: 'Tap an area. With Blend, keep dragging', mix: 'Drag over the part to change', stamp: 'Tap to stamp, or drag for a row', smear: 'Drag through wet paint', text: 'Tap where the words go', grab: { things: 'Drag stickers and words. Double-click for free corners', layer: 'Drag the layer or its grab points', view: 'Drag to look around, scroll or pinch to zoom' }, cut: 'Cut around something, then move it', erase: 'Drag to rub out', blast: { any: 'Tap the picture to light the fuse. Tap again to freeze it' } };
// A slider whose dark part starts at its resting place: at the left for "how much",
// in the middle for "left or right". Then you can see at a glance what was moved.
// CSS draws it from two numbers, both shares of the track from 0 to 1.
const share = (i, v) => Math.min(1, Math.max(0, (v - i.min) / (i.max - i.min || 1)));
export const fillRange = i => { const a = +i.min < 0 ? share(i, 0) : 0, b = share(i, i.value); i.style.setProperty('--from', Math.min(a, b)); i.style.setProperty('--to', Math.max(a, b)); };
export const slider = props => { const { value, ...rest } = props, i = el('input', { type: 'range', ...rest }); i.value = value; fillRange(i); i.addEventListener('input', () => fillRange(i)); return i; };
const say = (v, unit) => unit === '%' ? Math.round(v * 100) + '%' : +(+v).toFixed(2) + (unit === 'x' ? '×' : unit || '');
const clockText = s => { const t = Math.floor(s * 10); return `${t / 600 | 0}:${(t % 600 / 10).toFixed(1).padStart(4, '0')}`; };      // 1:05.3
const FONTS = [['system-ui', 'Plain'], ['Archivo', 'Archivo'], ['Georgia, serif', 'Book'], ['"Courier New", monospace', 'Typewriter'], ['"Comic Sans MS", "Comic Neue", cursive', 'Friendly'], ['Impact, "Arial Black", sans-serif', 'Poster'], ['"Brush Script MT", "Snell Roundhand", cursive', 'Script']];

export function textBitmap(o) {
  const c = el('canvas'), x = c.getContext('2d', { willReadFrequently: true }), font = `${o.italic ? 'italic ' : ''}${o.bold ? (o.weight || 700) + ' ' : ''}${o.size}px ${o.font}`, lines = (o.text || ' ').split('\n'); x.font = font;
  const extra = Math.max(o.outline || 0, o.shadow || 0) * o.size, pad = Math.ceil(o.size * .18 + extra); x.letterSpacing = (o.spacing || 0) * o.size + 'px'; const wide = Math.max(4, ...lines.map(l => x.measureText(l).width)), lh = o.size * (o.leading || 1.22); c.width = Math.min(3000, Math.ceil(wide + pad * 2)); c.height = Math.min(3000, Math.ceil((lh * (lines.length - 1) + o.size * 1.22 + pad + extra) * (o.tall || 1))); x.setTransform(1, 0, 0, o.tall || 1, 0, 0); x.font = font; x.letterSpacing = (o.spacing || 0) * o.size + 'px'; x.lineJoin = 'round'; x.fillStyle = hex(o.color); x.textBaseline = 'alphabetic';
  lines.forEach((l, i) => { const w = x.measureText(l).width, px = pad + (o.align === 'center' ? (wide - w) / 2 : o.align === 'right' ? wide - w : 0), py = lh * i + o.size + extra;
    if (o.shadow) { x.fillStyle = hex(shade(o.color, .45)); x.fillText(l, px + o.shadow * o.size, py + o.shadow * o.size); }
    if (o.outline) { x.strokeStyle = hex(shade(o.color, .35)); x.lineWidth = o.outline * o.size * 2; x.strokeText(l, px, py); }
    x.fillStyle = hex(o.color); x.fillText(l, px, py); if (o.underline) x.fillRect(px, py + o.size * .09, w, Math.max(1, o.size * .06)); });
  const d = x.getImageData(0, 0, c.width, c.height); return { w: c.width, h: c.height, data: d.data };
}

// The explosion controls that change how a mode's little picture looks.
const LOOK_KEYS = ['detail', 'mixed', 'recolor', 'recolorBy', 'along', 'color', 'behind', 'shape', 'weave', 'pixel', 'when', 'look', 'chunk', 'scan', 'dither', 'screen', 'meet', 'by', 'echo', 'echoLast', 'echoScreen', 'skin', 'skinCell', 'skinSteps', 'skinBy', 'order', 'jerk', 'glass', 'glassBy', 'levels', 'hueBy', 'feather', 'edge', 'featherVary'];

export class UI {
  // `app` is main.js: actions that need the browser (files, full screen, sound).
  constructor(g, app) {
    this.lastOf = {}; this.mixed = {};      // the relative last used in each family, the mixer last used by brush and on the whole page
    this.g = g; this.app = app; this.hues = 0; this.held = { 1: false, 2: false }; this.pairs = []; this.sets = []; this.thumbs = new Map(); this.sayAs = {}; this.folder = 'Outside'; this.tab = 'Starters'; this.motion = 'hop'; this.unfolded = {}; this.lastOf = {}; this.slot = 1; this.kept = loadMine().map(unhex); this.recent = []; this.presets = loadPresets(); this.tries = {};
    const b = (id, label, fn) => el('button.icon', { id: 'm-' + id, title: label, ariaLabel: label, onclick: fn }, icon(I[id]));
    $('#menu').append(...isNative ? [b('home', 'My pictures', () => app.home())] : [], b('undo', 'Undo (Ctrl+Z)', () => g.undo()), b('redo', 'Redo (Ctrl+Shift+Z)', () => g.redo()), b('library', 'Library', () => this.library()), b('layers', 'Layers (L)', () => this.toggleLayers()), b('files', 'Save, open and print', () => this.files()), b('play', 'Play the picture (Y)', () => app.togglePlay()), el('span', { id: 'm-clock', hidden: true }), b('record', 'Record a clip', () => app.record()), b('hold', 'Pause the recording', () => app.holdClip()), b('pause', 'Pause (P)', () => app.pause(true)), ...isNative ? [] : [b('full', 'Full screen', () => app.fullscreen())], b('solid', 'Solid colors, no dots or dithering (O)', () => app.set('solid', !g.settings.solid)), b('settings', 'Settings', () => this.settings())); this.solidBtn(); this.recording();
    for (const [k, [label, key, title]] of Object.entries(TOOL)) $('#tools').append(el('button', { id: 't-' + k, title: key ? `${title || label} (${key})` : title || label, onclick: () => { app.sound.wake(); this.pickTool(k); } }, icon(I[k] ?? I['p_' + k]), label));
    // An ordinary mouse wheel only turns up and down. Over the two long strips it goes sideways.
    for (const id of ['#options', '#colors', '#setups']) $(id).addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) $(id).scrollLeft += e.deltaY; }, { passive: true });
    // Watched on the window: the row may be redrawn under a finger that is holding a swatch.
    // A timer notices the hold, but on a busy phone it can run late, after the finger is up
    // again. So the lift is judged too, by the times of the two touches themselves.
    const drop = () => { clearTimeout(this.holding); if (this.holdNow) this.queue(); this.holdNow = null; };
    addEventListener('pointerup', e => { if (this.holdNow && e.timeStamp - this.heldFrom >= 480) this.holdNow(); drop(); }, true); addEventListener('pointercancel', drop, true); addEventListener('pointermove', e => { if (this.holdNow && Math.hypot(e.clientX - this.holdAt[0], e.clientY - this.holdAt[1]) > 8) drop(); }, true);
    for (const d of document.querySelectorAll('dialog')) if (d.id !== 'title') d.addEventListener('click', e => { if (e.target === d) d.close(); });
    $('#title').addEventListener('cancel', e => { e.preventDefault(); app.start(); });
    $('#moreBtn').replaceChildren(icon(I.settings), 'Controls'); $('#moreBtn').onclick = () => this.toggleMore();
    $('#paused').addEventListener('close', () => { app.pause(false); $('#view').focus(); });
    // After a mouse or touch press the keyboard should go back to painting. A press
    // made with the keyboard (detail 0) keeps its focus, for people who tab around.
    for (const id of ['#menu', '#tools', '#tray', '#bar', '#layers', '#paints']) $(id).addEventListener('click', e => { if (e.detail && e.target.closest('button') && !document.querySelector('dialog[open]')) $('#view').focus({ preventScroll: true }); });
    g.on('missed', m => this.missed(m)).on('change', () => this.queue()).on('editText', e => this.words(e.item)).on('words', e => { this.toggleMore(true); if (e.fresh) requestAnimationFrame(() => { const a = $('#w-text'); a?.focus({ preventScroll: true }); a?.select(); }); }).on('full', () => this.note('A picture can have ' + MOST_LAYERS + ' layers. Merge or delete one to add words.')); this.refresh(); fontsReady.then(() => { this.faces = 1; g.emit('change'); });
  }
  queue() { if (this.waiting) return; this.waiting = true; requestAnimationFrame(() => { this.waiting = false; this.refresh(); }); }

  // --- the parts that follow the state ---
  refresh() {
    const g = this.g;
    const picked = Object.values(PICK_TOOLS).includes(g.opts.select.how);
    for (const k in TOOL) { const b = $('#t-' + k), on = PICK_TOOLS[k] ? g.tool === 'select' && g.opts.select.how === PICK_TOOLS[k] : k === 'select' ? g.tool === 'select' && !picked : g.tool === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    $('#m-undo').disabled = !g.undoStack.length; $('#m-redo').disabled = !g.redoStack.length; $('#m-play').replaceChildren(icon(g.playing ? I.stop : I.play)); $('#m-play').title = g.playing ? 'Stop' : 'Play the picture (Y)';
    this.knobs(); this.setups(); this.tray(); this.colors(); this.picks(); this.whole(); this.status(); this.floating(); this.more(); this.layers(); this.paints();
  }
  // ONLY PART OF THE LAYER? As long as something limits where paint can go, a button at the
  // top of the picture says so and takes the limit away. It also explains paint that missed.
  whole() {
    const g = this.g, box = $('#whole'), m = this.miss, limit = g.picked && g.tool !== 'select' ? 'sel' : g.layer.lock && !g.layer.page.solid && !['select', 'grab', 'text', 'blast'].includes(g.tool) ? 'lock' : '', key = this.app.demo || g.blast || g.playing ? '' : m ? 'm' + m.n : limit; if (key === this.wholeKey) return; this.wholeKey = key; box.hidden = !key; if (!key) return;
    const b = (id, t, f) => el('button.line', { id, title: id === 'whole-go' ? 'Ctrl+D' : '', onclick: () => { this.miss = null; f(); g.emit('change'); } }, t), all = () => g.wholeLayer(), name = m?.layer.name;
    const [text, ...go] = m ? m.why === 'hidden' ? [name + ' is hidden.', b('whole-show', 'Show it', () => g.setLayer(m.layer.id, { visible: true }))] : m.why === 'picked' ? ['That was outside the selection.', b('whole-go', 'Whole layer', all)] : m.why === 'lock' ? [name + ' only takes paint on its shapes.', b('whole-go', 'Whole layer', all)]
      : [name + ' has nothing here.', ...m.other ? [b('whole-other', 'Switch to ' + m.other.name, () => g.pickLayer(m.other.id))] : [], ...g.tool === 'mix' && g.opts.mix.mode === 'mega' ? [b('whole-all', 'Mix all layers', () => { g.opts.mix.reach = 'all'; })] : []]
      : [limit === 'sel' ? 'Only inside the selection' : 'Only on its shapes', b('whole-go', 'Whole layer', all)];
    box.replaceChildren(el('span', {}, text), ...go);
  }
  missed(m) { this.miss = { ...m, n: (this.missN = (this.missN || 0) + 1) }; clearTimeout(this.missT); this.missT = setTimeout(() => { this.miss = null; this.queue(); }, 7000); }
  // The ways to select, always in sight at the top while Select is the tool.
  // Choosing a tool, whether from the toolbar or a key. A pick tool switches Select instead.
  pickTool(k) { const m = PICK_TOOLS[k]; if (m) this.setPick(m); else this.g.setTool(k); }
  setPick(k) { const g = this.g; g.cancel(); if (k !== g.opts.select.how) g.nib = null; g.opts.select.how = k; if (g.tool !== 'select') g.setTool('select'); g.report('switch', { on: true }); g.emit('change'); }
  nextPick(by) { const all = Object.keys(PICKS), i = all.indexOf(this.g.opts.select.how); this.setPick(all[(i + by + all.length) % all.length]); }
  picks() {
    const g = this.g, o = g.opts.select, box = $('#picks'), show = g.tool === 'select' && !this.app.demo; box.hidden = !show; document.body.classList.toggle('selecting', show); if (!show) return;
    if (!box.children.length) { const b = (id, pic, title, f) => el('button.icon', { id, title, ariaLabel: title, onclick: f }, icon(I[pic]));
      box.append(...Object.entries(PICKS).map(([k, l]) => b('pick-' + k, 'p_' + k, l, () => this.setPick(k))), el('i.gap'), ...Object.entries(JOIN).map(([k, l]) => b('join-' + k, 'p_' + k, l, () => { o.add = k; g.emit('change'); }))); }
    for (const [pre, all, now] of [['pick-', PICKS, o.how], ['join-', JOIN, o.how === 'pen' ? '' : o.add]]) for (const k in all) { const b = $('#' + pre + k); b.classList.toggle('on', k === now); b.setAttribute('aria-pressed', k === now); b.disabled = pre === 'join-' && o.how === 'pen'; }
  }
  status() {
    const g = this.g, h = HINT[g.tool], n = g.regions.length, hint = g.blast ? 'Tap anywhere to freeze it' : g.playing ? 'Playing' : g.tool === 'clone' ? g.opts.clone.from === 'before' && g.live ? 'Paint the old picture back in' : !g.cloneAt || g.picking ? 'Tap the part you want to copy' : 'Now paint the copy somewhere else' : this.picking ? 'Tap the picture to pick up a color' : g.bend ? 'Now bend it' : g.tool === 'select' && g.nib?.closed ? 'Pull the points. Tap one to make it sharp or round' : typeof h === 'string' ? h : g.tool === 'blast' ? MODES[g.opts.blast.mode].best ? 'Best on: ' + MODES[g.opts.blast.mode].best : h.any : h[g.tool === 'select' ? g.opts.select.how : g.tool === 'grab' ? g.opts.grab.what : g.opts.draw.shape];
    $('#status').textContent = `${n && !g.live ? `${g.level.name}: ${g.done} of ${n} areas colored` : `${g.strokes} ${g.strokes === 1 ? 'mark' : 'marks'}`}${g.layers.length > 1 && !this.app.demo ? `  ·  ${g.layer.name}${g.layer.visible ? '' : ' (hidden)'}${g.inking ? ', painting with ' + (g.ink === 'not' ? 'the opposite' : this.nameOf(g.ink)) : ''}` : g.inking ? '  ·  Painting the opposite' : ''}  ·  ${g.picked && g.tool !== 'select' && !g.blast && !g.playing && !this.app.demo ? 'Only inside the selection. ' : ''}${hint}`;
  }
  floating() {
    const g = this.g, bar = $('#bar'), key = this.app.demo ? '' : g.blast ? 'run' : g.canScrub && g.live && !g.playing ? 'held' + (this.side === 'more') : g.sel && (g.tool === 'grab' || g.tool === 'text') && !g.playing ? 'item' + g.sel.type + !!g.clip : g.tool === 'grab' && g.opts.grab.what === 'layer' && !g.playing && !g.stroke && g.layerQuad() ? 'layer' : g.tool === 'select' && g.picked && !g.stroke && !g.poly && !g.playing ? 'picked' : '';
    bar.classList.toggle('show', !!key); if (key === this.barKey) return; this.barKey = key; bar.replaceChildren();
    const b = (t, f, c = 'line') => el('button.' + c, { onclick: f }, t);
    if (key === 'run') bar.append(...g.settings.freeze ? [b('Freeze it here', () => g.freeze(), 'big')] : [], el('div.meter', {}, el('i')));
    if (key.startsWith('held')) { const s = slider({ min: 0, max: 1000, value: g.live.t / g.live.b.end * 1000, ariaLabel: 'Move the explosion back or forward', oninput: () => g.slide(s.value / 1000 * g.live.b.end), onchange: () => g.land() }); bar.append(s, b('Keep going', () => g.resume()), ...this.side === 'more' ? [b('Use new controls', () => g.retune())] : [], b('Done', () => { g.canScrub = false; this.refresh(); }, 'big')); }
    if (key === 'picked') bar.append(b('Move', () => g.usePicked('move'), 'big'), b('Cut', () => g.usePicked('cut')), b('Copy', () => g.usePicked('copy')), b('Fill', () => g.usePicked('fill')), b('Erase', () => g.usePicked('erase')), b('Explode', () => g.setTool('blast')), b('Deselect', () => g.wholeLayer()));
    if (key === 'layer') bar.append(b('Flip', () => g.layerSet((q, m) => q.map(p => [2 * m[0] - p[0], p[1]]))), b('Upside down', () => g.layerSet((q, m) => q.map(p => [p[0], 2 * m[1] - p[1]]))), b('Turn 90°', () => g.layerSet((q, m) => q.map(p => [m[0] - (p[1] - m[1]), m[1] + (p[0] - m[0])]))), b('Middle', () => g.layerSet((q, m) => q.map(p => [p[0] + g.center[0] - m[0], p[1] + g.center[1] - m[1]]))),
      b('Fill the page', () => g.layerSet((q, m) => { const w = Math.max(...q.map(p => p[0])) - Math.min(...q.map(p => p[0])), h = Math.max(...q.map(p => p[1])) - Math.min(...q.map(p => p[1])), k = Math.min(g.canvas.w / w, g.canvas.h / h); return q.map(p => [g.center[0] + (p[0] - m[0]) * k, g.center[1] + (p[1] - m[1]) * k]); })));
    if (key.startsWith('item')) bar.append(...g.sel.type === 'text' ? [b('Edit words', () => this.words(g.sel))] : [], b('Texture inside', () => g.itemToLayer(), 'big'), ...this.shaped(g.sel) ? [b('Shape', () => { if (g.tool !== 'grab') g.setTool('grab'); this.openShape(); })] : [], b('Select shape', () => { g.pickItem(); g.setTool('select'); }), b('Flip', () => g.flipItem()), b('To front', () => g.frontItem()), b('Copy', () => { g.copyItem(); }), b('Cut', () => g.copyItem(true)), b('Flatten', () => g.flatten(false)), b('Trash', () => g.deleteItem()));
  }
  meter() { const i = $('#bar .meter i'); if (i && this.g.blast) i.style.width = this.g.blast.t / this.g.blast.b.end * 100 + '%'; }

  // --- layers: a panel like the Controls, one row per layer, top one first ---
  nameOf(id) { return this.g.layers.find(l => l.id === id)?.name; }
  toggleLayers(on = this.side !== 'layers') { this.openSide(on ? 'layers' : null); }
  toggleMore(on = this.side !== 'more') { this.openSide(on ? 'more' : null); }
  togglePaints(on = this.side !== 'paints') { this.openSide(on ? 'paints' : null); }
  // Only one side panel is open at a time.
  openSide(which) {
    this.side = which; if (which !== 'paints') this.slot = 1; $('#moreBtn').setAttribute('aria-expanded', which === 'more'); $('#m-layers').setAttribute('aria-expanded', which === 'layers');
    document.body.classList.toggle('tuning', !!which); this.floating(); this.moreKey = this.layersKey = this.paintsKey = null; this.more(); this.layers(); this.paints(); this.colors();
  }
  layers() {
    const g = this.g, box = $('#layers'); box.hidden = this.side !== 'layers' || !!this.app.demo; if (box.hidden) { this.layersKey = null; return; }
    const L = g.layers, me = g.layer, i = L.indexOf(me), key = JSON.stringify([L.map(l => [l.id, l.name, l.visible, l.blend, l.mask, l.lock]), me.id, g.ink]);
    // Rebuild only when the list changed. A slider that is being dragged must live on.
    if (key !== this.layersKey) {
      this.layersKey = key; const y = box.scrollTop, had = document.activeElement?.closest('#layers') && document.activeElement.id;
      const b = (t, f, off, title = t) => el('button.line', { onclick: f, disabled: !!off, title }, t), set = (p, done) => g.setLayer(g.active, p, done);
      const choice = (id, label, list, val, f) => el('label.set', {}, label, el('select', { id, onchange: e => f(e.target.value) }, ...list.map(([v, l]) => el('option', { value: v, selected: String(v) === String(val) }, l))));
      const row = l => el('div.layer' + (l === me ? '.on' : ''), {}, el('button.icon', { id: 'ly-eye' + l.id, title: l.visible ? 'Hide' : 'Show', ariaLabel: `${l.visible ? 'Hide' : 'Show'} ${l.name}`, onclick: () => g.setLayer(l.id, { visible: !l.visible }) }, icon(l.visible ? I.eye : I.shut)),
        el('button.pick', { id: 'ly-pick' + l.id, ariaPressed: l === me, title: 'Work on this layer. Ctrl and click selects its paint', onclick: e => e.ctrlKey || e.metaKey ? g.pickPaint(l.id) : g.pickLayer(l.id) }, el('canvas', { width: 66, height: 44 }), el('span', {}, l.name, el('small', {}, [l.mask && (l.mask.flip ? 'hidden where ' : 'only where ') + this.nameOf(l.mask.id) + ' ' + WAYS[l.mask.by], l.blend !== 'normal' && BLEND_NAMES[l.blend], l === me && 'You are painting here'].filter(Boolean)[0] || ''))),
        l === me ? null : el('button.line' + (g.ink === l.id ? '.on' : ''), { id: 'ly-ink' + l.id, ariaPressed: g.ink === l.id, title: `Brushes lay down the picture on ${l.name}, even while it is hidden`, onclick: () => g.paintWith(l.id) }, 'Paint with'));
      const out = el('output', {}, Math.round(me.opacity * 100) + '%'), slide = done => e => { out.textContent = Math.round(e.target.value * 100) + '%'; set({ opacity: +e.target.value }, done); };
      const others = L.filter(l => l !== me), m = me.mask, mask = p => set({ mask: { id: m?.id, by: m?.by || 'shape', flip: !!m?.flip, ...p } });
      box.replaceChildren(el('div.head', {}, el('div.title', {}, icon(I.layers), el('h2', {}, 'Layers'), el('button.line', { onclick: () => g.addLayer(), disabled: L.length >= MOST_LAYERS, title: 'Add an empty layer' }, icon(I.plus), 'Add'), el('button.icon', { title: 'Close (L)', ariaLabel: 'Close the layers', onclick: () => this.toggleLayers(false) }, icon(I.close)))), ...[...L].reverse().map(row),
        el('div.card', {}, el('div.name', {}, me.name), el('div.row', {}, b('Up', () => g.shiftLayer(1), !i || i === L.length - 1), b('Down', () => g.shiftLayer(-1), i < 2), b('Copy', () => g.addLayer(true), L.length >= MOST_LAYERS), b('Merge', () => g.mergeDown(), !i, 'Merge into the layer below'), b('Delete', () => g.deleteLayer(), !i)),
        el('div.row', {}, el('button.line', { id: 'ly-pick', onclick: () => { g.pickPaint(); g.setTool('select'); } }, 'Select its content')), ...me.page.solid ? [] : [el('label.set', { title: 'Brushes, fills and mixers change the paint on this layer but add none beside it' }, 'Stay in shape', el('input', { id: 'ly-lock', type: 'checkbox', checked: !!me.lock, onchange: e => set({ lock: e.target.checked }) }))],
        el('label.set', {}, 'Opacity', slider({ id: 'ly-op', min: 0, max: 1, step: .01, value: me.opacity, oninput: slide(false), onchange: slide(true) }), out),
        choice('ly-blend', 'Blend with below', Object.entries(BLEND_NAMES), me.blend, v => set({ blend: v })),
        ...others.length ? [choice('ly-mask', 'Show', [['', 'Everywhere'], ...others.map(l => [l.id, 'Only by mask: ' + l.name])], m?.id || '', v => v ? mask({ id: +v, by: m?.by || (+v === L[0].id ? 'dark' : 'shape') }) : set({ mask: null }))] : [],
        ...m ? [choice('ly-by', 'Where the mask', Object.entries(WAYS), m.by, v => mask({ by: v })), el('label.set', {}, 'Turn the mask inside out', el('input', { id: 'ly-flip', type: 'checkbox', checked: m.flip, onchange: e => mask({ flip: e.target.checked }) }))] : []),
        el('details.card', { open: !!this.moreLayers, ontoggle: e => this.moreLayers = e.target.open }, el('summary', {}, el('span.name', {}, 'More')),
          el('label.set', {}, 'Name', el('input', { id: 'ly-name', type: 'text', value: me.name, maxLength: 24, style: 'grid-column:2/4', onchange: e => set({ name: e.target.value.trim() || me.name }) })),
          el('div.row', {}, b('Swap painted and empty', () => g.swapPaint(), !i, 'Turn this layer inside out, using your color'), el('button.line' + (g.ink === 'not' ? '.on' : ''), { id: 'ly-not', onclick: () => g.paintWith('not') }, 'Paint the opposite'))),
        ...others.length ? [] : [el('p', {}, 'Add a layer to paint above the paper. With two layers, an explosion can also open windows from one onto the other: see the Explode options.')]);
      box.scrollTop = y; if (had) document.getElementById(had)?.focus({ preventScroll: true });
    }
    [...L].reverse().forEach((l, n) => { const c = box.querySelectorAll('.layer canvas')[n]?.getContext('2d'); if (!c) return; const o = c.createImageData(66, 44), k = Math.max(g.w / 66, g.h / 44), d = l.page.data;
      for (let y = 0; y < 44; y++) for (let x = 0; x < 66; x++) { const X = (x - 33) * k + g.w / 2 | 0, Y = (y - 22) * k + g.h / 2 | 0; if (X < 0 || Y < 0 || X >= g.w || Y >= g.h) continue; const j = (Y * g.w + X) * 4; o.data.set(d.subarray(j, j + 4), (y * 66 + x) * 4); } c.putImageData(o, 0, 0); });
  }

  // --- fine controls: one collapsed panel, filled from the ADV table for each tool ---
  more() {
    const g = this.g, box = $('#more'), t = g.tool; box.hidden = this.side !== 'more' || !!this.app.demo; if (box.hidden) { this.moreKey = null; return; }
    if (t === 'text' && g.words && !g.sel) return this.wordsPanel(box); if (this.moreKey?.startsWith('words ')) this.moreKey = null;
    // With a sticker or words selected, these two panels change that one thing.
    const it = t === 'grab' || t === 'text' && g.sel?.type === 'text' ? g.sel : null, key = t + (it?.id || '') + (t === 'blast' && g.canScrub) + (t === 'blast' ? g.opts.blast.mode : '') + (t === 'fill' ? g.opts.fill.look + JSON.stringify(g.layers.map(l => [l.id, l.name, g.fillLayer(l.id).on])) : '') + (NEEDS[t] ? Object.values(NEEDS[t]).map(f => +f(g)) : '');
      + (t === 'stamp' || t === 'grab' ? (this.shaped(it) ? it.art : it ? '-' : g.opts.stamp.name) + this.shapeAll + !!EDITED[g.opts.stamp.name] : ''); if (key === this.moreKey) return this.preview(); this.moreKey = key;
    // Animals and things: whose geometry these sliders change. A placed sticker's own, or
    // the next ones': `art` alone, or everything.
    const art = t === 'grab' ? it ? this.shaped(it) ? it.art : null : 'fish' : t === 'stamp' && !EDITED[g.opts.stamp.name] ? g.opts.stamp.name : null, every = !it && (t === 'grab' || !!this.shapeAll), geo = k => art && GEO_KEYS.includes(k), geoNow = () => it ? { ...OLD_GEO, ...(g.items.find(i => i.id === it.id) || it).geo } : every ? { ...NORMAL_GEO, ...g.shapes.all } : g.shapeOf(art);
    const set = (k, v, done) => {
      if (it) { if (!this.tuning) { g.begin(); this.tuning = true; } const now = g.items.find(i => i.id === it.id); if (now) { if (geo(k)) g.reshape(now, k, v); else now[k] = v; if (t === 'text') g.layoutText(now); } if (done) { this.tuning = false; g.commit(); } }
      else if (geo(k)) { g.setShape(every ? null : art, k, v); this.app.keepControls(); this.queue(); this.preview(); }
      else { g.adv[t][k] = v; this.app.keepControls(); this.knobText(); this.preview(); if (t === 'select' && done) g.penRedo(); if (t === 'blast' && done) this.queue(); }
    };
    const now = () => it ? g.items.find(i => i.id === it.id) || it : g.adv[t], value = c => (geo(c[0]) ? geoNow() : now())[c[0]] ?? c[2], moved = c => { const v = value(c); return typeof v === 'number' ? Math.abs(v - c[2]) > 1e-6 : v !== c[2]; };
    const rest = t === 'blast' ? normalOf(g.opts.blast.mode) : null, shape = art ? GEO.filter(c => every || geoOf(art).includes(c[0])).map(c => every || it ? c : c.with(2, g.shapes.all[c[0]] ?? c[2])) : [], all = ADV[t].map(c => rest ? c.with(2, rest[c[0]]) : c).filter(c => NEEDS[t]?.[c[0]]?.(g) ?? true), parts = SECTIONS[t].map(([title, keys, fold], i) => [title, all.filter(c => i ? keys.includes(c[0]) : !SECTIONS[t].slice(1).some(q => q[1].includes(c[0]))), fold]), syncs = []; if (art) { parts.unshift(['Shape', shape]); all.push(...shape); }
    // Change many at once. The last one says "done", so it is a single step.
    const put = (list, f) => { list.forEach((c, i) => set(c[0], f(c), i === list.length - 1)); this.moreKey = null; this.more(); };
    // The way back covers every control, also those that are hidden just now: changing one can
    // bring others in or out of the panel.
    const whole = [...ADV[t], ...shape], place = [t, it?.id, t === 'blast' && g.opts.blast.mode, art, every].join(), keep = () => { this.wasBefore = { place, v: Object.fromEntries(whole.map(c => [c[0], value(c)])) }; }, reset = list => { keep(); g.report('switch', { on: false }); put(list, c => c[2]); };
    // Randomize one group, or everything in the panel. The kind of brush or explosion stays.
    const any = c => geo(c[0]) && c[0] === 'lean' ? 0 : geo(c[0]) && c[0] === 'detail' ? 1 : tame(c), shuffle = (list, f = any) => { keep(); g.report('corner', { i: Math.random() * 7 | 0 }); put(list, f); };
    const make = c => {
      const [k, label, , a, b, st, unit] = c, id = 'a-' + k, choice = typeof a === 'object';
      const pill = el('button.pill', { title: 'Back to normal', ariaLabel: 'Reset ' + label, onclick: () => { reset([c]); $('#' + id)?.focus({ preventScroll: true }); } });
      const input = choice ? el('select', { id, onchange: e => { set(k, e.target.value, true); sync(); } }, ...Object.entries(a).map(([v, l]) => el('option', { value: v, selected: value(c) === v }, l)))
        : slider({ id, min: a, max: b, step: st, value: value(c), oninput: e => { set(k, +e.target.value); sync(); }, onchange: e => { set(k, +e.target.value, true); sync(); } });
      const row = el('div.field' + (choice ? '.choice' : ''), {}, el('label', { htmlFor: id }, label), input, pill);
      syncs.push(() => { const on = moved(c); row.classList.toggle('moved', on); pill.disabled = !on; pill.replaceChildren(choice ? (on ? icon(I.reset) : '') : say(value(c), unit)); }); return row;
    };
    const small = (pic, title, f) => el('button.mini', { title, ariaLabel: title, onclick: e => { e.preventDefault(); e.stopPropagation(); f(); } }, icon(I[pic]));
    // One animal or all of them, the shape as it is now, and whole looks to start from.
    const looks = () => {
      const pic = v => toCanvas(artBitmap(art, 72, this.wear(t), v)), same = v => shape.every(c => geoNow()[c[0]] === ({ ...NORMAL_GEO, ...v })[c[0]]), pick = v => put(shape, c => ({ ...NORMAL_GEO, ...v })[c[0]]), who = (all, label) => el('button.line' + (every === all ? '.on' : ''), { ariaPressed: every === all, onclick: () => { this.shapeAll = all; this.more(); } }, label);
      const list = Object.entries(GEO_LOOKS).map(([k, [label, v]]) => { const b = el('button', { id: 'geo-' + k, title: label, onclick: () => { keep(); g.report('switch', { on: true }); pick(v); } }, pic({ ...NORMAL_GEO, ...v }), el('span', {}, label)); syncs.push(() => { const on = same(v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); return b; });
      return el('div', {}, ...it || t === 'grab' ? [] : [el('div.row.who', {}, who(false, 'Only the ' + art), who(true, 'All animals and things'))], el('div.looks', { role: 'group', ariaLabel: 'Ready-made shapes' }, el('div', { id: 'shapeNow', ariaHidden: true }), ...list));
    };
    this.shapeNow = art ? () => toCanvas(artBitmap(art, 144, this.wear(t), geoNow())) : null;
    const cards = parts.filter(q => q[1].length || q[0] === 'Brush shape' && this.hasTip()).map(([title, list, fold], i) => {
      const id = t + title, count = el('span.count'), undo = small('reset', 'Reset ' + title, () => reset(list)); syncs.push(() => { const n = list.filter(moved).length; count.textContent = n ? n + ' changed' : ''; undo.disabled = !n; });
      return el('details.card', { open: this.unfolded[id] ?? !fold, ontoggle: e => this.unfolded[id] = e.target.open }, el('summary', {}, el('span.name', {}, title), count, small('dice', 'Randomize ' + title, () => { this.unfolded[id] = true; shuffle(list); }), undo), ...title === 'Brush shape' ? [this.tipGrid()] : [], ...title === 'Shape' && art ? [looks()] : [], ...list.map(make), ...title === 'Where it stops' && g.layers.length > 1 && g.opts.fill.look === 'each' ? [this.fillRows()] : []);
    });
    // The shape comes first: it is what you will look for most.
    const at = parts.filter(q => q[1].length || q[0] === 'Brush shape' && this.hasTip()).findIndex(q => q[0] === 'Brush shape'); if (at > 0) cards.unshift(...cards.splice(at, 1));
    const before = this.wasBefore?.place === place ? this.wasBefore.v : null, wide = (pic, text, f, off) => el('button.line', { onclick: f, disabled: !!off }, icon(I[pic]), text), resetAll = wide('reset', 'Reset', () => reset(all)); resetAll.id = 'moreReset';
    syncs.push(() => resetAll.disabled = !all.some(moved)); const sync = () => { syncs.forEach(f => f()); if (t === 'fill') for (const r of document.querySelectorAll('#fill-rows .field')) r.follow(); };
    const note = { blast: 'For the next explosion. What is on the page stays as it is.', grab: it ? 'For the selected thing.' : 'For the next sticker. Select one to change it.', text: it ? 'For the selected words.' : 'For the next words.' }[t], y = this.moreTool === t ? box.scrollTop : 0; this.moreTool = t;
    box.replaceChildren(el('div.head', {}, el('div.title', {}, icon(I[t]), el('h2', {}, TOOL[t][0]), el('button.icon', { title: 'Close (C)', ariaLabel: 'Close the controls', onclick: () => this.toggleMore(false) }, icon(I.close))),
      el('div.acts', {}, wide('dice', 'Randomize', () => shuffle(all, c => half(c, any))), resetAll, wide('back', 'Go back', () => { const v = before; keep(); put(whole, c => v[c[0]]); }, !before))), ...note ? [el('p.note', {}, note)] : [], ...t === 'blast' && MODES[g.opts.blast.mode].best ? [this.bestOn(MODES[g.opts.blast.mode])] : [], ...['draw', 'brush', 'spray'].includes(t) ? [el('div', { id: 'stroke', ariaHidden: true })] : [], ...hasPresets(t) && this.presets[t].length ? [this.presetCard()] : [], ...cards); this.follow = () => { for (const k of [detailOf(g), quickOf(g)]) { const c = all.find(q => q[0] === k), i = c && $('#a-' + k); if (i) { i.value = value(c); fillRange(i); } } sync(); this.preview(); }; this.preview(); sync(); box.scrollTop = y;
  }

  // A word layer's own controls. Built once for each layer; after that only the values are
  // brought up to date, or the text box would lose the caret with every letter.
  wordsPanel(box) {
    const g = this.g, id = g.layer.id, key = 'words ' + id, w = g.words;
    if (this.moreKey !== key) {
      this.moreKey = key; const set = (c, done) => g.layer.id === id && g.setWords(c, done), field = (k, label, e, more) => el('div.field' + (more ? '' : '.choice'), {}, el('label', { htmlFor: 'w-' + k }, label), e, more || null);
      const chip = n => el('button.chip', { id: 'w-c' + n, title: 'Choose this color', onclick: () => { this.slot = n; const c = g.words['c' + n]; if (n === 1) g.color = [...c]; else g.color2 = [...c]; this.togglePaints(true); this.slot = n; g.emit('change'); } }, el('i'), n === 1 ? 'Letters' : 'Second');
      box.replaceChildren(el('div.head', {}, el('div.title', {}, icon(I.text), el('h2', {}, 'Words'), el('button.icon', { title: 'Close (C)', ariaLabel: 'Close the controls', onclick: () => this.toggleMore(false) }, icon(I.close)))),
        el('div.card', {}, el('textarea', { id: 'w-text', rows: 2, ariaLabel: 'Your words', spellcheck: true, value: w.text, oninput: e => set({ text: e.target.value }, false), onblur: e => { if (g.wording) set({ text: e.target.value }); } }),
          field('style', 'Style', el('select', { id: 'w-style', onchange: e => set({ style: e.target.value }) }, ...Object.entries(WORD_STYLES).map(([k, l]) => el('option', { value: k }, l)))), el('div.row.chips', {}, chip(1), chip(2)),
          ...DIALS.map(([k, label, a, b, st]) => { const s = slider({ id: 'w-' + k, min: a, max: b, step: st, value: w[k], oninput: () => set({ [k]: +s.value }, false), onchange: () => set({ [k]: +s.value }) }), pill = el('button.pill', { id: 'w-' + k + '0', title: 'Back to normal', ariaLabel: 'Reset ' + label, onclick: () => set({ [k]: k === 'warp' ? LOOKS[g.words.look].by : k === 'size' ? LOOKS[g.words.look].size : k === 'kern' ? .7 : 0 }) }); return field(k, label, s, pill); })),
        el('div.row', {}, el('button.line', { onclick: () => this.pullWords() }, 'Pull into shape'), el('button.line', { onclick: () => { this.toggleMore(false); g.setTool('blast'); } }, 'Explode'), el('button.line', { onclick: () => this.say(g.words.text) }, 'Read aloud')),
        el('p.note', {}, 'Paint on the words, smear, bend or explode them like anything else. Change the words later and they are drawn again in the same place, with the same bend. Paint added on top is not kept.'));
    }
    const area = $('#w-text'); if (area && document.activeElement !== area && area.value !== w.text) area.value = w.text; $('#w-style').value = w.style; for (const n of [1, 2]) $('#w-c' + n + ' i').style.backgroundColor = hex(w['c' + n]); $('#w-c2').hidden = ['solid', 'hollow'].includes(w.style);
    for (const [k, , , , , unit] of DIALS) { const s = $('#w-' + k), p = $('#w-' + k + '0'); if (document.activeElement !== s || !g.wording) s.value = w[k]; fillRange(s); p.textContent = say(w[k], unit); }
  }
  // On a phone the panel takes the lower half, so new words start higher up.
  moreWords(k) { const g = this.g, c = g.canvas; g.addWords(k, g.center[0], innerWidth <= 700 ? c.y + c.h * .2 : g.center[1]); }
  // The grab points, with free corners: perspective, slant, stretch.
  pullWords() { const g = this.g; g.opts.grab.what = 'layer'; g.opts.grab.pull = 'free'; g.setTool('grab'); this.toggleMore(false); g.emit('change'); }
  // The bucket's threshold, layer by layer. Until you move one, it follows the slider above.
  fillRows() {
    const g = this.g; return el('div', { id: 'fill-rows' }, el('p.note', {}, 'Threshold for each layer'), ...[...g.layers].reverse().filter(l => g.fillLayer(l.id).on).map(l => {
      const id = 'ft-' + l.id, pill = el('button.pill', { title: 'Same as the threshold above', ariaLabel: 'Reset the threshold of ' + l.name, onclick: () => { g.setFillLayer(l.id, { tol: undefined }); s.value = g.adv.fill.tol; show(); } }), s = slider({ id, min: 0, max: 400, step: 10, value: g.fillLayer(l.id).tol, oninput: e => { g.setFillLayer(l.id, { tol: +e.target.value }); show(); } });
      const row = el('div.field', {}, el('label', { htmlFor: id }, l.name), s, pill), show = () => { const q = g.fillLayer(l.id); fillRange(s); row.classList.toggle('moved', q.own); pill.disabled = !q.own; pill.textContent = q.tol; }; row.follow = () => { if (!g.fillLayer(l.id).own) { s.value = g.adv.fill.tol; show(); } }; show(); return row;
    }));
  }
  styled(s) { return textBitmap({ ...s, text: s.sample, size: 60, color: this.g.color }); }
  // --- the shape of the brush's tip ---
  tipPic(k) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '-1.15 -1.15 2.3 2.3'); s.setAttribute('aria-hidden', 'true'); s.classList.add('tip'); s.innerHTML = TIPS[k][1].map(q => `<polygon points="${q.map(p => p.map(v => v.toFixed(3)).join()).join(' ')}"/>`).join(''); return s; }
  hasTip(t = this.g.tool) { return ['draw', 'erase', 'clone'].includes(t) || t === 'brush' && !!REAL[this.g.opts.brush.kind]; }
  tipGrid() { const o = this.g.opts[this.g.tool]; return el('div.tips', { role: 'group', ariaLabel: 'Brush shape' }, ...Object.entries(TIP_NAMES).map(([k, l]) => el('button' + ((o.tip || 'round') === k ? '.on' : ''), { id: 'tip-' + k, title: l, ariaLabel: l, ariaPressed: (o.tip || 'round') === k, onclick: () => { o.tip = k; this.moreKey = null; this.g.emit('change'); requestAnimationFrame(() => $('#tip-' + k)?.focus({ preventScroll: true })); } }, this.tipPic(k)))); }
  tipBtn() { const k = this.g.opts[this.g.tool].tip || 'round'; return el('button.opt.shape', { id: 'tipBtn', title: 'Brush shape', ariaLabel: 'Brush shape: ' + TIP_NAMES[k], ariaExpanded: this.side === 'more', onclick: () => { this.toggleMore(true); $('#more').scrollTop = 0; } }, this.tipPic(k), el('span', {}, 'Shape')); }

  // --- previews, made with a tiny Studio and kept until the color changes ---
  thumb(key, make) { const k = key + hex(this.g.color) + hex(this.g.color2) + this.g.settings.chroma + this.g.settings.light + this.g.settings.colorSet + this.g.colorMode; let c = this.thumbs.get(k); if (!c) { if (this.thumbs.size > 500) this.thumbs.clear(); this.thumbs.set(k, c = toCanvas(make())); } const o = el('canvas', { width: c.width, height: c.height }); o.getContext('2d').drawImage(c, 0, 0); return o; }
  mini(f) { const s = new Studio({ w: 124, h: 76, services: { text: textBitmap } }); s.u = 1.5; s.color = this.g.color; s.color2 = this.g.color2; s.colorMode = this.g.colorMode; s.adv.draw.cycle = s.adv.brush.cycle = s.adv.spray.cycle = 75; s.tool = this.g.tool; s.paper = this.g.paper; f(s); s.settle(); return s.page; }
  wear(tool) { const g = this.g; return g.adv[tool].tint === 'own' ? null : { mode: g.colorMode, c1: g.color, c2: g.color2, run: .1 }; }
  squiggle(s) { s.down(14, 48); for (let i = 1; i <= 24; i++) s.move(14 + i * 4, 40 + 16 * Math.cos(i / 4)); s.up(); }
  sample() { if (!this.pic) { const s = new Studio({ w: 248, h: 152, settings: { wonk: this.g.settings.wonk, soft: this.g.settings.soft } }); s.starter(LEVELS[0]); for (let i = 0; i < 40 && s.colorNext(C); i++); this.pic = s.composite(); } return this.pic; }
  sampleWith(f) { const p = new Studio({ w: 248, h: 152 }).page; p.data.set(this.sample().data); p.begin(); f(p); return p; }

  // Size and strength, always in the same place. Every painting tool has the first; the
  // second is the control you reach for most with that tool (QUICK in config.js). It is
  // the same value as in the Controls panel, so moving one moves the other.
  knobs() {
    const g = this.g, t = g.tool, box = $('#knobs'), list = sizesOf(t);
    const sized = g.size[t] !== undefined && t !== 'text' && !(t === 'mix' && g.opts.mix.mode === 'mega') && !(t === 'cut' && !COOKIES[g.opts.cut.shape]), find = q => ADV[t]?.find(c => c[0] === q), quick = [['k-detail', find(detailOf(g))], ['k-quick', find(quickOf(g))]].filter(q => q[1]), key = [t, sized, ...quick.map(q => q[1][0])].join();
    if (key !== this.knobKey) {
      this.knobKey = key; box.hidden = !sized && !quick.length; this.sizeIn = null; this.quicks = []; const row = (name, input, out) => el('label.knob', {}, el('span', {}, name), input, out);
      box.replaceChildren(...sized ? [row('Size', this.sizeIn = slider({ id: 'k-size', min: 0, max: list.length - 1, step: .1, value: g.size[t], title: 'Size ([ and ])', oninput: () => { g.size[t] = +this.sizeIn.value; this.app.peek(); this.knobText(); this.preview(); } }), this.sizeOut = el('output', {}))] : [],
        ...quick.map(([id, c]) => { const out = el('output', {}), s = slider({ id, min: c[3], max: c[4], step: c[5], value: g.adv[t][c[0]], title: c[1], oninput: () => { g.adv[t][c[0]] = +s.value; this.app.keepControls(); this.knobText(); this.follow?.(); }, onchange: () => { this.moreKey = null; this.more(); this.queue(); } }); this.quicks.push([c, s, out]); return row(c[1].length < 10 ? c[1] : 'Amount', s, out); }));
    }
    this.knobText();
  }
  knobText() {
    this.setups();
    const g = this.g, t = g.tool, put = (i, v) => { if (i && document.activeElement !== i) i.value = v; if (i) fillRange(i); };
    if (this.sizeIn) { const v = g.size[t]; put(this.sizeIn, v); this.sizeOut.textContent = Math.round(sizeOf(sizesOf(t), v)); }
    for (const [c, s, out] of this.quicks) { put(s, g.adv[t][c[0]]); out.textContent = c[0] === 'area' && g.adv[t].area >= WHOLE ? 'Page' : say(g.adv[t][c[0]], c[6]); }
  }
  // THE WHOLE TOOL AT ONCE, always in sight: dice, the way back, save, and one button for
  // each setup you saved. The one that matches the tool as it is now is marked.
  setups() {
    const g = this.g, t = g.tool, box = $('#setups'), has = hasPresets(t); box.hidden = !has; if (!has) return;
    const list = this.presets[t], now = take(g), on = list.findIndex(p => same(p, now)), back = this.tries[t]?.length, key = [t, on, !!back, ...list.map(p => nameOf(t, p))].join('|'); if (key === this.setupKey) return;
    const moved = this.setupKey?.split('|')[0] !== t || on >= 0, x = box.querySelector('.saved')?.scrollLeft || 0, name = TOOL[t][0], b = (id, pic, title, f, off) => el('button.line', { id, title, ariaLabel: title, disabled: !!off, onclick: f }, icon(I[pic])); this.setupKey = key;
    box.replaceChildren(el('div.do', {}, b('roll', 'dice', `Randomize ${name}: another kind and new controls (Shift+C)`, () => this.rollTool()), b('unroll', 'back', `Back to ${name} as it was (Shift+Z)`, () => this.lastSetup(), !back), b('keep', 'keep', `Save ${name} as it is now`, () => this.savePreset(), on >= 0)),
      el('div.saved', { role: 'group', ariaLabel: name + ' presets' }, ...list.length ? list.map((p, i) => el('button.line' + (i === on ? '.on' : ''), { id: 'preset-' + i, title: `Use preset ${i + 1}: ${nameOf(t, p)}`, ariaPressed: i === on, onclick: () => this.usePreset(i) }, `${i + 1} ${nameOf(t, p)}`)) : [el('span', {}, 'Saved presets go here')]));
    const row = box.querySelector('.saved'), mark = row.querySelector('.on'); row.scrollLeft = x; if (moved && mark) row.scrollLeft = Math.max(0, mark.offsetLeft - row.offsetLeft - 30);
  }
  // Every jump to another setup can be taken back, or a good one would be lost to the next roll.
  // under: the explosion it landed on, and the controls that one had, which come back too.
  // same: only the controls changed, so the picker can stay in the group it shows.
  jump(f, same) {
    const g = this.g, t = g.tool, was = take(g), blasts = { ...g.blasts }; f(); if (t === 'blast') { const m = g.opts.blast.mode; if (m !== was.opts.mode) was.under = [m, blasts[m]]; }
    this.tries[t] = [...this.tries[t] || [], was].slice(-20); this.jumped(same);
  }
  jumped(same) { this.wasBefore = null; this.moreKey = null; this.showOn = !same; const g = this.g, o = g.opts; if (g.tool === 'blast' && !same) this.kind = 'all'; if (g.tool === 'mix' && !same) this.mixKind = 'all'; if (g.tool === 'stamp' && !(o.stamp.name in FOLDERS[this.folder])) this.folder = Object.keys(FOLDERS).find(k => o.stamp.name in FOLDERS[k]) || this.folder; this.app.keepControls(); g.emit('change'); }
  rollTool() { const g = this.g; if (!hasPresets(g.tool)) return; this.jump(() => roll(g)); g.report('corner', { i: Math.random() * 7 | 0 }); }
  lastSetup() { const g = this.g, was = this.tries[g.tool]?.pop(); if (!was) return; putSetup(g, was); if (was.under) g.blasts[was.under[0]] = was.under[1]; this.jumped(); g.report('switch', { on: false }); }
  usePreset(i) { const g = this.g; this.jump(() => putSetup(g, this.presets[g.tool][i])); g.report('switch', { on: true }); }
  // READY-MADE PRESETS of the chosen explosion or effect: a menu of names, and a dice that picks
  // one. They change only its controls. Back takes them back, like the big dice.
  ready() {
    const g = this.g, all = readyFor(g); if (!all) return null; const now = readyNow(g), use = f => { this.jump(f, true); g.report('switch', { on: true }); };
    return [el('label.named', {}, 'Preset', el('select', { id: 'ready', ariaLabel: 'Preset', onchange: e => use(() => useReady(g, e.target.value)) }, ...now ? [] : [el('option', { value: '', selected: true, disabled: true }, 'My own')], ...Object.keys(all).map(k => el('option', { value: k, selected: k === now }, k)))),
      el('button.line.die', { id: 'rollReady', title: 'Pick a preset at random', ariaLabel: 'Pick a preset at random', onclick: () => use(() => rollReady(g)) }, icon(I.dice))];
  }
  // i: overwrite that one. Without it, add one.
  savePreset(i = this.presets[this.g.tool].length) { const g = this.g; this.presets[g.tool][i] = take(g); this.presetsChanged(); g.report('door', { open: true }); }
  dropPreset(i) { this.presets[this.g.tool].splice(i, 1); this.presetsChanged(); }
  presetsChanged() { savePresets(this.presets); this.setupKey = this.moreKey = null; this.g.emit('change'); }
  presetCard() {
    const t = this.g.tool, id = t + 'Presets', b = (text, title, f) => el('button.line', { title, ariaLabel: title, onclick: f }, text);
    return el('details.card', { id: 'presetCard', open: !!this.unfolded[id], ontoggle: e => this.unfolded[id] = e.target.open }, el('summary', {}, el('span.name', {}, 'My presets'), el('span.count', {}, this.presets[t].length + ' saved')),
      ...this.presets[t].map((p, i) => { const n = `${i + 1} ${nameOf(t, p)}`; return el('div.preset', {}, el('span', {}, n), b('Update', 'Replace preset ' + n + ' with the tool as it is now', () => this.savePreset(i)), b('Delete', 'Delete preset ' + n, () => this.dropPreset(i))); }));
  }
  // A stroke with every present setting, shown on top of the Controls panel.
  stroke() {
    const g = this.g, t = g.tool, s = new Studio({ w: 316, h: 76, services: { text: textBitmap } }); s.u = Math.min(1, 44 / sizeOf(sizesOf(t), g.size[t]) / g.settings.toolScale); s.color = g.color; s.color2 = g.color2; s.colorMode = g.colorMode; s.tool = t; s.paper = g.paper; s.settings = { ...s.settings, toolScale: g.settings.toolScale, grain: g.settings.grain }; s.opts[t] = { ...g.opts[t], ...t === 'draw' && { shape: 'free', filled: false } }; s.size[t] = g.size[t]; s.adv[t] = { ...g.adv[t] };
    s.down(24, 46); for (let i = 1; i <= 40; i++) s.move(24 + i * 6.7, 38 + 15 * Math.cos(i / 5)); s.up(); s.settle(); return toCanvas(s.page);
  }
  // What a mode is good for, and a page to try it on. Filling the page is one step for Undo.
  bestOn(m) {
    return el('div', { id: 'bestOn' }, el('strong', {}, m.label), el('p', {}, m.about + '.'), el('p', {}, el('b', {}, 'Best on: '), m.best + '.'), el('button.line', { onclick: () => { this.g.tryPage(m.on); this.toggleMore(false); } }, m.on === 'shapes' ? 'Fill the page with shapes to try it' : 'Fill the page with a pattern to try it'));
  }
  shaped(it) { return !!it?.art && !(it.bmp && !it.quad) && !EDITED[it.art]; }
  openShape() { this.unfolded[this.g.tool + 'Shape'] = true; this.moreKey = null; this.toggleMore(true); $('#more').scrollTop = 0; }
  preview() { const now = $('#shapeNow'); if (now && this.shapeNow) now.replaceChildren(this.shapeNow()); const box = $('#stroke'); if (!box || this.drawing) return; this.drawing = true; requestAnimationFrame(() => { this.drawing = false; if (box.isConnected) box.replaceChildren(this.stroke()); }); }

  tray() {
    const g = this.g, o = g.opts, t = g.tool, box = $('#options'), out = [];
    const group = (...k) => { k = k.flat().filter(Boolean); if (k.length) out.push(el('div.group', {}, ...k)); };
    const opt = (label, on, act, key, make, cls = '') => el('button.opt' + cls, { title: label, ariaPressed: on, className: 'opt' + cls.replace('.', ' ') + (on ? ' on' : ''), onclick: () => { act(); g.emit('change'); } }, make ? this.thumb(key, make) : null, el('span', {}, label));
    const named = (label, e) => el('label.named', {}, label, e), plain = (label, act, on) => el('button.line' + (on ? '.on' : ''), { onclick: () => { act(); g.emit('change'); } }, label);
    // Which relative of a family is in use. Stands beside the button, so a phone shows both.
    const relative = (title, families, now, pick) => { const f = familyOf(families, now); if (!f) return null; this.lastOf[f] = now; return named(title, el('select', { id: 'relative', ariaLabel: title, onchange: e => { pick(e.target.value); g.emit('change'); } }, ...Object.entries(families[f][1]).map(([k, l]) => el('option', { value: k, selected: k === now }, l)))); };
    const from = (defs, sel, set, pre, make, label = v => v.label) => Object.entries(defs).map(([k, v]) => opt(label(v, k), sel === k, () => set(k), pre + k + g.paper, () => make(k)));
    if (t === 'select') {
      const c = o.select;
      group(Object.entries(PICKS).map(([k, l]) => el('button.opt.way' + (c.how === k ? '.on' : ''), { title: l, ariaPressed: c.how === k, onclick: () => this.setPick(k) }, icon(I['p_' + k]), el('span', {}, l))));
      if (c.how !== 'pen') group(plain('New', () => c.add = 'new', c.add === 'new'), plain('Add', () => c.add = 'more', c.add === 'more'), plain('Take away', () => c.add = 'less', c.add === 'less'));
      group(...g.picked ? [plain('Edit as curve', () => g.penFrom()), plain('To new layer', () => g.usePicked('layer'))] : [], plain('Select all', () => g.pickAll()), plain('Layer content', () => g.pickPaint()), plain('Invert', () => g.pickRest()), ...g.clip ? [plain('Paste', () => { g.setTool('grab'); g.paste(); })] : []);
    }
    if (this.hasTip()) group(this.tipBtn());
    if (t === 'draw') {
      const d = o.draw, look = x => () => this.mini(s => { s.opts.draw = { ...d, shape: 'free', filled: false, tip: 'round', ...x }; s.size.draw = 3; this.squiggle(s); });
      group(Object.entries(MEDIA).map(([k, v]) => opt(v.label, d.medium === k, () => d.medium = k, 'm' + k + d.style + g.paper, look({ medium: k }))));
      group(named('Edge', el('select', { id: 'edge', ariaLabel: 'Edge of the line', onchange: e => { d.style = e.target.value; g.emit('change'); } }, ...Object.entries(STYLES).map(([k, v]) => el('option', { value: k, selected: d.style === k }, v)))));
      group(Object.entries(SHAPES).map(([k, v]) => opt(v, d.shape === k, () => { g.cancel(); d.shape = k; }, 'h' + k + d.filled, () => this.mini(s => { s.opts.draw = { medium: 'marker', style: 'solid', shape: k, filled: d.filled }; s.size.draw = 0; s.u = 2;
        if (k === 'free') return this.squiggle(s); if (k === 'poly') { for (const p of [[20, 60], [40, 14], [84, 22], [106, 58]]) s.down(...p); return s.closePoly(); } s.down(22, k === 'curve' ? 60 : 14); s.move(102, 62); s.up(); if (k === 'curve') { s.down(62, 8); s.up(); } }), '.tiny')),
        ['rect', 'oval', 'poly', 'curve'].includes(d.shape) ? plain('Filled', () => d.filled = !d.filled, d.filled) : null); 
    }
    if (t === 'brush') {
      const make = k => this.mini(s => { s.opts.brush = { kind: k, words: 'ABC' }; s.size.brush = 3; if (k === 'bubbles') s.u = .6; this.squiggle(s); });
      const wacky = !!WACKY[o.brush.kind];
      group(this.pickFamily('brush', wacky, ['Real paint', 'Wacky'], i => o.brush.kind = Object.keys(i ? WACKY : REAL)[0])); group(from(wacky ? WACKY : REAL, o.brush.kind, k => o.brush.kind = k, wacky ? 'w' : 'r', make));
      if (o.brush.kind === 'abc') group(el('input', { type: 'text', value: o.brush.words, maxLength: 60, ariaLabel: 'Words to paint with', placeholder: 'Words to paint', oninput: e => o.brush.words = e.target.value })); 
    }
    if (t === 'spray') { const make = k => this.mini(s => { s.opts.spray = { kind: k, mix: o.spray.mix }; s.size.spray = 3; if (MOVING[k]) s.u = .7; s.down(30, 40); s.move(62, 34); s.move(94, 42); s.up(); });
      const wacky = !!MOVING[o.spray.kind];
      group(this.pickFamily('spray', wacky, ['Things', 'Creatures'], i => o.spray.kind = Object.keys(i ? MOVING : SPRAY)[0]));
      group(el('div.seg', {}, plain('Mixed', () => o.spray.mix = true, o.spray.mix), plain('My color', () => o.spray.mix = false, !o.spray.mix)));
      group(from(wacky ? MOVING : SPRAY, o.spray.kind, k => o.spray.kind = k, 'p' + wacky + o.spray.mix, make)); }
    if (t === 'sound') {
      group(plain(g.listening ? 'Stop listening' : 'Use the microphone', () => this.app.listen(!g.listening), g.listening));
      group(from(SOUNDART, o.sound.kind, k => o.sound.kind = k, 'q', k => this.mini(s => { s.tool = 'sound'; s.opts.sound = { kind: k, hands: false, gain: .45 }; s.listening = true; s.down(14, 40); for (let i = 0; i < 90; i++) { s.hear(.3 + .3 * Math.sin(i / 6), 110 * 2 ** (i / 60)); s.move(14 + i * 1.1, 40 + 12 * Math.sin(i / 9)); s.tick(1 / 60); } s.up(); })));
      group(plain('Hands-free', () => o.sound.hands = true, o.sound.hands), plain('Steer it', () => o.sound.hands = false, !o.sound.hands)); group([.6, 1, 1.7].map((v, i) => plain(['Small', 'Medium', 'Large'][i], () => o.sound.gain = v, o.sound.gain === v)));
    }
    if (t === 'fill') {
      const f = o.fill, many = g.layers.length > 1;
      group(named('Stops at', el('select', { id: 'fill-look', ariaLabel: 'What stops the paint', disabled: !many, title: many ? '' : 'Add a layer to choose', onchange: e => { f.look = e.target.value; g.emit('change'); } }, ...[['see', 'What you see'], ['each', 'Edges on each layer'], ['own', 'This layer only']].map(([k, l]) => el('option', { value: k, selected: k === f.look }, l)))),
        many && f.look === 'each' ? named('Layers that count', el('div.row.tight', { id: 'fill-layers' }, ...[...g.layers].reverse().map(l => plain(l.name, () => g.setFillLayer(l.id, { on: !g.fillLayer(l.id).on }), g.fillLayer(l.id).on)))) : null);
      const make = (x, dx = 0) => this.mini(s => { s.tool = 'fill'; s.opts.fill = { kind: 'solid', pattern: 'dots', shape: 'linear', ...x }; const mid = ['radial', 'fan', 'diamond'].includes(x.shape); s.down(mid ? 62 : 10, 38); if (dx) s.move(mid ? 62 + dx * .75 : 10 + dx, mid ? 44 : 60); s.up(); });
      if (g.regions.length) group(el('button.line', { disabled: g.done === g.regions.length, onclick: () => g.colorNext(C) }, 'Color one for me'));
      group(opt('Solid', f.kind === 'solid', () => f.kind = 'solid', 'f', () => make({}))); group([['linear', 'Blend'], ['radial', 'Round'], ['fan', 'Fan'], ['diamond', 'Diamond'], ['waves', 'Waves']].map(([k, l]) => opt(l, f.kind === 'blend' && f.shape === k, () => { f.kind = 'blend'; f.shape = k; }, 'fb' + k, () => make({ kind: 'blend', shape: k }, 80))));
      group(Object.keys(MONO).map(k => opt(cap(k), f.kind === 'mono' && f.pattern === k, () => { f.kind = 'mono'; f.pattern = k; }, 'fm' + k, () => make({ kind: 'mono', pattern: k })))); group(Object.keys(MULTI).map(k => opt(cap(k), f.kind === 'multi' && f.pattern === k, () => { f.kind = 'multi'; f.pattern = k; }, 'fu' + k, () => make({ kind: 'multi', pattern: k }))));
    }
    if (t === 'mix') {
      // Effects share their controls. Yours stay for the next effect; those of a preset do not.
      const swap = f => { const had = readyNow(g); f(); if (had) useReady(g, 'Normal'); };
      const m = o.mix, isM = m.mode === 'mega', ways = isM ? PAGE_KIN : BRUSH_KIN, way = () => relative('Direction', ways, m.kind, k => swap(() => m.kind = k)), go = to => { if (m.mode === to) return; const was = m.kind; m.kind = across(was, to, this.mixed[to]); this.mixed[m.mode] = was; m.mode = to; };
      group(plain('Brush', () => swap(() => go('mini')), !isM), plain('Whole page', () => swap(() => go('mega')), isM));
      if (isM && g.layers.length > 1) group(plain('Only ' + g.layer.name, () => m.reach = 'layer', m.reach !== 'all'), plain('All layers', () => m.reach = 'all', m.reach === 'all'));
      if (isM) group(named('Kind', el('select', { ariaLabel: 'Kind of effect', onchange: e => { this.mixKind = e.target.value; g.emit('change'); } }, ...Object.entries(FAMILIES).map(([k, v]) => el('option', { value: k, selected: k === (this.mixKind || 'all') }, v[0])))));
      if (isM) group(folded(PAGED.filter(k => FAMILIES[this.mixKind || 'all'][1].includes(k)), ways, m.kind, this.lastOf).flatMap(({ key: k, label }) => [opt(label || MEGA[k][0], m.kind === k, () => k !== m.kind && swap(() => m.kind = k), 'xg' + k, () => this.sampleWith(p => mega(p, k, .8))), m.kind === k && way(), m.kind === k && this.ready()].flat()));
      else group(folded(BRUSHED, ways, m.kind, this.lastOf).flatMap(({ key: k, label }) => [opt(label || MINI[k][0], m.kind === k, () => k !== m.kind && swap(() => m.kind = k), 'xm' + k, () => this.sampleWith(p => { for (let i = 0; i < 22; i++) mini(p, k, 110, 76, 62, 0, 0, .8); })), m.kind === k && way(), m.kind === k && this.ready()].flat()));
    }
    if (t === 'smear') { group(Object.entries(SMEAR).map(([k, v]) => opt(v.label, o.smear.kind === k, () => o.smear.kind = k, 'sm' + k, () => { const s = new Studio({ w: 248, h: 152 }); s.page.data.set(this.sample().data); s.u = .8; s.tool = 'smear'; s.color = g.color; s.opts.smear.kind = k; s.size.smear = 5; s.settings.toolScale = 1.6; for (const y of [40, 76, 112]) { s.down(70, y); for (let i = 1; i <= 12; i++) s.move(70 + i * 11, y + 12 * Math.sin(i / 2)); s.up(); } return s.page; }))); }
    if (t === 'clone') {
      const back = o.clone.from === 'before', old = el('button.line' + (back && g.live ? '.on' : ''), { disabled: !g.live, title: 'Freeze an explosion first', onclick: () => { o.clone.from = 'before'; g.emit('change'); } }, 'Before the explosion');
      group(plain('Copy this picture', () => o.clone.from = 'now', !back || !g.live), old);
      if (!back || !g.live) { group(plain(g.picking ? 'Tap the picture...' : 'Choose what to copy', () => g.picking = !g.picking, g.picking || !g.cloneAt)); group(plain('Copy moves along', () => { o.clone.follow = true; g.cloneTo = null; }, o.clone.follow), plain('Start over each time', () => o.clone.follow = false, !o.clone.follow)); }
      
    }
    if (t === 'stamp') {
      group(el('select', { ariaLabel: 'Stamp folder', onchange: e => { this.folder = e.target.value; g.emit('change'); } }, ...Object.keys(FOLDERS).map(k => el('option', { value: k, selected: k === this.folder }, k))));
      group(Object.keys(FOLDERS[this.folder]).map(k => opt(cap(k), o.stamp.name === k, () => o.stamp.name = k, 'a' + k + g.adv.stamp.tint + JSON.stringify(g.shapeOf(k)) + (EDITED[k] ? this.hues : ''), () => cloneBitmap(artBitmap(k, 80, this.wear('stamp'), g.shapeOf(k))), '.sq')));
      group(plain('Shape', () => this.openShape())); group(plain('Edit stamp', () => this.editor(o.stamp.name)), plain('Flip', () => o.stamp.flip = !o.stamp.flip, o.stamp.flip)); 
    }
    if (t === 'text') {
      const now = g.words?.look || o.text.look, use = k => fontsReady.then(() => { o.text.look = k; if (g.sel?.type === 'text') g.selected = null; if (g.words) g.setWords({ look: k, style: LOOKS[k].style, warp: LOOKS[k].by }); else this.moreWords(k); this.toggleMore(true); });
      group(Object.entries(LOOKS).map(([k, l]) => el('button.opt.words' + (now === k ? '.on' : ''), { id: 'look-' + k, title: l.label, ariaPressed: now === k, onclick: () => use(k) }, this.thumb('lk' + k + this.faces, () => { const b = drawWords({ ...fresh(k, g.color, g.color2), text: l.sample, warp: l.by * .6 }, 64); return b; }), el('span', {}, l.label))));
      if (g.words) group(plain('More words', () => this.moreWords(now)), plain('Pull into shape', () => this.pullWords()), plain('Explode', () => g.setTool('blast')));
      group(FONTS.map(([f, l]) => el('button.line' + (!o.text.look && o.text.font === f ? '.on' : ''), { title: 'Plain words', style: 'font-family:' + f, onclick: () => { o.text.look = null; o.text.font = f; if (g.sel?.type === 'text') g.edit(i => { i.font = f; g.layoutText(i); }); g.emit('change'); } }, l)));
    }
    if (t === 'grab') {
      const c = o.grab, say = { things: 'Things', layer: 'Layer', view: 'View' };
      group(named('Grab', el('div.row.tight', {}, ...Object.entries(say).map(([k, l]) => plain(l, () => { if (c.what === k) return; c.what = k; g.free = null; if (k !== 'things') { g.selected = null; g.also = []; } }, c.what === k)))));
      if (c.what !== 'view') group(named('Corners', el('div.row.tight', {}, ...[['keep', 'Keep shape'], ['stretch', 'Stretch'], ['free', 'Free']].map(([k, l]) => plain(l, () => c.pull = k, c.pull === k)))));
      if (c.what === 'layer' && g.layers.length > 1) group(named('Layer', el('select', { id: 'grabLayer', ariaLabel: 'Layer to move', onchange: e => { g.pickLayer(+e.target.value); g.emit('change'); } }, ...[...g.layers].reverse().map(l => el('option', { value: l.id, selected: l.id === g.active }, l.name)))));
      group(named('Zoom', el('div.row.tight', {}, el('button.line', { ariaLabel: 'Zoom out', title: 'Zoom out (-)', onclick: () => this.app.zoomBy(.8) }, '−'), el('button.line', { id: 'lens', title: 'Fit the page (0)', onclick: () => this.app.unzoom() }, Math.round(g.zoom * 100) + '%'), el('button.line', { ariaLabel: 'Zoom in', title: 'Zoom in (+)', onclick: () => this.app.zoomBy(1.25) }, '+'))));
      if (c.what === 'things') group(plain('Paste', () => g.paste()), plain('Flatten all', () => g.flatten()), plain('Stickers', () => this.library('Stickers')), plain('Movers', () => this.library('Movers')), plain('Scissors', () => g.setTool('cut')));
    }
    if (t === 'cut') { group(Object.entries({ free: 'Freehand', poly: 'Polygon', oval: 'Circle', rect: 'Square' }).map(([k, l]) => plain(l, () => { g.poly = null; o.cut.shape = k; }, o.cut.shape === k))); group(Object.keys(COOKIES).map(k => plain(cap(k) + ' cutter', () => { g.poly = null; o.cut.shape = k; }, o.cut.shape === k))); group(plain('Cut it out', () => o.cut.keep = false, !o.cut.keep), plain('Copy it', () => o.cut.keep = true, o.cut.keep)); }
    if (t === 'erase') { group(plain('Round tip', () => o.erase.tip = 'round', o.erase.tip === 'round'), plain('Square tip', () => o.erase.tip = 'square', o.erase.tip === 'square')); group(plain(g.layers.length > 1 ? 'Big eraser: wipe ' + g.layer.name : 'Big eraser: wipe the page', () => g.bigErase()), plain('Explode it instead', () => g.setTool('blast'))); }
    if (t === 'blast' && g.layers.length > 1) {
      const c = o.blast, sel = (id, label, list, val, f) => el('select', { id, ariaLabel: label, title: label, onchange: e => { f(e.target.value); g.emit('change'); } }, ...list.map(([v, l]) => el('option', { value: v, selected: String(v) === String(val) }, l))), others = g.layers.filter(l => l !== g.layer && !l.burst);
      group(named('It will', sel('b-as', 'What the explosion does', [['paint', 'Blow the picture up'], ...others.length ? [['window', 'Pieces are windows to...'], ['uncover', 'Pieces uncover...']] : []], c.as, v => c.as = v)),
        named(c.as !== 'paint' && others.length ? 'Layer to show' : 'Layers', c.as !== 'paint' && others.length ? sel('b-onto', 'The layer seen through the explosion', others.map(l => [l.id, l.name]), (others.find(l => l.id === c.onto) || others.findLast(l => !l.visible) || others.at(-1)).id, v => c.onto = +v) : sel('b-reach', 'Which layers explode', [['layer', 'Only ' + g.layer.name], ['all', 'All layers']], c.reach, v => c.reach = v)));
    }
    if (t === 'blast' && g.picked) group(named('In the selection', el('select', { id: 'b-in', ariaLabel: 'In the selection', onchange: e => { o.blast.within = e.target.value; g.emit('change'); } }, ...[['in', 'Stays inside'], ['out', 'Pieces fly out']].map(([v, l]) => el('option', { value: v, selected: v === o.blast.within }, l)))));
    if (t === 'blast') group(named('Kind', el('select', { ariaLabel: 'Kind of explosion', onchange: e => { this.kind = e.target.value; g.emit('change'); } }, ...Object.entries(GROUPS).map(([k, v]) => el('option', { value: k, selected: k === (this.kind || 'all') }, v[0])))));
    if (t === 'blast') group(folded(GROUPS[this.kind || 'all'][1], BLAST_KIN, o.blast.mode, this.lastOf).map(q => [q.key, MODES[q.key], q.label]).flatMap(([k, v, label]) => [opt(label || v.label, o.blast.mode === k, () => g.setBlast(k), 'b' + k + LOOK_KEYS.map(q => g.controlsFor(k)[q]), () => this.sampleWith(p => { const b = buildBlast({ mode: k, w: p.w, h: p.h, x: 124, y: 70, seed: 4, u: .75, ctl: { ...Object.fromEntries(LOOK_KEYS.map(q => [q, g.controlsFor(k)[q]])), c1: g.color, c2: g.color2 } }); const src = cloneBitmap(p); for (let i = 0; i < p.data.length; i += 4) p.data.set(b.paper, i); paintBlast(p, b, v.peek || .5, src); })), o.blast.mode === k && relative('Style', BLAST_KIN, k, q => g.setBlast(q)), o.blast.mode === k && this.ready()].flat()));
    // Rebuilding would lose the caret while someone types ABC words.
    if (box.contains(document.activeElement) && document.activeElement.type === 'text' && this.trayTool === t + o.brush.kind) return;
    const x = this.trayTool === t + (t === 'stamp' ? this.folder : t === 'mix' ? o.mix.mode + this.mixKind : t === 'blast' ? this.kind : '') ? box.scrollLeft : 0; this.trayTool = t + (t === 'stamp' ? this.folder : t === 'mix' ? o.mix.mode + this.mixKind : t === 'blast' ? this.kind : ''); box.replaceChildren(...out); box.scrollLeft = x;
    const show = this.showOn; this.showOn = false; if (show || !x && t !== 'select' && t !== 'fill' && !box.querySelector('#tipBtn')) { const on = [...box.querySelectorAll('.opt.on')][0]; if (on && (show || on.offsetLeft + on.offsetWidth > box.offsetLeft + box.clientWidth)) box.scrollLeft = on.offsetLeft - box.offsetLeft - 60; }      // the chosen brush is never off the edge
  }
  // Two families of brushes share the strip, one at a time, so none hides off its end.
  pickFamily(t, on, names, first) { return el('div.seg', { role: 'group', ariaLabel: 'Family' }, ...names.map((n, i) => el('button' + (!!i === on ? '.on' : ''), { ariaPressed: !!i === on, onclick: () => { if (!!i === on) return; this.lastOf[t + on] = this.g.opts[t].kind; const was = this.lastOf[t + !!i]; if (was) this.g.opts[t].kind = was; else first(i); this.g.emit('change'); } }, n))); }
  // --- colors ---
  get now() { return this.slot === 2 ? this.g.color2 : this.g.color; }
  // Every way of choosing a color ends here. While a finger is still sliding (done =
  // false) only the panel follows: redrawing all the tool pictures would stutter.
  choose(c, done = true, slot = this.slot) {
    const g = this.g; if (!this.midway) this.remember(); this.midway = !done; if (slot === 2) g.color2 = c; else g.color = c; if (!done) return this.paintsLive();
    this.picking = false; g.report('color', { color: c, x: .5 }); if (slot === 1) this.wearIt(); else if (g.tool === 'text' && g.words) g.setWords({ c2: g.color2 }); this.used(c); g.emit('change');
  }
  // Selected words and stickers put on the new color.
  wearIt() { const g = this.g; g.ownColor(); this.app.keepControls(); if (g.tool === 'text' && g.words) g.setWords({ c1: g.color, c2: g.color2 }); if (g.sel?.type === 'text') g.edit(i => { i.color = g.color; g.layoutText(i); }); g.relook(); }
  used(c) {
    if (![...PALETTE.colors, ...PALETTE.grays, ...PALETTE.skin].some(q => hex(q) === hex(c))) this.recent = [c, ...this.recent.filter(q => hex(q) !== hex(c))].slice(0, 9);
  }
  // --- matching colors, dice, and the way back ---
  // THE FAMILY. All matches belong to one starting color. Taking one of them must not turn
  // the whole row round it, or you could never go back and forth between them. So the start
  // stays until you pick a color that is not in the row.
  family() { const g = this.g, now = hex(this.now), of = c => matches(c, g.match); if (!this.root || !of(this.root).some(q => hex(q[1]) === now)) this.root = [...this.now]; return of(this.root); }
  takeMatch(i) { const f = this.family()[i]; if (f) this.choose([...f[1]]); }
  walk(step) { const f = this.family(), at = f.findIndex(q => hex(q[1]) === hex(this.now)); this.takeMatch((at + step + f.length) % f.length); }
  // The other color becomes a match of this one. Again: the next match.
  nextPartner() { const other = this.slot === 2 ? 1 : 2, f = matches(this.now, this.g.match).slice(1), was = f.findIndex(q => hex(q[1]) === hex(other === 2 ? this.g.color2 : this.g.color)); this.choose([...f[(was + 1) % f.length][1]], true, other); }
  // Roll the colors that are not held. The second is always a match of the first, so any
  // roll is a pair you can use. If the first is held, only the second changes.
  rollColors() {
    const g = this.g, held = this.held, r = Math.random; if (held[1] && held[2]) held[2] = false; this.remember();
    if (held[1]) { const f = matches(g.color, g.match).slice(1); g.color2 = this.other(f.map(q => q[1]), g.color2, r); }
    else if (held[2]) g.color = r() < .5 ? this.other(matches(g.color2, g.match).slice(1).map(q => q[1]), g.color, r) : rollColor(r, g.mood, g.color);
    else { g.color = rollColor(r, g.mood, g.color); const f = matches(g.color, g.match).slice(1); g.color2 = [...f[r() * 3 | 0][1]]; }
    this.picking = false; this.pick = null; this.root = null; this.wearIt(); this.used(g.color2); this.used(g.color); g.report('corner', { i: 5 }); g.report('color', { color: g.color, x: .5 }); g.emit('change');
  }
  other(list, not, r) { const l = list.filter(c => hex(c) !== hex(not)); return [...l[r() * l.length | 0]]; }
  setPalette(k) { const was = this.g.settings.colorSet; if (k === was) return; this.sets = [...this.sets.slice(-19), was]; this.app.set('colorSet', k); this.g.report('color', { color: PALETTE.colors[16], x: .5 }); }
  rollPalette() { this.setPalette(Math.random() < .5 ? 'mix-' + (1 + Math.random() * 99999 | 0) : paletteName(rollColor(Math.random, 'any'), ['opposite', 'near', 'triangle', 'square', 'neighbors'][Math.random() * 5 | 0])); }
  lastPalette() { const k = this.sets.pop(); if (k) this.app.set('colorSet', k); }
  // THE WAY BACK. Dice are only fun if a good pair is not lost, so every pair is kept.
  remember() { const g = this.g, p = [[...g.color], [...g.color2]], l = this.pairs.at(-1); if (!l || hex(l[0]) !== hex(p[0]) || hex(l[1]) !== hex(p[1])) this.pairs = [...this.pairs.slice(-59), p]; }
  lastColors() { const g = this.g, same = p => hex(p[0]) === hex(g.color) && hex(p[1]) === hex(g.color2); let p = this.pairs.pop(); while (p && same(p)) p = this.pairs.pop(); if (!p) return; [g.color, g.color2] = p; this.pick = null; this.wearIt(); g.report('color', { color: g.color, x: .5 }); g.emit('change'); }
  // ONE SWATCH, THREE WAYS. Tap: this color. Hold (or right-click): the second color. Tap
  // twice: this color with its match. The page redraws after the first tap, so a double tap
  // lands on a new button; that is why the taps are timed by color, not by button, and by
  // when the finger came down, not by when a slow device got round to it.
  tapSwatch(c, t) { const h = hex(c), twice = this.tapped?.h === h && t - this.tapped.t < 450; this.tapped = twice ? null : { h, t }; if (!twice) return this.choose(c); this.choose([...matches(c, this.g.match)[1][1]], true, this.slot === 2 ? 1 : 2); }
  swatches(l, cls = '', names) {
    return el('div.swatches' + cls, {}, ...l.map((c, i) => el('button' + (hex(c) === hex(this.now) ? '.on' : '') + (.3 * c[0] + .59 * c[1] + .11 * c[2] < 75 ? '.dark' : ''), { ariaLabel: (names?.[i] || 'Color') + ' ' + hex(c), title: names?.[i] || '', style: 'background-color:' + hex(c),
      
      onpointerdown: e => { if (e.button) return; this.heldDown = false; clearTimeout(this.holding); this.holdAt = [e.clientX, e.clientY]; this.heldFrom = e.timeStamp; this.holdNow = () => { this.holdNow = null; this.heldDown = true; this.choose(c, true, 2); }; this.holding = setTimeout(() => this.holdNow?.(), 480); },
      onclick: e => { clearTimeout(this.holding); if (this.heldDown) { this.heldDown = false; return; } if (this.removing && cls === '.kept') { this.kept.splice(i, 1); saveMine(this.kept.map(hex)); if (!this.kept.length) this.removing = false; this.g.report('trash'); this.g.emit('change'); } else this.tapSwatch(c, e.timeStamp); }, oncontextmenu: e => { e.preventDefault(); clearTimeout(this.holding); if (!this.heldDown) this.choose(c, true, 2); } })));
  }
  swapColors() { const g = this.g; this.remember(); this.pick = null; [g.color, g.color2] = [g.color2, g.color]; g.relook(); g.emit('change'); }
  setName(k) { return k.startsWith('mix-') ? 'Dice mix' : k.startsWith('from-') ? MATCHES[k.split('-')[1]]?.[0] || 'My own' : cap(k); }
  strip(list) { return el('span.strip', {}, ...list.map(c => el('i', { style: 'background-color:' + hex(c) }))); }
  // While a finger is on a swatch its row stays as it is: a tap is lost if its button is
  // replaced before the finger lifts. The lift asks for a redraw.
  colors() {
    if (this.holdNow) return;
    const g = this.g, named = (label, e) => el('label.named', {}, label, e), box = $('#colors'), x = box.scrollLeft, open = this.side === 'paints', set = g.settings.colorSet;
    const small = (pic, label, f, on) => el('button.mini.line' + (on ? '.on' : ''), { title: label, ariaLabel: label, ariaPressed: !!on, onclick: f }, icon(I[pic]));
    box.replaceChildren(el('button.pair' + (open ? '.open' : ''), { id: 'pair', title: 'Colors and palettes (Q)', ariaLabel: 'Colors and palettes', ariaExpanded: open, onclick: () => this.togglePaints() }, el('i', { style: 'background-color:' + hex(g.color2) }), el('i', { style: 'background-color:' + hex(g.color) })),
      el('div.stack', {}, small('drop', 'Pick a color from the picture (I)', () => { this.picking = !this.picking; g.emit('change'); }, this.picking), small('swap', 'Swap your two colors (Shift+J)', () => this.swapColors())),
      el('div.stack', {}, small('match', 'Give it a matching second color. Again for the next one (J)', () => this.nextPartner()), small('dice', 'Roll two colors that go together (U)', () => this.rollColors())),
      el('div', { id: 'matches', role: 'group', ariaLabel: 'Colors that go together: ' + MATCHES[g.match][0], title: 'Colors that go together. Keys 1 to 6, or H for the next' }, this.swatches(this.family().map(q => q[1]), '.six', this.family().map((q, i) => q[0] + ' (' + (i + 1) + ')'))),
      this.swatches(PALETTE.colors),
      el('button.line.palette', { id: 'colorSet', title: 'Choose another palette', onclick: () => { this.togglePaints(true); $('#palettes')?.scrollIntoView({ block: 'start' }); } }, this.strip(PALETTE.colors.slice(12, 24).filter((_, i) => i % 2 === 0)), el('span', {}, this.setName(set))),
      ...this.kept.length ? [this.swatches(this.kept)] : [],
      named('Color', el('select', { id: 'colorMode', title: 'How paint changes color', ariaLabel: 'How paint changes color', onchange: e => { g.colorMode = e.target.value; g.relook(); this.app.keepControls(); g.emit('change'); } }, ...Object.entries(COLOR_MODES).map(([k, l]) => el('option', { value: k, selected: k === g.colorMode }, l)))),
      named('Paint', el('select', { id: 'inkFrom', title: 'Where the paint comes from', ariaLabel: 'Where the paint comes from', onchange: e => { const v = e.target.value; if (v) g.paintWith(v === 'not' ? v : +v); else g.paintWith(g.ink); } }, ...[['', 'My paint'], ...g.layers.filter(l => l.id !== g.active).map(l => [l.id, 'Paint with ' + l.name]), ['not', 'Paint the opposite']].map(([v, l]) => el('option', { value: v, selected: v === (g.ink || '') }, l)))),
      this.swatches(PALETTE.grays), this.swatches(PALETTE.skin)); box.scrollLeft = x;
  }
  // The Colors panel. Rebuilt when a choice is made, and only nudged while you slide.
  paints() {
    if (this.holdNow) return;
    const g = this.g, box = $('#paints'), s = g.settings; box.hidden = this.side !== 'paints' || !!this.app.demo; if (box.hidden) { this.paintsKey = null; return; }
    if (!this.pick || hex(fromPick(this.pick)) !== hex(this.now)) this.pick = toPick(this.now, this.pick);
    const key = [hex(g.color), hex(g.color2), this.slot, s.colorSet, s.chroma, s.light, this.kept.map(hex), this.recent.map(hex), this.removing, this.picking, g.match, g.mood, this.held[1], this.held[2], this.sets.length, this.pairs.length].join(); if (key === this.paintsKey) return this.paintsLive(); this.paintsKey = key;
    const y = box.scrollTop, had = document.activeElement?.closest('#paints') && document.activeElement.id, line = (pic, t, f, on) => el('button.line' + (on ? '.on' : ''), { onclick: f }, pic ? icon(I[pic]) : null, t);
    const slot = (n, label, c) => el('button.slot' + (this.slot === n ? '.on' : ''), { id: 'pc-' + n, ariaPressed: this.slot === n, onclick: () => { this.slot = n; this.pick = null; g.emit('change'); } }, el('i', { style: 'background-color:' + hex(c) }), label);
    const done = () => this.choose(fromPick(this.pick)), field = el('canvas', { id: 'pc-field', width: 72, height: 40, tabIndex: 0, ariaLabel: 'Strength and lightness. Use the arrow keys.' });
    field.setAttribute('role', 'application'); const to = e => { const r = field.getBoundingClientRect(); this.pick.s = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); this.pick.l = Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height)); this.choose(fromPick(this.pick), false); };
    field.onpointerdown = e => { field.setPointerCapture(e.pointerId); this.sliding = true; to(e); }; field.onpointermove = e => { if (this.sliding) to(e); }; field.onpointerup = field.onpointercancel = () => { if (this.sliding) { this.sliding = false; done(); } };
    field.onkeydown = e => { const d = { ArrowLeft: [-.04, 0], ArrowRight: [.04, 0], ArrowUp: [0, .03], ArrowDown: [0, -.03] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); this.pick.s = Math.min(1, Math.max(0, this.pick.s + d[0])); this.pick.l = Math.min(1, Math.max(0, this.pick.l + d[1])); done(); };
    const hue = el('input', { id: 'pc-hue', className: 'hue', type: 'range', min: 0, max: 359, step: 1, ariaLabel: 'Hue', oninput: e => { this.pick.h = +e.target.value; if (this.pick.s < .05) this.pick.s = .6; this.choose(fromPick(this.pick), false); }, onchange: done }); hue.value = this.pick.h;
    const code = el('input', { id: 'pc-hex', type: 'text', maxLength: 7, spellcheck: false, ariaLabel: 'Color code', onchange: e => { const v = e.target.value.trim().replace(/^#?/, '#').toLowerCase(), full = /^#[0-9a-f]{3}$/.test(v) ? '#' + [...v.slice(1)].map(q => q + q).join('') : v; if (/^#[0-9a-f]{6}$/.test(full)) this.choose(unhex(full)); else e.target.value = hex(this.now); } });
    const pals = [...Object.keys(SETS), ...SETS[s.colorSet] ? [] : [s.colorSet]], f = this.family(), keep = list => { for (const c of list) if (!this.kept.some(q => hex(q) === hex(c))) this.kept.push(c); this.kept = this.kept.slice(-36); saveMine(this.kept.map(hex)); g.report('door', { open: true }); g.emit('change'); };
    const tuner = (k, label, a, b) => { const out = el('output', {}, k === 'chroma' ? Math.round(s[k] * 100) + '%' : (s[k] > 0 ? '+' : '') + Math.round(s[k] * 100)); return el('label.set', {}, label, slider({ id: 'pc-' + k, min: a, max: b, step: .01, value: s[k], onchange: e => this.app.set(k, +e.target.value) }), out); };
    box.replaceChildren(el('div.head', {}, el('div.title', {}, el('div.slots', {}, slot(1, 'First', g.color), slot(2, 'Second', g.color2)), el('button.icon', { title: 'Swap them', ariaLabel: 'Swap your two colors', onclick: () => this.swapColors() }, icon(I.swap)), el('button.icon', { title: 'From the picture', ariaLabel: 'Pick a color from the picture', className: 'icon' + (this.picking ? ' on' : ''), onclick: () => { this.picking = !this.picking; g.emit('change'); } }, icon(I.drop)), el('button.icon', { title: 'Close (Q)', ariaLabel: 'Close the colors', onclick: () => this.togglePaints(false) }, icon(I.close)))),
      el('div.card', {}, el('div.field2d', {}, field, el('b', { id: 'pc-dot' })), hue, el('div.row.code', {}, el('span.chip', { id: 'pc-chip' }), code, line('plus', 'Keep', () => keep([this.now])))),
      el('div.card', { id: 'goes' }, el('div.name', {}, 'Goes together'), el('div.kinds', { role: 'group', ariaLabel: 'How colors match' }, ...Object.entries(MATCHES).map(([k, [label]]) => el('button' + (k === g.match ? '.on' : ''), { id: 'goes-' + k, ariaPressed: k === g.match, onclick: () => { g.match = k; this.app.keepControls(); g.emit('change'); } }, this.wheel(k), el('span', {}, label)))),
        this.swatches(f.map(q => q[1]), '.six', f.map(q => q[0])), el('div.row', {}, line('match', 'Match my ' + (this.slot === 2 ? 'first' : 'second'), () => this.nextPartner()), line(null, 'Make a palette of it', () => { const mine = [g.color, g.color2]; this.setPalette(paletteName(this.root, g.match)); [g.color, g.color2] = mine; g.emit('change'); }))),
      el('div.card', { id: 'dice' }, el('div.name', {}, 'Roll the dice'), el('div.row', {}, line('dice', 'Two colors', () => this.rollColors()), ...this.pairs.length ? [line('back', 'Back', () => this.lastColors())] : []),
        el('label.set.wide', {}, 'Pick from', el('select', { id: 'mood', ariaLabel: 'What to roll', onchange: e => { g.mood = e.target.value; this.app.keepControls(); g.emit('change'); } }, ...Object.entries(MOODS).map(([k, l]) => el('option', { value: k, selected: k === g.mood }, l)))),
        ...[1, 2].map(n => el('label.set', {}, n === 1 ? 'Hold the first' : 'Hold the second', el('input', { id: 'hold-' + n, type: 'checkbox', checked: this.held[n], onchange: e => { this.held[n] = e.target.checked; if (e.target.checked) this.held[3 - n] = false; g.emit('change'); } }))),
        ...this.recent.length > 1 ? [el('div.name', {}, 'Just used'), this.swatches(this.recent, '.wide')] : []),
      el('div.card', {}, el('div.name', {}, 'My colors'), this.kept.length ? this.swatches(this.kept, '.kept') : el('p', {}, 'Press Keep to save a color here. They stay in the color row, too.'), el('div.row', {}, line('drop', 'Take from my picture', () => { const l = mainColors(g.composite().data, 10); keep(l.filter(c => Math.min(...c) < 250)); }), ...this.kept.length ? [line(null, this.removing ? 'Done' : 'Remove...', () => { this.removing = !this.removing; g.emit('change'); }, this.removing)] : [])),
      el('div.card', { id: 'palettes' }, el('div.name', {}, 'Palettes'), el('div.pals', {}, ...pals.map(k => el('button.pal' + (k === s.colorSet ? '.on' : ''), { id: 'pal-' + k, ariaPressed: k === s.colorSet, onclick: () => this.setPalette(k) }, this.strip(paletteOf(k, s.chroma, s.light).filter((_, i) => i % 2 === (i / 12 | 0) % 2)), el('span', {}, this.setName(k))))),
        el('div.row', {}, line('dice', 'Roll a new palette', () => this.rollPalette()), ...this.sets.length ? [line('back', 'Last palette', () => this.lastPalette())] : []), this.swatches(PALETTE.colors, '.grid'), tuner('chroma', 'Color strength', .3, 2), tuner('light', 'Lightness', -.15, .15),
        ...s.chroma !== 1 || s.light ? [el('div.row', {}, line('reset', 'Back to normal', () => { this.app.set('chroma', 1); this.app.set('light', 0); }))] : []),
      el('details.card', { id: 'colorTricks' }, el('summary', {}, el('span.name', {}, 'Shortcuts')), el('dl.tricks', {}, ...[['Tap a color', 'Use it'], ['Hold or right-click', 'Make it the second color'], ['Tap twice', 'Use it with its match'], ['J', 'Next matching second color'], ['H', 'Next color that goes together'], ['1 to 6', 'Take one of those directly'], ['U', 'Roll two colors'], ['Shift+U', 'Roll a palette'], ['Z', 'Back to the last colors'], ['Shift+J', 'Swap the two'], ['I', 'Pick from the picture']].flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]))),
      el('div.card', {}, el('div.name', {}, 'Grays and skin'), this.swatches(PALETTE.grays, '.wide'), this.swatches(PALETTE.skin, '.wide')));
    box.scrollTop = y; if (had) document.getElementById(had)?.focus({ preventScroll: true }); this.paintsLive();
  }
  // A tiny color wheel with a dot at each hue of this kind of match.
  wheel(kind) {
    const at = [0, ...new Set(MATCHES[kind][1].map(q => q[1]))], c = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); c.setAttribute('viewBox', '0 0 24 24'); c.setAttribute('aria-hidden', 'true');
    c.innerHTML = '<circle cx="12" cy="12" r="8.500" opacity=".35"/>' + [...new Set(at)].map((d, i) => { const a = (d - 90) * Math.PI / 180; return `<circle class="f" cx="${(12 + 8.5 * Math.cos(a)).toFixed(1)}" cy="${(12 + 8.5 * Math.sin(a)).toFixed(1)}" r="${i ? 2.4 : 3.4}"/>`; }).join('') + (kind === 'shades' ? '<path d="M12 7v9 M9 13l3 3 3-3"/>' : ''); return c;
  }
  // Draw the square, move the dot, and show the color of the moment.
  paintsLive() {
    const p = this.pick, field = $('#pc-field'); if (!field || !p) return; const c = field.getContext('2d'), w = field.width, h = field.height;
    if (this.fieldHue !== p.h || field !== this.fieldDrawn) { this.fieldHue = p.h; this.fieldDrawn = field; const im = c.createImageData(w, h); for (let y = 0; y < h; y++) { const l = 1 - y / (h - 1); for (let x = 0; x < w; x++) { im.data.set(fromPick({ h: p.h, s: x / (w - 1), l }), (y * w + x) * 4); im.data[(y * w + x) * 4 + 3] = 255; } } c.putImageData(im, 0, 0); }
    const now = hex(this.now), dot = $('#pc-dot').style; dot.left = p.s * 100 + '%'; dot.top = (1 - p.l) * 100 + '%'; dot.backgroundColor = now; $('#pc-chip').style.backgroundColor = now; if (document.activeElement !== $('#pc-hex')) $('#pc-hex').value = now; $('#pc-hue').value = p.h;
    $('#pc-' + this.slot + ' i').style.backgroundColor = now; const pair = $('#pair').children[this.slot === 2 ? 0 : 1]; if (pair) pair.style.backgroundColor = now;
  }

  // --- dialogs ---
  open(id, title, ...kids) { const d = $(id); d.replaceChildren(el('h2', {}, title), ...kids); if (!d.open) d.showModal(); return d; }
  close(id) { $(id).close(); }
  // The size and shape of the next new picture, remembered. See PAGE_SHAPES.
  shapeField() { return el('label.field.choice', {}, el('span', {}, 'Shape'), el('select', { ariaLabel: 'Shape of a new picture', onchange: e => this.app.set('pageShape', e.target.value) }, ...Object.entries(PAGE_SHAPES).map(([k, [l]]) => el('option', { value: k, selected: k === this.g.settings.pageShape }, l)))); }
  // The phone app has its own gallery instead of a title screen, so it asks here.
  askShape() { this.open('#files', 'New picture', this.shapeField(), el('div.row.end', {}, el('button.big', { id: 'f-start', onclick: () => { this.close('#files'); this.app.newPicture(); } }, 'Start'))); }
  title(canResume) {
    const d = $('#title'), a = this.app; d.replaceChildren(el('h1', {}, NAME), el('p', {}, 'Paint a picture. Blow it up. Freeze the explosion halfway and keep painting on it.'),
      el('div.row', {}, el('button.big', { onclick: () => a.start() }, 'New picture'), el('button.line', { onclick: () => { a.start(); this.library('Starters'); } }, 'Coloring pages'), canResume ? el('button.line', { onclick: () => a.start('last') }, 'Last picture') : null), this.shapeField()); if (!d.open) d.show();
  }
  library(tab = this.tab) {
    this.tab = tab; const g = this.g, a = this.app, done = f => () => { f(); this.close('#library'); };
    const tabs = el('div.row', {}, ...['Starters', 'Backgrounds', 'Stickers', 'Movers', 'Sounds', 'Paper'].map(t => el('button.line' + (t === tab ? '.on' : ''), { onclick: () => this.library(t) }, t))), body = [];
    const card = (label, pic, f, on) => el('button' + (on ? '.on' : ''), { onclick: f }, pic, label);
    if (tab === 'Starters') body.push(el('p', {}, 'Pictures to color in. Opening one starts a new page.'), el('div.cards', {}, ...LEVELS.map(l => card(l.name, this.thumb('lv' + l.name, () => { const s = new Studio({ w: 216, h: 144, settings: { wonk: g.settings.wonk, soft: g.settings.soft } }); s.starter(l); return s.composite(); }), done(() => { g.starter(l); g.setTool('fill'); a.unzoom(); })))));
    if (tab === 'Backgrounds') body.push(el('p', {}, el('button.line', { onclick: done(() => a.pickImage(true)) }, 'Use one of my pictures')), el('div.cards', {}, ...Object.keys(MULTI).map(k => card(cap(k), this.thumb('bg' + k, () => { const s = new Studio({ w: 216, h: 144 }); s.u = 1; s.setPattern(k); return s.page; }), done(() => g.setPattern(k))))));
    if (tab === 'Stickers' || tab === 'Movers') {
      if (tab === 'Movers') body.push(el('p', {}, 'Movers come alive when you press Play. Pick a move, then a picture.'), el('div.row', {}, ...Object.entries(MOTIONS).map(([k, l]) => el('button.line' + (this.motion === k ? '.on' : ''), { onclick: () => { this.motion = k; this.library(tab); } }, l))), el('p'));
      else body.push(el('p', {}, 'Stickers float above the paint, so you can still move them.', el('button.line', { style: 'margin-left:8px', onclick: done(() => a.pickImage(false)) }, 'Add my own picture')));
      body.push(el('div.cards.small', {}, ...Object.keys(ART).map(k => card(cap(k), this.thumb('a' + k + g.adv.grab.tint + JSON.stringify(g.shapeOf(k)) + (EDITED[k] ? this.hues : ''), () => cloneBitmap(artBitmap(k, 80, this.wear('grab'), g.shapeOf(k)))), done(() => { g.setTool('grab'); g.addSticker(k, tab === 'Movers' ? this.motion : null); })))));
    }
    if (tab === 'Sounds') body.push(el('p', {}, 'One sound belongs to each picture. It loops while the picture plays.'), el('div.cards', {}, ...Object.entries(TUNES).map(([k, l]) => card(l, null, () => { g.pageSound = k === 'none' ? null : k; a.sound.wake(); a.sound.startPage(k); clearTimeout(this.pre); this.pre = setTimeout(() => g.playing || a.sound.stopPage(), 4000); g.emit('edited'); this.library(tab); }, (g.pageSound || 'none') === k))), el('p.row', { style: 'margin-top:12px' }, el('button.line', { onclick: () => a.importSound() }, 'Use a sound file'), el('button.line', { onclick: e => a.recordSound(e.target) }, 'Record my own'), g.pageSound?.buffer ? 'Using your own sound' : null));
    if (tab === 'Paper') body.push(el('p', {}, 'The paper shows through pencil, chalk, crayon and the dry brushes.'), el('div.cards', {}, ...Object.keys(PAPERS).map(k => card(cap(k), this.thumb('pp' + k, () => { const s = new Studio({ w: 216, h: 120 }); s.u = 1.6; s.color = C.clay; s.paper = k; s.size.draw = 5; s.down(24, 60); s.move(190, 60); s.up(); return s.page; }), done(() => { g.paper = k; g.emit('change'); }), g.paper === k))));
    this.open('#library', 'Library', tabs, el('p'), ...body, el('div.row.end', {}, el('button.big', { onclick: () => this.close('#library') }, 'Close')));
  }
  files() {
    // PNG and JPEG write the canvas pixel for pixel, so on a phone they give a phone-shaped
    // picture; a movie is filmed from the screen instead, so its size follows the window. Say
    // how big before they are saved, not after: other sizes live behind Size and export.
    const a = this.app, c = this.g.canvas, px = `, ${c.w} × ${c.h}`, mv = ', ' + a.movieSize().join(' × '), b = (t, f) => el('button.line', { onclick: () => { this.close('#files'); f(); } }, t);
    const keep = install.how();
    this.open('#files', 'Your picture', el('div.row', {}, ...isNative ? [] : [b('New picture', () => a.newPicture())], b('Open a picture', () => a.openAny())), ...isNative ? [] : [this.shapeField()], el('h3', {}, 'Save'), el('div.row', {}, el('button.big', { id: 'f-export', onclick: () => { this.close('#files'); a.exporter.open(); } }, 'Size and export...')), el('p', {}, 'Wallpapers, posts, paper sizes, crops and a bigger canvas.'), el('label.field.choice.look', {}, el('span', {}, 'Look'), el('select', { id: 'f-look', onchange: e => a.exporter.setLook(e.target.value) }, ...Object.entries(FINISHES).map(([k, [l]]) => el('option', { value: k, selected: k === a.exporter.o.look }, l)))), el('div.row', {}, b('PNG picture' + px, () => a.save('png')), b('JPEG picture' + px, () => a.save('jpeg')), b(NAME + ' file (keeps stickers)', () => a.save('project')), b('Movie of Play (6 seconds)' + mv, () => a.movie()), ...a.recorder.clips.length ? [b(`Clips (${a.recorder.clips.length})`, () => this.clips())] : []), ...isNative ? [el('p', { id: 'filenote' }, 'Saving opens the share menu, where you can keep it in Photos, send it, or print it. Your picture is also kept under My pictures.')] : [el('h3', {}, 'Print'), el('div.row', {}, b('One page', () => a.print(1)), b('Poster, 2 × 2 sheets', () => a.print(2)), b('Poster, 3 × 3 sheets', () => a.print(3))), el('p', { id: 'filenote' }, 'Your last picture is also remembered in this browser.'), ...keep ? [el('h3', {}, 'Install'), keep === 'ask' ? el('div.row', { id: 'install' }, b('Install the app', () => install.ask())) : el('p', { id: 'install' }, 'To keep ' + NAME + ' on your Home Screen, open the Share menu and choose Add to Home Screen.')] : []], el('div.row.end', {}, el('button.big', { onclick: () => this.close('#files') }, 'Close')));
  }
  settings() {
    const s = this.g.settings, cards = [], set = (k, v) => { this.app.set(k, v); if (k.startsWith('lo')) { cancelAnimationFrame(this.loWait); this.loWait = requestAnimationFrame(() => this.loShow?.()); } }, again = () => { const d = $('#settings'), y = d.scrollTop; this.settings(); d.scrollTop = y; };
    for (const [k, label, kind, def, a, b, st, unit] of SETTINGS) {
      if (!label) { cards.push({ title: k, keys: [], rows: [] }); continue; } const c = cards.at(-1); c.keys.push(k);
      if (kind === 'switch') { c.rows.push(el('label.field.switch', {}, el('span', {}, label), el('input', { type: 'checkbox', checked: s[k], onchange: e => set(k, e.target.checked) }))); continue; }
      const id = 's-' + k, pill = el('button.pill', { title: 'Back to normal', ariaLabel: 'Reset ' + label, onclick: () => { set(k, def); again(); } }), row = el('div.field' + (kind === 'choice' ? '.choice' : ''), {}), sync = () => { const on = s[k] !== def; row.classList.toggle('moved', on); pill.disabled = !on; pill.replaceChildren(kind === 'choice' ? on ? icon(I.reset) : '' : say(s[k], unit)); };
      row.append(el('label', { htmlFor: id }, label), kind === 'choice' ? el('select', { id, onchange: e => { set(k, e.target.value); sync(); } }, ...(Array.isArray(a) ? [...a, ...a.includes(s[k]) ? [] : [s[k]]].map(v => [v, this.setName(v)]) : Object.entries(a)).map(([v, l]) => el('option', { value: v, selected: s[k] === v }, l)))
        : slider({ id, min: a, max: b, step: st, value: s[k], oninput: e => { set(k, +e.target.value); sync(); } }), pill); sync(); c.rows.push(row);
    }
    // The lo-fi card works on the picture only when asked, and shows first what it will do.
    const lo = cards.find(c => c.keys.includes('loScreen')), small = el('div', { id: 'lopic' }), go = el('button.big', { id: 'treat', onclick: () => { this.g.treat(); this.close('#settings'); } }, this.g.picked ? 'Apply to the selection' : 'Apply to the picture'), show = () => { const g = this.g, c = g.composite(), W = 300, k = c.w / W, H = Math.round(c.h / k), p = { w: W, h: H, data: new Uint8ClampedArray(W * H * 4) }; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (Math.min(c.h - 1, (y + .5) * k | 0) * c.w + Math.min(c.w - 1, (x + .5) * k | 0)) * 4; p.data.set(c.data.subarray(i, i + 4), (y * W + x) * 4); } finish(p, s, g.color, g.color2, H / 480 * 1.4); small.replaceChildren(toCanvas(p)); go.disabled = !isLofi(wholeLook(s, g.color, g.color2)); };
    lo.rows.push(small, el('div.row.end', {}, go)); show(); this.loShow = show;
    this.open('#settings', 'Settings', ...cards.map(c => el('section.card', {}, el('div.name', {}, c.title), ...c.rows)), el('div.row.end', {}, el('button.line', { onclick: () => { for (const k in DEFAULTS) set(k, DEFAULTS[k]); again(); } }, 'Reset everything'), el('button.big', { onclick: () => this.close('#settings') }, 'Done')));
  }
  // --- clips ---
  // While a clip is recorded, its own pause stands where the button that pauses everything was.
  recording() {
    const c = this.app.recorder.now, r = $('#m-record'), h = $('#m-hold'), say = (b, t) => { b.title = b.ariaLabel = t; }; document.body.classList.toggle('recording', !!c); $('#m-clock').hidden = h.hidden = !c; $('#m-pause').hidden = !!c;
    r.classList.toggle('on', !!c); r.replaceChildren(icon(c ? I.stop : I.record)); say(r, c ? 'Stop, and keep this clip' : 'Record a clip'); h.replaceChildren(icon(c?.paused ? I.record : I.hold)); say(h, c?.paused ? 'Go on recording' : 'Pause the recording'); this.clock();
  }
  clock() { const r = this.app.recorder, t = r.now ? (r.now.paused ? 'Paused ' : '') + clockText(r.length(this.app.timing())) : ''; if ($('#m-clock').textContent !== t) $('#m-clock').textContent = t; }
  clips() {
    const a = this.app, r = a.recorder; for (const v of document.querySelectorAll('#clips video')) URL.revokeObjectURL(v.src);
    this.open('#clips', 'Clips', ...r.clips.length ? [el('div.cliplist', {}, ...r.clips.toReversed().map(c => el('div', {}, el('video', { src: URL.createObjectURL(c.blob), controls: true, playsInline: true, muted: true, preload: 'auto' }), el('div.row', {}, el('span', {}, `${c.name}, ${clockText(c.length)}, ${(c.blob.size / 1e6).toFixed(1)} MB`), el('button.line', { onclick: () => a.saveClip(c) }, 'Save'), el('button.line', { onclick: () => { r.remove(c); this.clips(); } }, 'Delete')))))] : [], el('p', {}, r.clips.length ? 'Clips stay here until you close Polibo Studio. Save the ones you want to keep.' : 'No clips yet.'),
      el('div.row.end', {}, el('button.line', { onclick: () => { this.close('#clips'); a.record(); } }, 'Record another'), el('button.big', { onclick: () => this.close('#clips') }, 'Done')));
  }
  lensText() { const b = $('#lens'); if (b) b.textContent = Math.round(this.g.zoom * 100) + '%'; }
  solidBtn() { const b = $('#m-solid'), on = !!this.g.settings.solid; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  redraw() { this.thumbs.clear(); this.pic = null; this.g.emit('change'); }
  recolor() { const s = this.g.settings, find = c => { for (const k in PALETTE) { const i = PALETTE[k].findIndex(q => hex(q) === hex(c)); if (i >= 0) return () => PALETTE[k][i]; } return () => c; }, a = find(this.g.color), b = find(this.g.color2); tune(s.chroma, s.light, s.colorSet); this.g.color = a(); this.g.color2 = b(); clearArt(); clearSolids(); this.pic = null; this.g.emit('change'); }

  // Text boxes, with the browser's own spelling checker and voices.
  say(text) { const S = globalThis.speechSynthesis; if (!S) return; S.cancel(); for (const [w, as] of Object.entries(this.sayAs)) if (w) text = text.replaceAll(new RegExp('\\b' + w.replace(/[^\p{L}\p{N}]/gu, '\\$&') + '\\b', 'giu'), as); const u = new SpeechSynthesisUtterance(text); u.voice = S.getVoices().find(v => v.name === this.voice) || null; u.volume = this.g.settings.volume > 0 ? 1 : 0; S.speak(u); }
  words(it) {
    const g = this.g, live = f => { f(it); g.layoutText(it); }; g.setTool('text'); g.selected = it.id; if (!it.fresh) { g.begin(); } else { g.begin(); it.fresh = false; }
    let fit = false; const sizes = [...new Set([14, 20, 28, 36, 50, 72, 100, 140, 200, 280, 400, Math.round(it.size)])].sort((a, b) => a - b);
    const area = el('textarea', { value: it.text === 'Hello' ? '' : it.text, placeholder: 'Type your words', spellcheck: true, lang: navigator.language, oninput: () => { fit = true; live(i => i.text = area.value || ' '); } });
    const flag = (k, l) => { const b = el('button.line' + (it[k] ? '.on' : ''), { ariaPressed: it[k], onclick: () => { live(i => i[k] = !i[k]); g.opts.text[k] = it[k]; b.classList.toggle('on', it[k]); } }, l); return b; };
    const pick = (label, list, val, f) => el('select', { ariaLabel: label, onchange: e => f(e.target.value) }, ...list.map(([v, l]) => el('option', { value: v, selected: String(v) === String(val) }, l)));
    const voices = globalThis.speechSynthesis?.getVoices() || [], w1 = el('input', { type: 'text', placeholder: 'word', size: 8, ariaLabel: 'Word to correct' }), w2 = el('input', { type: 'text', placeholder: 'sounds like', size: 10, ariaLabel: 'Say it like this' });
    const d = this.open('#words', 'Words', area, el('p.row', {}, ...Object.values(TEXT_STYLES).map(s => el('button.line', { onclick: () => fontsReady.then(() => { const { label, sample, ...look } = s; fit = true; live(i => Object.assign(i, look)); }) }, 'Style: ' + s.label))), el('p.row', {}, pick('Font', FONTS, it.font, v => { live(i => i.font = v); g.opts.text.font = v; }), pick('Size', sizes.map(v => [v, 'Size ' + v]), Math.round(it.size), v => { fit = false; live(i => { i.size = +v; }); g.opts.text.size = +v; }), pick('Align', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], it.align, v => live(i => i.align = v)), flag('bold', 'Bold'), flag('italic', 'Italic'), flag('underline', 'Underline')),
      el('div.swatches', { style: 'grid-template-rows:none;grid-auto-flow:row;grid-template-columns:repeat(auto-fill,27px)' }, ...[...PALETTE.colors.slice(12, 24), ...PALETTE.grays].map(c => el('button', { ariaLabel: 'Color ' + hex(c), style: 'background-color:' + hex(c), onclick: () => live(i => i.color = c) }))),
      el('h3', {}, 'Read aloud'), el('div.row', {}, el('button.line', { onclick: () => this.say(it.text) }, 'Say it'), pick('Voice', [['', 'Usual voice'], ...voices.map(v => [v.name, v.name])], this.voice, v => this.voice = v), w1, w2, el('button.line', { onclick: () => { this.sayAs[w1.value.trim()] = w2.value.trim(); this.say(w1.value); w1.value = w2.value = ''; } }, 'Teach')),
      el('div.row.end', {}, el('button.big', { onclick: () => d.close() }, 'Done')));
    d.onclose = () => { if (!it.text.trim() || !area.value.trim()) { g.items = g.items.filter(i => i !== it); g.selected = null; } else if (fit) g.fitText(it); g.commit(); g.emit('change'); }; area.focus();
  }

  // Stamp editor: a 32 x 32 grid of big pixels.
  editor(name) {
    let grid = editGrid(name, this.g.shapeOf(name)), past = [], col = this.g.color, rub = false; const c = el('canvas', { id: 'grid', width: 32, height: 32 }), show = () => c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(grid.data), 32, 32), 0, 0), keep = () => { past.push(cloneBitmap(grid)); if (past.length > 50) past.shift(); };
    // Turning a grid by 90 degrees sends (x, y) to (31 - y, x): the rotation matrix
    // with cos = 0 and sin = 1, slid back so it stays inside the square.
    const remap = f => { keep(); const o = bitmap(32, 32); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const [a, b] = f(x, y), i = (y * 32 + x) * 4; o.data.set(grid.data.subarray(i, i + 4), (b * 32 + a) * 4); } grid = o; show(); };
    const dot = e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 32 | 0, y = (e.clientY - r.top) / r.height * 32 | 0; if (x >= 0 && y >= 0 && x < 32 && y < 32) { grid.data.set(rub ? [0, 0, 0, 0] : [...col, 255], (y * 32 + x) * 4); show(); } };
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); keep(); dot(e); }; c.onpointermove = e => { if (e.buttons) for (const q of e.getCoalescedEvents?.() || [e]) dot(q); };
    const b = (t, f) => el('button.line', { onclick: f }, t), sw = el('div.swatches', {}, ...[...PALETTE.colors, ...PALETTE.grays, ...PALETTE.skin.slice(0, 4)].map(q => el('button', { ariaLabel: 'Color ' + hex(q), style: 'background-color:' + hex(q), onclick: e => { col = q; rub = false; sw.querySelectorAll('.on').forEach(z => z.classList.remove('on')); e.target.classList.add('on'); } })));
    this.open('#editor', 'Edit the ' + name + ' stamp', el('div.ed', {}, c, el('div', { style: 'flex:1 1 230px' }, sw, el('p.row', {}, b('Rub out', () => rub = true), b('Mirror', () => remap((x, y) => [31 - x, y])), b('Turn 90°', () => remap((x, y) => [31 - y, x])), b('Undo', () => { if (past.length) { grid = past.pop(); show(); } }), b('Wipe clean', () => { keep(); grid = bitmap(32, 32); show(); }), b('Original', () => { keep(); const old = EDITED[name]; delete EDITED[name]; grid = editGrid(name, this.g.shapeOf(name)); if (old) EDITED[name] = old; show(); })))),
      el('div.row.end', {}, b('Cancel', () => this.close('#editor')), el('button.big', { onclick: () => { saveGrid(name, grid); this.hues++; this.close('#editor'); this.g.emit('change'); this.g.emit('edited'); } }, 'Use this stamp'))); show();
  }
  pausedBox() { this.open('#paused', 'Paused', el('p', {}, 'Everything is holding still.'), el('button.big', { onclick: () => this.close('#paused') }, 'Carry on')); }
  note(text) { this.g.report('nothing', { x: .5 }); this.open('#files', 'One moment', el('p', {}, text), el('div.row.end', {}, el('button.big', { onclick: () => this.close('#files') }, 'OK'))); }
}
const cap = s => s[0].toUpperCase() + s.slice(1);
