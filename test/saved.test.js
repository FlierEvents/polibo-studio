import { afterEach, expect, test, vi } from 'vitest';
import { Studio } from '../src/game.js';
import { loadControls, saveControls } from '../src/storage.js';

afterEach(() => vi.unstubAllGlobals());
test('dice rolls that once stuck to an explosion are dropped, and later changes are kept', () => {
  const kept = {}; vi.stubGlobal('localStorage', { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } });
  const g = new Studio({ w: 60, h: 40 }); g.setBlast('funhouse'); g.adv.blast.bend = 2.5; saveControls(g);
  expect(loadControls().blasts).toEqual({ funhouse: { bend: 2.5 } });
  const [key] = Object.keys(kept), old = JSON.parse(kept[key]); delete old.clean; old.adv = { brush: { amount: 2 } }; kept[key] = JSON.stringify(old);
  expect(loadControls().blasts).toBeUndefined(); expect(loadControls().adv).toEqual({ brush: { amount: 2 } });
});
