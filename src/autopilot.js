// autopilot.js - a player made of code. It runs the demo behind the title and it
// plays every starter page in the tests. It only uses the same calls a person's
// pointer does, so if the autopilot can finish a page, so can you.
import { C } from './colors.js';
import { LEVELS } from './levels.js';
import { TAU } from './math.js';

// GENERATOR FUNCTIONS. function* can pause at `yield` and carry on later, so a
// long performance reads top to bottom. Each yielded number is seconds to wait.
export function* stroke(g, path, seconds = .8, n = 30) {
  g.down(...path(0));
  for (let i = 1; i <= n; i++) { yield seconds / n; g.move(...path(i / n)); }
  g.up();
}
export function* colorPage(g, wait = .1) { for (let i = 0; i < 200 && g.colorNext(C); i++) yield wait; }

// Clay, sand, moss, ochre, bark, rose and slate, each one far from the last.
const EARTH = [[184, 88, 58], [228, 205, 168], [112, 122, 70], [206, 150, 62], [94, 64, 50], [205, 145, 120], [74, 104, 104]];
// Paths for the hand, in shares of the page: a wave from edge to edge, a spiral that opens, and an eight lying down.
const wave = (y, tall = .06, turns = 1.5) => t => [-.04 + 1.08 * t, y + tall * Math.sin(t * TAU * turns)];
const back = path => t => path(1 - t);
const spiral = (x, y, r, turns = 2.5) => t => [x + r * (.15 + .85 * t) * Math.cos(t * TAU * turns), y + r * (.15 + .85 * t) * Math.sin(t * TAU * turns)];
const eight = (x, y, rx, ry) => t => [x + rx * Math.sin(t * TAU), y + ry * Math.sin(t * TAU * 2)];

// THREE COMPOSITIONS. Each is a list of steps, and every step works on what the ones before it left:
//   ground  a blend poured over everything        paint   one tool for several long strokes
//   shape   a selection on a layer of its own, filled        inside  a selection on the picture itself
//   bang    one explosion, clicked in a few places           join    let go, and lay the layer down
const PIECES = [
  [['ground', 'linear'],
    ['paint', 'brush', 'house', 6, wave(.8), back(wave(.62)), wave(.92, .04), back(wave(.42, .08))],
    ['paint', 'brush', 'oil', 5, wave(.7, .1), back(wave(.5, .1)), wave(.28, .08), back(wave(.12))],
    ['paint', 'smear', 'wet', 5, eight(.5, .6, .45, .2), wave(.35, .2, 2)],
    ['shape', 'oval', [.52, .1, .9, .55], 'mono', 'waves'], ['paint', 'mix', 'twirl', 5, spiral(.71, .32, .14)], ['bang', 'flock', 1.6, [.71, .32]], ['join'],
    ['paint', 'brush', 'dry', 5, wave(.55, .12, 2), back(wave(.22, .1, 2)), wave(.85, .06, 2)],
    ['bang', 'taffy', 2.2, [.3, .35], [.7, .65]],
    ['paint', 'smear', 'swirl', 5, wave(.45, .22), back(wave(.7, .15))],
    ['inside', 'blob', [.06, .08, .5, .62]], ['bang', 'dominoes', 2, [.12, .3]], ['join'],
    ['bang', 'whirlpool', 2.6, [.6, .45]]],
  [['ground', 'radial'],
    ['paint', 'brush', 'water', 7, eight(.5, .45, .4, .3), wave(.25, .1), back(wave(.75, .1))],
    ['paint', 'brush', 'sponge', 6, spiral(.3, .35, .25), spiral(.72, .6, .28)],
    ['paint', 'brush', 'nib', 4, wave(.3, .16, 3), back(wave(.5, .16, 3)), wave(.7, .16, 3)],
    ['paint', 'mix', 'ripple', 6, wave(.4, .15), back(wave(.65, .15))],
    ['shape', 'flower', [.08, .1, .52, .66], 'multi', 'pebbles'], ['paint', 'smear', 'bristle', 5, eight(.3, .38, .2, .14)], ['bang', 'bricks', 1.6, [.3, .38]], ['join'],
    ['paint', 'brush', 'oil', 5, spiral(.7, .4, .26), wave(.85, .06), back(wave(.12, .05))],
    ['bang', 'ripples', 2.2, [.7, .4], [.25, .6]],
    ['inside', 'oval', [.5, .12, .94, .72]], ['paint', 'mix', 'crystal', 6, spiral(.72, .42, .18)], ['bang', 'sunburst', 2, [.72, .42]], ['join'],
    ['paint', 'smear', 'finger', 6, wave(.5, .25), back(wave(.4, .2, 2))],
    ['bang', 'stir', 2.6, [.45, .45]]],
  [['ground', 'waves'],
    ['paint', 'brush', 'oil', 7, back(wave(.2, .1)), wave(.45, .1), back(wave(.7, .1)), wave(.92, .05)],
    ['paint', 'brush', 'vines', 4, wave(.6, .1), back(wave(.35, .12))],
    ['paint', 'smear', 'push', 6, wave(.3, .16, 2), back(wave(.65, .16, 2))],
    ['shape', 'gem', [.5, .08, .92, .64], 'mono', 'scales'], ['paint', 'brush', 'dry', 5, spiral(.71, .34, .16)], ['bang', 'glass', 1.4, [.71, .3]], ['join'],
    ['paint', 'brush', 'house', 5, eight(.35, .45, .28, .2), wave(.82, .08, 2)],
    ['paint', 'mix', 'melt', 6, wave(.3, .08, 2), back(wave(.55, .08, 2))],
    ['bang', 'jelly', 2.2, [.35, .4], [.75, .6]],
    ['inside', 'flower', [.06, .1, .54, .68]], ['paint', 'smear', 'swirl', 5, spiral(.3, .4, .18)], ['bang', 'diamonds', 1.6, [.3, .4]], ['join'],
    ['paint', 'brush', 'water', 6, wave(.5, .2), back(wave(.25, .15))],
    ['bang', 'shockrings', 1.3, [.6, .4]]]
];

