// storage.js - saving, opening, exporting. Browser only.
import { isNative, shareFile } from './native.js';
import { buildBlast, MODES, normalOf } from './blast.js';
import { BLENDS } from './blend.js';
import { byId, makeLayer } from './layers.js';
import { advDefaults, LOFI, PIXEL } from './config.js';
import { ART, EDITED } from './art.js';
import { GEO } from './geometry.js';
import { cleanPresets } from './presets.js';

// What saved things are filed under. It is not the app's name, so a new name never
// loses anybody's pictures. OLD is what the first versions used: still read, never written.
const APP = 'paint-box', OLD = 'kablooey', read = k => localStorage.getItem(`${APP}-${k}`) ?? localStorage.getItem(`${OLD}-${k}`);

export function toCanvas(b) { const c = document.createElement('canvas'); c.width = b.w; c.height = b.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(b.data), b.w, b.h), 0, 0); return c; }
export async function fileToBitmap(file, max = 1600) {
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } finally { URL.revokeObjectURL(url); }
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, img.naturalWidth * k | 0); c.height = Math.max(1, img.naturalHeight * k | 0);
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height); return { w: d.width, h: d.height, data: d.data };
}
export const canvasBlob = (c, type = 'image/png', q = .92) => new Promise(ok => c.toBlob(ok, type, q));

