// main.js - joins everything: window, pointer, keys, files and the clock.
import { buzz, isNative, tell } from './native.js';
import { startOffline } from './offline.js';
import { drawWords } from './words.js';
import { moved } from './frame.js';
import { Exporter } from './exporter.js';
import { Recorder } from './recorder.js';
import './styles.css';
import { DEFAULTS, NAME, PAGE_MARGIN, PAGE_PIXELS, PAGE_PIXELS_SHARP, PAGE_SHAPES, sizesOf, SOUND_KEYS, UNIT_H } from './config.js';
import { Studio } from './game.js';
import { MODES, normalOf } from './blast.js';
import { View } from './view.js';
import { Sound } from './sound.js';
import { $, el, KEYS, textBitmap, UI } from './ui.js';
import { Demo } from './autopilot.js';
import { COLOR_MODES, MATCHES, MOODS } from './colors.js';
import { addDots, lookNow } from './patterns.js';
import { autosave, canvasBlob, cleanShapes, fileToBitmap, fromJson, lastPicture, loadControls, loadSettings, pack, saveControls, saveFile, saveSettings, toCanvas, toJson, unpack } from './storage.js';

const canvas = $('#view'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, sound = new Sound();
const area = () => $('#stage').getBoundingClientRect();
// The part you start on: the shape of the free space, with about PAGE_PIXELS pixels in it.
function inView() {
  const r = area(), a = Math.min(2.6, Math.max(.45, r.width / Math.max(1, r.height))), most = PAGE_PIXELS_SHARP, d = devicePixelRatio || 1, W = Math.floor(r.width * d), H = Math.floor(r.height * d);
  // Best of all is one paint pixel for each screen pixel: dither dots then stay perfectly
  // even. Take that whenever the space is neither tiny nor too big to paint on quickly.
  if (W * H >= 420_000 && W * H <= most && W / H > .45 && W / H < 2.6) return { w: W, h: H };
  const h = Math.sqrt(Math.min(most, Math.max(PAGE_PIXELS, W * H)) / a); return { w: Math.round(h * a), h: Math.round(h) };
}
// The whole page: the same shape, with room past every edge. The unit goes with it, measured
// against the part in view and not the whole page, so a brush, a stamp and the physics keep
// the size on screen they would have had without the room. See PAGE_MARGIN.
// A chosen shape is taken as it is: it has no room past the edge, because its size is the
// point. Only 'Fits my screen' grows to leave an explosion somewhere to throw paint.
function shape(set) { const [, w, h] = PAGE_SHAPES[set.pageShape] || []; if (w) return { w, h, u: h / UNIT_H };
  const s = inView(); return { w: Math.round(s.w * PAGE_MARGIN), h: Math.round(s.h * PAGE_MARGIN), u: s.h / UNIT_H }; }

const g = new Studio({ ...shape({}), settings: loadSettings(), services: { text: textBitmap, words: drawWords }, calm, seed: Date.now() });
if (matchMedia('(pointer: coarse)').matches || navigator.deviceMemory < 4) g.undoBytes = 160e6;
let view; try { view = new View(canvas); } catch { $('#status').textContent = `This browser cannot start WebGL, which ${NAME} needs to draw.`; throw new Error('No WebGL'); }

// The demo behind the title uses plain controls; yours come back when you start.
const mine = loadControls();
const app = {
  sound, demo: null, recorder: new Recorder(), keepControls() { saveControls(g); },
  start(what) {
    sound.wake(); const keep = [g.settings]; this.demo = null; $('#title').close(); if (view.base) view.unzoom(g); g.resize(...Object.values(shape(g.settings))); [g.settings] = keep; g.items = []; g.tool = 'draw'; g.opts.brush.kind = 'house'; g.size.brush = 3; g.colorMode = COLOR_MODES[mine.colorMode] ? mine.colorMode : 'mine';
    if (Object.hasOwn(MATCHES, mine.match)) g.match = mine.match; if (Object.hasOwn(MOODS, mine.mood)) g.mood = mine.mood; g.shapes = cleanShapes(mine.shapes); for (const t in g.adv) for (const k in g.adv[t]) if (typeof mine.adv?.[t]?.[k] === typeof g.adv[t][k]) g.adv[t][k] = mine.adv[t][k];
    for (const m in mine.blasts) if (Object.hasOwn(MODES, m)) { const c = normalOf(m); for (const k in c) if (typeof mine.blasts[m]?.[k] === typeof c[k]) c[k] = mine.blasts[m][k]; if (m === g.opts.blast.mode) g.adv.blast = c; else g.blasts[m] = c; }
    if (what === 'last') lastPicture().then(d => { if (d) { unpack(g, d); view.unzoom(g); fit(); } }); fitStart(); ui.refresh(); canvas.focus();
  },
  home() { globalThis.polibo.leave(); tell('home'); },
  newPicture() { view.unzoom(g); g.cancel(); if (g.blast) g.freeze(); g.resize(...Object.values(shape(g.settings))); fitStart(); ui.refresh(); },
  // An empty page with exactly this many pixels, whatever the window's shape.
  newSized(w, h) { view.unzoom(g); g.cancel(); if (g.blast) g.freeze(); g.resize(w, h); g.sized = true; fit(); ui.refresh(); },
  set(k, v) { g.settings[k] = v; if (k === 'wonk' || k === 'soft') ui.redraw(); if (k === 'chroma' || k === 'light' || k === 'colorSet') ui.recolor(); if (SOUND_KEYS.includes(k)) { sound.settings(g.settings); sound.preview(); } if (k === 'solid') { ui.solidBtn(); } saveSettings(g.settings); dress(); },
  // --- the lens ---
  zoomBy(k, x, y) { const r = area(); view.lens.held = false; view.zoom(g, view.lens.z * k, x ?? r.left + r.width / 2, y ?? r.top + r.height / 2); ui.lensText(); },
  unzoom() { view.unzoom(g); ui.lensText(); },
  // Two quick taps in the same place. What they mean depends on what is there.
  double(x, y, keys) {
    if (g.poly) return g.closePoly();
    if (g.shut || g.tool === 'select' && g.opts.select.how === 'wand' && !keys.ctrl) return;
    if (g.tool === 'select') { if (g.opts.select.how === 'pen') { if (g.nib?.nodes.length > 2 && !g.nib.closed) { g.nib.closed = true; g.penRedo(); g.emit('change'); return; } } return g.wand(x, y, { every: keys.ctrl, add: keys.shift }); }
    const it = g.hit(x, y); if ((g.tool === 'text' || g.tool === 'grab') && it?.type === 'text') { g.selected = it.id; return ui.words(it); }
    if (g.tool !== 'grab') return; const o = g.opts.grab;
    if (it && o.what === 'things' || o.what === 'layer' && g.layerQuad() && g.pointAt(g.layerQuad(), x, y) >= 0) { o.pull = o.pull === 'free' ? 'keep' : 'free'; g.report('switch', { on: o.pull === 'free' }); return g.emit('change'); }
    const s = view.toScreen(x, y); view.lens.z !== 1 || view.lens.x || view.lens.y ? this.unzoom() : this.zoomBy(2.5, ...s);
  },
  // One size up or down, to the next whole step.
  step(d, here) { const t = g.tool, n = sizesOf(t).length - 1, v = g.size[t]; if (v === undefined || !d) return; g.size[t] = Math.min(n, Math.max(0, d > 0 ? Math.floor(v + 1.001) : Math.ceil(v - 1.001))); if (!here) this.peek(true); g.emit('change'); },
  // Show the brush's outline in the middle of the picture for a moment, at its true size.
  peek(key) { if (!key || !cursor.cursor || Date.now() < this.peekEnd) { g.hover = view.toPage(...(r => [r.left + r.width / 2, r.top + r.height / 2])(area())); cursor.cursor = true; this.peekEnd = Date.now() + 900; } },
  pause(p) { if (g.paused === p) return; g.paused = p; sound.pause(p); if (p) { g.cancel(); ui.pausedBox(); } else if ($('#paused').open) $('#paused').close(); },
  togglePlay() { sound.wake(); if (g.playing) g.stop(); else g.play(); },
  async fullscreen() { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch { ui.note('Full screen is not available here.'); } },
  // --- microphone ---
  async listen(on) {
    sound.deafen(); g.listening = false; g.hear(0, 0);
    if (on) try { await sound.listen(); g.listening = true; } catch { ui.note('The microphone is not available.'); }
    g.emit('change');
  },
  async recordSound(btn) {
    if (this.stopRec) { const f = this.stopRec; this.stopRec = null; try { g.pageSound = await f(); } catch { ui.note('That recording did not work.'); } ui.library('Sounds'); return; }
    try { this.stopRec = await sound.record(); btn.textContent = 'Stop recording'; btn.classList.add('on'); } catch { ui.note('The microphone is not available.'); }
  },
  // --- files ---
  // The picture as it looks on the screen: paint, then the dots.
  // plain: with the screen's dots, for the gallery. Otherwise with the look chosen for saving.
  finished(plain = true) { const all = g.composite(), c = g.win; const b = c ? { w: c.w, h: c.h, data: moved(all.data, all.w, all.h, -c.x, -c.y, c.w, c.h, new Uint8ClampedArray(c.w * c.h * 4)) } : all; if (plain) return addDots(b, g.settings); this.exporter.wear(b); return b; },
  pick(accept) { return new Promise(ok => { const p = $('#pick'); p.value = ''; p.accept = accept; p.onchange = () => ok(p.files[0]); p.click(); }); },
  async importSound() { const f = await this.pick('audio/*'); try { g.pageSound = await sound.decode(await f.arrayBuffer()); ui.library('Sounds'); } catch { ui.note('That file is not a sound this browser can read.'); } },
  async pickImage(back) { this.takeImage(await this.pick('image/*'), back); },
  async takeImage(f, back) { try { const b = await fileToBitmap(f); if (back) return g.setBackground(b); const k = Math.min(1, g.canvas.w * .6 / b.w, g.canvas.h * .6 / b.h); g.setTool('grab'); g.addItem({ type: 'photo', bmp: b, w: b.w * k, h: b.h * k }); } catch { ui.note('That file is not a picture this browser can read.'); } },
  async openAny() { this.take(await this.pick('image/*,.json')); },
  async take(f) { if (f.type.startsWith('image/')) return this.takeImage(f, true); try { unpack(g, await fromJson(await f.text())); fit(); } catch { ui.note(`That is not a picture or a ${NAME} file.`); } },
  async save(kind) {
    if (g.blast) g.freeze(); g.settle(); let blob, name;
    if (kind === 'project') { blob = new Blob([toJson(pack(g))], { type: 'application/json' }); name = `picture.polibo.json`; } else { blob = await canvasBlob(toCanvas(app.finished(false)), 'image/' + kind); name = 'picture.' + (kind === 'jpeg' ? 'jpg' : 'png'); }
    try { await saveFile(name, blob); } catch { ui.note('The file was not saved.'); }
  },
  // HOW BIG A MOVIE COMES OUT. It is filmed from the screen, not from the stored page: the
  // canvas at the size it is shown, in whole screen pixels. So it has nothing to do with how
  // many pixels the picture holds, and comes out smaller on a phone but larger on a sharp
  // screen with room to spare. Filming zooms back out first, so measure from the fitted scale
  // and not from whatever the lens is on now. The recorder wants an even width and height.
  movieSize() { const v = g.canvas, k = view.base.k, d = view.renderer.getPixelRatio(); return [v.w * k * d & ~1, v.h * k * d & ~1]; },
  // Film the page while it plays: copy each finished frame onto a canvas and
  // hand that canvas to the browser's recorder.
  async movie() {
    if (!globalThis.MediaRecorder || !canvas.captureStream) return ui.note('This browser cannot record movies.'); this.unzoom();
    const [W, H] = this.movieSize(), v = g.canvas, [X, Y] = view.toScreen(v.x, v.y), d = view.renderer.getPixelRatio(), c = el('canvas', { width: W, height: H }), x = c.getContext('2d'), s = c.captureStream(30); if (sound.tap && g.pageSound) s.addTrack(sound.tap.stream.getAudioTracks()[0]);
    // MP4 first, since phones cannot keep WebM. AAC is named because Chrome would otherwise put Opus sound in it.
    // H.264 counts in blocks of 16 pixels and stops at 36864 of them (4096 x 2304). Past that the file comes out empty, so WebM goes first.
    const mp4 = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'], big = Math.ceil(W / 16) * Math.ceil(H / 16) > 36864, type = (big ? ['video/webm', ...mp4] : [...mp4, 'video/webm']).find(t => MediaRecorder.isTypeSupported(t)), r = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: 6e6 }), parts = [];
    r.ondataavailable = e => parts.push(e.data); r.onstop = async () => { this.film = null; g.stop(); try { await saveFile('picture.' + (type.includes('mp4') ? 'mp4' : 'webm'), new Blob(parts, { type: type.split(';')[0] })); } catch { ui.note('The movie was not saved.'); } };
    this.film = () => x.drawImage(canvas, Math.round(X * d), Math.round(Y * d), c.width, c.height, 0, 0, c.width, c.height);       // pixel for pixel, so the dots stay sharp
    g.play(); r.start(); setTimeout(() => r.stop(), 6000);
  },
  // --- clips: the picture being made, see recorder.js ---
  timing: () => ({ live: g.settings.recTime === 'live', pause: g.settings.recPause, ease: g.settings.recEase }),
  shot: (x, W, H) => view.copyTo(g, x, W, H),
  async record() {
    const r = this.recorder; if (r.now) return this.endClip(true); if (isNative && !this.pro) return tell('pro'); if (r.busy) return; r.busy = true;
    const ok = await r.start(...this.movieSize()).catch(() => false); r.busy = false; ok ? ui.recording() : ui.note('This browser cannot record clips.');
  },
  holdClip() { const r = this.recorder; r.pause(!r.now.paused); ui.recording(); },
  async endClip(show) { const r = this.recorder; if (!r.now) return; r.busy = true; const done = r.stop(this.timing(), this.shot); ui.recording(); try { await done; if (show) ui.clips(); } catch { ui.note('That clip could not be made.'); } r.busy = false; },
  async saveClip(c) { try { await saveFile(c.name.toLowerCase().replace(' ', '-') + '.mp4', c.blob); } catch { ui.note('The clip was not saved.'); } },
  print(n) {
    if (isNative) return this.save('png');
    if (globalThis.claude?.use) return ui.note('Printing is blocked inside this preview. Save a PNG and print that, or run the site yourself.');
    const url = toCanvas(app.finished(false)).toDataURL(), img = (i, j) => el('div', {}, el('img', { src: url, style: `width:${n * 100}vw;left:${-i * 100}vw;top:${-j * 98}vh;height:${n * 98}vh;object-fit:contain` }));
    $('#print').replaceChildren(...Array.from({ length: n * n }, (_, k) => img(k % n, k / n | 0))); setTimeout(() => window.print(), 300);
  }
};
const ui = new UI(g, app); app.exporter = new Exporter(g, app);
if (g.settings.chroma !== 1 || g.settings.light || g.settings.colorSet !== 'earthy') ui.recolor(); sound.settings(g.settings);

// --- what the Studio reports ---
// In the browser one picture is remembered. In the phone app every picture is a file, and
// `current` is the one that is open.
let saveTimer, current = null, touched = false;
function keepPicture() { clearTimeout(saveTimer); if (!isNative) return autosave(g); if (current && touched) { touched = false; tell('picture', { id: current, json: toJson(pack(g)), thumb: thumbOf(), wide: g.canvas.w / g.canvas.h }); } }
function thumbOf() { const c = toCanvas(app.finished()), k = 480 / Math.max(c.width, c.height), s = el('canvas', { width: Math.round(c.width * k), height: Math.round(c.height * k) }), x = s.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, s.width, s.height); x.drawImage(c, 0, 0, s.width, s.height); const u = s.toDataURL('image/jpeg', .85); return u.slice(u.indexOf(',') + 1); }
g.on('event', e => { if (!app.demo) { sound.event(e); buzz(e.type); } }).on('blast', () => { if (g.settings.shake && !calm) view.shake = 1; })
  .on('play', () => { if (!app.demo) sound.startPage(g.pageSound); }).on('stop', () => sound.stopPage())
  .on('canvas', () => { view.lens = { z: 1, x: 0, y: 0 }; fit(); ui.lensText(); })
  .on('edited', () => { touched = true; clearTimeout(saveTimer); if (!app.demo) saveTimer = setTimeout(keepPicture, isNative ? 2500 : 1500); });

