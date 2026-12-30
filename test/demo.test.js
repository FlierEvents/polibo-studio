import { expect, test } from 'vitest';
import { Studio } from '../src/game.js';
import { Demo } from '../src/autopilot.js';

// Three paintings of about a minute each, played on a small page.
test('the title demo paints on and on, and hands the tools back', () => {
  const g = new Studio({ w: 160, h: 100 }), before = structuredClone([g.opts, g.size, g.color, g.color2, g.adv.blast]), demo = new Demo(g), used = new Set(), bangs = new Set(); let most = 0, grounds = 0, looks = 0;
  g.on('blast', e => bangs.add(e.mode));
  for (let i = 0, was = ''; i < 30 * 240; i++) {
    demo.tick(1 / 30); g.tick(1 / 30); used.add(g.tool); most = Math.max(most, g.layers.length);
    const now = g.tool + g.opts.fill.kind; if (now === 'fillblend' && now !== was) grounds++; was = now;
    if (i % 60 === 59 && !g.blast) { looks++;      // while pieces fly, the page itself is bare
      const d = g.composite().data, seen = new Set(); let white = 0; for (let j = 0; j < d.length; j += 4) { seen.add(d[j] << 16 | d[j + 1] << 8 | d[j + 2]); if (d[j] + d[j + 1] + d[j + 2] > 750) white++; } expect(seen.size, `second ${i / 30 | 0}`).toBeGreaterThan(20); expect(white / (d.length / 4), `second ${i / 30 | 0}`).toBeLessThan(.1); }
  }
  expect(grounds).toBeGreaterThan(3); expect([...used].sort()).toEqual(['blast', 'brush', 'fill', 'mix', 'select', 'smear']); expect(bangs.size).toBeGreaterThan(9); expect(most).toBe(2); expect(looks).toBeGreaterThan(60);
  demo.stop(); expect([g.opts, g.size, g.color, g.color2, g.adv.blast]).toEqual(before);
});
