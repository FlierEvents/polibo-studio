// colors.js - color mixing in OKLCH.
//
// OKLCH describes a color as Lightness, Chroma (strength) and Hue (an angle).
// Equal steps LOOK equal, which is not true in RGB or HSL: HSL yellow and HSL
// blue share "lightness 50%" but one is far brighter. So every hue here can use
// the same lightness and still look like one family.
import { clamp, golden, lerp, mod, rng, TAU } from './math.js';

const toLinear = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toSrgb = c => c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

// Hue and chroma are polar coordinates; (a, b) are the same point in x, y form.
export function oklch(L, C, H) {
  return oklab(L, C * Math.cos(H * TAU / 360), C * Math.sin(H * TAU / 360));
}
export function oklab(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ].map(c => Math.round(255 * clamp(toSrgb(clamp(c)))));
}
export function toOklab([r, g, b]) {
  r = toLinear(r / 255); g = toLinear(g / 255); b = toLinear(b / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459945 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
          1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
          0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}

// A 256-step ramp between two colors, mixed in OKLab. Mixing in RGB drags blue
// to yellow through a dull gray; here the lightness moves evenly.
export function ramp(c1, c2) {
  const a = toOklab(c1), b = toOklab(c2), out = new Uint8Array(768);
  for (let i = 0; i < 256; i++)
    out.set(oklab(lerp(a[0], b[0], i / 255), lerp(a[1], b[1], i / 255), lerp(a[2], b[2], i / 255)), i * 3);
  return out;
}

export const hex = ([r, g, b]) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
export const unhex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));

// Named colors the art, starters and patterns use: [lightness, chroma, hue].
const NAMES = {
  clay: [.60, .11, 40], brick: [.52, .12, 28], ochre: [.72, .115, 80], sand: [.85, .05, 85],
  olive: [.58, .085, 115], sage: [.68, .07, 145], moss: [.52, .08, 135], teal: [.60, .075, 195],
  sky: [.78, .06, 230], slate: [.55, .06, 250], navy: [.40, .07, 260], mauve: [.64, .08, 320],
  plum: [.48, .09, 345], rose: [.72, .095, 10], bark: [.45, .06, 55], cream: [.95, .025, 90],
  white: [1, 0, 0], ink: [.22, .008, 270], stone: [.70, .012, 80]
};
// COLOR SETS. A set is a slice of the hue circle plus three rows of lightness and
// chroma. Narrow slices (ocean, sunset) look calm because neighbours share a hue
// family; a full circle looks lively. hues: [first, width] in degrees.
export const SETS = {
  earthy: { hues: [20, 360], L: [.75, .62, .47], c: [.095, .12, .09] },
  bright: { hues: [20, 360], L: [.80, .67, .52], c: [.14, .19, .16] },
  pastel: { hues: [10, 360], L: [.92, .86, .79], c: [.04, .06, .075] },
  neon: { hues: [0, 360], L: [.88, .74, .62], c: [.20, .26, .27] },
  ocean: { hues: [165, 120], L: [.83, .64, .44], c: [.08, .12, .10] },
  sunset: { hues: [-45, 140], L: [.82, .67, .48], c: [.11, .17, .13] },
  forest: { hues: [60, 115], L: [.78, .59, .41], c: [.09, .11, .08] },
  candy: { hues: [290, 130], L: [.86, .74, .62], c: [.09, .15, .19] },
  midnight: { hues: [200, 200], L: [.52, .39, .28], c: [.10, .11, .09] }
};
// A palette can also be rolled with dice. Its name is 'mix-' and a number, and the number
// alone decides the hues, so saving the name saves the whole palette.
export const setOf = name => SETS[name] || around(name) || (/^mix-\d+$/.test(name) ? rolled(+name.slice(4)) : SETS.earthy);
function rolled(n) {
  const r = rng(n * 7919 + 13), L = .74 + .14 * r(), step = .13 + .06 * r(), c = .05 + .14 * r();
  return { hues: [r() * 360, r() < .35 ? 360 : 70 + 150 * r()], L: [L, L - step, L - 2 * step], c: [c * .8, c, c * .85] };
}
// Which hue lies a share t (0 to 1) of the way through a set. Most sets are one slice of the
// circle. One made around a color has a small fan of hues at each of its corners.
const hueAt = (s, t) => { if (!s.turns) return s.hues[0] + t * s.hues[1]; const n = s.turns.length, k = Math.min(n - 1, t * n | 0); return s.turns[k] + ((t * n - k) - .5) * (n === 1 ? 44 : 60 / n); };
// The 36 colors of a palette, without switching to it: that is how it can be shown first.
// Three rows of 12 hues, light to dark. Neighbours alternate in lightness so they are
// easy to tell apart even for people who confuse some hues.
export function paletteOf(name, chroma = 1, light = 0) {
  const s = setOf(name); return Array.from({ length: 36 }, (_, n) => { const row = n / 12 | 0, i = n % 12, L = s.L[row] + (i % 2 ? .025 : -.025); return oklch(clamp(L + (L > .3 && L < .93 ? light : 0)), s.c[row] * chroma, hueAt(s, i / 12)); });
}
let SET = SETS.earthy;
export const C = {};          // filled by tune(): C.clay = [r, g, b]
export const PALETTE = { colors: [], grays: [], skin: [] };

