// synth.js - small physical models. Each returns an array of samples, nothing
// else: no browser, no audio player, no memory. The numbers were tuned together
// in the marble game Knock Twice, so change them only by ear.
//
// A sample is the position of a loudspeaker cone at one moment. `rate` is how
// many there are per second, usually 48000.
import { clamp, golden, lerp, rng, smooth } from './math.js';

const TAU = Math.PI * 2;
const LN1000 = Math.log(1000);
// DECAY. Everything here loses the same SHARE of its energy each moment, so its
// size follows e^(-loss t). T60 is the time to fall by 60 dB, which is a factor
// of 1000:   e^(-loss t) = 1/1000   ->   t = ln(1000) / loss
export const t60 = (loss) => LN1000 / loss;

// ONE RINGING MODE. The honest way is to add up sin(w n) e^(-loss n / rate), with
// a sine and an exponential for every sample. This does the same with two
// multiplications. A decaying sine obeys a simple rule about its own past:
//     y[n] = 2 r cos(w) y[n-1] - r^2 y[n-2] + push[n]
// w = angle turned per sample, r = share of size left after one sample.
// Picture a point spiralling inward; y is its height:
//        . o        each step turns by w and shrinks by r
//      .     .
//     .   x   o  -> the height wobbles and dies away
// `push` is the force of the hit, sample by sample. `bend` starts the pitch a
// little high and lets it settle, as a hard-hit bar does while it is stretched.
export function resonate(out, push, freq, loss, gain, rate, bend = 0) {
  const w = (TAU * freq) / rate;
  const r = Math.exp(-loss / rate);
  let a = 2 * r * Math.cos(w);
  const b = -r * r;
  const g = gain * Math.sin(w);
  let y1 = 0;
  let y2 = 0;
  for (let n = 0; n < out.length; n++) {
    if (bend > 0 && n % 32 === 0) a = 2 * r * Math.cos(w * (1 + bend * Math.exp((-2 * loss * n) / rate)));
    const y = a * y1 + b * y2 + (n < push.length ? push[n] * g : 0);
    out[n] += y;
    y2 = y1;
    y1 = y;
  }
}

// OVERTONES THAT STAY IN KEY. A plain bar of wood or metal, held at neither end, rings at 1,
// 2.756, 5.404 and 8.933 times its lowest note: a clank that belongs to no key. Makers of
// marimbas carve wood away underneath until the overtones land on notes. Here they become
// 1, 3, 6 and 9, close enough to still sound like a bar.
//
// Why these? Twice as fast is an octave, the same note again. Three times is an octave and a
// fifth, and a fifth above a note of these scales is nearly always in them too. Factors
// of 5 or 7 would not be.
// `shape` is how far each part of the bar swings in that mode, 0..1 along it:
//      __          __
//        \__    __/         where the curve crosses zero nothing moves: a node.
//     ------\__/------      Hit it there and that overtone stays silent.
const bar = [1, 3, 6, 9].map((ratio, k) => ({
  ratio,
  shape: (x) => Math.cos((k + 2) * Math.PI * x),
}));

// A PLATE (clay). Waves run both ways, m across and n down. A plate with sides 1 and sqrt 2
// rings at (m^2 + 2 n^2) / 3, and for these six that is exactly 1, 2, 3, 4, 6 and 8: all
// made of twos and threes, so a crowded clack, but one with a note.
const plate = [[1, 1], [2, 1], [1, 2], [2, 2], [4, 1], [4, 2]].map(([m, n]) => ({
  ratio: (m * m + 2 * n * n) / 3,
  shape: (x) => Math.sin(m * Math.PI * lerp(0.12, 0.88, x)) * Math.sin(n * Math.PI * 0.4),
}));