// Inside a Claude artifact, saving goes through the host. On your own site it is
// an ordinary download link.
export async function saveFile(filename, blob) {
  if (isNative) return shareFile(filename, blob);
  const host = globalThis.claude?.use ? await globalThis.claude.use('downloads') : null;
  if (host) return host.save({ filename, data: blob });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// A picture as plain data. An explosion needs only its recipe: mode, place, seed
// and time. The seeded random numbers rebuild the very same pieces.
// v2 has a list of layers. Files from before layers (v1) hold one page, and open as
// a picture with only paper.
export function pack(g) {
  const l = g.live?.parts.some(q => q.how) ? null : g.live;      // an explosion inside a selection is saved as it stands
  return { v: 2, w: g.w, h: g.h, u: g.u, win: g.win && { ...g.win }, layers: g.layers.map(({ page, ...q }) => ({ ...q, mask: q.mask && { ...q.mask }, px: page.data.slice() })), active: g.active, paper: g.paper, sound: typeof g.pageSound === 'string' ? g.pageSound : null, level: g.level?.name || null, strokes: g.strokes,
    items: g.items.map(({ raw, quad, ...i }) => ({ ...i })), edited: { ...EDITED }, live: l && { mode: l.b.mode, x: l.b.x, y: l.b.y, seed: l.b.seed, calm: l.b.calm, ctl: l.b.ctl, colors: l.b.pieces.map(p => p.color), t: l.t, parts: l.parts.map(q => ({ id: q.id, see: !!q.src.see, src: q.src.data, still: q.still })) } };
}
export function unpack(g, d) {
  const list = d.layers || [{ id: 1, name: 'Paper', visible: true, opacity: 1, blend: 'normal', mask: null, px: d.page }];
  g.resize(d.w, d.h); if (d.u > 0) g.u = d.u; const c = d.win; if (c && [c.x, c.y, c.w, c.h].every(Number.isFinite) && c.x >= 0 && c.y >= 0 && c.w > 0 && c.h > 0 && c.x + c.w <= g.w && c.y + c.h <= g.h) g.win = { x: c.x, y: c.y, w: c.w, h: c.h }; g.sized = true; g.layers = list.map(({ px, ...q }, i) => { const l = Object.assign(makeLayer(q.id, q.name, d.w, d.h, i === 0, g.shared), q); if (!BLENDS[l.blend]) l.blend = 'normal'; l.page.data.set(px); l.page.markAll(); return l; });
  g.active = byId(g.layers, d.active) ? d.active : 1; g.names = Math.max(...list.map(l => l.id)); g.page.begin(); g.items = d.items; g.paper = d.paper || 'drawing'; g.pageSound = d.sound; g.strokes = d.strokes || 0; Object.assign(EDITED, d.edited);
  if (d.level && g.layers.length > 1) g.opts.blast.reach = g.opts.mix.reach = 'all';
  if (d.live && MODES[d.live.mode]) { const l = d.live, parts = l.parts || [{ id: 1, src: l.src, still: l.still }]; g.live = { b: buildBlast({ mode: l.mode, w: d.w, h: d.h, x: l.x, y: l.y, seed: l.seed, calm: l.calm, ctl: { shape: 'chunks', weave: 'plain', ...l.ctl } }), t: l.t, parts: parts.map(q => ({ id: q.id, src: { w: d.w, h: d.h, data: q.src, see: !!q.see, under: g.underOf(q.id) }, still: q.still })) }; l.colors?.forEach((c, i) => { if (g.live.b.pieces[i]) g.live.b.pieces[i].color = c; }); }   // colors as they were, even if the color set has changed since
  g.emit('change');
}
// Project files are JSON; pixel arrays inside become PNG pictures to stay small.
const url = b => toCanvas(b).toDataURL('image/png');
async function fromUrl(u) { const b = await (await fetchData(u)); return b; }
const fetchData = u => { const s = atob(u.split(',')[1]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return fileToBitmap(new Blob([a], { type: 'image/png' }), 1e5); };
export function toJson(d) {
  const px = data => url({ w: d.w, h: d.h, data }), bmp = b => ({ png: url(b), base: b.base });
  return JSON.stringify({ app: APP, ...d, layers: d.layers.map(l => ({ ...l, px: px(l.px) })), items: d.items.map(i => ({ ...i, bmp: i.bmp && bmp(i.bmp) })), edited: Object.fromEntries(Object.entries(d.edited).map(([k, e]) => [k, { grid: bmp(e.grid), big: bmp(e.big) }])), live: d.live && { ...d.live, parts: d.live.parts.map(q => ({ ...q, src: px(q.src), still: px(q.still) })) } });
}
export async function fromJson(text) {
  const d = JSON.parse(text); if (d.app !== APP && d.app !== OLD) throw new Error('Not one of our pictures');
  const bmp = async b => ({ ...await fromUrl(b.png), base: b.base });
  if (d.page) d.page = (await fromUrl(d.page)).data; for (const l of d.layers || []) l.px = (await fromUrl(l.px)).data; for (const i of d.items) if (i.bmp) i.bmp = await bmp(i.bmp);
  for (const k in d.edited) d.edited[k] = { grid: await bmp(d.edited[k].grid), big: await bmp(d.edited[k].big) };
  if (d.live) for (const q of d.live.parts || [d.live]) { q.src = (await fromUrl(q.src)).data; q.still = (await fromUrl(q.still)).data; } return d;
}

// Autosave goes to IndexedDB, which takes raw pixel arrays. localStorage would
// need text and stops near 5 MB. Any failure is ignored: painting must go on.
const db = (name = APP) => new Promise((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function autosave(g) { try { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').put(pack(g), 'last'); t.oncomplete = ok; t.onerror = no; }); d.close(); } catch { /* private window or full disk */ } }
const lastIn = async name => { try { const d = await db(name); const v = await new Promise((ok, no) => { const r = d.transaction('p').objectStore('p').get('last'); r.onsuccess = () => ok(r.result); r.onerror = no; }); d.close(); return v; } catch { return null; } };
export const lastPicture = async () => await lastIn(APP) || await lastIn(OLD);
// Detuning once went up to 40 cents, and pixels up to 24 units. A larger value from back then becomes the most there is now.
export const loadSettings = () => { try { const s = JSON.parse(read('settings')) || {}; if (s.detune > 5) s.detune = 5; if (s.loPixel > PIXEL) s.loPixel = PIXEL; return s; } catch { return {}; } };
export const saveSettings = s => { try { localStorage.setItem(APP + '-settings', JSON.stringify(s)); } catch { /* not allowed here */ } };
// The fine controls and the paint color mode, kept apart from the main settings.
// Only what differs from the normal value is kept, so better normal values reach
// everybody. Lo-fi controls are not kept at all: see LOFI in config.js.
const NORMAL = advDefaults();
// Dice rolls used to stick to an explosion and were saved with it. What was kept without the
// `clean` mark is from then, so those explosions start over once with their normal controls.
export const loadControls = () => { try { const c = JSON.parse(read('controls-2')) || {}; if (!c.clean) delete c.blasts; return c; } catch { return {}; } };
export const saveControls = g => { try {
  const moved = (now, rest, skip = []) => Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== rest[k] && !skip.includes(k))), some = l => Object.fromEntries(l.filter(q => Object.keys(q[1]).length));
  const adv = some(Object.keys(g.adv).filter(t => t !== 'blast').map(t => [t, moved(g.adv[t], NORMAL[t])])), blasts = some(Object.keys(MODES).map(m => [m, moved(m === g.opts.blast.mode && g.rolled || g.ownControls(m), normalOf(m), LOFI)]));
  localStorage.setItem(APP + '-controls-2', JSON.stringify({ clean: true, adv, blasts, colorMode: g.colorMode, match: g.match, mood: g.mood, shapes: g.shapes }));
} catch { /* not allowed here */ } };
// Shape controls as saved, keeping only names and values that still make sense.
export function cleanShapes(s) {
  const ok = o => Object.fromEntries(GEO.filter(([k, , , a, b]) => typeof a === 'object' ? typeof o?.[k] === 'string' && Object.hasOwn(a, o[k]) : Number.isFinite(o?.[k]) && o[k] >= a && o[k] <= b).map(([k]) => [k, o[k]]));
  return { all: ok(s?.all), each: Object.fromEntries(Object.entries(s?.each || {}).filter(([n]) => Object.hasOwn(ART, n)).map(([n, o]) => [n, ok(o)]).filter(([, o]) => Object.keys(o).length)) };
}
// Setups you saved, a list for each tool.
export const loadPresets = () => { try { return cleanPresets(JSON.parse(read('presets'))); } catch { return cleanPresets(); } };
export const savePresets = p => { try { localStorage.setItem(APP + '-presets', JSON.stringify(p)); } catch { /* not allowed here */ } };
// Colors you kept.
export const loadMine = () => { try { return (JSON.parse(read('colors')) || []).filter(c => /^#[0-9a-f]{6}$/.test(c)); } catch { return []; } };
export const saveMine = l => { try { localStorage.setItem(APP + '-colors', JSON.stringify(l)); } catch { /* not allowed here */ } };