// Rebuild every color from the two color sliders. Objects are changed in place
// so other modules keep their reference.
export function tune(chroma = 1, light = 0, set = 'earthy') {
  SET = setOf(set);
  const mix = (L, c, h) => oklch(clamp(L + (L > .3 && L < .93 ? light : 0)), c * chroma, h);
  // Named colors belong to the earthy set. Any other set moves them: each hue goes the
  // same share of the way round the new slice, and light and strength are stretched to
  // the new rows. Near-grays (cream, ink, white) stay, or eyes and paper would tint.
  const spot = ([L, c, h]) => SET === SETS.earthy || c < .03 ? [L, c, h] : [SET.L[2] + (clamp(L, .4, .85) - .4) / .45 * (SET.L[0] - SET.L[2]), c / .1 * (SET.c[0] + SET.c[1] + SET.c[2]) / 3, hueAt(SET, mod(h - 20, 360) / 360)];
  for (const k in NAMES) C[k] = mix(...spot(NAMES[k]));
  PALETTE.colors = paletteOf(set, chroma, light);
  PALETTE.grays = [0, .22, .38, .52, .66, .78, .89, 1].map(L => oklch(L, 0, 0));
  PALETTE.skin = [[.90, .035, 65], [.84, .055, 62], [.77, .07, 60], [.69, .08, 57],
    [.60, .08, 54], [.50, .072, 50], [.40, .055, 47], [.31, .04, 45]].map(s => oklch(...s));
}
tune();

// Endless well-separated colors: hue walks round the circle by the golden ratio.
export const goldenColor = i => SET === SETS.earthy ? oklch(.62 + .1 * mod(i * .618, 1) - .05, .11, golden(i) * 360)
  : oklch(SET.L[1] + .16 * (mod(i * .618, 1) - .5), SET.c[1], hueAt(SET, golden(i)));

export const shade = (c, k) => c.map(v => clamp(Math.round(v * k), 0, 255));
export const tint = (c, k) => c.map(v => Math.round(lerp(v, 255, k)));

// Join several colors into one 256-step ramp by blending each to the next.
export function ramps(list) {
  const out = new Uint8Array(768), n = list.length - 1, parts = list.slice(1).map((c, i) => ramp(list[i], c));
  for (let i = 0; i < 256; i++) { const x = i / 255 * n, k = Math.min(n - 1, x | 0), j = Math.round((x - k) * 255) * 3; out.set(parts[k].subarray(j, j + 3), i * 3); }
  return out;
}
export const pick = (lut, t) => { const i = clamp(t * 255 | 0, 0, 255) * 3; return [lut[i], lut[i + 1], lut[i + 2]]; };
// Hot metal cooling down: white, yellow, orange, red, ash.
export const HEAT = ramps([[255, 250, 225], [250, 205, 90], [232, 128, 52], [176, 52, 40], [84, 60, 62], [58, 56, 60]]);