// WHAT A MATERIAL IS, to the ear: which overtones it has, and how fast they die.
// loss = b0 + b1 f^2. b0 is loss that every tone suffers, b1 punishes high tones,
// so a knock starts bright and ends mellow. Clay loses fast, metal hardly at all.
export const MATERIALS = {
  clay: { label: 'Clay', modes: plate, b0: 26, b1: 4e-5, contact: 0.0009 },
  wood: { label: 'Wood', modes: bar, b0: 9, b1: 1.6e-5, contact: 0.0007 },
  metal: { label: 'Metal', modes: bar, b0: 2, b1: 6e-7, contact: 0.00025 },
  glass: { label: 'Glass', modes: bar, b0: 4.5, b1: 1.6e-6, contact: 0.00015 },
};
export const lossOf = (material, freq, ring = 1) =>
  (MATERIALS[material].b0 + MATERIALS[material].b1 * freq * freq) / ring;

// THE HOLLOW BODY behind strings and hits: three low air and wood resonances, as
// in a small guitar. They ring at the same pitch whatever note is played, so they had better
// be notes of the scale themselves: `box` holds their three pitches (see recipes.js).
const BODY = [[24, 1], [30, 0.8], [42, 0.45]]; // loss, weight
const BOX = [110, 196, 392]; // Hz: A, G, G

// HARDER IS BRIGHTER. Two solids stay in touch for a time ~ speed^(-1/5) (Hertz).
// A short push contains higher tones than a long one, the way a pin makes a
// sharper dent than a thumb. So a hard hit wakes the high modes.
export const contactTime = (material, speed, bright = 1) =>
  MATERIALS[material].contact / (bright * Math.max(0.05, speed) ** 0.2);

// The push itself: half a sine wave, scaled to add up to 1 so that contact time
// changes the color and not the loudness.
export function hitForce(seconds, rate) {
  const n = Math.max(1, Math.round(seconds * rate));
  const push = Float32Array.from({ length: n }, (_, k) => Math.sin((Math.PI * (k + 0.5)) / n));
  const sum = push.reduce((a, b) => a + b, 0);
  return push.map((v) => v / sum);
}

// A HIT: one short push drives every mode of the object, plus the hollow body.
export function strike({
  rate, freq, material = 'wood', speed = 0.5, at = 0.5, ring = 1, bright = 1, body = 0, bend = 0, box = BOX,
}) {
  const { modes } = MATERIALS[material];
  const push = hitForce(contactTime(material, speed, bright), rate);
  const longest = Math.max(t60(lossOf(material, freq, ring)), body > 0 ? 0.3 : 0);
  const out = new Float32Array(Math.ceil(clamp(longest, 0.05, 3) * rate));
  modes.forEach((m, k) => {
    const f = freq * m.ratio;
    if (f > rate * 0.45) return;
    resonate(out, push, f, lossOf(material, f, ring), m.shape(at) / (1 + k * 0.6), rate, bend);
  });
  if (body > 0) BODY.forEach(([loss, weight], k) => resonate(out, push, box[k], loss, body * weight * 0.8, rate));
  return finish(out, rate);
}

// A PLUCKED STRING (Karplus-Strong). A loop of samples one period long goes round
// and round. Each time round, every sample is averaged with its neighbour:
//     +-> [ loop: rate / freq samples ] --> out
//     |                                 |
//     +--- all-pass <--- average x g <--+
// Averaging hardly touches slow waves and wears fast ones away, so the twang
// turns into a soft hum, like a real string. g sets how long it lasts.
// TUNING. A loop has a whole number of samples, but 48000 / 440 = 109.09. Rounding
// would be out of tune, worse the higher the note. The all-pass filter delays by
// the missing fraction without changing any tone's loudness.
// `at` is where the string is plucked: subtracting a copy shifted by that share of
// the loop removes the overtones that have a node there.
export function pluck({ rate, freq, seconds = 1.2, ring = 1, bright = 1, at = 0.3, body = 0, box = BOX, seed = 1 }) {
  const decayTime = seconds * ring;
  const g = Math.pow(1000, -1 / (freq * decayTime));
  const period = rate / freq;
  const N = Math.floor(period - 0.5 - 0.1);
  const part = period - 0.5 - N;
  const c = (1 - part) / (1 + part);

  const random = rng(seed);
  const loop = new Float32Array(N);
  let soft = 0;
  const open = clamp(0.35 * bright, 0.08, 1); // a soft thumb or a hard pick
  for (let k = 0; k < N; k++) loop[k] = soft += open * (random() * 2 - 1 - soft);
  const shift = Math.max(1, Math.round(N * at));
  const burst = loop.map((v, k) => v - loop[(k + N - shift) % N]);
  const mean = burst.reduce((a, b) => a + b, 0) / N;
  const peak = burst.reduce((a, b) => Math.max(a, Math.abs(b - mean)), 1e-9);
  burst.forEach((v, k) => (loop[k] = (v - mean) / peak));

  const out = new Float32Array(Math.ceil(clamp(decayTime, 0.1, 3) * rate));
  let last = 0;
  let inBefore = 0;
  let outBefore = 0;
  for (let n = 0, k = 0; n < out.length; n++, k = (k + 1) % N) {
    const now = loop[k];
    out[n] = now * 0.6;
    const mixed = g * 0.5 * (now + last);
    last = now;
    outBefore = c * mixed + inBefore - c * outBefore;
    inBefore = mixed;
    loop[k] = outBefore;
  }
  if (body > 0) {
    const string = out.slice();
    BODY.forEach(([loss, weight], k) => resonate(out, string, box[k], loss, (body * weight * 4 * loss) / rate, rate));
  }
  return finish(out, rate);
}

