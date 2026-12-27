// presets.js - one tool's whole setup: which kind it is, its size and its fine controls.
// Take it, put it back, or roll a new one. Colors are left alone: they are chosen in one
// place for every tool. So is anything that belongs to the picture, such as which layer.
import { ADV, NEEDS } from './config.js';
import { GROUPS, MODES, normalOf } from './blast.js';
import { MEDIA, MOVING, REAL, SMEAR, SOUNDART, SPRAY, STYLES, WACKY } from './brushes.js';
import { ART, geoOf } from './art.js';
import { GEO, GEO_KEYS, NORMAL_GEO } from './geometry.js';
import { BRUSHED, PAGED } from './menus.js';
import { MEGA, MINI } from './mixers.js';
import { MONO, MULTI } from './patterns.js';
import { TIPS } from './tips.js';
import { COOKIES } from './game.js';

const keys = Object.keys, one = l => l[Math.random() * l.length | 0], other = (l, now) => one(l.filter(k => k !== now)), cap = s => s[0].toUpperCase() + s.slice(1);
const BLENDS = { linear: 'Blend', radial: 'Round', fan: 'Fan', diamond: 'Diamond', waves: 'Waves' }, CUTS = { free: 'Freehand', poly: 'Polygon', oval: 'Circle', rect: 'Square' };
const KINDS = { brush: { ...REAL, ...WACKY }, spray: { ...SPRAY, ...MOVING }, cut: { ...CUTS, ...COOKIES } }, tip = () => Math.random() < .5 ? 'round' : one(keys(TIPS));

// Each tool: the options that are part of its setup, its name for a setup, whether that
// still exists, and what the dice may choose. Select, Grab and Text are not here: they work
// on what is already in the picture.
const TOOLS = {
  draw: { opts: ['medium', 'style', 'shape', 'filled', 'tip'], name: o => MEDIA[o.medium].label, ok: o => MEDIA[o.medium] && STYLES[o.style], roll: o => ({ medium: other(keys(MEDIA), o.medium), style: one(keys(STYLES)), tip: tip() }) },
  brush: { opts: ['kind', 'tip', 'words'], name: o => KINDS.brush[o.kind].label, ok: o => KINDS.brush[o.kind], roll: o => ({ kind: other(keys(KINDS.brush), o.kind), tip: tip() }) },
  spray: { opts: ['kind', 'mix'], name: o => KINDS.spray[o.kind].label, ok: o => KINDS.spray[o.kind], roll: o => ({ kind: other(keys(KINDS.spray), o.kind), mix: Math.random() < .5 }) },
  sound: { opts: ['kind', 'hands', 'gain'], name: o => SOUNDART[o.kind].label, ok: o => SOUNDART[o.kind], roll: o => ({ kind: other(keys(SOUNDART), o.kind) }) },
  fill: { opts: ['kind', 'pattern', 'shape'], name: o => o.kind === 'solid' ? 'Solid' : o.kind === 'blend' ? BLENDS[o.shape] : cap(o.pattern), ok: o => ({ solid: 1, blend: BLENDS[o.shape], mono: MONO[o.pattern], multi: MULTI[o.pattern] })[o.kind],
    roll: () => one([() => ({ kind: 'blend', shape: one(keys(BLENDS)) }), () => ({ kind: 'mono', pattern: one(keys(MONO)) }), () => ({ kind: 'multi', pattern: one(keys(MULTI)) })])() },
  mix: { opts: ['mode', 'kind'], name: o => (o.mode === 'mega' ? MEGA : MINI)[o.kind][0], ok: o => (o.mode === 'mega' ? MEGA : MINI)[o.kind], roll: o => ({ kind: other(o.mode === 'mega' ? PAGED : BRUSHED, o.kind) }) },
  smear: { opts: ['kind'], name: o => SMEAR[o.kind].label, ok: o => SMEAR[o.kind], roll: o => ({ kind: other(keys(SMEAR), o.kind) }) },
  stamp: { opts: ['name', 'flip'], name: o => cap(o.name), ok: o => ART[o.name], roll: o => ({ name: other(keys(ART), o.name), flip: Math.random() < .5 }) },
  clone: { opts: ['follow', 'tip'], name: o => TIPS[o.tip][0], ok: o => TIPS[o.tip], roll: () => ({ tip: tip() }) },
  cut: { opts: ['shape', 'keep', 'to'], name: o => CUTS[o.shape] || cap(o.shape), ok: o => KINDS.cut[o.shape], roll: o => ({ shape: other(keys(KINDS.cut), o.shape) }) },
  erase: { opts: ['tip'], name: o => TIPS[o.tip][0], ok: o => TIPS[o.tip], roll: () => ({ tip: tip() }) },
  blast: { opts: ['mode'], name: o => MODES[o.mode].label, ok: o => MODES[o.mode], roll: o => ({ mode: other(GROUPS.all[1], o.mode) }) }
};
export const hasPresets = t => !!TOOLS[t];
export const nameOf = (t, p) => TOOLS[t].name(p.opts);
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const normal = (t, o) => t === 'blast' ? normalOf(o.mode) : Object.fromEntries(ADV[t].map(c => [c[0], c[2]]));
export function take(g, t = g.tool) {
  const o = g.opts[t]; return { opts: Object.fromEntries(TOOLS[t].opts.map(k => [k, o[k]])), size: g.size[t] ?? null, adv: Object.fromEntries(ADV[t].map(c => [c[0], g.adv[t][c[0]]])), ...t === 'stamp' && { shape: shapeIn(g.shapeOf(o.name)) } };
}
const shapeIn = s => Object.fromEntries(GEO_KEYS.map(k => [k, s[k] ?? NORMAL_GEO[k]]));
export function put(g, p, t = g.tool) {
  g.cancel(); if (t === 'blast') g.setBlast(p.opts.mode); Object.assign(g.opts[t], p.opts); g.adv[t] = { ...p.adv }; if (p.size !== null) g.size[t] = p.size;
  if (p.shape) for (const k of GEO_KEYS) g.setShape(p.opts.name, k, p.shape[k]);
}

