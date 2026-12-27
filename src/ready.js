// ready.js - ready-made presets: a few named setups for every explosion and every effect.
// Each one lists only the controls that differ from normal; the rest are put back to normal,
// so a preset looks the same whatever you had before. To add one, add a line here. The menu,
// the dice and the tests pick it up.
import { ADV } from './config.js';
import { WHOLE } from './liquid.js';
import { normalOf } from './blast.js';

export const BLASTS = {
  firecracker: { 'Splinter storm': { shape: 'splinters', force: 1.8, pieces: 1.6, spin: 2 }, 'Slow moon': { force: .7, gravity: -.8, life: 2.2, spin: .5 }, 'Rainbow shards': { color: 'rainbow', border: 2, shape: 'chunks' } },
  rings: { 'Spinning plates': { swirl: .6, border: 2 }, 'Fine ripples': { pieces: 2.4, border: 0 }, 'Negative rings': { recolor: 'negative', along: 'yes', border: 1.5 } },
  bullseye: { 'Stained glass': { glass: 'tint', glassBy: .7, feather: 0 }, 'Soft focus': { feather: .8, edge: 'blur', glass: 'gray' }, 'Paint cans': { glass: 'paint', feather: 0, color: 'rainbow' } },
  colorburst: { 'Heat wave': { color: 'heat', force: 1.5, wave: .6 }, 'Crumbled chalk': { shape: 'crumbs', weave: 'speckle', tint: .5, grow: -.3 }, 'Two-tone': { color: 'blend', shape: 'wedges', border: 2 } },
  fireworks: { 'Grand finale': { pieces: 2, force: 1.6, color: 'rainbow' }, 'Night sky': { behind: 'black', color: 'heat', life: 1.6 }, 'Falling up': { gravity: -1.6, vspeed: .6, spin: 2 } },
  splats: { 'Watercolor': { feather: .9, glass: 'tint', glassBy: .5 }, 'Wet paint': { glass: 'paint', feather: 0, border: 2 }, 'Photo negative': { glass: 'negative', featherVary: 1, feather: .4 } },
  sunburst: { 'Pinwheel': { swirl: .8, border: 2 }, 'Thin rays': { pieces: 2.4, color: 'bands', tint: .5 }, 'Slow slices': { force: .5, life: 2.4, vtime: .5 } },
  strips: { 'Venetian blinds': { turn: 90, pieces: 1.8 }, 'Diagonal rush': { turn: 35, force: 2, vspeed: .6 }, 'Candy stripes': { color: 'set', weave: 'stripes', tint: .7 } },
  flyout: { 'In your face': { force: 2.2, grow: 1.2, pieces: .6 }, 'Tumbling wreck': { spin: 3.5, vturn: .8, shape: 'chunks' }, 'Ghost shards': { meet: 'show', by: .5, border: 0 } },
  chain: { 'Demolition': { force: 2, shape: 'chunks', gravity: 1 }, 'Confetti cannons': { color: 'set', shape: 'crumbs', pieces: 1.8 }, 'Slow fuse': { wave: .4, life: 2, force: .7 } },
  glass: { 'Safety glass': { shape: 'crumbs', pieces: 2.2, border: .5 }, 'Church window': { color: 'set', tint: .6, border: 4 }, 'Weightless': { gravity: -.9, life: 2.4, force: .5 } },
  popcorn: { 'Kettle corn': { round: .25, grow: .8, vsize: .7 }, 'Caramel': { recolor: 'duo', recolorBy: .7, round: .2 }, 'Burnt batch': { color: 'shadow', behind: 'black', force: 1.6 } },
  bricks: { 'Wrecking ball': { force: 2.4, spin: 2, vspeed: .6 }, 'Toy blocks': { color: 'set', border: 3, pieces: .5, round: .15 }, 'Zero gravity': { gravity: -1, life: 2.4, spin: .5 } },
  confetti: { 'Birthday': { color: 'rainbow', tint: 1, border: 0 }, 'Blizzard': { wind: .9, pieces: 1.8, vspeed: .5 }, 'Big paper': { pieces: .4, weave: 'stripes', spin: 2.5 } },
  apart: { 'Wide open': { force: 2, border: 2 }, 'Twisted plan': { swirl: .4, vturn: .4 }, 'Blueprint': { recolor: 'duo', border: 3, force: 1.4 } },
  flip: { 'Disco floor': { color: 'rainbow', border: 2, pieces: 1.8 }, 'Diamond tiles': { turn: 45, color: 'blend' }, 'Slow dominoes': { wave: .35, life: 1.6, pieces: .6 } },
  melt: { 'Candle': { force: .6, life: 2, border: 0 }, 'Sideways slide': { turn: 90, force: 1.5 }, 'Neon run': { recolor: 'shift', along: 'yes', hueBy: 200 } },
  popart: { 'Comic book': { glass: 'poster', levels: 2, feather: 0, border: 4 }, 'Soft stars': { feather: .8, edge: 'fade', glass: 'shift' }, 'Dotted stars': { feather: .6, edge: 'dots', glass: 'duo' } },
  neon: { 'Sign shop': { behind: 'black', glass: 'paint', color: 'rainbow', feather: 0 }, 'Haze': { feather: 1, edge: 'blur', glassBy: .6 }, 'Negative waves': { glass: 'negative', wave: .5 } },
  flowers: { 'Pressed flowers': { glass: 'gray', feather: .1, border: 2 }, 'Meadow': { glass: 'paint', color: 'set', feather: 0 }, 'Dream garden': { feather: .9, glass: 'cycle', hueBy: 160 } },
  poppers: { 'Party bus': { color: 'rainbow', force: 1.6, pieces: 1.8 }, 'Streamers': { shape: 'splinters', spin: 3, wind: .4 }, 'Gold rush': { color: 'heat', tint: 1, gravity: .6 } },
  volcano: { 'Big eruption': { force: 2.2, pieces: 1.8, vspeed: .5 }, 'Ash cloud': { color: 'shadow', gravity: -.7, life: 2, wind: .4 }, 'Cartoon lava': { border: 4, pieces: .6, round: .25 } },
  frames: { 'Tilted gallery': { turn: 30, border: 3 }, 'Rotating frames': { swirl: .5, swirlFar: .5 }, 'Few shades': { recolor: 'poster', levels: 2, border: 1.5 } },
  checker: { 'Harlequin': { turn: 45, color: 'blend', tint: .6 }, 'Bathroom tile': { pieces: 2.4, border: 1, round: .1 }, 'Giant squares': { pieces: .3, recolor: 'negative', recolorBy: .6 } },
  diamonds: { 'Jewel box': { color: 'set', weave: 'checks', border: 2 }, 'Glitter': { pieces: 2.5, vtime: .8, vshade: .6 }, 'Square cut': { turn: 45, force: 1.4, grow: .5 } },
  lift: { 'Piano keys': { pieces: .5, recolor: 'gray', border: 3 }, 'Equalizer': { pieces: 2, vspeed: .9, color: 'rainbow', tint: .5 }, 'Left and right': { turn: 90, force: 1.4 } },
  vacuum: { 'Drain': { swirl: 1.5, swirlFar: .4 }, 'Black hole': { behind: 'black', force: 1.8, swirl: .7 }, 'Dust': { shape: 'crumbs', pieces: 2, grow: -.4 } },
  bounce: { 'Rubber balls': { round: .25, force: 1.7, shape: 'chunks' }, 'Heavy stones': { gravity: 1.6, border: 3, weave: 'speckle' }, 'Jelly beans': { color: 'set', round: .25, tint: .8, pieces: 1.6 } },
  pixelpop: { 'Big blocks': { detail: .4, mixed: .6 }, 'Pixel dust': { detail: 2.5, skin: 'rough', grow: -.3 }, 'Pocket console': { look: 'four', skin: 'off', detail: .8 } },
  dissolve: { 'Newspaper': { order: 'dots', look: 'two', detail: .7 }, 'Woven fade': { order: 'cross', skin: 'cross', detail: .6 }, 'Sandstorm': { order: 'rough', detail: 2.5, wind: .6 } },
  pixelrain: { 'Downpour': { force: 2, wind: .5, detail: 1.8 }, 'Rising steam': { turn: 180, jerk: .5, vspeed: .4 }, 'Green screen': { look: 'four', behind: 'black', jerk: 2 } },
  mosaic: { 'Roman floor': { color: 'heat', tint: .35, border: 2, detail: .6 }, 'Fine tiles': { detail: 2.2, skin: 'fine' }, 'Spiral tiles': { swirl: .7, detail: .7 } },
  glitch: { 'Bad signal': { force: 2, scan: .4, jerk: 2.5 }, 'Lost colors': { recolor: 'trade', detail: .6 }, 'Tape stop': { turn: 90, jerk: .4, life: 2 } },
  inverse: { 'Huge windows': { detail: .35, skin: 'off' }, 'Burnt edges': { meet: 'multiply', color: 'heat', tint: .5 }, 'Static': { detail: 2.6, skin: 'rough', mixed: .8 } },
  plates: { 'Misprint': { force: .4, skinCell: 1, detail: .7 }, 'Riso print': { look: 'eight', skin: 'dots', force: .8 }, 'Tilted press': { turn: 30, meet: 'darken', detail: .6 } },
  trails: { 'Long exposure': { life: 2, by: .6, skin: 'off' }, 'Light trails': { meet: 'screen', echo: 'no', behind: 'black' }, 'Giant echoes': { detail: .4, force: 1.8 } },
  interlace: { 'Thick tape': { detail: .3, scan: .3 }, 'Upright tear': { turn: 90, detail: .6 }, 'Clean cut': { meet: 'normal', skin: 'off', force: 1.8 } },
  negative: { 'Darkroom': { recolor: 'gray', detail: .6, order: 'even' }, 'Checked film': { order: 'usual', detail: .35, skin: 'off' }, 'Rolling lines': { order: 'slant', by: .6, detail: 1.6 } },
  dotscreen: { 'Billboard': { detail: .4, skin: 'off' }, 'Morning paper': { recolor: 'gray', detail: 1.8, order: 'dots' }, 'Two inks': { recolor: 'duo', turn: 15, detail: .7 } },
  blocksmear: { 'Broken stream': { force: 1.8, detail: .5, mixed: .8 }, 'Bright smear': { meet: 'lighten', echo: 'no', behind: 'black' }, 'Falling data': { turn: 90, look: 'eight', detail: 1.6 } },
  drips: { 'Hair-thin': { detail: 3, force: 1.4 }, 'House paint': { detail: .35, force: .7 }, 'Dripping up': { turn: 180, vspeed: .5 } },
  colordrips: { 'Rainbow rain': { hueBy: 300, detail: 2 }, 'Ink to negative': { recolor: 'negative', detail: .7 }, 'Sideways spectrum': { turn: 90, hueBy: 160, mixed: 1 } },
  inkrun: { 'Fountain pen': { detail: 2.6, recolor: 'duo' }, 'Heavy ink': { detail: .4, force: 1.6 }, 'Pulled left': { turn: 90, mixed: .8 } },
  negmelt: { 'Slow fever': { force: .5, life: 2.2, detail: .6 }, 'X-ray': { recolor: 'gray', detail: 1.6 }, 'Upside melt': { turn: 180, mixed: .7 } },
  acid: { 'Toxic': { recolor: 'shift', hueBy: 120, along: 'yes', detail: 1.6 }, 'Corroded': { recolor: 'poster', levels: 2, mixed: .9 }, 'Etched': { turn: 45, detail: 2.4, force: .7 } },
  slump: { 'Heavy curtain': { detail: .4, force: 1.6 }, 'Fine pleats': { detail: 2.8, force: .7 }, 'Leaning tower': { turn: 25, mixed: .8 } },
  windmelt: { 'Hurricane': { force: 2.4, detail: 1.6 }, 'Soft breeze': { force: .5, by: .6, life: 2 }, 'Desert wind': { recolor: 'duo', recolorBy: .5, turn: 15 } },
  stir: { 'Color swirl': { recolor: 'shift', hueBy: 200, along: 'yes' }, 'Whisk': { force: 2.4, pieces: 1.6 }, 'Back and gray': { swirl: -1, recolor: 'gray' } },
  lava: { 'Seventies': { recolor: 'duo', force: 1.4 }, 'Slow blobs': { force: .5, life: 2.4, pieces: .5 }, 'Glowing': { meet: 'screen', echo: 'no', behind: 'black' } },
  bleed: { 'Wet edges': { blur: 6, blurKind: 'bleed', detail: .6 }, 'Tie-dye': { recolor: 'shift', hueBy: 160, along: 'yes', detail: .5 }, 'Blotting paper': { recolor: 'gray', detail: 1.8 } },
  exposure: { 'Ghosts': { by: .5, recolor: 'gray' }, 'Red and blue': { recolor: 'shift', hueBy: 180, force: .6 }, 'Sunny film': { meet: 'screen', behind: 'black', echo: 'no', force: 1.5 } },
  zoomtrail: { 'Hyperspace': { force: 2, behind: 'black', meet: 'lighten', echo: 'no' }, 'Spiral zoom': { swirl: .5, force: 1.4 }, 'Color echoes': { recolor: 'shift', hueBy: 140 } },
  liquify: { 'Finger paint': { bend: 2, cell: .6 }, 'Oil on water': { flow: 'shift', flowStep: 40, bend: 1.6 }, 'Torn silk': { tear: .7, burst: .8, bend: 1.4 } },
  flipdrips: { 'Tight bands': { flowStep: 20, flowSoft: 0 }, 'Traffic light': { flow: 'posterneg', levels: 2 }, 'Whole wall': { area: WHOLE, bend: 1.6 } },
  smoke: { 'Campfire': { flow: 'gray', trail: 8, bend: 1.4 }, 'Genie': { flowStep: 25, cell: 1.8, area: 380 }, 'Thin wisps': { cell: .5, trail: 2, split: .4 } },
  marbling: { 'Book cover': { cell: .5, flow: 'duo', flowStep: 40 }, 'Big combs': { cell: 2.2, bend: 1.8 }, 'Peacock': { flow: 'shift', flowStep: 35, bend: 1.4 } },
  whirlpool: { 'Lollipop': { flow: 'shift', flowStep: 30 }, 'Deep drain': { burst: 1.4, bend: 1.8, area: 360 }, 'Plain spin': { flow: 'none', bend: 1.6 } },
  ripples: { 'Clear water': { flow: 'none', split: .3 }, 'Pebble': { area: 140, cell: .5, bend: 1.6 }, 'Zebra pond': { flow: 'negative', flowStep: 25, area: 420 } },
  taffy: { 'Salt water': { flow: 'poster', levels: 3, trail: 6 }, 'Long pull': { bend: 2.4, area: 400 }, 'Snapped': { tear: .8, flow: 'none', bend: 1.6 } },
  tunnel: { 'Color tunnel': { flow: 'shift', flowStep: 40 }, 'Hall of prints': { flow: 'none', area: WHOLE }, 'Printed tunnel': { flow: 'poster', levels: 2, area: 360 } },
  bubbles: { 'Fizzy': { cell: .4, bend: 1.4 }, 'Soap film': { flow: 'shift', flowStep: 25, split: .5 }, 'Giant bubbles': { cell: 2.4, area: 420 } },
  funhouse: { 'Tall and thin': { cell: .5, bend: 2, flow: 'none' }, 'Carnival': { flow: 'shift', flowStep: 30, bend: 1.4 }, 'Broken mirror': { split: .8, bend: 2.4, cell: .6 } },
  wetglass: { 'Drizzle': { cell: .5 }, 'Storm window': { cell: 2, bend: 1.8, split: .6 }, 'Night drive': { flow: 'negative', flowStep: 40, area: WHOLE } },
  hotwax: { 'Crayon box': { flow: 'poster', levels: 4, bend: 1.6 }, 'Lost candle': { flow: 'gray', trail: 6 }, 'Runny': { cell: .5, bend: 2.2, tear: .4 } },
  colorrays: { 'Laser show': { behind: 'black', pieces: 2, force: 1.6 }, 'Pinwheel': { swirl: .6 }, 'Slow rays': { force: .5, detail: .5 } },
  shockrings: { 'Alarm': { color: 'heat' }, 'Whirling waves': { swirl: .5 }, 'Soft drum': { force: .4, pieces: .6 } },
  zigzag: { 'Thunderstorm': { behind: 'black', pieces: 2 }, 'One big crack': { pieces: .4, shape: 'splinters' }, 'Toy storm': { pixel: 1.5, look: 'sixteen' } },
  kaboom: { 'Pow': { force: 1.6, detail: .5 }, 'Little pop': { force: .5, detail: 2 }, 'Spinning star': { swirl: .4, color: 'rainbow' } },
  smokebomb: { 'Magic smoke': { color: 'rainbow', skinSteps: 2 }, 'Thick fog': { pieces: 2.2, skin: 'coarse' }, 'Windy day': { wind: .8, skin: 'off' } },
  mushroomcloud: { 'Candy cloud': { color: 'rainbow', skin: 'off' }, 'Black and white': { recolor: 'gray', color: 'shadow', skinSteps: 2 }, 'Tower': { force: 1.5, pieces: 1.8 } },
  rubble: { 'Demolition': { pieces: 2.2, shape: 'crumbs' }, 'Heavy blocks': { pieces: .4, shape: 'chunks', border: 3 }, 'Moon rubble': { gravity: -.8, life: 1.8 } },
  accordion: { 'Paper fan': { swirl: .3 }, 'Tiny pleats': { detail: 2.5 }, 'Blinds': { turn: 90, detail: .6 } },
  foldover: { 'Straight up': { turn: 0 }, 'Gift wrap': { turn: 45, color: 'rainbow' }, 'Negative side': { turn: -90, recolor: 'negative' } },
  wackybend: { 'Jelly': { force: .5, detail: 2 }, 'Sideways': { turn: 90 }, 'Rubber band': { force: 2, detail: .5 } },
  sparkler: { 'Welding torch': { fan: 25, force: 1.5, tail: 2, sparks: 2, behind: 'black' }, 'Fairy dust': { glow: 'rainbow', tail: 0, glint: 1, fat: 2, sparks: 2.5, gravity: -.6, eat: 'even' }, 'Birthday cake': { jets: 5, burn: 5, glow: 'set', force: .7 }, 'Fire wheel': { fan: 360, crackle: .7, swirl: .5 }, 'Ashes': { eat: 'up', lift: 1, sparks: .4, detail: 2 } }
};

