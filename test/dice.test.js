import { expect, test } from 'vitest';
import { Studio } from '../src/game.js';
import { roll } from '../src/presets.js';

test('controls from the big dice go when you leave that explosion, and your own come back', () => {
  const g = new Studio({ w: 60, h: 40 }); g.setTool('blast'); const names = [];
  for (let i = 0; i < 40; i++) {
    const was = {}; for (const m of ['funhouse', 'glass', 'rings']) was[m] = { ...g.ownControls(m) };
    roll(g); names.push(g.opts.blast.mode); g.setBlast('firecracker'); g.adv.blast.force = 1.5;
    for (const m in was) expect(g.ownControls(m)).toEqual(was[m]);
  }
  expect(new Set(names).size).toBeGreaterThan(5); g.setBlast('glass'); g.adv.blast.force = 2; g.setBlast('rings'); expect(g.ownControls('glass').force).toBe(2); expect(g.ownControls('firecracker').force).toBe(1.5);
});