// --- window ---
function fit() { view.fit(g, area()); }
// A page made to fit this window opens on the part in view, not on the whole of itself.
// A page of a chosen shape has no such room, so all of it is shown.
function fitStart() { fit(); g.u < g.h / UNIT_H ? view.start(g) : view.unzoom(g); ui.lensText(); }
function layout() { view.resize(innerWidth, innerHeight); 
  // An untouched page (or the demo) takes the window's new shape. A picture with
  // paint on it is never cut or stretched: it only gets shown larger or smaller.
  const s = shape(app.demo ? {} : g.settings), fresh = Math.abs(s.w / s.h - g.w / g.h) > .02 && (app.demo || !g.sized && !g.strokes && !g.level && !g.items.length);
  if (fresh) { sound.quiet = true; g.resize(s.w, s.h, s.u); sound.quiet = false; if (app.demo) app.demo = new Demo(g, { calm }); }
  fresh ? fitStart() : fit(); }
new ResizeObserver(layout).observe($('#stage')); addEventListener('resize', layout);
// Leaving the window stops the clock. If something was moving, wait for a yes
// before going on; otherwise coming back is enough.
addEventListener('blur', () => { if (app.demo || app.film) return; rest(); if (g.busy || g.playing) app.pause(true); else g.paused = true; });
addEventListener('focus', () => { if (!$('#paused').open) g.paused = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && !app.demo) { rest(); if (g.busy || g.playing) app.pause(true); } });

