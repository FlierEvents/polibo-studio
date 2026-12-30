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

// Explosions in twos: one that bends or recolors the page, then one that breaks up what is left.
const BANGS = [['popart', 'flock'], ['whirlpool', 'glass'], ['shockrings', 'dominoes'], ['stir', 'flyout'], ['flowers', 'bricks'], ['wackybend', 'checker'], ['taffy', 'sunburst'], ['ripples', 'diamonds']];
// Where the clicks land, as shares of the page. Each one is far from the last.
const CLICKS = [[.22, .25], [.78, .7], [.75, .2], [.25, .75]];
// The painting in between: a smear and an effect, each in one big sweep.
const SMEARS = ['swirl', 'wet', 'bristle', 'swirl', 'push'], EFFECTS = ['twirl', 'ripple', 'crystal', 'bulge', 'melt', 'untwirl', 'scatter'];
const SWEEPS = [t => [.08 + .84 * t, .45 + .33 * Math.sin(t * TAU)], t => [.5 + (.1 + .32 * t) * Math.cos(t * TAU * 1.3), .45 + (.1 + .32 * t) * Math.sin(t * TAU * 1.3)], t => [.5 + .4 * Math.sin(t * TAU), .45 + .32 * Math.sin(t * TAU * 2)]];

// Clay, sand, moss, ochre, bark, rose and slate, each one far from the last.
const EARTH = [[184, 88, 58], [228, 205, 168], [112, 122, 70], [206, 150, 62], [94, 64, 50], [205, 145, 120], [74, 104, 104]];
// Something to blow up, as most explosions show little on white paper: blocks, slanted bands or rings.
const PAGES = [(x, y) => Math.floor(x * 5) + 3 * Math.floor(y * 5), (x, y) => Math.floor((x + y) * 6), (x, y) => Math.floor(Math.hypot(x - .5, y - .4) * 9)];
function cover(g, n) {
  const { w, h } = g, d = g.page.data, big = Math.max(w, h), at = PAGES[n % PAGES.length];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { [d[i], d[i + 1], d[i + 2]] = EARTH[(at((x + (big - w) / 2) / big, (y + (big - h) / 2) / big) + n) % EARTH.length]; d[i + 3] = 255; }
  g.page.markAll();
}

// THE DEMO BEHIND THE TITLE: an earthy page, quick clicks around it with one explosion, a smear
// and an effect swept through the wreckage, and then the same with another explosion.
// Calm (reduced motion) colors one page in and then holds still.
export function* show(g, { calm = false } = {}) {
  if (calm) { g.starter(LEVELS[0]); yield* colorPage(g, 0); yield 1e9; }
  let hue = 0, turn = 0; const next = () => { g.undoStack = []; g.color = EARTH[hue++ % EARTH.length]; g.color2 = EARTH[(hue + 2) % EARTH.length]; };      // nobody can undo the demo, so do not let that pile up
  const low = g.h > g.w ? .6 : 1;      // on a phone the title covers the middle, so aim above it
  const sweep = (tool, kind) => { next(); g.setTool(tool); g.opts[tool].kind = kind; g.size[tool] = 5; const path = SWEEPS[turn++ % SWEEPS.length]; return stroke(g, t => { const [x, y] = path(t); return [g.w * x, g.h * y * low]; }, .32, 20); };
  for (let n = 0; ; n++) {
    cover(g, n);
    for (const mode of BANGS[n % BANGS.length]) {
      // Stay with the earth colors: no negatives, no trip around the color wheel, and shapes and
      // sparks in the two colors in hand.
      g.setTool('blast'); g.setBlast(mode); Object.assign(g.adv.blast, { flow: 'none', glass: 'tint', color: 'blend', tint: 0 });
      for (const [x, y] of CLICKS) {
        next(); g.explode(g.w * (n % 2 ? 1 - x : x), g.h * y * low, mode, hue);
        // At double speed, by the blast's own clock, so the demo looks the same on any screen.
        // The next click catches what this one leaves hanging in the air.
        while (g.blast && g.blast.t < .42) { yield .016; if (g.blast) g.blast.t += .016; }
        g.freeze(); yield .016;
      }
      yield* sweep('smear', SMEARS[turn % SMEARS.length]); yield* sweep('mix', EFFECTS[turn % EFFECTS.length]);
    }
  }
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
