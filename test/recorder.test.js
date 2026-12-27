import { describe, expect, test } from 'vitest';
import { clipSize, FPS, STILL, timeline } from '../src/recorder.js';
import { SETTINGS } from '../src/config.js';

const one = 1 / FPS, gesture = (from, n, first = true) => Array.from({ length: n }, (_, i) => ({ at: from + i * one, first: first && !i }));
const near = (a, b) => expect(a).toBeCloseTo(b, 9), gaps = t => [...t.at.slice(1), t.length].map((v, i) => v - t.at[i]);
describe('clip timing', () => {
  const two = [...gesture(0, 30, false), ...gesture(60, 30)];      // a minute of thinking between two strokes
  test('waiting between gestures is left out, and there is no pause unless asked for', () => { const t = timeline(two); near(t.length, 2); near(t.at[30], 1); for (const g of gaps(t)) near(g, one); });
  test('a pause goes between gestures, not before the first or after the last', () => { const t = timeline(two, { pause: 1.5 }); near(t.at[0], 0); near(t.at[30], 2.5); near(t.length, 3.5); near(gaps(t)[29], one + 1.5); });
  test('a hand resting in the middle of a gesture does not hold up the clip', () => { near(timeline([{ at: 0 }, { at: 9 }]).at[1], STILL); });
  test('in real time every frame keeps its own time', () => { const t = timeline(two, { live: true, end: 70, pause: 2, ease: 'both' }); expect(t.at).toEqual(two.map(f => f.at)); near(t.length, 70); });
  for (const ease of Object.keys(SETTINGS.find(s => s[0] === 'recEase')[4])) test(`easing (${ease}) keeps the order and the length`, () => { const t = timeline(two, { ease, pause: 1 }); near(t.length, 3); near(t.at[30], 2); for (const g of gaps(t)) expect(g).toBeGreaterThan(0); });
  test('easing slows the end it is named after', () => { const g = ease => gaps(timeline(gesture(0, 30, false), { ease })), slow = (a, b) => expect(a).toBeGreaterThan(b * 2); let a = g('in'); slow(a[0], a[29]); a = g('out'); slow(a[29], a[0]); a = g('both'); slow(a[0], a[15]); slow(a[29], a[15]); near(a[0], a[29]); });
  test('a clip is even in size, keeps its shape and stays within 4K', () => { expect(clipSize(959, 535)).toEqual([958, 534]); for (const [w, h] of [[5546, 2916], [2916, 5546], [4000, 4000]]) { const [W, H] = clipSize(w, h); expect(W % 2 + H % 2).toBe(0); expect(W * H).toBeLessThanOrEqual(3840 * 2160); expect(Math.abs(W / H - w / h)).toBeLessThan(.01); } });
});