// THE DEMO BEHIND THE TITLE: one painting at a time, built up slowly, then a new ground over it.
// Calm (reduced motion) colors one page in and then holds still.
export function* show(g, { calm = false } = {}) {
  if (calm) { g.starter(LEVELS[0]); yield* colorPage(g, 0); yield 1e9; }
  let hue = 0; const at = ([x, y]) => [g.w * x, g.h * y];
  const next = () => { g.undoStack = []; g.color = EARTH[hue++ % EARTH.length]; g.color2 = EARTH[(hue + 2) % EARTH.length]; };      // nobody can undo the demo, so do not let that pile up
  const drag = (path, seconds, n) => stroke(g, t => at(path(t)), seconds, n);
  const pick = function* (shape, [x0, y0, x1, y1]) { g.setTool('select'); Object.assign(g.opts.select, { how: shape === 'oval' ? 'oval' : 'shape', shape, add: 'new' }); yield* drag(t => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t], .6, 12); yield .5; };
  const pour = (kind, more) => { next(); g.setTool('fill'); Object.assign(g.opts.fill, { kind, look: 'own', ...more }); };      // look at this layer only, so an empty one fills to the edge of the selection
  const STEPS = {
    *ground(shape) { g.addLayer(); pour('blend', { shape }); yield* drag(t => [.3 + .3 * t, .1 + .8 * t], .8, 8); g.mergeDown(); },
    *paint(tool, kind, size, ...paths) { g.setTool(tool); g.opts[tool].kind = kind; g.size[tool] = size; for (const path of paths) { next(); yield* drag(path, 1.8, 90); yield .15; } },
    *shape(shape, box, kind, pattern) { g.addLayer(); yield* pick(shape, box); pour(kind, { pattern }); g.down(...at([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2])); g.up(); },
    *inside(shape, box) { yield* pick(shape, box); },
    *bang(mode, seconds, ...spots) {
      // Stay with the earth colors: no negatives, no trip around the color wheel, and an earth color where the paper would show.
      if (g.picked && g.layer.page.solid) g.addLayer();      // on an empty layer a copy goes off, so the painting below stays whole
      g.setTool('blast'); g.setBlast(mode); g.opts.blast.within = 'out'; Object.assign(g.adv.blast, { flow: 'none', glass: 'tint', color: 'blend', tint: 0, life: 1.8, behind: g.layer.page.solid ? 'second' : 'white' });
      for (const spot of spots) { next(); g.explode(...at(spot), mode, hue); while (g.blast && g.blast.t < seconds) yield .016; g.freeze(); yield .5; }
    },
    *join() { g.unpick(); if (g.layers.length > 1) g.mergeDown(); }
  };
  for (let n = 0; ; n++) { for (const [step, ...how] of PIECES[n % PIECES.length]) { yield* STEPS[step](...how); yield .4; } yield 1.5; }
}

export class Demo {
  constructor(g, opts) { this.g = g; this.run = show(g, opts); this.wait = 0; this.mine = structuredClone([g.opts, g.size, g.color, g.color2, g.adv.blast, g.blasts]); }
  tick(dt) { this.wait -= dt; for (let i = 0; this.wait <= 0 && i < 10; i++) { const s = this.run.next(); if (s.done) return; this.wait += s.value; } }
  // Hand the tools back the way they were.
  stop() { const g = this.g; g.cancel(); Object.assign(g.opts, this.mine[0]); Object.assign(g.size, this.mine[1]); [, , g.color, g.color2, g.adv.blast, g.blasts] = this.mine; }
}

// Play one page to its end: color it, blow it up, freeze, repaint, play, wipe.
export function finish(g, level, mode) {
  g.starter(level); for (const _ of colorPage(g)) g.tick(1 / 60);
  const colored = g.done === g.regions.length && g.regions.length > 0;
  g.setTool('blast'); g.setBlast(mode); g.down(g.w * .4, g.h * .6); g.up();
  while (g.blast && g.blast.t < g.blast.b.end * .4) g.tick(1 / 60);
  g.down(5, 5); g.up();                                  // any tap stops it
  const frozen = g.composite().data; g.play(); for (let i = 0; i < 60; i++) g.tick(1 / 60); g.stop();
  const now = g.composite().data, steady = frozen.every((v, i) => v === now[i]);
  g.down(g.w * .5, g.h * .5); g.up(); while (g.blast) g.tick(1 / 30);
  return { colored, steady, frozen, blank: g.composite().data.every(v => v === 255) };
}
