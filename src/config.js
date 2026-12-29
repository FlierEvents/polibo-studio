// config.js - every size, speed and slider range in one place.
//
// UNITS. The page is always UNIT_H = 480 units tall, whatever its size in
// pixels. Sizes and speeds are written in those units, so a "10 unit" brush or a
// "440 units/s^2" gravity looks the same on a phone and on a big monitor.
// Raster code works in pixels: pixels = units * (page.h / UNIT_H).
import { FLOWS, WHOLE } from './liquid.js';
import { BLEND_NAMES, MEET_NAMES } from './blend.js';
import { BLURS, BLUR_AT, LOOKS, SCREENS } from './screens.js';
import { tipOf } from './tips.js';
import { WEAVES } from './weaves.js';

export const NAME = 'Polibo Studio';      // to rename the app, change this, index.html, package.json and README.md

export const UNIT_H = 480;
// THE BIGGEST PIXEL, in units. A 16-bit console showed 224 rows. Explosions measure in units
// of the whole page, 1.2 times the part in view (PAGE_MARGIN), so this makes 228 there and
// 274 elsewhere. No filter or explosion draws the picture any coarser. PIXEL_SAVED is the same size in a
// saved picture, whose units are smaller: 1080 of them.
export const PIXEL = 1.75, PIXEL_SAVED = 4;

// The page holds about this many pixels whatever its shape. Everything that
// touches the whole page (fill, mixers, blasts) costs time proportional to it.
// Big sharp screens get more, or the picture would look soft when it is enlarged.
export const PAGE_PIXELS = 1_000_000, PAGE_PIXELS_SHARP = 1_400_000;
// THE PAGE REACHES PAST THE SCREEN. A new page is this much wider and taller than the part
// you start on, so an explosion has real paint to throw outwards and an export can reach
// past the edge without inventing anything. Zooming out shows the rest and stops there.
// The counts above are for the part in view, so the whole page holds PAGE_MARGIN^2 as many
// pixels again: the room past the edge is paid for in memory, not in sharpness.
export const PAGE_MARGIN = 1.2;

// HOW BIG A NEW PICTURE IS. 'Fits my screen' takes the shape of the window, which is what a
// phone held upright gives you: an upright picture, and no way to save a widescreen one that
// is not mostly mirrored filler. The fixed shapes hold about as many pixels as a screenful
// does, so painting costs the same; they only put those pixels in a different shape, and the
// page is then larger than the window, which is what the lens is for. Keep them near two
// million: every tool that touches the whole page costs time in proportion.
export const PAGE_SHAPES = { fit: ['Fits my screen'], wide: ['Widescreen, 1920 × 1080', 1920, 1080], tall: ['Upright, 1080 × 1920', 1080, 1920], square: ['Square, 1440 × 1440', 1440, 1440] };

// A HUGE BRUSH COVERS A MILLION PIXELS, and a pen reports hundreds of moves a second. Above
// 45 units a tool waits until the pointer has travelled this share of its radius before it
// paints again; the skipped move is still applied when the stroke ends, so nothing is lost
// off the end. Mix gets a far longer step: it reworks every pixel under it instead of laying
// paint on top, and already walks its own path in steps of 0.6 of its radius (see `mix` in
// dab()), so gating any finer only repeats work the mixer is about to do anyway. Keep it
// safely BELOW 0.6. At 0.6 the step rounds up to two of the mixer's own and a stroke costs
// nearly twice as much instead of less.
export const SLOW_GAP = { draw: .07, brush: .07, erase: .07, clone: .07, mix: .55 };

export const STEP = 1 / 120;      // fixed physics step for wacky paint, seconds
export const MAX_FRAME = 0.1;     // longest real time one frame may simulate

