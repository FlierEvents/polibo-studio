// recipes.js - turns one game event into a list of sounds to make. Still no
// browser: each entry only says which model to run, with what numbers, how loud
// and when. sound.js plays the list, and the tests measure it in Node.
//
// A recipe is one main sound that says what a thing is made of, plus at most a few
// quiet layers. Strength never changes the note, only the touch.
import { golden, lerp, rng } from './math.js';
import { toOklab } from './colors.js';
import { chirp, MATERIALS, pluck, rattle, rubble, strike, touch, wallPitch } from './synth.js';
import { detune, nearest, note, SCALES, stairs } from './tuning.js';
import { kick, tom } from './drums.js';

const MODELS = { strike, pluck, chirp, rubble, kick, tom };
export const render = (v, rate) => MODELS[v.model]({ rate, ...v.args });

// HARD-HIT SPEEDS, in page units a second (the page is 480 units tall). touch()
// divides by these. A quick flick of the hand crosses the page three or four times
// a second; a demo stroke runs at about 700. The shock wave of an explosion with
// normal settings runs at 620, and a piece falling down the whole page lands at 800.
export const HARD = { hand: 1600, blast: 900, land: 800, piece: 200 };

// EVERY COLOR HAS A NOTE. The hue circle is cut into 12 slices, the same 12 as the
// palette's columns, and each slice is one step of the scale. Grays sit below them,
// darkest lowest. Light and dark versions of a hue share its note on purpose: the
// ear learns "teal", not one exact teal.
export function colorStep([r, g, b]) {
  const [L, A, B] = toOklab([r, g, b]);
  if (Math.hypot(A, B) < .03) return -8 + Math.round(L * 4);
  const hue = (Math.atan2(B, A) * 180 / Math.PI + 360 + 360 - 5) % 360;
  return Math.floor(hue / 30) - 3;
}

// What each explosion is made of, and how its pieces sound when they leave:
// bits = struck pieces, slide = grit, chips = little electronic chirps.
const BLASTS = {
  firecracker: ['clay', 'bits'], rings: ['metal', 'bits'], bullseye: ['glass', 'bits'], colorburst: ['glass', 'bits'], fireworks: ['clay', 'bits'], splats: ['clay', 'slide'], sunburst: ['wood', 'slide'], strips: ['wood', 'slide'],
  flyout: ['glass', 'bits'], chain: ['clay', 'bits'], glass: ['glass', 'bits'], popcorn: ['wood', 'bits'], bricks: ['clay', 'bits'], confetti: ['wood', 'bits'], apart: ['wood', 'slide'], flip: ['wood', 'bits'], melt: ['clay', 'slide'], popart: ['wood', 'bits'],
  neon: ['glass', 'chips'], flowers: ['wood', 'bits'], poppers: ['wood', 'bits'], volcano: ['clay', 'slide'], frames: ['wood', 'bits'], checker: ['wood', 'bits'], diamonds: ['glass', 'bits'], lift: ['wood', 'slide'], vacuum: ['metal', 'slide'], bounce: ['wood', 'bits'],
  pixelpop: ['metal', 'chips'], dissolve: ['metal', 'chips'], pixelrain: ['metal', 'chips'], pixeldrips: ['metal', 'chips'], mosaic: ['metal', 'chips'], glitch: ['metal', 'chips'],
  inverse: ['metal', 'chips'], plates: ['wood', 'chips'], trails: ['glass', 'chips'], interlace: ['metal', 'slide'], negative: ['glass', 'chips'], dotscreen: ['clay', 'chips'], blocksmear: ['metal', 'slide'],
  drips: ['clay', 'slide'], colordrips: ['glass', 'slide'], inkrun: ['clay', 'slide'], negmelt: ['glass', 'slide'], acid: ['glass', 'slide'], slump: ['clay', 'slide'], windmelt: ['wood', 'slide'], stir: ['wood', 'slide'], lava: ['clay', 'slide'], bleed: ['clay', 'slide'], exposure: ['glass', 'slide'], zoomtrail: ['glass', 'slide'], liquify: ['clay', 'slide'], flipdrips: ['glass', 'slide'], smoke: ['wood', 'slide'], marbling: ['clay', 'slide'], whirlpool: ['clay', 'slide'], ripples: ['glass', 'slide'], taffy: ['clay', 'slide'], tunnel: ['glass', 'slide'], bubbles: ['glass', 'slide'], funhouse: ['metal', 'slide'], wetglass: ['glass', 'slide'], hotwax: ['clay', 'slide'],
  colorrays: ['metal', 'chips'], shockrings: ['metal', 'chips'], zigzag: ['glass', 'chips'], kaboom: ['wood', 'bits'], smokebomb: ['clay', 'slide'], mushroomcloud: ['clay', 'slide'], rubble: ['clay', 'bits'], accordion: ['wood', 'chips'], foldover: ['wood', 'slide'], wackybend: ['metal', 'slide']
};
export const blastSound = mode => BLASTS[mode] || ['clay', 'bits'];
// What a tool feels like on paper: [material of the first touch, brightness of the rub].
const RUBS = { pencil: ['wood', 1.5], marker: ['wood', .45], chalk: ['clay', 1.8], crayon: ['clay', .9], brush: ['wood', .4], spray: ['metal', 2.4], erase: ['clay', .7], mix: ['wood', .3], smear: ['clay', .22], clone: ['wood', .8], cut: ['metal', 1.8] };