// COLOR MODES for painting: a loop of 256 colors to walk round as the brush
// moves. Two-ended ramps go there and back (a, b, a), so the loop has no jump.
// These bring colors of their own and never look at yours, so choosing a color ends them.
export const OWN_COLORS = ['rainbow', 'set', 'surprise', 'place'];
export const COLOR_MODES = { mine: 'My color', rainbow: 'Rainbow', blend: 'My two colors', shades: 'Light and dark', set: 'Through the color set', surprise: 'Surprise stripes', place: 'Rainbow by place' };
export function modeLoop(mode, c1, c2) {
  if (mode === 'blend') return ramps([c1, c2, c1]);
  if (mode === 'shades') return ramps([shade(c1, .45), c1, tint(c1, .7), c1, shade(c1, .45)]);
  if (mode === 'set') return ramps([...PALETTE.colors.slice(12, 24), PALETTE.colors[12]]);
  const out = new Uint8Array(768);
  for (let i = 0; i < 256; i++) out.set(mode === 'surprise' ? goldenColor((i >> 4) * 3 + 1) : oklch(.70, .15, i / 256 * 360), i * 3);
  return out;
}

// THE COLOR PICKER. One square and one slider: hue on the slider, strength across the
// square, lightness up it. A screen cannot show every strength of every hue: strong
// yellow only exists when it is light, strong blue only when it is dark. So "across"
// means a share of the strongest that exists at this height, and the whole square is
// usable. To find that strongest one, halve the search range 12 times (bisection).
function raw(L, C, H) {
  const a = C * Math.cos(H * TAU / 360), b = C * Math.sin(H * TAU / 360), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
}
export function strongest(L, H) { let lo = 0, hi = .4; for (let i = 0; i < 12; i++) { const c = (lo + hi) / 2; if (raw(L, c, H).every(v => v >= -1e-4 && v <= 1.0001)) lo = c; else hi = c; } return lo; }
export const fromPick = ({ h, s, l }) => oklch(l, s * strongest(l, h), h);
// `old` lends its hue to grays, which have none of their own.
export function toPick(c, old) { old ||= { h: 20 }; const [L, a, b] = toOklab(c), C = Math.hypot(a, b), h = C < .006 ? old.h : mod(Math.atan2(b, a) * 360 / TAU, 360), top = strongest(L, h); return { h, l: clamp(L), s: C < .006 || top < 1e-3 ? 0 : clamp(C / top) }; }

