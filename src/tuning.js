// tuning.js - scales, snapping to the nearest note, and being slightly off.
//
// We hear pitch by RATIO: from 200 to 400 Hz sounds like the same jump as from
// 400 to 800. So every step here multiplies and every distance is a logarithm.
import { golden, semitone } from './math.js';

const ROOT = 0; // counted in semitones from middle C

// Twelve equal steps make an octave, so one step is the twelfth root of 2.
// The harmonic scale uses plain fractions instead: the tones hidden in one string.
const equal = (...steps) => steps.map((n) => 2 ** (n / 12));
export const SCALES = {
  pentatonic: { label: 'Pentatonic', ratios: equal(0, 2, 4, 7, 9), chord: [0, 3, 5, 7, 8] },

  dorian: { label: 'Dorian', ratios: equal(0, 2, 3, 5, 7, 9, 10), chord: [0, 4, 7, 9, 11] },

  harmonic: { label: 'Harmonic series', ratios: [8, 9, 10, 11, 12, 13, 14, 15].map((n) => n / 8), chord: [0, 4, 8, 10, 12] },
};
const ORDER = Object.keys(SCALES);

export const scaleFor = (setting, level) => (SCALES[setting] ? setting : ORDER[level % ORDER.length]);

const ratiosOf = scale => SCALES[scale] || PASSING[scale.slice(8)];
// Step 0 is middle C. mod() wraps the step into one octave, and each whole octave
// above or below doubles or halves the frequency.
export function note(scale, step, root = semitone(ROOT - 9)) {
  const { ratios } = ratiosOf(scale);
  const size = ratios.length;
  return root * ratios[((step % size) + size) % size] * 2 ** Math.floor(step / size);
}

// LAND ON SOME NOTES, PASS THROUGH OTHERS. The five notes of the pentatonic scale have no two
// a semitone apart, so any of them can ring over any other: sounds land there. A sweep
// may also touch the two notes in the wide gaps, as a singer slides into the next one:
//      C  D  E (F) G  A (B) C
const PASSING = { pentatonic: { ratios: equal(0, 2, 4, 5, 7, 9, 11) } };
// Every note from one frequency to another. A sweep walks these instead of sliding.
export function stairs(scale, from, to) {
  const pass = PASSING[scale] ? 'passing-' + scale : scale, a = nearest(pass, from), b = nearest(pass, to), way = Math.sign(b - a);
  return Array.from({ length: Math.abs(b - a) + 1 }, (_, k) => note(pass, a + way * k));
}

// Snap any frequency to the scale. "Nearest" is measured by ratio, not in Hz: the
// middle between 200 and 400 is 283 to the ear (200 x sqrt 2), not 300.
export function nearest(scale, freq) {
  const { ratios } = ratiosOf(scale);
  const start = Math.floor(Math.log2(freq / note(scale, 0))) * ratios.length;
  let best = start;
  const off = (step) => Math.abs(Math.log2(freq / note(scale, step)));
  for (let s = start; s <= start + ratios.length; s++) if (off(s) < off(best)) best = s;
  return best;
}

// SLIGHTLY OUT OF TUNE. 100 cents = one semitone. Most of the error belongs to the
// note, always the same, as on a real instrument. The rest is new with each touch.
// At most 5 cents: that is alive. More than about 10 is simply out of tune.
// All of it random would hide which note is which; none of it sounds like a machine.
export function detune(step, cents, random = Math.random) {
  const fixed = golden(Math.abs(step) * 7 + 3) * 2 - 1;
  const loose = random() * 2 - 1;
  return 2 ** ((cents * (0.6 * fixed + 0.4 * loose)) / 1200);
}