// env = { scale: 'dorian', set: settings, rand }
export function recipe(e, env) {
  const make = RECIPES[e.type]; if (!make) return [];
  const { scale, set } = env, rand = env.rand || Math.random, out = [], fm = set.fm;
  // Every pitched sound passes through here: find the nearest note, then be a
  // little off it. `at` below is time in seconds, as in the list sound.js plays.
  const step = s => note(scale, s) * detune(s, Math.min(5, set.detune), rand), snap = f => step(nearest(scale, f));
  const add = (model, level, at, args) => { if (level > .0015) out.push({ model, level, at, args }); };
  // The hollow body is tuned to the scale as well: the notes nearest to a small guitar's own.
  const box = [112, 200, 395].map(f => note(scale, nearest(scale, f)));
  const k = {
    ...env, rand, step, snap, near: f => nearest(scale, f), chord: SCALES[scale].chord,
    strike: (level, freq, a = {}, at = 0) => add('strike', level, at, { ...a, freq, material: MATERIALS[set.material] ? set.material : a.material || 'wood', ring: (a.ring ?? 1) * set.ring, bright: (a.bright ?? 1) * set.hard, body: (a.body ?? 0) * set.body, box }),
    // BALANCE. Strings are quiet for the height of their peaks, so they get 2.4 times
    // as much. Chirps follow the FM setting in both loudness and color.
    pluck: (level, freq, a = {}, at = 0) => add('pluck', level * 2.4, at, { ...a, freq, ring: set.ring, bright: (a.bright ?? 1) * set.hard, body: (a.body ?? 1) * set.body, box, seed: rand() * 1e9 | 0 }),
    chirp: (level, from, to, a = {}, at = 0) => fm && add('chirp', level * 1.8 * Math.min(1, 1.5 * fm), at, { ...a, path: stairs(scale, from, to).map(f => f * from / note(scale, nearest(scale, from))),      // the whole sweep is as far out of tune as its first note
      index: (a.index ?? 2) * fm }),
    drum: (kind, level, freq, a = {}, at = 0) => add(kind, level, at, { freq, ...a, bright: (a.bright ?? 1) * set.hard }),
    rubble: (level, seconds, bright, at = 0) => add('rubble', level, at, { seconds, bright: bright * set.hard, seed: rand() * 1e9 | 0 })
  };
  make(e, k); return out;
}