// FM CHIRP. One wave wobbles the angle of another: sin(p + index sin(ratio p)).
// That adds tones at f, f +- ratio f, f +- 2 ratio f ... and `index` says how many
// are heard. `ratio` picks the color. Whole numbers give the overtones of a string, and
// one half gives those of a string an octave lower. In-between ratios such as 1.41 give a
// clank in no key, so none are used. The index fades: it starts bright and ends pure.
//
// STAIRS, NOT SLIDES. `path` is the list of notes to step through. A smooth slide passes
// every pitch, and most of those are in no key. The angle p runs on from one step to
// the next, so there is no click between them.
//      ____            slide:  /      stairs:      __
//                             /                 __|
export function chirp({ rate, path, seconds = 0.15, ratio = 2, index = 2, flutter = 0 }) {
  const out = new Float32Array(Math.ceil(seconds * rate));
  let p = 0;
  for (let n = 0; n < out.length; n++) {
    const t = n / out.length;
    const f = path[Math.floor(t * path.length)] * (1 + flutter * Math.sin(TAU * 28 * (n / rate)));
    p += (TAU * f) / rate;
    const loud = Math.min(1, t / 0.08) * Math.exp(-LN1000 * Math.max(0, t - 0.08));
    out[n] = loud * Math.sin(p + index * (1 - t) ** 2 * Math.sin(ratio * p));
  }
  return finish(out, rate);
}

// GRIT. Noise, let through in grains that start at random moments and thin out.
// The one-pole filter (low += part of the difference) dulls it as it settles.
export function rubble({ rate, seconds = 0.4, bright = 1, seed = 1 }) {
  const random = rng(seed);
  const out = new Float32Array(Math.ceil(seconds * rate));
  let low = 0;
  let grain = 0;
  for (let n = 0; n < out.length; n++) {
    const t = n / out.length;
    if (random() < (90 * (1 - t)) / rate) grain = 0.4 + random() * 0.6;
    grain *= 1 - 140 / rate;
    low += clamp(0.22 * bright * (1 - 0.7 * t), 0.01, 1) * (random() * 2 - 1 - low);
    out[n] = low * (grain + 0.5 * (1 - t) ** 3) * 1.6;
  }
  return finish(out, rate);
}

// Fade the last 6 ms to zero. Stopping anywhere else makes the cone jump: a click.
function finish(out, rate) {
  const n = Math.min(out.length, Math.round(rate * 0.006));
  for (let k = 0; k < n; k++) out[out.length - 1 - k] *= k / n;
  return out;
}

// REVERB TIME (Sabine). Sound dies faster in a small or soft room, because it
// meets walls more often and loses more each time:
//     T60 = 0.161 x volume / (surface x absorption)
export const roomShape = (size) => [size, size * 0.8, size * 0.42];
export function reverbTime(size, absorb) {
  const [x, y, z] = roomShape(size);
  return (0.161 * x * y * z) / (2 * (x * y + y * z + x * z) * absorb);
}