// The page is 480 units tall, so the biggest brush covers most of it in one touch.
export const SIZES = [2, 4, 8, 14, 24, 40, 70, 120, 200, 340];     // brush widths, units
export const STAMP_SIZES = [24, 40, 64, 100, 150, 230, 340, 460];  // stamp widths, units
// Tools that read every pixel under them many times stop at 120, or they would stutter.
export const sizesOf = tool => tool === 'stamp' ? STAMP_SIZES : ['smear', 'mix', 'spray', 'cut'].includes(tool) ? SIZES.slice(0, 8) : SIZES;
// IN BETWEEN. The size slider may stop between two steps, say at 2.5. Each step is
// about 1.7 times the last, so go in between by multiplying too: a (b / a)^f. Adding
// equal amounts would make the small end jump and the big end crawl.
export const sizeOf = (list, i) => { const n = Math.floor(i), a = list[n], b = list[n + 1]; return b ? a * (b / a) ** (i - n) : a; };
// The two sliders that are always in sight: Size, and the one that matters most.
// Explosions made of squares, bands and drips can be cut far finer or broader than the rest;
// those cut evenly can also mix big pieces with small ones.
const EVEN_CUT = ['pixelpop', 'dissolve', 'pixelrain', 'colordrips', 'inverse', 'plates', 'trails', 'negative', 'dotscreen', 'blocksmear', 'bleed', 'melt', 'drips', 'inkrun', 'negmelt', 'acid', 'slump', 'colorrays', 'kaboom', 'smokebomb', 'mushroomcloud', 'sparkler'];
export const FINE_CUT = [...EVEN_CUT, 'mosaic', 'glitch', 'interlace', 'windmelt', 'accordion', 'foldover', 'wackybend'];
// These get a second slider that is always in sight.
export const detailOf = g => g.tool === 'blast' && FINE_CUT.includes(g.opts.blast.mode) ? 'detail' : null;
// Tools that paint an edge have its softness in sight too.
export const softOf = (g, t = g.tool) => ['draw', 'brush', 'erase', 'clone', 'stamp'].includes(t) && (NEEDS[t]?.soft?.(g) ?? true) ? 'soft' : null;
export const quickOf = (g, t = g.tool) => t === 'blast' && LIQUID(g) ? 'area' : QUICK[t];
export const QUICK = { draw: 'opacity', brush: 'amount', spray: 'amount', smear: 'strength', clone: 'opacity', stamp: 'opacity', erase: 'opacity', mix: 'strength', fill: 'tol', blast: 'force' };
// Controls that do nothing just now stay out of the panel: [tool, control, when it works].
const MANY = g => !['mine', 'place'].includes(g.colorMode);
const tipNow = g => tipOf(g.opts[g.tool].tip, g.adv[g.tool]), prints = g => !!tipNow(g)?.prints, shaped = g => !!tipNow(g), real = f => g => !!REAL_KINDS.includes(g.opts.brush.kind) && f(g), tips = (f = q => q) => ({ tturn: f(shaped), follow: f(shaped), gap: f(prints), tvary: f(prints), strew: f(prints) });
// Explosions cut along straight lines or into pointed shapes, where turning the cut shows.
// Loose rubble and round rings look the same from every side.
export const TURNS = ['frames', 'sunburst', 'strips', 'glass', 'bricks', 'popcorn', 'confetti', 'flip', 'melt', 'popart', 'flowers', 'splats', 'checker', 'diamonds', 'lift', 'pixelpop', 'dissolve', 'pixelrain', 'mosaic', 'glitch', 'inverse', 'plates', 'trails', 'interlace', 'negative', 'dotscreen', 'blocksmear', 'drips', 'colordrips', 'inkrun', 'negmelt', 'acid', 'slump', 'windmelt', 'bleed', 'exposure', 'zoomtrail', 'liquify', 'flipdrips', 'smoke', 'marbling', 'tunnel', 'bubbles', 'funhouse', 'wetglass', 'hotwax', 'colorrays', 'kaboom', 'accordion', 'foldover', 'wackybend', 'sparkler'];
const REAL_KINDS = ['house', 'oil', 'water', 'nib', 'dry', 'sponge', 'air'], ECHO = g => g.adv.blast.echo === 'stay', SKIN = g => g.adv.blast.skin !== 'off', kinds = (...l) => g => l.includes(g.opts.blast.mode);
const BIG = kinds('bullseye', 'splats', 'popart', 'neon', 'flowers'), LIQUID = kinds('liquify', 'flipdrips', 'smoke', 'marbling', 'whirlpool', 'stir', 'ripples', 'taffy', 'tunnel', 'bubbles', 'funhouse', 'wetglass', 'hotwax'), SOLID = g => !LIQUID(g), FLOW = g => LIQUID(g) && g.adv.blast.flow !== 'none', FLOWS_AS = (...l) => g => LIQUID(g) && l.includes(g.adv.blast.flow);
const SPARKS = kinds('sparkler'), SPARK_KEYS = ['burn', 'eat', 'rough', 'lift', 'sparks', 'fan', 'jets', 'fat', 'tail', 'glint', 'crackle', 'glow'];
const CUT_UP = g => !LIQUID(g) && !BIG(g), RECOLORED = (...l) => g => CUT_UP(g) && (l.length ? l.includes(g.adv.blast.recolor) : g.adv.blast.recolor !== 'none');
// Explosions that bring colors of their own along.
const COLORFUL = kinds('bullseye', 'colorburst', 'fireworks', 'splats', 'flip', 'popart', 'neon', 'flowers', 'poppers', 'glitch', 'trails', 'colorrays', 'shockrings', 'zigzag', 'kaboom', 'rubble', 'foldover');
export const NEEDS = {
  blast: { tones: g => ['bands', 'set'].includes(g.adv.blast.color) || g.adv.blast.color === 'picture' && (COLORFUL(g) || SPARKS(g) && g.adv.blast.glow === 'set'), detail: kinds(...FINE_CUT), mixed: kinds(...EVEN_CUT), recolor: CUT_UP, recolorBy: RECOLORED(), along: RECOLORED(), ...Object.fromEntries(['glass', 'feather'].map(k => [k, BIG])), glassBy: g => BIG(g) && g.adv.blast.glass !== 'paint', levels: g => BIG(g) && ['cycle', 'poster', 'posterneg'].includes(g.adv.blast.glass) || FLOWS_AS('poster', 'posterneg')(g) || RECOLORED('poster', 'posterneg')(g), hueBy: g => BIG(g) && ['cycle', 'shift'].includes(g.adv.blast.glass) || FLOWS_AS('shift')(g) || RECOLORED('shift')(g),
    ...Object.fromEntries(['shape', 'weave', 'pieces', 'round', 'border', 'spin'].map(k => [k, SOLID])), trail: g => LIQUID(g) && g.opts.blast.mode !== 'tunnel', trailGap: g => LIQUID(g) && g.opts.blast.mode !== 'tunnel' && g.adv.blast.trail > 0, hole: g => LIQUID(g) && g.adv.blast.burst > 0, ...Object.fromEntries(['area', 'after', 'burst', 'tear', 'bend', 'cell', 'flow', 'split'].map(k => [k, LIQUID])), ...Object.fromEntries(['flowBy', 'flowStep', 'flowPaper'].map(k => [k, FLOW])), flowSoft: g => FLOW(g) && g.adv.blast.flow !== 'shift', edge: g => BIG(g) && g.adv.blast.feather > 0, featherVary: g => BIG(g) && g.adv.blast.feather > 0, turn: g => TURNS.includes(g.opts.blast.mode), swirlFar: g => g.adv.blast.swirl !== 0, by: g => g.adv.blast.meet !== 'normal', echo: g => !kinds('bullseye', 'splats', 'popart', 'neon', 'flowers')(g), echoEnd: ECHO, echoLast: ECHO, echoScreen: g => ECHO(g) && g.adv.blast.echoEnd !== 'fade', skinCell: SKIN, skinSteps: SKIN, skinBy: SKIN,
    ...Object.fromEntries(SPARK_KEYS.map(k => [k, SPARKS])), glow: g => SPARKS(g) && g.adv.blast.color === 'picture',
    order: kinds('dissolve', 'negative', 'dotscreen'), jerk: kinds('pixelrain', 'mosaic', 'glitch', 'inverse', 'plates', 'trails', 'interlace', 'dotscreen', 'blocksmear', 'colorrays', 'kaboom', 'mushroomcloud') },
  clone: tips(), erase: tips(), brush: { ...tips(real), thin: real(() => true), lay: real(() => true), reach: g => ['vines', 'drips', 'sparks', 'grass'].includes(g.opts.brush.kind), cycle: MANY, soft: g => !['abc', 'bubbles'].includes(g.opts.brush.kind) },
  mix: { detail: g => g.opts.mix.kind !== 'blocks' },
  draw: { ...tips(), cycle: MANY, grain: g => g.opts.draw.medium !== 'marker' }, spray: { cycle: MANY }
};