// --- the shared recipes, by feel ---
function contact(k, t, freq, { material = 'wood', at = .5, loose = false, masonry = false, quiet = 1 } = {}) {
  const { power, loud, full, slam } = t;
  k.strike((.08 + .5 * loud) * quiet, freq, { material, at, speed: power, bright: .35 + .65 * full + .8 * slam, body: .3 + .7 * full + .5 * slam, ring: .6 + .4 * full, bend: .015 * slam });
  if (slam > 0) {
    k.chirp(.07 * slam * quiet, k.snap(5.3 * freq), k.snap(4.6 * freq), { seconds: .1 + .1 * slam, ratio: 2, index: 3 });
    k.strike(.3 * slam * quiet, k.snap(62), { material: 'wood', speed: 1, ring: .6 });
    if (masonry) k.rubble(.16 * slam * quiet, .12 + .2 * slam, 1, .012);
  }
  if (loose && full > .3) for (const h of rattle(.05 + .05 * power, .62, 3 + Math.round(2 * k.rand()))) k.strike(.3 * loud * h.strength * quiet, freq, { material, at: k.rand(), speed: power * h.strength, ring: .5 }, h.at);
}
function reveal(k, t, step, { material = 'wood', quiet = 1 } = {}) {
  const f = k.step(step), { power, loud, tap, full, slam } = t;
  k.strike((.2 + .34 * loud) * quiet, f, { material, at: .12 + .2 * tap, speed: power, bright: .4 + .6 * full + .7 * slam, ring: .8 + .4 * full, bend: .01 * slam });
  const hi = k.snap(2 * f); k.chirp((.03 + .05 * full) * quiet, hi, hi, { seconds: .3 + .5 * full, ratio: 3, index: .3 + 1.2 * full + 1.6 * slam });
  if (slam > 0) { k.pluck(.12 * slam * quiet, hi, { seconds: .9, bright: 1.8 }, .02); const top = k.snap(3 * f); k.chirp(.03 * slam * quiet, top, top, { seconds: .35, ratio: 4, index: 1 }, .03); }
}
function success(k, t, step, { quiet = 1, breaks = false } = {}) {
  const { power, loud, full, slam } = t, n = 3 + Math.round(2 * slam), first = k.step(step);
  for (let i = 0, at = 0; i < n; i++) {
    k.pluck((.2 + .16 * loud) * quiet, i ? k.step(step + k.chord[i]) : first, { seconds: 1.1 + .7 * full, bright: .5 + .6 * full + .7 * slam, at: .38 - .24 * full }, at);
    at += (.13 - .085 * full) * (.9 + .2 * k.rand());
  }
  // A twin of the first string, detuned on its own. Two strings f1 and f2 swell and
  // fade against each other |f1 - f2| times a second: the shimmer of a 12-string.
  k.pluck(.14 * quiet, k.step(step), { seconds: 1.4, bright: .8 }, .008);
  if (breaks) k.rubble(.12 + .26 * loud, .3 + .3 * power, .6 + .8 * power);
  if (slam > 0) k.strike(.3 * slam * quiet, k.snap(65), { material: 'wood', speed: 1, ring: .6 });
}
function switchOn(k, t, on = true, quiet = 1) {
  const { power, loud } = t, a = on ? 620 * (1 + .3 * power) : 1200 * (1 + .3 * power), b = on ? 1300 * (1 + .5 * power) : 560 * (1 + .5 * power);
  k.chirp((.09 + .06 * loud) * quiet, k.snap(a), k.snap(b), { seconds: .12 - .05 * power, ratio: 2, index: 1 + 1.8 * power });
  k.strike((.08 + .12 * loud) * quiet, k.snap(330), { speed: power, ring: .4 });
}
function place(k, t, quiet = 1) {
  const { power, loud } = t; k.strike((.55 + .2 * loud) * quiet, k.snap(73), { speed: .5 + power / 2, body: 1.5 });
  for (const h of rattle(.09 + .06 * power, .55, 3)) k.strike(.3 * h.strength * quiet, k.snap(92), { speed: power * h.strength }, h.at);
}
function strain(k, t, at = 0) { const j = () => .88 + .24 * k.rand(), { power, loud } = t; k.chirp(.1 + .08 * loud, k.snap(190 * j()), k.snap(290 * j()), { seconds: .18 - .1 * power, ratio: 1, index: 3 + 3 * power, flutter: .015 }, at); }
function shove(k, t) { const { power, loud, full, slam } = t; k.strike(.24 + .28 * loud, k.snap(98), { speed: power, bright: .5 + full, bend: .015 * slam, body: .5 }); k.rubble(.12 + .14 * loud, .2 - .07 * power, .5 + power); }
function door(k, t, open) {
  const { power, loud } = t; k.strike(.16 + .11 * loud, k.snap(open ? 196 : 147), { speed: .25 + power / 2, body: .6 });
  if (open) k.chirp(.15, k.snap(170), k.snap(380 + 160 * power), { seconds: .26 - .08 * power, ratio: .5, index: 2 + 2 * power }); else k.chirp(.13, k.snap(380), k.snap(150), { seconds: .2, ratio: .5, index: 3 });
}
function breaks(k, t, material, quiet = 1) {
  const { power, loud, slam } = t;
  k.strike((.3 + .3 * loud) * quiet, k.snap(150), { material, speed: power, bend: .015 * slam, body: .5 });
  k.rubble((.25 + .3 * loud) * quiet, .3 + .45 * power, .6 + .9 * power);
}
const calls = (k, t, n, quiet = 1) => { for (let i = 0; i < n; i++) k.chirp(.16 * quiet, k.snap(1500 + 250 * i), k.snap(2700 + 300 * i), { seconds: .08 - .03 * t.power, ratio: 1, index: 1.2, flutter: .015 }, i * (.1 - .035 * t.power)); };