// COLORS THAT GO TOGETHER. Hue is an angle, so harmony is geometry. Turning the hue
// while lightness and strength stay the same gives a color of the same family:
//
//        0  yours             opposite      half a turn: the strongest contrast
//       / \                   near opposite the two beside it: contrast, less harsh
//   240 --- 120  a triangle   triangle      three equal parts: lively, balanced
//        |                    neighbors     small turns: calm
//       180  opposite         light and dark  no turn at all
//
// Turning the hue in HSL would not do: its opposite of a mid blue is a glaring yellow, much
// lighter than the blue. Each entry is [name, turn in degrees, change of lightness].
export const MATCHES = {
  opposite: ['Opposite', [['Opposite', 180, 0], ['Light opposite', 180, .16], ['Dark opposite', 180, -.18], ['Lighter', 0, .16], ['Darker', 0, -.18]]],
  near: ['Near opposite', [['Near opposite', 150, 0], ['Near opposite, other side', 210, 0], ['Light near opposite', 150, .16], ['Dark near opposite', 210, -.18], ['Lighter', 0, .16]]],
  triangle: ['Triangle', [['Triangle', 120, 0], ['Triangle, other side', 240, 0], ['Light triangle', 120, .16], ['Dark triangle', 240, -.18], ['Lighter', 0, .16]]],
  square: ['Square', [['Quarter turn', 90, 0], ['Opposite', 180, 0], ['Quarter turn back', 270, 0], ['Lighter', 0, .16], ['Darker', 0, -.18]]],
  neighbors: ['Neighbors', [['Neighbor', 32, 0], ['Neighbor, other side', -32, 0], ['Next neighbor', 64, .08], ['Next neighbor, other side', -64, -.08], ['A dash of opposite', 180, 0]]],
  shades: ['Light and dark', [['Lighter', 0, .14], ['Darker', 0, -.14], ['Much lighter', 0, .28], ['Much darker', 0, -.28], ['Very dark', 0, -.40]]]
};
// The color itself first, then five that go with it. A step that would run into white or
// black goes the other way, and further, so it does not land on another one. Grays have no
// opposite, so they borrow some strength.
export function matches(c, kind = 'opposite') {
  const p = toPick(c), out = [['Yours', c]];
  for (const [name, turn, dl] of (MATCHES[kind] || MATCHES.opposite)[1]) {
    let l = turn ? clamp(p.l, .3, .9) : p.l; if (dl) l = l + dl > .97 || l + dl < .12 ? l - dl * 1.6 : l + dl;
    const at = k => fromPick({ h: p.h + turn, s: turn ? Math.max(p.s, .35) : p.s, l: clamp(k, .06, .99) }); let q = at(l);
    for (let n = 1; n < 12 && out.some(o => distance(o[1], q) < .045); n++) q = at(l + (n % 2 ? 1 : -1) * .06 * Math.ceil(n / 2)); out.push([name, q]);
  }
  return out;
}
export const distance = (a, b) => { const p = toOklab(a), q = toOklab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

// DICE THAT MAKE SENSE. Three random numbers for red, green and blue mostly give muddy
// grays. Roll hue, strength and lightness instead, each within a range that has a feeling.
export const MOODS = { palette: 'From the palette', any: 'Any color', strong: 'Strong', soft: 'Soft', deep: 'Deep', earth: 'Earthy' };
const RANGE = { any: [0, 360, .35, 1, .35, .85], strong: [0, 360, .85, 1, .52, .78], soft: [0, 360, .25, .55, .80, .92], deep: [0, 360, .5, .95, .24, .42], earth: [20, 130, .35, .7, .38, .75] };
export function rollColor(r, mood = 'any', not = null) {
  let c; for (let n = 0; n < 20; n++) {
    if (mood === 'palette' || !RANGE[mood]) c = [...PALETTE.colors[r() * PALETTE.colors.length | 0]]; else { const [h, w, s0, s1, l0, l1] = RANGE[mood]; c = fromPick({ h: h + r() * w, s: lerp(s0, s1, r()), l: lerp(l0, l1, r()) }); }
    if (!not || distance(c, not) > .1) break;
  }
  return c;
}
// A PALETTE AROUND ONE COLOR. Its name holds all it is made of (kind, hue, strength,
// lightness), so like a rolled one it is saved by saving the name.
export const paletteName = (c, kind) => { const [L, a, b] = toOklab(c), C = Math.hypot(a, b); return ['from', MATCHES[kind] ? kind : 'opposite', Math.round(toPick(c).h) % 360, Math.round(C * 1000), Math.round(L * 100)].join('-'); };
const TURNS = { opposite: [0, 180], near: [0, 150, 210], triangle: [0, 120, 240], square: [0, 90, 180, 270], neighbors: [-30, 0, 30], shades: [0] };
function around(name) {
  const m = /^from-(\w+)-(\d+)-(\d+)-(\d+)$/.exec(name); if (!m || !TURNS[m[1]]) return null;
  const h = +m[2], c = clamp(m[3] / 1000, .045, .2), l = clamp(m[4] / 100, .52, .74); return { hues: [h, 360], turns: TURNS[m[1]].map(t => h + t), L: [l + .16, l, l - .17], c: [c * .8, c, c * .85] };
}

// THE MAIN COLORS OF A PICTURE. Sort pixels into coarse bins (16 steps a channel), average
// each bin, and take the fullest first. Skip any that looks like one already taken, or
// ten shades of the same sky would fill the list.
export function mainColors(data, n = 12) {
  const bins = new Map(), step = Math.max(1, data.length / 4 / 60000 | 0) * 4;
  for (let i = 0; i < data.length; i += step) { if (data[i + 3] < 200) continue; const k = (data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | data[i + 2] >> 4, b = bins.get(k); if (b) { b[0]++; b[1] += data[i]; b[2] += data[i + 1]; b[3] += data[i + 2]; } else bins.set(k, [1, data[i], data[i + 1], data[i + 2]]); }
  const out = [], labs = [];
  for (const [m, r, g, b] of [...bins.values()].sort((a, b) => b[0] - a[0])) { const c = [r, g, b].map(v => Math.round(v / m)), q = toOklab(c); if (labs.some(o => Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < .07)) continue; out.push(c); labs.push(q); if (out.length === n) break; }
  return out;
}