// --- pointer (mouse, pen and touch are the same event) ---
let active = null, pen = false; const cursor = { cursor: false, picking: false };
const keysOf = e => ({ shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey }), fingers = new Map(); let sliding = null, pinch = null, tapped = null, from = null;
addEventListener('keydown', e => g.keys = keysOf(e), true); addEventListener('keyup', e => g.keys = keysOf(e), true);
const spread = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
// BACK TO REST. A touch the system swallows (the Dock, the app switcher, a swipe from the
// edge) may never report that it ended, and one finger left behind makes the next single
// touch look like the second of two: the page is then pushed about instead of painted on,
// whatever tool is in hand, and no tool change gets out of it. So forget every finger when
// the window goes away, and again when a first finger lands, which the browser reports only
// while no other finger is held down. A palm beside a working pen is no first finger: skip it.
const rest = () => { if (g.stroke) g.up(); fingers.clear(); pinch = null; sliding = null; active = null; view.lens.held = false; };
canvas.addEventListener('contextmenu', e => e.preventDefault());      // Ctrl and click is ours
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' && pen && active !== null) return;
  if (e.isPrimary && !app.demo) rest();
  if (e.pointerType === 'touch' && !app.demo) {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    // TWO FINGERS zoom and push the page, whatever tool is in hand. The first finger has
    // probably left a dot by now, so take that back.
    if (fingers.size === 2) { if (active !== null && !sliding) g.abort(); active = null; sliding = null; cursor.cursor = false; pinch = spread(); canvas.setPointerCapture(e.pointerId); return; }
    if (fingers.size > 2 || pinch) return;
  }
  if (active !== null || e.button && e.button !== 1) return; e.preventDefault(); canvas.focus({ preventScroll: true }); sound.wake(); if (app.demo) return; if (g.paused && !$('#paused').open) g.paused = false;
  const p = view.toPage(e.clientX, e.clientY); active = e.pointerId; g.shut = false; from = [e.clientX, e.clientY]; pen = e.pointerType === 'pen'; canvas.setPointerCapture(active); cursor.cursor = true; g.keys = keysOf(e);
  if (e.button === 1 || !ui.picking && !g.blast && g.pans(...p)) { sliding = [e.clientX, e.clientY]; if (e.button !== 1) { g.selected = null; g.also = []; g.emit('change'); } return; }
  // A tap on the desk beside a cropped canvas would land on paint nobody can see.
  if (g.win && !g.blast && (p[0] < g.win.x || p[1] < g.win.y || p[0] > g.win.x + g.win.w || p[1] > g.win.y + g.win.h) && ['fill', 'stamp', 'blast', 'text', 'mix'].includes(g.tool)) { active = null; return; }
  if (ui.picking) { ui.picking = false; g.dropper(...p, ui.slot); active = null; return; } g.down(...p, e.altKey);
});
canvas.addEventListener('pointermove', e => {
  app.peekEnd = 0; if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch) { if (fingers.size < 2) return; const n = spread(); view.lens.held = true; view.zoom(g, view.lens.z * n.d / pinch.d, n.x, n.y); view.pan(g, n.x - pinch.x, n.y - pinch.y); pinch = n; ui.lensText(); return; }
  if (app.demo || active !== null && e.pointerId !== active) return; cursor.cursor = e.pointerType !== 'touch' || active !== null; g.keys = keysOf(e);
  if (sliding) { view.pan(g, e.clientX - sliding[0], e.clientY - sliding[1]); sliding = [e.clientX, e.clientY]; ui.lensText(); return; }
  // Fast pens report several positions per frame. Using them all keeps curves round.
  const all = active !== null && e.getCoalescedEvents?.(); for (const q of all?.length ? all : [e]) g.move(...view.toPage(q.clientX, q.clientY));
});
const lift = e => {
  fingers.delete(e.pointerId); if (pinch) { if (!fingers.size) { pinch = null; tapped = null; view.lens.held = false; view.look(g); ui.lensText(); } return; }
  // A drag is not a tap, even when it ends where the last one did.
  if (e.pointerId !== active) return; active = null; const tap = Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 14, still = tap && tapped && Date.now() - tapped.at < 380 && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 14, was = tapped; tapped = tap ? { at: Date.now(), x: e.clientX, y: e.clientY } : null;
  if (sliding) sliding = null; else g.up(); if (e.pointerType === 'touch') cursor.cursor = false;
  if (still && was && e.type === 'pointerup' && !app.demo) { tapped = null; app.double(...view.toPage(e.clientX, e.clientY), keysOf(e)); }
};
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('pointerleave', () => { if (active === null) cursor.cursor = false; });
// The wheel sets the brush size. With Ctrl (and when pinching a trackpad), or with Grab in
// hand, it zooms toward the pointer.
canvas.addEventListener('wheel', e => { if (app.demo) return; if (e.ctrlKey || e.metaKey || g.tool === 'grab') { e.preventDefault(); app.zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .01 : .004)), e.clientX, e.clientY); } else app.step(-Math.sign(e.deltaY), true); }, { passive: false });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files[0] && !app.demo) app.take(e.dataTransfer.files[0]); });
addEventListener('paste', e => { const f = [...e.clipboardData.files][0]; if (f && !app.demo) app.takeImage(f, false); });

