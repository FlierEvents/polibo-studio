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

// Explosions that say what they are within half a second and are quick to freeze, in threes
// that look good on top of each other: one that throws, one that breaks, one that bends.
const STACKS = [['flyout', 'glass', 'whirlpool'], ['fireworks', 'bricks', 'shockrings'], ['firecracker', 'apart', 'zigzag'], ['colorburst', 'diamonds', 'liquify'], ['popcorn', 'strips', 'ripples'], ['splats', 'confetti', 'accordion']];
const FILLS = [['multi', 'terrazzo'], ['mono', 'dots'], ['multi', 'petals'], ['mono', 'zigzag'], ['multi', 'sweets'], ['mono', 'checks']];

// Bright, and each one far from the last, so a smear between two stays clean.
const LOUD = [[255, 92, 92], [40, 150, 255], [255, 200, 40], [150, 90, 235], [30, 190, 150], [255, 120, 190], [255, 140, 40]];

// THE DEMO BEHIND THE TITLE: everything at once, and fast. Color goes down in giant strokes,
// gets smeared, and then explosion goes off on top of explosion, each one blowing up the
// frozen wreckage of the last, with a smear through the middle of it all.
// Calm (reduced motion) colors one page in and then holds still.
export function* show(g, { calm = false } = {}) {
  if (calm) { g.starter(LEVELS[0]); yield* colorPage(g, 0); yield 1e9; }
  const { w, h } = g, quick = (path, s) => stroke(g, t => { const [x, y] = path(t); return [w * x, h * y]; }, s, Math.ceil(s * 60));
  let hue = 0; const next = () => { g.color = LOUD[hue++ % LOUD.length]; g.color2 = LOUD[(hue + 2) % LOUD.length]; };
  const eye = h > w ? .3 : .45;      // on a phone the title covers the middle, so aim above it
  const smear = (kind, path, s) => { g.setTool('smear'); g.opts.smear.kind = kind; g.size.smear = 5; return quick(path, s); };
  const pour = (n, x, y) => { g.setTool('fill'); [g.opts.fill.kind, g.opts.fill.pattern] = FILLS[n % FILLS.length]; next(); g.down(w * x, h * y); g.up(); };
  // By the blast's own clock, so the demo looks the same at any speed. The next one starts
  // on what this one leaves hanging in the air.
  function* bang(mode, x, y, share) { g.setTool('blast'); g.explode(w * x, h * y, mode, hue++); while (g.blast && g.blast.t < g.blast.b.end * share) yield .02; g.freeze(); yield .06; }
  for (let n = 0; ; n++) {
    g.undoStack = [];      // nobody can undo the demo, so do not let it pile up
    const flip = n % 2 ? x => 1 - x : x => x, one = STACKS[n % STACKS.length], two = STACKS[(n + 3) % STACKS.length];
    for (let i = 0; i < 3; i++) { g.setTool('brush'); g.opts.brush.kind = i === 1 ? 'oil' : 'house'; g.size.brush = 7; next(); yield* quick(t => [flip(i % 2 ? 1 - t : t), .22 + .28 * i + .07 * Math.sin(t * TAU)], .22); }
    for (let i = 0; i < 3; i++) { pour(n * 3 + i, .5, .09 + .27 * i); yield .06; }      // into the gaps between them
    yield* smear('finger', t => [flip(.08 + .84 * t), .5 + .36 * Math.sin(t * TAU * 2)], .45);
    yield* bang(one[0], flip(.3), eye, .24); yield* bang(one[1], flip(.7), eye + .1, .24); yield* bang(one[2], .5, eye, .34);
    yield* smear('bristle', t => [.5 + (.12 + .3 * t) * Math.cos(t * TAU * 1.5), eye + (.12 + .3 * t) * Math.sin(t * TAU * 1.5)], .6);
    yield* bang(two[0], flip(.65), eye, .24); yield* bang(two[1], flip(.3), eye + .1, .24); yield* bang(two[2], .5, eye, .34);
    yield* smear('streak', t => [flip(.9 - .8 * t), .25 + .5 * t + .15 * Math.sin(t * TAU * 2)], .45);
  }
}

export class Demo {
  constructor(g, opts) { this.g = g; this.run = show(g, opts); this.wait = 0; this.mine = structuredClone([g.opts, g.size, g.color, g.color2]); }
  tick(dt) { this.wait -= dt; for (let i = 0; this.wait <= 0 && i < 10; i++) { const s = this.run.next(); if (s.done) return; this.wait += s.value; } }
  // Hand the tools back the way they were.
  stop() { const g = this.g; g.cancel(); Object.assign(g.opts, this.mine[0]); Object.assign(g.size, this.mine[1]); [, , g.color, g.color2] = this.mine; }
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