// EFFECTS have two sliders, Strength and Size, and a way to blend with what is behind them.
// Several effects use neither slider (a mirror is a mirror), so those vary by blending: with
// nothing behind, Difference turns the result negative and Show through makes it pale.
const FIXED = { 'Negative': { meet: 'difference' }, 'Faded': { meet: 'show', by: .5 }, 'X-ray haze': { meet: 'difference', by: .75 } };
const s = (strength, detail = 1) => ({ strength, detail });
export const PAGE = {
  mirror: FIXED, flip: FIXED, four: FIXED, corner: FIXED, swap: FIXED, blocks: FIXED, popcolor: FIXED,
  opposite: { 'Misty': { meet: 'show', by: .3 }, 'Pale': { meet: 'show', by: .55 }, 'Whisper': { meet: 'show', by: .8 } },
  kaleido: { 'Snowflake': s(1, .5), 'Four petals': s(1, 2), 'Tiny slivers': s(1, .3) },
  many: { 'Two by two': s(.6), 'Stamp sheet': s(2), 'Wallpaper': s(4) },
  ripple: { 'Heat haze': s(.4, .5), 'Rolling sea': s(2.5, 2.5), 'Crumpled': s(1.6, .4) },
  twist: { 'Gentle turn': s(.4, 1.6), 'Tight whirl': s(3, .7), 'Hurricane': s(4, 1.8) },
  frosted: { 'Misty window': s(.4), 'Shower door': s(2), 'Sandblasted': s(4) },
  wobble: { 'Slow swell': s(1.6, 3), 'Nervous': s(.6, .3), 'Melted plastic': s(3.5, 1.2) },
  hue: { 'Slight shift': s(.4), 'Halfway round': s(2.6), 'Almost back': s(4) },
  sketch: { 'Faint pencil': s(.4), 'Soft charcoal': s(2), 'Bold ink': s(4) },
  newsprint: { 'Fine print': s(1, .4), 'Fine and pale': { detail: .4, meet: 'show', by: .5 }, 'Negative print': { meet: 'difference' } },
  halls: { 'Closet': s(1, .4), 'Ballroom': s(1, 2), 'Palace': s(1, 3) },
  tunnel: { 'Close walls': s(1, .3), 'Long hall': s(1, 2), 'Deep space': s(1, 4) },
  fisheye: { 'Peephole': s(2, .6), 'Wide lens': s(.6, 1.8), 'Crystal ball': s(3, 1.2) },
  pinch: { 'Dimple': s(.6, .5), 'Drawstring': s(2.5, 1.2), 'Black hole': s(4, 1.8) },
  planet: { 'Asteroid': s(1, .5), 'Giant planet': s(1, 1.8), 'Tall towers': s(2.2) },
  unroll: { 'Label': s(1, .5), 'Wide panorama': s(1, 1.6), 'Far out': s(1, 2.4) },
  rings: { 'Raindrop': s(.6, .5), 'Boulder': s(3, 2.5), 'Vinyl': s(1.2, .3) },
  lean: { 'Slight tilt': s(.4), 'Steep': s(2), 'Shredded': s(4) },
  drip: { 'Thin runs': s(1.4, .4), 'Thick paint': s(2, 3), 'Waterfall': s(4, .8) },
  shuffle: { 'Sliding puzzle': s(1, 2.2), 'Mosaic': s(1.5, .5), 'Lost order': s(2.4, .3) },
  slices: { 'Barcode': s(1, .3), 'Planks': s(1.4, 2.6), 'Paper shredder': s(3.5, .4) },
  tornvideo: { 'Weak signal': s(.4, .4), 'Chewed tape': s(2, 1.5), 'Big jumps': s(4, 4) },
  bricks: { 'Bathroom window': s(1, .5), 'Big lenses': s(2, 2.4), 'Fly eye': s(3, .3) },
  crystals: { 'Sugar': s(1, .3), 'Quartz': s(1, 1.8), 'Boulders': s(1, 4) },
  hexes: { 'Fine comb': s(1, .4), 'Big cells': s(1, 2), 'Bathroom floor': s(1, 3.5) },
  woven: { 'Linen': s(.6, .3), 'Basket': s(1.6, 1.8), 'Rag rug': s(1, 3) },
  sorted: { 'Light combing': s(.5, .5), 'Long streaks': s(1, 2), 'Total order': s(1.3, 4) },
  split: { 'Old 3D glasses': s(2), 'Slight slip': s(.4), 'Double vision': s(4) },
  solar: { 'Underexposed': s(.6), 'Overexposed': s(1.6), 'Flash': s(3) },
  steps: { 'Screen print': s(2), 'Subtle bands': s(.5), 'Eight colors': s(4) },
  heat: { 'Cool room': s(.6), 'Warm day': s(1.4), 'Furnace': s(2.4) },
  vivid: { 'A little more': s(.4), 'Travel poster': s(2), 'Electric': s(4) },
  faded: { 'Last summer': s(.4), 'Half faded': s(.7), 'Attic find': s(1.3) },
  soften: { 'Out of focus': s(1.5, 1.5), 'Barely there': s(.4), 'Deep fog': s(3, 2) },
  glowing: { 'Candlelight': s(1, .5), 'Stage light': s(1, 2), 'Dream': s(1, 4) },
  rush: { 'Leaning in': s(.4), 'Fast lane': s(2), 'Warp speed': s(4) },
  emboss: { 'Coin': s(1.6, .5), 'Hammered tin': s(3, 2), 'Soft relief': s(.5, 3) },
  inked: { 'Fine liner': s(.4), 'Brush pen': s(2), 'Heavy ink': s(4) },
  crisp: { 'Touch up': s(.4), 'Crunchy': s(2.5, 1.5), 'Halo': s(2, 4) },
  hatched: { 'Fine nib': s(1, .5), 'Bold strokes': s(1, 2.2), 'Night scene': s(.6, 1) },
  stitched: { 'Sampler': s(1, .6), 'Chunky yarn': s(1, 2), 'Rug': s(1, 3.5) }
};
export const BRUSH = {
  opposite: PAGE.opposite, fold: FIXED, blocks: FIXED, solar: FIXED, heat: FIXED,
  twirl: { 'Slow stir': s(.4), 'Spin': s(2), 'Tornado': s(4) }, untwirl: { 'Slow stir': s(.4), 'Spin': s(2), 'Tornado': s(4) },
  bulge: { 'Gentle swell': s(.4), 'Balloon': s(2), 'Pop out': s(4) }, pinch: { 'Gentle dent': s(.4), 'Tuck': s(2), 'Pull in': s(4) },
  ripple: { 'Shiver': s(.6, .4), 'Waves': s(2, 2.5), 'Choppy water': s(3.5, 1) }, melt: { 'Thin runs': s(1.4, .4), 'Thick paint': s(2, 3), 'Waterfall': s(4) },
  blur: { 'Soft touch': s(.4), 'Smooth': s(2, 2), 'Fog': s(4, 4) }, scatter: { 'Dust': s(.4, .5), 'Spray': s(2), 'Sandstorm': s(3, 2) },
  shade: { 'Light shadow': s(.4), 'Dusk': s(2), 'Midnight': s(4) }, bright: { 'First light': s(.4), 'Sunbeam': s(2), 'Spotlight': s(4) },
  vivid: { 'A little more': s(.4), 'Travel poster': s(2), 'Electric': s(4) }, fade: { 'Sun-bleached': s(.4), 'Milky': s(2), 'Nearly gone': s(4) },
  hue: PAGE.hue, sketch: PAGE.sketch, split: PAGE.split, steps: PAGE.steps,
  crystal: { 'Sugar': s(1, .4), 'Quartz': s(1, 1.8), 'Boulders': s(1, 4) }, dots: { 'Fine print': s(1, .6), 'Comic': s(1, 2), 'Billboard': s(1, 4) }
};