// Any button that caused no event of its own still clicks. Count events before and
// after the button's own handler has run; if the number is the same, it was silent.
let heard = 0;
document.addEventListener('click', e => { if (e.target.closest('button, summary')) { sound.wake(); heard = sound.count; } }, true);
document.addEventListener('click', e => { const b = e.target.closest('button, summary'); if (b && !app.demo && sound.count === heard) g.report('switch', { x: e.clientX / innerWidth, on: b.getAttribute('aria-pressed') !== 'true' }); });
addEventListener('keydown', () => sound.wake(), true);

// --- keyboard: arrows move, Space paints, letters choose tools ---
// For a clip, a gesture is everything from one press to the next. The tap that freezes an
// explosion still belongs to the explosion.
for (const type of ['pointerdown', 'keydown']) addEventListener(type, e => { if (!e.repeat && !g.stroke && !g.blast && !g.playing) app.recorder.press(); }, true);
const held = new Set(); let penDown = false;
// A slider reached with Tab keeps the arrows. One moved by mouse or finger gives them back to the brush.
addEventListener('change', e => { if (e.target.matches('input[type=range]:not(:focus-visible)')) canvas.focus({ preventScroll: true }); });
addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && !app.demo && !document.querySelector('dialog[open]')) { e.preventDefault(); return g.wholeLayer(); }      // from anywhere, also while a menu has the focus
  if (e.target.matches?.('input:not([type=range]), textarea, select') || document.querySelector('dialog[open]:not(#title)')) return; if (app.demo) return;
  const k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey;
  if (cmd) { if (k === 'z') { e.preventDefault(); e.shiftKey ? g.redo() : g.undo(); } if (k === 'y') { e.preventDefault(); g.redo(); } const area = g.picked && !g.sel; if (k === 'c') area ? g.usePicked('copy') : g.copyItem(); if (k === 'x') area ? g.usePicked('cut') : g.copyItem(true); if (k === 'v' && g.clip && e.shiftKey) { e.preventDefault(); g.pasteLayer(); } else if (k === 'v' && g.clip) { if (g.tool !== 'grab') g.setTool('grab'); g.paste(); }
    if (k === 'a') { e.preventDefault(); g.setTool('select'); g.pickAll(); } if (k === 'i' && g.picked) { e.preventDefault(); g.pickRest(); } if (k === 'e') { e.preventDefault(); app.exporter.open(); } if (k === 's') { e.preventDefault(); app.save('png'); } return; }
  if (k.startsWith('arrow') && e.target.matches?.('input[type=range]')) return;      // the slider moves itself
  if (k.startsWith('arrow')) { e.preventDefault(); held.add(k); cursor.cursor = true; g.hover ??= g.center; return; }
  if (k === ' ') { if (e.target.closest?.('button')) return; e.preventDefault(); if (e.repeat) return; sound.wake(); if (g.blast) return g.settings.freeze && g.freeze(); if (g.playing) return g.stop(); g.hover ??= [g.w / 2, g.h / 2]; cursor.cursor = true; penDown = true; return g.down(...g.hover); }
  if (k === 'escape') { if (g.poly || g.bend || g.stroke) g.cancel(); else if (g.picked || g.nib) g.unpick(); else app.pause(true); return; } if (k === 'p') return app.pause(true); if (k === 'y') return app.togglePlay(); if (k === 'c') return e.shiftKey ? ui.rollTool() : ui.toggleMore();
  // Colors without opening anything.
  if (k === 'q') return ui.togglePaints(); if (k === 'j') return e.shiftKey ? ui.swapColors() : ui.nextPartner(); if (k === 'h') return ui.walk(e.shiftKey ? -1 : 1); if (k === 'u') return e.shiftKey ? ui.rollPalette() : ui.rollColors(); if (k === 'z') return e.shiftKey ? ui.lastSetup() : ui.lastColors(); if (k === 'i') { ui.picking = !ui.picking; return g.emit('change'); }
  if (/^[1-6]$/.test(k)) return ui.takeMatch(+k - 1); if (k === 'o') return app.set('solid', !g.settings.solid);
  if (k === 'l') return ui.toggleLayers(); if (k === ',' || k === '.') { const l = g.layers[g.layers.indexOf(g.layer) + (k === '.' ? 1 : -1)]; if (l) g.pickLayer(l.id); return; }
  if (k === 'enter' && g.poly) return g.closePoly(); if (k === 'enter' && g.nib?.nodes.length > 2 && !g.nib.closed) { g.nib.closed = true; return g.penRedo(); } if ((k === 'delete' || k === 'backspace') && g.picked && !g.sel) return g.usePicked('erase'); if ((k === 'delete' || k === 'backspace') && g.sel) return g.deleteItem();
  if (k === '[' || k === ']') return app.step(k === ']' ? 1 : -1);
  if (k === '+' || k === '=') return app.zoomBy(1.25); if (k === '-') return app.zoomBy(.8); if (k === '0') return app.unzoom();
  if (k === 'v' && g.tool === 'select') return ui.nextPick(e.shiftKey ? -1 : 1);
  if (KEYS[k]) ui.pickTool(KEYS[k]);
});
addEventListener('keyup', e => { held.delete(e.key.toLowerCase()); if (e.key === ' ' && penDown) { penDown = false; g.up(); } });
function keyMove(dt) {
  if (!held.size) return; const x = held.has('arrowright') - held.has('arrowleft'), y = held.has('arrowdown') - held.has('arrowup'); if (!x && !y) return;
  // NORMALIZE: right + down together has length sqrt(2). Divide by the length or
  // moving diagonally would be 41% faster.
  const v = 230 * g.u * dt / Math.hypot(x, y); g.move(Math.min(g.w, Math.max(0, g.hover[0] + x * v)), Math.min(g.h, Math.max(0, g.hover[1] + y * v)));
}

