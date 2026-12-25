// Plays every sound event soft, medium and hard into memory, through the real
// audio path, and prints what came out:   npm run measure
//   peak   highest sample (1 would be the limit)     rms    loudest 20 ms
//   Hz     spectral centroid, the balance point of the tone: brightness
//   ms     time to compute it                        end    last sample, 0 = no click
import { chromium } from 'playwright';
import { preview } from 'vite';
const args = ['--enable-unsafe-swiftshader']; if (process.getuid?.() === 0) args.push('--no-sandbox');
let browser; for (const o of [{}, { channel: 'chrome' }, { channel: 'msedge' }]) { try { browser = await chromium.launch({ ...o, args }); break; } catch { /* next */ } }
const server = await preview({ preview: { port: 0 } }), page = await browser.newPage(); await page.goto(server.resolvedUrls.local[0]); await page.waitForTimeout(500);
const C = [176, 72, 60], S = (a, b, c) => [a, b, c];
const cases = {
  touch: S({ what: 'crayon', size: 0 }, { what: 'crayon', size: 2 }, { what: 'crayon', size: 5 }), rub: S({ what: 'crayon', speed: 150 }, { what: 'crayon', speed: 700 }, { what: 'crayon', speed: 2000 }),
  bounce: S({ i: 0, speed: 150 }, { i: 0, speed: 700 }, { i: 0, speed: 2000 }), land: S({ speed: 90 }, { speed: 350 }, { speed: 800 }), dry: S({ move: 'rise', i: 1 }, { move: 'pop', i: 2 }, { move: 'swim', i: 3 }), creature: S({ move: 'hop' }, { move: 'flutter' }, { move: 'flutter' }),
  drip: S({}, {}, {}), spray: S({ what: 'cubes', i: 1 }, { what: 'balls', i: 2 }, { what: 'rings', i: 3 }), stamp: S({ i: 1, size: .1, speed: 0 }, { i: 1, size: .35, speed: 0 }, { i: 1, size: .8, speed: 1500 }), letter: S({ i: 1 }, { i: 5 }, { i: 12 }), corner: S({ i: 0 }, { i: 3 }, { i: 8 }),
  color: S({}, { color: [60, 130, 130] }, { color: [20, 20, 20] }), pick: S({ i: 1, size: .1 }, { i: 1, size: .4 }, { i: 1, size: 1 }), fill: S({ size: .01 }, { size: .2 }, { size: 1 }), region: S({ done: 1, total: 13 }, { done: 7, total: 13 }, { done: 12, total: 13 }), won: S({}, {}, {}),
  place: S({ size: .1, speed: 0 }, { size: .2, speed: 500 }, { size: .5, speed: 1600 }), mega: S({ strength: .2 }, { strength: 1 }, { strength: 4 }), shove: S({}, {}, {}), trash: S({}, {}, {}), snip: S({}, {}, {}), door: S({ open: true }, { open: false }, { open: true }), switch: S({ on: true }, { on: false }, { on: true }), tool: S({ i: 0 }, { i: 6 }, { i: 13 }), nothing: S({}, {}, {}),
  blast: S({ mode: 'bricks', speed: 280 }, { mode: 'bricks', speed: 620 }, { mode: 'bricks', speed: 1000 }), shards: S({ mode: 'bricks', count: 1, size: 34, speed: 70 }, { mode: 'glass', count: 6, size: 20, speed: 125 }, { mode: 'rings', count: 40, size: 12, speed: 300 }), sparks: S({ count: 1 }, { count: 6 }, { count: 40 }), bloom: S({ color: C }, { color: [60, 130, 130] }, { color: null }),
  freeze: S({ far: .1 }, { far: .4 }, { far: .9 }), resume: S({ mode: 'glass' }, { mode: 'bricks' }, { mode: 'rings' }), gone: S({ mode: 'bricks', speed: 280 }, { mode: 'bricks', speed: 620 }, { mode: 'melt', speed: 620 }), hop: S({ i: 0 }, { i: 1 }, { i: 2 }), swing: S({}, {}, {}), voice: S({ hz: 262, level: .2 }, { hz: 392, level: .5 }, { hz: 523, level: .85 }), sample: S({}, {}, {})
};
const rows = await page.evaluate(async cases => {
  const s = paintbox.app.sound, d = paintbox.defaults, out = []; s.settings({ ...d }); s.level = 0;
  // Fourier transform of the loudest stretch, for the centroid.
  const centroid = (x, at) => { const N = 2048; let a = 0, b = 0; for (let k = 2; k < 700; k += 2) { let re = 0, im = 0; for (let n = 0; n < N; n++) { const w = (.5 - .5 * Math.cos(2 * Math.PI * n / N)) * (x[at + n] || 0), p = 2 * Math.PI * k * n / N; re += w * Math.cos(p); im += w * Math.sin(p); } const m = re * re + im * im; a += m * k * 48000 / N; b += m; } return b ? a / b : 0; };
  for (const type in cases) for (let i = 0; i < 3; i++) {
    let seed = 7; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647, e = { color: [176, 72, 60], x: .5, at: .4, ...cases[type][i], type }; await s.measure(e, .1, rand);
    const r = await s.measure(e, 4, rand), W = 960; let peak = 0, best = 0, where = 0; for (const c of [r.left, r.right]) for (const v of c) peak = Math.max(peak, Math.abs(v));
    for (let n = 0; n + W < r.left.length; n += 240) { let q = 0; for (let k = n; k < n + W; k++) q += r.left[k] ** 2 + r.right[k] ** 2; if (q > best) { best = q; where = n; } }
    out.push({ type, how: ['soft', 'medium', 'hard'][i], peak, rms: Math.sqrt(best / W / 2), hz: centroid(r.left, where), ms: r.ms, sounds: r.sounds });
  } return out; }, cases);
const f = (v, n) => String(v).padStart(n);
for (let i = 0; i < rows.length; i += 3) console.log(rows[i].type.padEnd(9), rows.slice(i, i + 3).map(r => `peak ${r.peak.toFixed(2)} rms ${r.rms.toFixed(3)} ${f(Math.round(r.hz), 5)} Hz ${f(r.ms.toFixed(1), 5)} ms x${r.sounds}`).join('  |  '));
await browser.close(); await server.close(); process.exit(0);
