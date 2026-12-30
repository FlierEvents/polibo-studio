// WHAT THE PICKERS SHOW. Some explosions and mixers are close relatives. The picker shows
// each family as one button, and a small menu next to it picks the relative. This is only
// about the picker: every relative keeps its own name, controls and sound underneath, so
// saved pictures open as before.
import { MEGA, MINI } from './mixers.js';

// Family: [name on the button, { relative: name in the menu }].
export const BLAST_KIN = {
  drips: ['Drips', { drips: 'Long', melt: 'Even', colordrips: 'New colors', inkrun: 'Ink', negmelt: 'Negative', acid: 'Acid', flipdrips: 'Inside out' }],
  burst: ['Pixel burst', { pixelpop: 'Plain', inverse: 'Inside out' }],
  fade: ['Pixel fade', { dissolve: 'Switch off', negative: 'Negative', dotscreen: 'Printed dots' }],
  strips: ['Sliding strips', { strips: 'Left and right', lift: 'Up and down', interlace: 'Torn video' }],
  crackers: ['Firecracker', { firecracker: 'One bang', chain: 'Chain bang', popcorn: 'Popcorn', fireworks: 'Fireworks', colorburst: 'Color burst' }],
  popart: ['Pop art', { popart: 'Starbursts', bullseye: 'Circles', neon: 'Neon ripples', flowers: 'Flowers', kaboom: 'Kaboom' }],
  rings: ['Big rings', { rings: 'Circles', frames: 'Squares' }],
  prints: ['Double exposure', { exposure: 'Drift', zoomtrail: 'Zoom trail' }],
  fold: ['Paper fold', { foldover: 'Corner', accordion: 'Accordion' }],
  volcano: ['Volcano', { volcano: 'Lava', mushroomcloud: 'Mushroom cloud' }],
  smoke: ['Smoke', { smoke: 'Plumes', smokebomb: 'Smoke bomb' }],
  whirl: ['Whirlpool', { whirlpool: 'Whirlpool', stir: 'Stirred paint' }],
  funhouse: ['Funhouse mirror', { funhouse: 'Smooth', wackybend: 'Rubber' }],
  pull: ['Taffy pull', { taffy: 'Strands', wetglass: 'Wet glass' }]
};
export const BRUSH_KIN = {
  twirl: ['Twirl', { twirl: 'Left', untwirl: 'Right' }],
  magnify: ['Magnify', { bulge: 'Magnify', pinch: 'Pinch' }],
  light: ['Light', { bright: 'Lighter', shade: 'Darker' }]
};
export const PAGE_KIN = {
  magnify: ['Magnify', { fisheye: 'Magnify', pinch: 'Pinch' }],
  mirror: ['Mirror', { mirror: 'Side to side', flip: 'Upside down', four: 'Four ways', corner: 'Folded corner', halls: 'Hall of mirrors' }],
  ripple: ['Ripple', { ripple: 'Waves', rings: 'Water rings', wobble: 'Wobble' }],
  planet: ['Little planet', { planet: 'Rolled up', unroll: 'Unrolled' }],
  blocks: ['Blocks', { blocks: 'Squares', hexes: 'Honeycomb' }],
  cut: ['Cut up', { shuffle: 'Shuffled tiles', slices: 'Slipped slices', tornvideo: 'Torn video' }],
  blur: ['Blur', { soften: 'Soft', glowing: 'Glow', rush: 'Rushing', frosted: 'Frosted glass' }],
  sketch: ['Sketch', { sketch: 'Pencil', inked: 'Inked outlines', hatched: 'Pen hatching' }],
  hue: ['New colors', { hue: 'Shifted', swap: 'Traded' }],
  steps: ['Few shades', { steps: 'Even steps', popcolor: 'Poster' }]
};

export const familyOf = (families, key) => Object.keys(families).find(f => key in families[f][1]);
// One entry per button. A family stands where its first relative was, and offers the one in
// use, else the one last used if it is in this list, else that first relative.
export function folded(keys, families, now, last = {}) {
  const out = [], seen = new Set();
  for (const k of keys) {
    const f = familyOf(families, k); if (!f) { out.push({ key: k }); continue; }
    if (seen.has(f)) continue; seen.add(f);
    out.push({ key: now in families[f][1] ? now : keys.includes(last[f]) ? last[f] : k, label: families[f][0] });
  }
  return out;
}

// The same effect with a brush and on the whole page. These come first in both lists.
export const SHARED = { twirl: 'twist', untwirl: 'twist', bulge: 'fisheye', pinch: 'pinch', ripple: 'ripple', melt: 'drip', blur: 'soften', blocks: 'blocks', crystal: 'crystals', fold: 'mirror', opposite: 'opposite', hue: 'hue', vivid: 'vivid', steps: 'steps', split: 'split', solar: 'solar', heat: 'heat', sketch: 'sketch', dots: 'newsprint' };
const first = (some, all) => [...new Set([...some, ...all])];
// The smear mixer is the Smear tool's Push, so it is not offered twice.
export const BRUSHED = first(Object.keys(SHARED), Object.keys(MINI)).filter(k => k !== 'smear');
export const PAGED = first(Object.values(SHARED), Object.keys(MEGA));
// Changing between brush and whole page keeps the effect if the other side has it, else
// goes back to what was last used there.
export function across(kind, to, last) {
  if (to === 'mega') return SHARED[kind] ?? last ?? 'mirror';
  const same = Object.keys(SHARED).filter(k => SHARED[k] === kind);
  return same.includes(last) ? last : same[0] ?? last ?? 'twirl';
}
