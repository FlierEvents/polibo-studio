// autopilot.js - a player made of code. It runs the demo behind the title and it
// plays every starter page in the tests. It only uses the same calls a person's
// pointer does, so if the autopilot can finish a page, so can you.
import { C, goldenColor } from './colors.js';
import { LEVELS } from './levels.js';
import { MODES } from './blast.js';
import { ART } from './art.js';
import { TAU } from './math.js';

// GENERATOR FUNCTIONS. function* can pause at `yield` and carry on later, so a
// long performance reads top to bottom. Each yielded number is seconds to wait.
export function* stroke(g, path, seconds = .8, n = 30) {
  g.down(...path(0));
  for (let i = 1; i <= n; i++) { yield seconds / n; g.move(...path(i / n)); }
  g.up();
}
export function* colorPage(g, wait = .1) { for (let i = 0; i < 200 && g.colorNext(C); i++) yield wait; }

export function* show(g, { calm = false } = {}) {
  const modes = Object.keys(MODES), arts = Object.keys(ART);
  for (let n = 0; ; n++) {
    g.starter(LEVELS[n % LEVELS.length]); yield .4;
    yield* colorPage(g, calm ? 0 : .13);
    if (calm) { yield 1e9; }
    const { w, h, u } = g;
    g.setTool('brush'); g.opts.brush.kind = ['rainbow', 'vines', 'rings', 'drips', 'grass', 'spring'][n % 6]; g.size.brush = 3; g.color = goldenColor(n + 2);
    yield* stroke(g, t => [w * (.08 + .84 * t), h * (.2 + .1 * Math.sin(t * TAU))], 1.1); yield .9;
    g.setTool('stamp'); g.size.stamp = 3;
    for (let i = 0; i < 3; i++) { g.opts.stamp.name = arts[(n * 5 + i * 3) % arts.length]; g.down(w * (.2 + .3 * i), h * .84); g.up(); yield .25; }
    g.addSticker(arts[(n * 3 + 1) % arts.length], ['hop', 'spin', 'sway'][n % 3], w * .8, h * .3); g.selected = null; yield .5;
    g.setTool('blast'); g.explode(w * .5, h * .5, modes[(n * 5 + 1) % modes.length], n + 3);
    // Wait by the blast's own clock, so the demo looks the same at any speed.
    while (g.blast && g.blast.t < g.blast.b.end * .4) yield .02;
    g.freeze(); yield 1.1;
    g.setTool('brush'); g.opts.brush.kind = 'house'; g.size.brush = 2; g.color = C.ink;     // paint on top of the frozen blast
    yield* stroke(g, t => [w * (.3 + .4 * t), h * .5 + 40 * u * Math.sin(t * TAU * 2)], .9); yield .4;
    g.play(); yield 4.5; g.stop(); yield .3;
  }
}

export class Demo {
  constructor(g, opts) { this.g = g; this.run = show(g, opts); this.wait = 0; }
  tick(dt) { this.wait -= dt; for (let i = 0; this.wait <= 0 && i < 10; i++) { const s = this.run.next(); if (s.done) return; this.wait += s.value; } }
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