export const BLAST = {
  gravity: 440,        // units/s^2
  speedMin: 70, speedMax: 180,  // launch speed, units/s
  cone: 75,            // most a piece may lean from straight up, degrees
  drag: 0.9,           // 1/s: share of speed lost to the air, see math.js
  lifeMin: 1.0, lifeMax: 1.7,   // seconds each piece stays visible
  wave: 620,           // how fast the shock travels across the page, units/s
  border: 1.4          // darker rim on every piece, page pixels
};

export const UNDO_BYTES = 400e6, UNDO_STEPS = 500;     // how much undo may remember; phones get less, see main.js

// Settings: [key, label, kind, default, min, max, step] or a list of choices.
// ui.js builds the whole settings panel from this table. An eighth entry is the
// unit to show; '%' shows 0.6 as 60%.
export const SOUND_KEYS = ['sound', 'volume', 'scale', 'detune', 'material', 'ring', 'hard', 'body', 'fm', 'reverb', 'room'];
export const SETTINGS = [
  ['Solid look'],
  ['solid', 'Solid colors: no dots, grain or dithering', 'switch', false],
  ['Tools'],
  ['toolScale', 'Size of brushes and tools', 'range', 1, 0.5, 2, 0.1, 'x'],
  ['cursorSize', 'Thickness of the black outline', 'range', 1, 0.6, 2.5, 0.1, 'x'],
  ['Coloring pages and cutters'],
  ['wonk', 'How crude they look', 'range', 1, 0, 2, 0.1, 'x'],
  ['soft', 'Rounded corners', 'range', 0.6, 0, 1, 0.05, '%'],
  ['Motion'],
  ['speed', 'Speed of moving paint and Play', 'range', 1, 0.3, 2, 0.1, 'x'],
  ['blastSpeed', 'Explosion speed', 'range', 0.6, 0.15, 1.5, 0.05, 'x'],
  ['Color'],
  ['colorSet', 'Color set', 'choice', 'earthy', ['earthy', 'bright', 'pastel', 'neon', 'ocean', 'sunset', 'forest', 'candy', 'midnight']],
  ['chroma', 'Color strength', 'range', 1, 0.3, 2, 0.1, 'x'],
  ['light', 'Color lightness', 'range', 0, -0.15, 0.15, 0.01],
  ['diceColors', 'Randomize picks new colors from the palette too', 'switch', false],
  ['Dots everywhere'],
  ['texStyle', 'Pattern', 'choice', 'dots', ['dots', 'checker', 'lines', 'none']],
  ['texStrength', 'Strength', 'range', 0.3, 0, 1, 0.05, '%'],
  ['texSize', 'Dot size', 'range', 1, 1, 4, 1],
  ['bgDots', 'On the desk', 'range', 0.1, 0, 0.4, 0.02],
  ['Lo-fi and blur for the whole picture'],
  ['loScreen', 'Dithering', 'choice', 'off', { off: 'Off', ...SCREENS }],
  ['loDither', 'Dither strength', 'range', 0.8, 0, 1, 0.05, '%'],
  ['loLook', 'Colors', 'choice', 'full', LOOKS],
  ['loPixel', 'Pixel size', 'range', 0, 0, PIXEL, .25],
  ['loScan', 'Scan lines', 'range', 0, 0, 0.6, 0.05, '%'],
  ['loBlur', 'Blur', 'range', 0, 0, 12, 0.5],
  ['loBlurKind', 'Kind of blur', 'choice', 'soft', BLURS],
  ['loBlurAt', 'Blur and dithering', 'choice', 'before', BLUR_AT],
  ['Recording clips'],
  ['recTime', 'Record', 'choice', 'changes', { changes: 'Changes only', live: 'In real time' }],
  ['recPause', 'Pause between gestures', 'range', 0, 0, 5, 0.1, ' s'],
  ['recEase', 'Ease each gesture', 'choice', 'none', { none: 'None', in: 'Start slowly', out: 'End slowly', both: 'Start and end slowly' }],
  ['Sound'],
  ['sound', 'Sound', 'switch', true],
  ['volume', 'Volume', 'range', 0.6, 0, 1, 0.05, '%'],
  ['scale', 'Scale', 'choice', 'level', { level: 'By level', pentatonic: 'Pentatonic', dorian: 'Dorian', harmonic: 'Harmonic series' }],
  ['detune', 'Detune (cents)', 'range', 5, 0, 5, .5],
  ['material', 'Material', 'choice', 'object', { object: 'By object', clay: 'Clay', wood: 'Wood', metal: 'Metal', glass: 'Glass' }],
  ['ring', 'Ring length', 'range', 1, 0.3, 3, 0.05, '%'],
  ['hard', 'Hardness', 'range', 1, 0.3, 3, 0.05, '%'],
  ['body', 'Hollow body', 'range', 0.6, 0, 1.5, 0.05, '%'],
  ['fm', 'FM chirps', 'range', 0.6, 0, 1.5, 0.05, '%'],
  ['reverb', 'Reverb', 'range', 0.3, 0, 1, 0.05, '%'],
  ['room', 'Room size', 'range', 9, 3, 30, 1, ' m'],
  ['Special mechanics'],
  ['freeze', 'Tap to freeze an explosion', 'switch', true],
  ['liveBlast', 'Frozen explosions move in Play', 'switch', true],
  ['blastItems', 'Explosions take stickers too', 'switch', true],
  ['shake', 'Page shakes in an explosion', 'switch', true],
  ['settle', 'Wacky paint moves before it dries', 'switch', true],
  ['grain', 'Paper texture shows through', 'switch', true],
  ['undoGuy', 'Undo Guy: second tap redoes', 'switch', false]
];
export const DEFAULTS = Object.fromEntries(
  [['pageShape', , , 'fit'], ...SETTINGS.filter(s => s.length > 1)].map(([k, , , d]) => [k, d]));     // pageShape is asked where a picture starts, not in the panel