// The panels wear the same dots as the picture, made by CSS from these three numbers.
function dress() { const s = document.documentElement.style, d = devicePixelRatio || 1, t = lookNow(g.settings); s.setProperty('--dot', Math.max(1, Math.round(t.texSize * d)) / d + 'px'); s.setProperty('--dots', t.texStyle === 'none' ? 0 : t.texStrength); }
dress(); addEventListener('resize', dress);

// --- the clock ---
let before = 0;
const frame = now => {
  const dt = Math.min(.1, (now - before) / 1000 || 0); before = now;
  if (!g.paused) keyMove(dt);
  if (g.listening && !app.demo) { const h = sound.hear(); if (h) g.hear(h.level, h.pitch); }
  if (app.demo) app.demo.tick(dt); g.tick(dt); cursor.picking = ui.picking; cursor.hide = !!app.demo; if (app.peekEnd && now && Date.now() > app.peekEnd) { app.peekEnd = 0; if (!penDown && active === null) cursor.cursor = false; } canvas.className = g.blast ? 'busy' : g.tool === 'grab' ? 'grab' : '';
  if (app.recorder.now) { app.recorder.tick(g.paused ? 0 : dt, view.seen(g), app.shot); ui.clock(); }
  view.draw(g, dt, cursor); app.film?.(); if (g.blast) ui.meter();
};
view.renderer.setAnimationLoop(frame);