// The presets of whatever is chosen now, as { name: every control }.
const EFFECT = Object.fromEntries(ADV.mix.map(c => [c[0], c[2]]));
export function readyFor(g, t = g.tool) {
  const o = g.opts[t], [list, normal] = t === 'blast' ? [BLASTS[o.mode], normalOf(o.mode)] : t === 'mix' ? [(o.mode === 'mega' ? PAGE : BRUSH)[o.kind], EFFECT] : [];
  return list ? { Normal: normal, ...Object.fromEntries(Object.entries(list).map(([k, v]) => [k, { ...normal, ...v }])) } : null;
}
// Which one the controls match now, if any. Other colors of the palette do not make it another.
export const readyNow = (g, t = g.tool) => Object.entries(readyFor(g, t) || {}).find(([, v]) => Object.keys(v).every(k => k === 'tones' || v[k] === g.adv[t][k]))?.[0];
export const useReady = (g, name, t = g.tool) => { g.adv[t] = { ...readyFor(g, t)[name] }; };
// The dice: any named one but the one in use.
export function rollReady(g, t = g.tool) { const l = Object.keys(readyFor(g, t)).filter(k => k !== 'Normal' && k !== readyNow(g, t)), k = l[Math.random() * l.length | 0]; useReady(g, k, t); return k; }