// ADVANCED CONTROLS, one list per tool. The collapsed Controls panel is built from
// this table, and game.js reads the values as g.adv[tool][key].
//   [key, label, default, min, max, step, unit]  a slider; 'x' shows 1.5 as 1.5x
//   [key, label, default, { value: 'Name' }]     a list of choices
const COPIES = ['copies', 'Copies in a circle', 1, 1, 12, 1], STEADY = ['steady', 'Steady hand', 0, 0, 40, 1], CYCLE = ['cycle', 'Color change every', 200, 30, 800, 10];
const YES = { auto: 'As suits the shape', yes: 'Yes', no: 'No' };
const TIP = [['tturn', 'Turn the shape', 0, -180, 180, 5, '°'], ['thin', 'Squash it', 1, .1, 1, .05, '%'], ['follow', 'Points along the stroke', 'auto', YES], ['lay', 'Leaves', 'auto', { auto: 'As suits the shape', line: 'One solid line', prints: 'Separate prints' }],
  ['gap', 'Space between prints', 1.1, .1, 4, .05, 'x'], ['tvary', 'Mix of sizes', 0, 0, .9, .05, '%'], ['strew', 'Scatter', 0, 0, 3, .05, 'x']], TIP_KEYS = TIP.map(c => c[0]);
const BEHIND = [['meet', 'Paint left on top', 'normal', MEET_NAMES], ['by', 'How much', 1, 0, 1, .05, '%']], PULL = ['pull', 'Drags it along', 0, 0, 1, .05, '%'];
const TINT = ['tint', 'Colors', 'follow', { follow: 'Follow my colors', own: 'Its own colors' }];
export const ADV = {
  select: [['even', 'Box and circle', 'free', { free: 'Any shape', even: 'Perfect square, circle' }], ['magnet', 'Magnet strength', .85, 0, 1, .05, '%'], ['reach', 'Magnet reach', 12, 2, 40, 1], ['curve', 'Round the curves', 1, 0, 1.5, .1, 'x'], ['soft', 'Soft edge', 0, 0, 24, 1], ['tol', 'Color reach (double-click)', 40, 0, 300, 5]],
  blast: [
    ['color', 'Piece colors', 'picture', { picture: 'From the picture', rainbow: 'Rainbow', blend: 'My two colors', bands: 'Rings of color', set: 'Color set, mixed', heat: 'Hot to cold', shadow: 'Shadows' }],
    ['tint', 'Color strength', .85, 0, 1, .05, '%'], ['tones', 'Other colors of the palette', 0, 0, 40, 1], ['behind', 'Paper', 'white', { white: 'White or clear', second: 'My second color', first: 'My color', black: 'Black' }],
    ['shape', 'Shapes', 'mixed', { mixed: 'All sorts', chunks: 'Chunks', splinters: 'Splinters', wedges: 'Wedges', crumbs: 'Crumbs' }], ['weave', 'Surface', 'mixed', { mixed: 'All sorts', ...Object.fromEntries(Object.entries(WEAVES).map(([k, v]) => [k, v[0]])) }],
    ['detail', 'Detail', 1, .25, 4, .05, 'x'], ['mixed', 'Mix of sizes', 0, 0, 1, .05, '%'],
    ['recolor', 'Color change', 'none', { none: 'No', negative: 'Negative', poster: 'Few shades', posterneg: 'Few shades, negative', shift: 'Shifted colors', trade: 'Traded colors', duo: 'My two colors', gray: 'Gray' }], ['recolorBy', 'How strongly', 1, 0, 1, .05, '%'], ['along', 'Changes along the way', 'no', { no: 'No, all at once', yes: 'Yes, more with distance' }],
    ['pieces', 'How many', 1, .3, 2.5, .1, 'x'], ['round', 'Roundness', .06, 0, .25, .01], ['border', 'Outline', 1, 0, 6, .5], ['grow', 'Shrink or grow', 0, -1, 2, .1],
    ['force', 'Force', 1, .2, 3, .1, 'x'], ['wave', 'Spreading speed', 1, .25, 4, .05, 'x'], ['gravity', 'Falls up or down', 0, -2, 2, .1], ['wind', 'Wind', 0, -1, 1, .05], ['life', 'Lasts', 1, .5, 3, .1, 'x'],
    ['turn', 'Turn the whole cut', 0, -180, 180, 5, '°'], ['spin', 'Tumbling', 1, 0, 4, .1, 'x'], ['roll', 'Each piece turns', 0, -2, 2, .05, ' turns'], ['swirl', 'Swirl around the tap', 0, -2, 2, .05, ' turns'], ['swirlFar', 'Far pieces swirl', 0, -1, 1, .05], ['vturn', 'Crooked pieces', 0, 0, 1, .05, '%'],
    ['vtime', 'Uneven start', 0, 0, 1, .05, '%'], ['vspeed', 'Uneven speed', 0, 0, 1, .05, '%'], ['vsize', 'Uneven sizes', 0, 0, 1, .05, '%'], ['vshade', 'Uneven shades', 0, 0, 1, .05, '%'], ['vlife', 'Uneven endings', 0, 0, 1, .05, '%'],
    ['glass', 'They show', 'cycle', { cycle: 'The picture, changed layer by layer', negative: 'Its negative', poster: 'It in few shades', posterneg: 'Few shades, negative', shift: 'It in new colors', trade: 'It with traded colors', tint: 'It in one tint', duo: 'It in my two colors', gray: 'It in gray', paint: 'Solid color' }],
    ['glassBy', 'How strongly', .9, 0, 1, .05, '%'], ['levels', 'Number of shades', 3, 2, 12, 1], ['hueBy', 'Color turn per change', 75, 0, 360, 5, '°'], ['feather', 'Soft edge', .2, 0, 1, .05, '%'], ['edge', 'Kind of edge', 'fade', { fade: 'Feathered', blur: 'Blurred both ways', steps: 'Stepped', dots: 'Dithered' }], ['featherVary', 'Edges differ by layer', .5, 0, 1, .05, '%'],
    ['area', 'Area', 260, 40, WHOLE, 10], ['after', 'At the end', 'stay', { stay: 'Stays as paint', go: 'Fades away' }], ['burst', 'Hole at the tap', 0, 0, 2.5, .1, 'x'], ['hole', 'Shape of the hole', 'round', { round: 'Round', splash: 'Splash', slit: 'Slit' }], ['tear', 'Breaks into drops', 0, 0, 1, .05, '%'], ['trail', 'Prints it leaves', 0, 0, 8, 1], ['trailGap', 'Time between prints', .13, .04, .5, .01, ' s'], ['bend', 'How far it bends', 1, 0, 3, .1, 'x'], ['cell', 'Size of the waves', 1, .4, 2.5, .1, 'x'], ['flow', 'Colors along the way', 'none', FLOWS], ['flowBy', 'How strongly', 1, 0, 1, .05, '%'], ['flowStep', 'Distance per change', 60, 15, 240, 5], ['flowSoft', 'Soft change', .3, 0, 1, .05, '%'], ['flowPaper', 'White paper', 'clean', { clean: 'Stays white', change: 'Changes too' }], ['split', 'Colors pull apart', 0, 0, 1, .05, '%'],
    ['burn', 'Burns for', 3.2, 1, 8, .1, ' s'], ['eat', 'The picture goes', 'tap', { tap: 'From your tap outward', even: 'Evenly, all over', up: 'From the bottom up', down: 'From the top down' }], ['rough', 'Ragged edge', .45, 0, 1, .05, '%'], ['lift', 'Bits carried up', .2, 0, 1, .05, '%'],
    ['sparks', 'Number of sparks', 1, .2, 3, .1, 'x'], ['fan', 'Width of the fountain', 60, 0, 360, 5, '°'], ['jets', 'Sparklers', 1, 1, 7, 1], ['fat', 'Size of the sparks', 1, .4, 4, .1, 'x'], ['tail', 'Length of the sparks', 1, 0, 4, .1, 'x'], ['glint', 'Twinkle', .5, 0, 1, .05, '%'], ['crackle', 'Sparks that burst', .35, 0, 1, .05, '%'], ['glow', 'Spark colors', 'gold', { gold: 'Gold to red', set: 'Color set', rainbow: 'Rainbow', mine: 'My two colors' }],
    ['pixel', 'Pixel size', 0, 0, PIXEL, .25], ['when', 'Pixels appear', 'always', { always: 'All at once', grow: 'Grow over time', shrink: 'Get sharp over time' }],
    ['look', 'Few colors', 'full', LOOKS],
    ['screen', 'Dither pattern', 'usual', SCREENS], ['dither', 'Dither strength', .6, 0, 1, .05, '%'], ['blur', 'Blur', 0, 0, 12, .5], ['blurKind', 'Kind of blur', 'soft', BLURS], ['blurAt', 'Blur with dither', 'before', BLUR_AT], ['chunk', 'Blocks in pieces', 0, 0, PIXEL, .25], ['fps', 'Choppy motion', 0, 0, 15, 1], ['scan', 'Scan lines', 0, 0, .6, .05, '%'], ...BEHIND,
    ['echo', 'Picture stays behind', 'no', { no: 'No', stay: 'Yes' }], ['echoEnd', 'Then it', 'dissolve', { dissolve: 'Dissolves in dots', fade: 'Fades away' }], ['echoLast', 'How long it stays', .85, .2, 1, .05, '%'], ['echoScreen', 'Dissolves as', 'usual', SCREENS],
    ['skin', 'Dither pattern', 'off', { off: 'Off', each: 'All sorts', ...SCREENS }], ['skinCell', 'Dither size', PIXEL, 1, PIXEL, .25], ['skinSteps', 'Shades per color', 4, 2, 8, 1], ['skinBy', 'Dither blend', 1, 0, 1, .05, '%'],
    ['order', 'Order they leave in', 'usual', SCREENS], ['jerk', 'Jerkiness', 1, .25, 4, .05, 'x']],
  smear: [['strength', 'Strength', .85, .1, 1, .05, '%'], ['carry', 'Carries paint', .5, 0, .97, .01], ['hard', 'Hard edge', .3, 0, 1, .05, '%'], ['load', 'My color (Wet paint)', .3, 0, 1, .05, '%'],
    ['mix', 'How colors mix', 'light', { light: 'Like light (clean)', screen: 'Plain average', paint: 'Like paint (deep)' }], ['paper', 'White paper', 'drag', { drag: 'Gets smeared too', skip: 'Leave it out' }], STEADY, COPIES, ...BEHIND, PULL],
  clone: [['opacity', 'Opacity', 1, .1, 1, .05, '%'], ['soft', 'Soft edge', .3, 0, 1, .05, '%'], ['blend', 'Blend mode', 'normal', BLEND_NAMES], ['scale', 'Copy size', 1, .25, 4, .05, 'x'], ['angle', 'Turn the copy', 0, -180, 180, 5, '°'], ['flip', 'Mirror the copy', 'no', { no: 'No', yes: 'Yes' }], STEADY, COPIES, ...TIP],
  draw: [['opacity', 'Opacity', 1, .1, 1, .05, '%'], ['soft', 'Soft edge', 0, 0, 1, .05, '%'], ['grain', 'Paper grain', 1, 0, 2, .1, 'x'], STEADY, COPIES, CYCLE, ...TIP],
  brush: [['amount', 'Paint amount', 1, .3, 2.5, .1, 'x'], ['soft', 'Soft edge', 0, 0, 1, .05, '%'], ['reach', 'Drips and vines', 1, .2, 3, .1, 'x'], STEADY, COPIES, CYCLE, ...TIP],
  spray: [['spread', 'Spread', 1, .2, 4, .1, 'x'], ['amount', 'Amount', 1, .2, 3, .1, 'x'], ['vary', 'Mix of sizes', .5, 0, .9, .05], ['turn', 'Random turn', 1, 0, 3, .1], COPIES, CYCLE],
  sound: [['sense', 'Sensitivity', 1, .2, 5, .1, 'x'], ['calm', 'Smoothing', 0, 0, .98, .02], ['wander', 'Hands-free speed', 1, .2, 4, .1, 'x'], ['pitch', 'Shift the colors', 0, 0, 11, 1]],
  fill: [['tol', 'Threshold', 40, 0, 400, 10], ['where', 'Fills', 'touching', { touching: 'The area you tap', every: 'That color everywhere' }], ['gap', 'Close gaps', 0, 0, 40, 1], ['grow', 'Shrink or grow', 0, -12, 24, 1], ['soft', 'Soft edge', 0, 0, 24, 1], ['opacity', 'Opacity', 1, .1, 1, .05, '%'], ['scale', 'Pattern size', 1, .3, 6, .1, 'x'], ['angle', 'Pattern turn', 0, 0, 180, 5, '°'], ['bands', 'Repeat the blend', 1, 1, 12, 1]],
  mix: [['strength', 'Strength', 1, .2, 4, .1, 'x'], ['detail', 'Size', 1, .3, 4, .1, 'x'], ...BEHIND, PULL],
  stamp: [['opacity', 'Opacity', 1, .1, 1, .05, '%'], ['soft', 'Soft edge', 0, 0, 1, .05, '%'], ['angle', 'Turn', 0, -180, 180, 5, '°'], ['turn', 'Random turn', 0, 0, 1, .05], ['vary', 'Random size', 0, 0, .9, .05], ['gap', 'Spacing', 1, .3, 3, .1, 'x'], COPIES, TINT],
  text: [['spacing', 'Letter space', 0, -.1, .8, .02], ['leading', 'Line space', 1.22, .8, 2.5, .02], ['outline', 'Outline', 0, 0, .3, .01], ['shadow', 'Shadow', 0, 0, .3, .01], ['tall', 'Squash or stretch', 1, .2, 2.5, .05, 'x']],
  grab: [['alpha', 'Opacity', 1, .1, 1, .05, '%'], ['mspeed', 'Move speed in Play', 1, .1, 4, .1, 'x'], ['msize', 'Move size in Play', 1, 0, 3, .1, 'x'], TINT],
  cut: [['feather', 'Soft edge', 0, 0, 24, 1], ['angle', 'Turn the cutter', 0, -180, 180, 5, '°'], ...BEHIND],
  erase: [['opacity', 'Strength', 1, .1, 1, .05, '%'], ['soft', 'Soft edge', 0, 0, 1, .05, '%'], STEADY, COPIES, ...BEHIND, ...TIP]
};
// How the panel sorts them: [title, keys, starts folded]. Keys not named here go in
// the first group. LOFI controls start fresh on every visit, so pixels only appear when you
// ask for them.
const BACK = ['The layer behind', ['meet', 'by', 'pull']], BACK2 = ['The layer behind', ['meet', 'by']];
const HAND = ['Hand', ['steady', 'copies', 'cycle']], SHAPE = ['Brush shape', TIP_KEYS], PLAIN_HAND = ['Hand', ['steady', 'copies']];
export const LOFI = ['pixel', 'when', 'look', 'screen', 'dither', 'chunk', 'fps', 'scan', 'blur', 'blurKind', 'blurAt', 'echo', 'echoEnd', 'echoLast', 'echoScreen', 'skin', 'skinCell', 'skinSteps', 'skinBy', 'order', 'jerk'];
export const SECTIONS = {
  blast: [['Size', ['detail', 'mixed']], ['Changed colors', ['recolor', 'recolorBy', 'along', 'glass', 'glassBy', 'levels', 'hueBy', 'feather', 'edge', 'featherVary']], ['Blending', ['meet', 'by', 'echo', 'echoEnd', 'echoLast', 'echoScreen']], ['Color', ['color', 'tint', 'tones', 'behind']], ['Pieces', ['shape', 'weave', 'pieces', 'round', 'border', 'grow']], ['Sparks', SPARK_KEYS], ['Liquid', ['area', 'after', 'burst', 'hole', 'tear', 'trail', 'trailGap', 'bend', 'cell', 'flow', 'flowBy', 'flowStep', 'flowSoft', 'flowPaper', 'split']], ['Movement', ['force', 'wave', 'gravity', 'wind', 'life']], ['Rotation', ['turn', 'spin', 'roll', 'swirl', 'swirlFar', 'vturn']], ['Variation', ['vtime', 'vspeed', 'vsize', 'vshade', 'vlife']], ['Dithered pieces', ['skin', 'skinCell', 'skinSteps', 'skinBy', 'order', 'jerk']], ['Lo-fi and blur', LOFI.slice(0, 11), true]],
  smear: [['Paint', []], BACK, PLAIN_HAND], clone: [['Paint', []], ['The copy', ['scale', 'angle', 'flip']], PLAIN_HAND, SHAPE], draw: [['Line', []], HAND, SHAPE], brush: [['Paint', []], HAND, SHAPE], erase: [['Eraser', []], BACK2, PLAIN_HAND, SHAPE],
  spray: [['Spray', []], ['Hand', ['copies', 'cycle']]], stamp: [['Stamp', []], ['A row of stamps', ['turn', 'vary', 'gap', 'copies']]], fill: [['Where it stops', []], ['Paint', ['opacity']], ['Pattern and blend', ['scale', 'angle', 'bands']]],
  sound: [['Sound', []]], mix: [['Effects', []], BACK], text: [['Words', []]], grab: [['Sticker', []]], cut: [['Scissors', []], BACK2], select: [['Magnetic lasso', []], ['Curves and edges', ['curve', 'soft']], ['Picking by color', ['tol']]]
};
export const advDefaults = () => Object.fromEntries(Object.entries(ADV).map(([t, l]) => [t, Object.fromEntries(l.map(c => [c[0], c[2]]))]));
export const BLAST_DEFAULTS = advDefaults().blast;