// --- the phone app ---
globalThis.polibo = {
  async start({ id, json }) {
    this.wake(); current = null; app.start(); app.newPicture();
    if (json) try { unpack(g, await fromJson(json)); fit(); ui.refresh(); } catch { ui.note('This picture could not be opened.'); return; }
    clearTimeout(saveTimer); touched = false; current = id; if (!json) ui.askShape();
  },
  // Clips are part of Pro in the phone app. The website has no shop, so there they are free.
  pro(on) { app.pro = on; ui.recording(); },
  // Hidden behind the gallery: stop the clock, or the battery pays for frames nobody sees.
  sleep() { sound.pause(true); view.renderer.setAnimationLoop(null); }, wake() { sound.pause(false); g.paused = false; before = 0; view.renderer.setAnimationLoop(frame); },
  leave() { app.endClip(false); if (g.blast) g.freeze(); g.cancel(); keepPicture(); },
  // Android's back button closes what is open, one thing at a time, and then goes home.
  back() { const d = document.querySelector('dialog[open]:not(#title)'); if (d) { if (g.paused) app.pause(false); else d.close(); } else if (ui.side) ui.openSide(null); else app.home(); }
};
app.demo = new Demo(g, { calm }); layout(); if (isNative) { document.documentElement.classList.add('native'); globalThis.polibo.sleep(); tell('ready'); } else { lastPicture().then(p => { if (app.demo) ui.title(!!p); }); ui.title(false); }
startOffline();
globalThis.paintbox = { defaults: DEFAULTS, g, app, view, ui, UNIT_H };      // for tests and for poking around in the console