// THE ROOM, as what one ear hears after a single clap.
// EARLY: a wall is a mirror, so an echo is a straight line from a mirrored clap.
//        | wall |
//    *' .|. . . |        *  the clap      *' its mirror image
//        | `  * |        o  the ear       distance / speed of sound = delay
//        |   `o |
// LATE: soon there are too many echoes to tell apart, so noise fading at Sabine's
// rate does the job. Both ears get equal total energy, so size never changes volume.
export function room({ rate, size = 9, absorb = 0.24, seed = 3 }) {
  const rt = clamp(reverbTime(size, absorb), 0.1, 3);
  const loss = LN1000 / rt;
  const dims = roomShape(size);
  const from = dims.map((d, k) => d * [0.37, 0.61, 0.45][k]);
  const length = Math.ceil(rt * 1.1 * rate);
  const c = 343; // speed of sound, m/s

  return [-0.1, 0.1].map((ear, side) => {
    const out = new Float32Array(length);
    const to = dims.map((d, k) => d * [0.68, 0.33, 0.45][k] + (k === 0 ? ear : 0));

    const order = 3;
    const keep = Math.sqrt(1 - absorb); // amplitude left after one bounce
    const axis = dims.map((d, k) => {
      const list = [];
      for (let m = -order; m <= order; m++) {
        list.push([2 * m * d + from[k] - to[k], Math.abs(2 * m)]);
        list.push([2 * m * d - from[k] - to[k], Math.abs(2 * m - 1)]);
      }
      return list;
    });
    const direct = Math.hypot(...from.map((v, k) => v - to[k]));
    for (const [x, bx] of axis[0])
      for (const [y, by] of axis[1])
        for (const [z, bz] of axis[2]) {
          const bounces = bx + by + bz;
          if (bounces === 0 || bounces > order) continue; // the dry sound is separate
          const d = Math.hypot(x, y, z);
          const n = Math.round(((d - direct) / c) * rate);
          if (n < length) out[n] += (direct / d) * keep ** bounces;
        }

    const random = rng(seed + side);
    const start = (size * 1.2) / c; // one crossing of the room, roughly
    let low = 0;
    for (let n = 0; n < length; n++) {
      const t = n / rate;
      const open = 0.12 + 0.6 * Math.exp((-3 * t) / rt);
      low += open * (random() * 2 - 1 - low);
      const fadeIn = clamp((t - start * 0.3) / start, 0, 1);
      out[n] += (low / Math.sqrt(open / (2 - open))) * 0.14 * fadeIn * Math.exp(-loss * t);
    }
    const energy = Math.sqrt(out.reduce((a, v) => a + v * v, 0));
    return finish(out.map((v) => v / energy), rate);
  });
}

// ONE SPEED, SEVERAL LAYERS. A soft tap is not a quiet slam: different things
// sound. Each layer fades in over its own range, and smooth() has no corners, so
// no step can be heard between them.
//     tap  ####==--..
//     full     ..--==##########
//     slam              ..--==###
//     power 0 ---- 0.5 ---- 1
// `hard` is the speed of a full-force hit in this game (see HARD in recipes.js).
export function touch(speed, hard = 480) {
  const power = clamp(speed / hard, 0.04, 1);
  return {
    power,
    loud: power ** 0.7,
    tap: 1 - smooth(power / 0.45),
    full: smooth((power - 0.12) / 0.4),
    slam: smooth((power - 0.5) / 0.4),
  };
}

// BOUNCES. Each hop keeps a share e of the last one's speed, so gaps and strengths
// shrink together: 1, e, e^2 ... the sound of something settling.
export function rattle(first, e = 0.6, count = 5) {
  const hops = [];
  for (let k = 0, at = first; k < count; k++) {
    hops.push({ at, strength: e ** (k + 1) });
    at += first * e ** (k + 1);
  }
  return hops;
}

// A steady pitch for each of many like things, spread over one octave by the
// golden ratio so that neighbours never sound alike.
export const wallPitch = (i) => 170 * 2 ** golden(i);