// A random spot between the slider's ends, averaged with its normal value so results stay
// playable, then snapped to the slider's step. A few exceptions keep explosions readable:
// mostly clean paper, no huge outlines, no specks.
const wild = ([, , def, a, b, st]) => typeof a === 'object' ? one(keys(a)) : +(Math.round((def + a + Math.random() * (b - a)) / 2 / st) * st).toFixed(3);
export const tame = c => c[0] === 'behind' && Math.random() < .6 ? c[2] : c[0] === 'border' ? Math.min(2, wild(c)) : c[0] === 'grow' ? Math.max(-.1, wild(c)) : wild(c);
// The shape of an animal or thing. Few or many corners are as likely as the usual number, and
// at least half of the small parts stay, or it would no longer read as what it is.
export const wildShape = c => c[0] === 'corners' ? one([3, 4, 5, 6, 8, 11, 16]) : c[0] === 'detail' ? one([.5, .75, 1, 1]) : wild(c);
// Rolling many controls at once moves about half and rests the others: with all of them
// moved, every roll ends up as the same mud.
// Softness is the exception: hard, soft and in between are all good, so it rolls every time.
export const half = (c, f = tame) => c[0] === 'soft' && c[4] === 1 ? Math.round(Math.random() * 20) / 20 : Math.random() < .5 ? f(c) : c[2];
// The whole tool: another kind, and new controls for it. The size stays under your finger.
export function roll(g, t = g.tool) {
  const now = take(g, t), opts = { ...now.opts, ...TOOLS[t].roll(now.opts) }, rest = normal(t, opts); put(g, { opts, size: now.size, adv: rest }, t);
  for (const c of ADV[t]) if (NEEDS[t]?.[c[0]]?.(g) ?? true) g.adv[t][c[0]] = half(c.with(2, rest[c[0]]));
  if (t === 'stamp') for (const c of GEO) if (geoOf(opts.name).includes(c[0])) g.setShape(opts.name, c[0], half(c, wildShape));
}

// Presets as saved. One whose kind is gone is dropped; a control that is new since then, or
// has a value that no longer makes sense, gets its normal value.
export function cleanPresets(saved) {
  const fits = ([, , , a, b], v) => typeof a === 'object' ? typeof v === 'string' && Object.hasOwn(a, v) : Number.isFinite(v) && v >= a && v <= b;
  return Object.fromEntries(keys(TOOLS).map(t => [t, (Array.isArray(saved?.[t]) ? saved[t] : []).filter(p => p?.opts && p.adv && TOOLS[t].ok(p.opts)).map(p => {
    const rest = normal(t, p.opts); return { ...p, adv: Object.fromEntries(ADV[t].map(c => [c[0], fits(c, p.adv[c[0]]) ? p.adv[c[0]] : rest[c[0]]])), ...t === 'stamp' && { shape: shapeIn(p.shape || {}) } };
  })]));
}