const EVEN = touch(.4, 1);            // for events that have no speed, such as a click
// WHERE THE PAGE WAS TOUCHED, as a place on the struck bar. A bar has a still point
// a quarter of the way in, where its main note is silent. Real, but a paint box
// that goes quiet at one height feels broken. So the page's height covers only the
// middle quarter of the bar: overtones come and go, the note always speaks.
const spot = at => .38 + .24 * (at ?? .5);
const by = (speed, hard = HARD.hand) => touch(speed || 0, hard);

// --- this game's events ---
const RECIPES = {
  // First touch of a tool: the color's note, on what the tool is made of. A bigger
  // brush is a heavier hand.
  touch: (e, k) => contact(k, touch(.12 + .05 * Math.min(6, e.size), 1), k.step(colorStep(e.color)), { material: RUBS[e.what]?.[0], at: spot(e.at), quiet: .5 }),
  // RUBBING. New here: a brush on paper is grit, a little at a time, brighter and
  // louder with speed. It is the sound heard most, so it stays the quietest.
  rub: (e, k) => { const t = by(e.speed), b = RUBS[e.what]?.[1] ?? .8; k.rubble((.05 + .3 * t.loud) * (b < .5 ? 1.7 : 1), .2 - .06 * t.power, b * (.6 + .8 * t.power)); },
  bounce: (e, k) => contact(k, by(e.speed), k.snap(wallPitch(e.i)), { material: 'clay', at: spot(e.at), masonry: true, loose: true }),
  land: (e, k) => contact(k, by(e.speed, HARD.land), k.snap(e.big ? 150 : 262), { material: e.material || 'wood', at: spot(k.rand()), quiet: .6 }),
  dry: (e, k) => e.move === 'rise' ? k.chirp(.05, k.snap(900), k.snap(1700), { seconds: .05, ratio: 1, index: .8 }) : e.move === 'pop' ? k.pluck(.13, k.step(e.i % 10), { seconds: .7, bright: .8 }) : contact(k, touch(.2, 1), k.snap(330), { at: spot(k.rand()), quiet: .5 }),
  creature: (e, k) => e.move === 'hop' ? k.chirp(.09, k.snap(240), k.snap(420), { seconds: .1, ratio: .5, index: 2.4, flutter: .02 }) : calls(k, touch(.4, 1), 1 + Math.round(k.rand()), .45),
  drip: (e, k) => k.chirp(.05, k.snap(620), k.snap(1300), { seconds: .06, ratio: 1, index: .5 }),
  spray: (e, k) => k.strike(.09 + .05 * k.rand(), k.step(2 + (e.i % 7)), { material: e.what === 'balls' || e.what === 'marbles' ? 'glass' : e.what === 'rings' ? 'metal' : 'wood', at: k.rand(), speed: .25, ring: .4 }),
  stamp: (e, k) => { const t = touch(.18 + .5 * e.size + .3 * by(e.speed).power, 1); contact(k, t, k.step(e.i % 9 - 2), { at: spot(e.at), quiet: .65 }); k.rubble(.05 + .06 * t.loud, .07, .5); },
  letter: (e, k) => reveal(k, EVEN, e.i % 13 - 2),
  corner: (e, k) => k.strike(.16, k.step(e.i), { at: .12, speed: .35, ring: .6 }),
  color: (e, k) => reveal(k, EVEN, colorStep(e.color), { quiet: .7 }),
  pick: (e, k) => reveal(k, touch(.25 + .4 * (e.size || 0), 1), e.i % 9 - 2),
  // Pouring: the bigger the area, the firmer the touch.
  fill: (e, k) => { const t = touch(.16 + .7 * Math.sqrt(e.size), 1); reveal(k, t, colorStep(e.color)); k.chirp(.05, k.snap(170), k.snap(300), { seconds: .16 + .3 * t.power, ratio: .5, index: 2 }); },
  // Coloring-page areas climb a chord, so finishing a page builds to its end.
  region: (e, k) => success(k, touch(.2 + .5 * e.done / e.total, 1), colorStep(e.color), { quiet: .95 }),
  won: (e, k) => k.chord.forEach((c, i) => { const f = k.step(c), at = .3 + i * .09; k.pluck(.24, f, { seconds: 1.8, bright: .9 }, at); const s = k.near(4 * f); k.chirp(.05, k.step(s), k.step(s + 1), { seconds: .09, ratio: 1, index: 1 }, at + .04); }),
  place: (e, k) => place(k, touch(.15 + .5 * (e.size || .3) + .5 * by(e.speed).power, 1), .38),
  mega: (e, k) => { const t = touch(.25 + .2 * e.strength, 1); strain(k, t); strain(k, t, .09); k.rubble(.12 + .1 * t.loud, .3, .7, .05); },
  shove: (e, k) => shove(k, touch(.55, 1)),
  trash: (e, k) => breaks(k, touch(.3, 1), 'wood', .6),
  snip: (e, k) => { [0, .085].forEach((at, i) => k.strike(.16, k.snap(i ? 784 : 660), { material: 'metal', at: .15, speed: .5, ring: .1 }, at)); k.rubble(.1, .14, 2, .02); },
  door: (e, k) => door(k, EVEN, e.open),
  switch: (e, k) => switchOn(k, EVEN, e.on, .6),
  // Tools each have a step of their own, so the ear learns the toolbox.
  tool: (e, k) => { reveal(k, touch(.3, 1), e.i % 10 - 2, { quiet: .6 }); },
  nothing: (e, k) => { const { power, loud } = EVEN; k.chirp(.05 + .05 * loud, k.snap(760 + 260 * power), k.snap(520 - 160 * power), { seconds: .09 + .07 * power, ratio: 1, index: 1 }, .02); },

  // --- explosions ---
  blast: (e, k) => {
    const t = by(e.speed, HARD.blast), [material, how] = blastSound(e.mode); breaks(k, t, material);
    if (t.slam > 0) k.strike(.3 * t.slam, k.snap(62), { material: 'wood', speed: 1, ring: .6 });
    if (how === 'chips') k.chirp(.12, k.snap(1300), k.snap(160), { seconds: .3, ratio: 2, index: 5 });
  },
  // Pieces that left since the last report, as one hit. Big ones sound lower:
  // the pitch of a struck object falls as its size grows.
  shards: (e, k) => {
    const [material, how] = blastSound(e.mode), t = by(e.speed, HARD.piece), many = Math.min(1, .35 + .13 * Math.sqrt(e.count)), f = Math.min(1500, Math.max(180, 5200 / Math.max(3, e.size)));
    if (how === 'slide') return k.rubble((.08 + .1 * t.loud) * many, .22, .5 + .5 * t.power);
    if (how === 'chips') { const a = k.near(330 + 700 * k.rand()); return k.chirp(.09 * many, k.step(a), k.step(a - 2), { seconds: .06, ratio: 2, index: 3 }); }
    k.strike(.26 * many * (.5 + .5 * t.loud), k.snap(f * lerp(.75, 1.35, k.rand())), { material, at: k.rand(), speed: .25 + .5 * t.power, ring: .5 });
    if (e.count > 4) k.strike(.13 * many, k.snap(f * lerp(1, 1.8, k.rand())), { material, at: k.rand(), speed: .4, ring: .4 }, .02 + .03 * k.rand());
  },
  sparks: (e, k) => k.chirp(.07 * Math.min(1, .4 + .1 * e.count), k.snap(1500 + 900 * k.rand()), k.snap(2300 + 900 * k.rand()), { seconds: .06, ratio: 1, index: 1.2, flutter: .015 }),
  bloom: (e, k) => k.pluck(.15, k.step(e.color ? colorStep(e.color) + 3 : 5), { seconds: 1.1, bright: 1.1 }),
  // Freezing is the best trick here, so it gets the strum. The further the pieces
  // have flown, the fuller it is. A glass touch on top says "held still".
  freeze: (e, k) => { success(k, touch(.25 + .6 * e.far, 1), 0); k.strike(.12, k.snap(1046), { material: 'glass', at: .2, speed: .5, ring: .5 }); },
  resume: (e, k) => { strain(k, touch(.6, 1)); breaks(k, touch(.4, 1), blastSound(e.mode)[0], .6); },
  gone: (e, k) => { const { power } = by(e.speed, HARD.blast), sink = ['melt', 'drips', 'inkrun', 'negmelt', 'acid', 'slump', 'vacuum', 'pixelrain', 'pixeldrips', 'colordrips', 'volcano'].includes(e.mode); k.chirp(.27, k.snap(620 + 560 * power), k.snap(55), { seconds: .9 - .3 * power, ratio: sink ? .5 : 1, index: 1.8 + 1.6 * power, flutter: sink ? .025 : .015 }); },
  hop: (e, k) => contact(k, touch(.22, 1), k.step(e.i % 6), { at: spot(k.rand()), quiet: .5 }),
  swing: (e, k) => k.strike(.2, k.snap(98), { speed: .4, body: 1 }),
  // What the settings panel plays: eight notes from soft to hard, a chord, a chirp.
  sample: (e, k) => {
    for (let i = 0; i < 8; i++) { const t = touch((i + 1) / 8, 1); k.strike(.2 + .34 * t.loud, k.step(i), { at: .2, speed: t.power, bright: .4 + .6 * t.full + .7 * t.slam, body: .3 + .7 * t.full, bend: .02 * t.slam }, i * .13); }
    [0, 1, 2].forEach(i => k.pluck(.26, k.step(k.chord[i]), { seconds: 1.4, bright: .9 }, 1.15 + i * .06)); k.chirp(.12, k.snap(900), k.snap(1800), { seconds: .12, ratio: 2, index: 2 }, 1.75);
  }
};
export const EVENTS = Object.keys(RECIPES);

