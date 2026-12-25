// drums.js - skins with a note, as models. Pure functions that return samples, like synth.js.
import { hitForce, resonate } from './synth.js';

// A DRUM SKIN. A bare round skin rings at 1, 1.59, 2.14, 2.30 ... times its lowest tone: a
// thud without a note. Timpani and tabla are tuned. The air in the kettle, or a black patch
// of paste, drags those modes to 1, 1.5, 2 and 3. That gives a drum a real note, so ours
// can play in the key of the picture.
//
// `bend`: a hard hit stretches the skin, tighter means higher, and as the swing dies down
// the pitch falls back. That fall is the "ooo" in "boom".
const SKIN = [1, 1.5, 2, 3];
function drum({ rate, freq, bright = 1 }, { seconds, loss, bend, at }) {
  const out = new Float32Array(Math.ceil(seconds * rate)), push = hitForce(0.0016 / bright, rate);
  // Near the rim (at = 1) the higher modes move more, in the middle hardly at all.
  SKIN.forEach((ratio, k) => resonate(out, push, freq * ratio, loss * (1 + 1.3 * k), k ? 0.75 * at ** (k * 0.5) : 1, rate, bend));
  let top = 1e-9; for (const v of out) top = Math.max(top, Math.abs(v));
  const fade = Math.min(out.length, 400); for (let k = 0; k < out.length; k++) out[k] *= 0.9 / top * Math.min(1, (out.length - 1 - k) / fade);
  return out;
}
// Three variants of each take turns, so that no two hits in a row are quite alike.
export const kick = (o) => drum(o, { seconds: 0.5, loss: 9 + 2 * (o.variant || 0), bend: 0.5 + 0.12 * (o.variant || 0), at: 0.1 });
export const tom = (o) => drum(o, { seconds: 0.55, loss: 10, bend: 0.12, at: 0.3 + 0.2 * (o.variant || 0) });