// --- the sound that belongs to a picture ---
// Chosen by the player in the Library and looped while the picture plays. Same
// models, same scale, same room. Each entry is [seconds per beat, beat => sounds].
const seq = (list, i) => list[i % list.length];
export const TUNES = { none: 'No sound', box: 'Music box', march: 'Little march', rain: 'Rain on a roof', night: 'Night crickets', heart: 'Heartbeat', space: 'Outer space' };
const TUNE = {
  box: [.24, (k, i) => { const s = seq([5, 7, 9, 10, 9, 7, 6, 8, 10, 11, 10, 8, 4, 6, 8, 9, 8, 6, 5, 7, 10, 12, null, null], i); if (s !== null) k.strike(.13, k.step(s), { material: 'metal', at: .15, speed: .3, ring: .5 }); }],
  march: [.28, (k, i) => { const s = seq([0, 0, 3, 3, 4, 4, 3, null, 2, 2, 1, 1, 1, 1, 0, null], i); if (s !== null) k.strike(.2, k.step(s), { at: .2, speed: .4, body: .6 }); if (i % 2 === 0) k.drum('kick', .27, k.snap(98), { variant: i / 2 % 3 }); }],
  rain: [.16, (k, i) => { k.rubble(.07, .3, 1.6); if (golden(i * 5) > .55) k.strike(.05 + .06 * golden(i), k.step(6 + Math.floor(8 * golden(i * 3))), { material: 'glass', at: golden(i * 7), speed: .15, ring: .2 }); }],
  night: [.22, (k, i) => { if (i % 6 < 3) for (let n = 0; n < 3; n++) { const f = k.snap(3100); k.chirp(.035, f, f, { seconds: .03, ratio: 1, index: .4 }, n * .045); } if (i % 23 === 11) k.pluck(.08, k.step(seq([-5, -3, -4], i)), { seconds: 1.8, bright: .5 }); }],
  heart: [.21, (k, i) => { if (i % 5 < 2) k.drum('tom', i % 5 ? .78 : 1, k.snap(65), { bright: .5, variant: i % 5 }); }],
  space: [1.1, (k, i) => { const s = seq([0, 5, 2, 7, 9, 4, 8, 1], i), f = k.step(s); k.chirp(.07, f, f, { seconds: 2.4, ratio: .5, index: 1.6 }); if (i % 3 === 0) k.pluck(.1, k.step(s - 5), { seconds: 2, bright: .4 }); }]
};
export function tuneBeat(id, i, env) {
  const t = TUNE[id]; if (!t) return null; let list;
  RECIPES._beat = (e, k) => t[1](k, i); list = recipe({ type: '_beat' }, { ...env, rand: rng(i * 7919 + 13) }); delete RECIPES._beat;      // the seed keeps every loop alike
  // OPENS BRIGHT, MELLOWS. Struck and plucked notes of a tune go through a filter that closes
  // (see sound.js), as a real string loses its edge while it rings.
  for (const v of list) if ((v.model === 'strike' || v.model === 'pluck') && v.args.freq > 90) v.mellow = v.args.freq;
  return { seconds: t[0], list };
}
