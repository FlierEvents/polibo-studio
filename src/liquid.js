// liquid.js - explosions that bend the picture like wet paint instead of breaking it.
//
// PULLING, NOT PUSHING. "Move every spot of paint to a new place" leaves holes where
// paint is stretched and piles where it is squeezed. So ask the opposite question. For every
// pixel of the page: which spot of the old picture has ended up here?
//
//      old picture              page now
//      . . s . .    <---ask---  . . . . .
//      . . . . .                . . . p .       color(p) = picture(s),   s = field(p)
//
// Every pixel gets exactly one answer, so a stretched picture never has holes. A field is
// that question as a formula. Everything is in page units, measured from your tap.
//
// The same formulas are written twice: here for the picture you keep, and in LIQUID_GLSL
// for the graphics card while it moves. Change both, test/liquid.test.js compares numbers.
import { clamp, mod, rng, smooth, TAU } from './math.js';

export const FIELDS = ['none', 'push', 'run', 'smoke', 'marble', 'whirl', 'ripple', 'taffy', 'tunnel', 'bubble', 'fun', 'glass', 'wax', 'stir', 'waves', 'jelly'];
export const FLOWS = { none: 'Stay as they are', negative: 'Turn inside out and back', shift: 'Go around the color wheel', posterneg: 'Few shades, negative', poster: 'Few shades', trade: 'Trade places', duo: 'My two colors', gray: 'Lose their color' };
const KIND = { none: 0, negative: 1, poster: 2, posterneg: 3, shift: 4, trade: 5, duo: 7, gray: 8 };      // numbers as in glassy()
// Where a field reaches past the edge of the page, the picture folds back like a mirror.
const N = 6, STEPS = 4, HOLES = ['round', 'splash', 'slit'];
export const WHOLE = 620;      // this area and up means the whole page

// WAVY BUT NOT REGULAR. Three sine waves whose lengths share no common measure never line
// up twice, so the sum looks random. Unlike a table of random numbers, it comes out the same
// on every graphics card.
const wob = v => (Math.sin(v) + .5 * Math.sin(2.17 * v + 1.3) + .3 * Math.sin(4.6 * v + 2.1)) / 1.8;

// All numbers one moment of a liquid explosion needs. The same bundle goes to the shader.
export function liquidAt(b, p, t, src = null) {
  // A BRUSH, NOT A WALLPAPER. The area scales everything at once: lengths are measured in
  // steps of `k`, so a small one is the same explosion in miniature.
  //
  // COMING TO REST. Paint slows down as it settles. With q running from 0 to 1, 1 - (1 - q)^2
  // starts at full speed and arrives with none, so the last frame is where it stops anyway.
  const c = b.ctl; if (c.fps) t = Math.floor(t * c.fps) / c.fps;
  const r = p.dice ??= (() => { const q = rng(b.seed + 211); return { ph: [q(), q(), q(), q()].map(v => v * TAU), at: Array.from({ length: N }, (_, i) => { const a = (i + q() * .7) * TAU / N, d = i ? 60 + 150 * q() : 0, w = q() * TAU; return [d * Math.cos(a) * 1.5, d * Math.sin(a), Math.cos(w), Math.sin(w)]; }) }; })();
  const q = clamp((t - p.delay) / p.life), a = c.after === 'stay' ? 1.6 * (1 - (1 - q) ** 2) : 3.2 * q, whole = c.area >= WHOLE, k = whole ? 1 : c.area / 260;
  const L = { kind: FIELDS.indexOf(p.sheet), a, bend: c.bend * c.force, cell: c.cell, reach: whole ? 1e6 : c.area / k, rest: c.after === 'stay' ? 1 : 0, hole: HOLES.indexOf(c.hole), wave: 1100 * c.wave, burst: c.burst * c.force, tear: c.tear, life: 3.2, prints: p.sheet === 'tunnel' || c.cut ? 1 : 1 + c.trail, gap: c.trailGap, cut: c.cut ? 1 : 0, split: c.split, vtime: c.vtime, vspeed: c.vspeed, turn: c.turn * Math.PI / 180, x: b.x, y: b.y, u: b.u * k, w: b.w, h: b.h, ph: r.ph, at: r.at, flow: KIND[c.flow], by: c.flowBy, step: c.flowStep, soft: Math.max(.04, c.flowSoft * .5), clean: c.flowPaper === 'clean' ? 1 : 0 };
  if (L.kind === 2) L.lanes = src ? (src.lanes?.b === b ? src.lanes : src.lanes = { b, y: edges(L, src) }).y : new Float32Array(LANES).fill(0);
  return L;
}
// WHERE DRIPS START. Real paint drips from its lower edge, so look for one: walk up the
// middle of every lane, from below the tap, until the paper ends and paint begins. In a lane
// that is painted all the way there is no edge, so it starts anywhere. No paint, no drip.
const LANES = 48, NONE = 1e4, laneOf = L => { const R = Math.min(L.reach, 260), w = Math.max(17 * L.cell, 2 * R / (LANES - 2)); return { R, w, first: Math.floor(-R / w + L.ph[2]) }; };
function edges(L, src) {
  const { R, w, first } = laneOf(L), out = new Float32Array(LANES).fill(NONE), c = Math.cos(L.turn), s = Math.sin(L.turn), step = Math.max(1 / L.u, R / 300);
  const paint = (x, y) => { const X = L.x + (x * c - y * s) * L.u | 0, Y = L.y + (x * s + y * c) * L.u | 0; if (X < 0 || Y < 0 || X >= L.w || Y >= L.h) return false; const i = (Y * L.w + X) * 4, d = src.data; return src.see ? d[i + 3] > 200 : Math.min(d[i], d[i + 1], d[i + 2]) < 205; };
  for (let k = 0; k < LANES; k++) {
    const lane = first + k, x = (lane + .5 - L.ph[2]) * w; if (Math.abs(x) > R) continue; const low = .55 * R, high = -.6 * R; let y = low, full = paint(x, low);
    if (full) { while (y > high && paint(x, y)) y -= step; if (y <= high) { out[k] = (.5 * wob(lane * 3.9 + L.ph[1])) * R * .7; continue; } }
    while (y > high && !paint(x, y)) y -= step; if (y > high) out[k] = y - 2 / L.u;
  }
  return out;
}

// THROWN ONE WAY. How far the paint now at distance d along a line has come, if everything
// from d = 0 on is pushed ahead by `run`:   d - came = where it was
//      came = run (1 - e^(-d / run))     nothing at the start, all of it farther on
// In between the picture is drawn out into a streak, and it never folds over itself.
const thrownBy = (run, d) => run > .001 && d > 0 ? run * (1 - Math.exp(-d / run)) : 0;
// Where does page point (x, y), in units from the tap, get its color from? Puts the spot
// and how far the paint has come into `o`.
export function field(L, x, y, a, o) {
  const { bend: B, cell: C, ph, at } = L, r = Math.hypot(x, y), X = x, Y = y;
  // The bend spreads from the tap like a wave, so far spots start later.
  if (L.vtime) a -= L.vtime * .45 * (1 + wob(x / 47 + ph[2] + wob(y / 53 + ph[3])));
  a = Math.max(0, a - (L.kind === 8 ? 0 : L.kind === 2 || L.kind === 3 ? Math.abs(x) : r) / L.wave); if (L.vspeed) a *= 1 + L.vspeed * .6 * wob(x / 61 + ph[1] + wob(y / 43 + ph[0]));
  const s = a * a / (.35 + a);        // s starts gently and then grows evenly
  let far = -1; o.edge = 1e3;
  if (L.kind === 1) {
    // SIX FINGERS push through the paint. Follow the push backwards in short steps: a long
    // push in one step would fold the picture over itself.
    const S = 210 * B * (1 - Math.exp(-.42 * s)) / STEPS, R = 62 * C, near = 9 * R * R;      // past three R a finger moves nothing you could see
    for (let k = STEPS - 1; k >= 0; k--) for (let i = 0; i < N; i++) { const q = at[i], g = (k + .5) * S, dx = x - q[0] - q[2] * g, dy = y - q[1] - q[3] * g, d = dx * dx + dy * dy; if (d > near) continue; const e = S * Math.exp(-d / (R * R)); x -= q[2] * e; y -= q[3] * e; }
  } else if (L.kind === 2) {
    // DRIPS. The page is cut into lanes, and in each lane one drip may run. It takes the last
    // bit of paint above the edge (height h) and stretches it downward, on top of the picture,
    // which itself stays put:
    //
    //      ##########
    //      ##########  h    a spot at y in the drip came from  y0 + (y - y0) h / (h + run)
    //      ##|####|##  <- edge of the paint
    //        |    |    run
    //        (    )    a neck, and a round bulb where the paint collects
    //         \__/
    //
    // `edge` is how far inside the drip we are. Below zero the untouched picture shows.
    const { R, w, first } = laneOf(L), lane = Math.floor(x / w + ph[2]), n = lane - first, base = n >= 0 && n < LANES ? L.lanes[n] : NONE, mid = (lane + .5 - ph[2]) * w, luck = .5 + .5 * wob(lane * 2.7 + ph[3]), late = .5 + .5 * wob(lane * 5.1 + ph[0]), b = Math.max(0, a - .35 * late);
    const run = base >= NONE ? 0 : B * b * b / (.35 + b) * (26 + 190 * luck * luck) * (1 - smooth((Math.abs(mid) / R - .55) / .45)), h = 9, y0 = base - h, half = w * (.26 + .2 * late), end = base + run, wide = half * (.58 + .42 * smooth((y - end + 4 * half) / (2.6 * half))), t = Math.abs(x - mid);
    const bulb = end - half - y; o.edge = run < 1 ? -1 : Math.min(bulb > 0 ? wide - t : half - Math.hypot(t, bulb), y - y0); y = y0 + (y - y0) * h / (h + run);
  } else if (L.kind === 3) {
    // SMOKE rises at its own speed in every column, and sways as it goes.
    x += s * 20 * B * Math.sin(y / (34 * C) + 1.7 * a + ph[0]) + s * 8 * B * Math.sin(y / (15 * C) - 2.3 * a + ph[1]);
    const f = .5 + .5 * wob(x / (24 * C) + ph[2]); y += B * s * (22 + 120 * f * f);
  } else if (L.kind === 4) {
    // MARBLING. Comb the paint sideways, then down, then sideways. Each pass is a shear,
    // which slides rows or columns and never tears.
    const A = 30 * B * s;
    for (let i = 0; i < 3; i++) { const z = 1 / (C * (74 - 19 * i)); y -= A * (1 - .22 * i) * Math.sin(x * z + ph[i] + .4 * a); x -= A * (1 - .22 * i) * Math.sin(y * z * 1.13 + ph[i + 1] - .3 * a); }
  } else if (L.kind === 5) {
    // A WHIRLPOOL turns fast in the middle and barely at the rim.
    const g = 7.5 * B * (1 - Math.exp(-.45 * s)) * Math.exp(-r / (120 * C)), c = Math.cos(g), q = Math.sin(g); x = X * c + Y * q; y = -X * q + Y * c; far = Math.abs(g) * 55;
  } else if (L.kind === 6) {
    // RINGS ON WATER bend light: a slope moves the picture toward or away from the middle.
    const A = 24 * B * Math.min(1, s) * smooth(r / 40), z = Math.sin(r / (13 * C) - 8 * a), k = r > 0 ? (r + A * z) / r : 1; x *= k; y *= k; far = A * (1 + z) * 2.2;
  } else if (L.kind === 7) {
    // TAFFY, pulled left and right between two hands. Every thin row stretches by its own
    // amount, so it draws out into strands. Turn it to pull another way.
    const f = .5 + .5 * wob(y / (10 * C) + ph[0]); x /= 1 + B * s * (.12 + 2.6 * f * f * f);
  } else if (L.kind === 8) {
    // SMALL PRINTS OF THE WHOLE PICTURE, one inside the other, newest on top. A spot x in a
    // print of scale z shows the page at x / z, counted from the middle of the page.
    const W = L.w / 2 / L.u, H = L.h / 2 / L.u, Z = .8 * B * Math.min(L.reach, 300) / Math.max(W, H), m = Math.max(Math.abs(x) / W, Math.abs(y) / H); far = 0;
    for (let i = 7; i >= 1; i--) { const z = Z * Math.pow(.74, C * (i - 1)) * smooth((a - .16 * (i - 1)) / .4); if (m < z) { x = W - L.x / L.u + x / z; y = H - L.y / L.u + y / z; far = i * L.step; break; } }
  } else if (L.kind === 9) {
    // LENSES. Inside a circle, spots near the middle take their color from even nearer the
    // middle, so it looks swollen. At the rim nothing moves, so there is no seam.
    far = 0;
    for (let i = 0; i < N; i++) { const q = at[i], cx = q[0] + 14 * q[2] * s, cy = q[1] - 26 * s, R = C * (38 + 9 * i) * (1 - Math.exp(-1.6 * s)) * 1.7, dx = X - cx, dy = Y - cy, d = R > 0 ? (dx * dx + dy * dy) / (R * R) : 2; if (d < 1) { const k = 1 - Math.min(.95, .8 * B) * (1 - d); x = cx + dx * k; y = cy + dy * k; far = 2 * (1 - d) * L.step; } }
  } else if (L.kind === 10) {
    // A FUNHOUSE MIRROR: every row has its own width, every column its own height.
    const A = .62 * Math.min(1.5, s); x *= 1 + A * B * .8 * Math.sin(y / (31 * C) + 1.5 * a + ph[0]); y += 26 * A * B * Math.sin(x / (52 * C) - 1.1 * a + ph[1]);
  } else if (L.kind === 11) {
    // WET GLASS. The picture is cut into long panes that all shoot the same way, each at its own
    // speed. Every pane is a little curved, so it squeezes the picture toward its middle.
    const S = 30 * C, lane = Math.floor(y / S + ph[0]), mid = (lane + .5 - ph[0]) * S, luck = .5 + .5 * wob(lane * 2.4 + ph[1]);
    x -= thrownBy(B * s * (20 + 210 * luck * luck), x + 70); y = mid + (y - mid) * (1 + .7 * B * Math.min(1, s) * (1 - ((y - mid) * 2 / S) ** 2));
  } else if (L.kind === 12) {
    // HOT WAX is blown out of the tap like a flame. Seen from a point a little behind the tap,
    // each direction has a tongue of its own length, longest straight ahead.
    const r0 = Math.hypot(x + 70, y), t0 = Math.atan2(y, x + 70), w = smooth(1.5 - Math.abs(t0) / .9), f = .5 + .5 * wob(t0 * 5.5 / C + ph[0]), t = t0 - .16 * B * Math.min(1, s) * w * Math.sin(r0 / (34 * C) - 1.2 * a + ph[1]);
    const q = r0 - thrownBy(B * s * w * (22 + 165 * f * f), r0 - 35); x = q * Math.cos(t) - 70; y = q * Math.sin(t);
  } else if (L.kind === 13) {
    // A SPOON IN PAINT winds the colors into a tight spiral. It drags three small curls
    // along, turning backwards. They came last, so they are undone first. The wobble at the end
    // makes some ribbons thick and others thin, as in paint nobody mixed evenly.
    const turn = .45 * B * smooth(a / 1.5), R = 44 * C;
    for (let i = 1; i < N; i += 2) { const q = at[i], dx = x - 1.25 * q[0], dy = y - 1.25 * q[1], g = -8 * turn * Math.exp(-(dx * dx + dy * dy) / (R * R)), c = Math.cos(g), v = Math.sin(g); x = 1.25 * q[0] + dx * c + dy * v; y = 1.25 * q[1] - dx * v + dy * c; }
    const g = 30 * turn * Math.exp(-Math.hypot(x, y) / (105 * C)), c = Math.cos(g), v = Math.sin(g), w = 24 * turn, X1 = x * c + y * v, Y1 = -x * v + y * c;
    x = X1 + w * Math.sin(Y1 / (27 * C) + ph[0]); y = Y1 + w * Math.sin(X1 / (31 * C) + ph[1]);
  } else if (L.kind === 14) {
    // WAVES THAT CROSS. Three places send out rings, each at its own speed: the tap and two
    // others. A ring is a sine, above zero on a crest and below it in a trough. Multiply the
    // three: the sign flips each time you step over one ring, and two flips undo each other.
    //      crest x crest = +    crest x trough = -    trough x trough = +
    // Minus is negative, so where rings cross they leave a checkered pattern.
    // The beat, `w`, starts quick and dies down, so the page comes to rest.
    let sign = 1; const w = 1.6 * (1 - Math.exp(-a / .6)); far = 0;
    for (let i = 0; i < 3; i++) {
      const cx = i ? at[2 * i - 1][0] : 0, cy = i ? at[2 * i - 1][1] : 0, dx = X - cx, dy = Y - cy, d = Math.hypot(dx, dy), on = smooth((400 * a - d) / 40) * Math.min(1, 4 * B), z = Math.sin(d / ([15, 11, 19][i] * C) - [14, 9, 19][i] * w);
      sign *= 1 + (clamp(2.5 * z, -1, 1) - 1) * on; const m = 9 * B * Math.min(1, s) * on * z / Math.max(d, 12); x += dx * m; y += dy * m;
    }
    far = (.5 - .5 * sign) * L.step;
  } else if (L.kind === 15) {
    // JELLY. Waves that stay in place and only go up and down, like a plucked string. Each has
    // its own width and beat, so every part of the page bobs at its own speed, less and less.
    const A = 34 * B * Math.exp(-.45 * a), w = 1.6 * (1 - Math.exp(-a / .6));
    y += A * (Math.sin(x / (46 * C) + ph[0]) * Math.sin(9 * w) + .7 * Math.sin(x / (25 * C) + ph[1]) * Math.sin(14 * w) + .4 * Math.sin(x / (14 * C) + ph[2]) * Math.sin(21 * w));
    x += .6 * A * (Math.sin(y / (40 * C) + ph[3]) * Math.sin(11 * w) + .5 * Math.sin(y / (21 * C) + ph[0]) * Math.sin(17 * w));
    const k = 1 + .22 * Math.min(2, B) * Math.sin(12 * w) * Math.exp(-.6 * a - r / 170); x *= k; y *= k;
  }
  o.x = x; o.y = y; o.far = far < 0 ? Math.hypot(x - X, y - Y) : far; return o;
}

// THE BLAST. The tap punches a hole in the wet paint and shoves everything outward:
//
//        before   |--a--b--c--d--|          now: spot at distance r came from r - D(r)
//        after    (hole) a b c--d|          r - D below zero: nothing was there, a hole
//
// D shoots up at once and is bigger in some directions than in others, which gives the rim
// its shape: about equal all around, five splashes, or only up and down. It shrinks with distance, so the paint piles up instead of all leaving.
const PLACE = { x: 0, y: 0, far: 0 };
// THE AREA. Time itself runs slower toward the rim and stands still outside, so the bend fades
// out without a seam. Smoke needs more room above, taffy to the sides, glass and wax ahead.
export function calmDown(L, x, y) {
  if (L.kind === 2) return Math.abs(x) < Math.min(L.reach, 260) ? 1 : 0;
  if (L.kind === 8 || L.reach > 1e5) return 1; const k = L.kind; if (k === 3 && y < 0) y /= 1.7; if ((k === 11 || k === 12) && x > 0) x /= 1.7; if (k === 7) { x /= 1.7; y *= 1.15; }
  return 1 - smooth((Math.hypot(x, y) / L.reach - .3) / .7);
}
export function warp(L, px, py, a, out) {
  const c = Math.cos(L.turn), s = Math.sin(L.turn), dx = (px - L.x) / L.u, dy = (py - L.y) / L.u; let x = dx * c + dy * s, y = -dx * s + dy * c, D = 0; out.hole = 1e3; a *= out.calm = calmDown(L, x, y);
  if (L.burst) {
    const r = Math.hypot(x, y), t = r > 0 ? Math.atan2(y, x) : 0, n = Math.max(0, a - r / L.wave), f = L.hole === 1 ? .5 + .25 * (Math.sin(5 * t + L.ph[1]) + .6 * Math.sin(11 * t + L.ph[2]) + .4 * Math.sin(17 * t + L.ph[3])) : L.hole === 2 ? .1 + .9 * Math.sin(t) ** 2 : .55 + .07 * Math.sin(2 * t + L.ph[1]) + .05 * Math.sin(3 * t + L.ph[2]);
    D = L.burst * ((1 - Math.exp(-3 * n)) * (24 + 125 * f * f) + 26 * n) * Math.exp(-r / 380); out.hole = r - D; const k = r > 0 ? Math.max(0, r - D) / r : 0; x *= k; y *= k;
  }
  field(L, x, y, a, PLACE); out.hole = Math.min(out.hole, PLACE.edge); out.x = L.x + (PLACE.x * c - PLACE.y * s) * L.u; out.y = L.y + (PLACE.x * s + PLACE.y * c) * L.u; out.far = PLACE.far + D; return out;
}
// TEARING INTO DROPS. Two crossed sets of wavy lines make a landscape of hills all over
// the picture. A flood rises through it: whatever is under water is gone. First small holes
// open, then only islands are left, round because hilltops are, and at last nothing.
export function torn(L, X, Y, a) {
  if (!L.tear) return 1; const x = (X - L.x) / L.u, y = (Y - L.y) / L.u, z = 13 * L.cell + 5, hill = (Math.sin(x / z + L.ph[0] + .9 * Math.sin(y / (1.7 * z) + L.ph[2])) + Math.sin(y / z + L.ph[1] + .9 * Math.sin(x / (1.6 * z) + L.ph[3]))) / 2;
  const n = Math.max(0, a - Math.hypot(x, y) / L.wave * .5), flood = -1.2 + 2.4 * L.tear * clamp((n - .25) / (L.rest ? 1.25 : .72 * L.life)); return smooth((hill - flood) / .1 + .5);
}
// What is left at a spot: 0 in the hole and between the drops. `a` is the time at that spot.
export function settle(L, o, a) {
  const { x: X, y: Y } = o; o.in = clamp(o.hole * L.u + .5) * torn(L, X, Y, a);
  o.x = L.w - Math.abs(mod(X, 2 * L.w) - L.w); o.y = L.h - Math.abs(mod(Y, 2 * L.h) - L.h);
  o.x = clamp(o.x, .5, L.w - .5); o.y = clamp(o.y, .5, L.h - .5); return o;
}
// FEWER QUESTIONS. The formulas are slow and their answers change smoothly, so for the
// picture you keep, ask only at every few pixels and blend between the four nearest answers.
// Drips and prints have hard edges and are asked everywhere.
const EVERY = { 3: 3, 7: 2, 9: 2, 13: 2, 14: 2 };
export function mapOf(L, a) {
  if (L.kind === 8 || L.kind === 2 || L.kind === 11) return (x, y, o) => warp(L, x, y, a, o);
  const q = Math.max(1, Math.min(EVERY[L.kind] || 4, Math.floor(L.u * (EVERY[L.kind] ? 3 : 6)))), W = Math.ceil(L.w / q) + 2, H = Math.ceil(L.h / q) + 2, d = new Float32Array(W * H * 4), o = {};
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++) { warp(L, i * q, j * q, a, o); d[k++] = o.x; d[k++] = o.y; d[k++] = o.far; d[k++] = o.hole; }
  return (x, y, o) => {
    x = Math.min(W - 1.001, Math.max(0, x / q)); y = Math.min(H - 1.001, Math.max(0, y / q)); const i = x | 0, j = y | 0, u = x - i, v = y - j, k = (j * W + i) * 4, m = k + W * 4, a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, e = u * v;
    o.x = d[k] * a + d[k + 4] * b + d[m] * c + d[m + 4] * e; o.y = d[k + 1] * a + d[k + 5] * b + d[m + 1] * c + d[m + 5] * e; o.far = d[k + 2] * a + d[k + 6] * b + d[m + 2] * c + d[m + 6] * e; o.hole = d[k + 3] * a + d[k + 7] * b + d[m + 3] * c + d[m + 7] * e; return o;
  };
}
// COLORS ALONG THE WAY. far / step counts the changes so far. A zigzag of it runs 0, 1, 0, 1:
//      1    /\    /\         above the middle the color is changed, below it is not;
//      0 __/  \__/  \        `soft` is how wide the slope between them is
// The color wheel has no there and back, so it simply keeps turning.
export const changed = (L, far) => { const m = far / L.step; if (L.flow === 4) return Math.min(1, m * 4) * L.by; const z = 1 - Math.abs(mod(m, 2) - 1); return smooth((z - .5 + L.soft) / (2 * L.soft)) * L.by; };

export const LIQUID_GLSL = /* glsl */`
uniform float lKind, lTurn, lClean; uniform vec4 lNow, lVary, lFlow, lPh, lAt[${N}]; uniform vec2 lTap; uniform vec4 lBlow; uniform float lPrints; uniform vec3 lArea; uniform float lLane[${LANES}];     // lNow: time, bend, cell, unit. lVary: wave, split, start, speed. lFlow: kind, strength, step, soft
float wob(float v) { return (sin(v) + .5 * sin(2.17 * v + 1.3) + .3 * sin(4.6 * v + 2.1)) / 1.8; }
float soft3(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float thrownBy(float run, float d) { return run > .001 && d > 0.0 ? run * (1.0 - exp(-d / run)) : 0.0; }
vec4 field(vec2 p, float a, vec2 size) {
  vec2 P = p; float B = lNow.y, C = lNow.z, U = lNow.w, r = length(p), far = -1.0, D = lFlow.z, edge = 1000.0;
  if (lVary.z > 0.0) a -= lVary.z * .45 * (1.0 + wob(p.x / 47.0 + lPh.z + wob(p.y / 53.0 + lPh.w)));
  a = max(0.0, a - (lKind > 7.5 && lKind < 8.5 ? 0.0 : lKind > 1.5 && lKind < 3.5 ? abs(p.x) : r) / lVary.x); if (lVary.w > 0.0) a *= 1.0 + lVary.w * .6 * wob(p.x / 61.0 + lPh.y + wob(p.y / 43.0 + lPh.x));
  float s = a * a / (.35 + a); int k0 = int(lKind + .5);
  if (k0 == 1) {
    float S = 210.0 * B * (1.0 - exp(-.42 * s)) / ${STEPS}.0, R = 62.0 * C;
    for (int k = ${STEPS - 1}; k >= 0; k--) for (int i = 0; i < ${N}; i++) { vec4 q = lAt[i]; vec2 d = p - q.xy - q.zw * (float(k) + .5) * S; if (dot(d, d) <= 9.0 * R * R) p -= q.zw * S * exp(-dot(d, d) / (R * R)); }
  } else if (k0 == 2) {
    float R = min(lArea.x, 260.0), w = max(17.0 * C, 2.0 * R / ${LANES - 2}.0), first = floor(-R / w + lPh.z), lane = floor(p.x / w + lPh.z), n = lane - first, base = n > -.5 && n < ${LANES}.0 - .5 ? lLane[int(n + .5)] : 10000.0, mid = (lane + .5 - lPh.z) * w, luck = .5 + .5 * wob(lane * 2.7 + lPh.w), late = .5 + .5 * wob(lane * 5.1 + lPh.x), b = max(0.0, a - .35 * late);
    float run = base > 9999.0 ? 0.0 : B * b * b / (.35 + b) * (26.0 + 190.0 * luck * luck) * (1.0 - soft3((abs(mid) / R - .55) / .45)), h = 9.0, y0 = base - h, hw = w * (.26 + .2 * late), end = base + run, wide = hw * (.58 + .42 * soft3((p.y - end + 4.0 * hw) / (2.6 * hw))), t = abs(p.x - mid), bulb = end - hw - p.y;
    edge = run < 1.0 ? -1.0 : min(bulb > 0.0 ? wide - t : hw - length(vec2(t, bulb)), p.y - y0); p.y = y0 + (p.y - y0) * h / (h + run);
  } else if (k0 == 3) {
    p.x += s * 20.0 * B * sin(p.y / (34.0 * C) + 1.7 * a + lPh.x) + s * 8.0 * B * sin(p.y / (15.0 * C) - 2.3 * a + lPh.y);
    float f = .5 + .5 * wob(p.x / (24.0 * C) + lPh.z); p.y += B * s * (22.0 + 120.0 * f * f);
  } else if (k0 == 4) {
    float A = 30.0 * B * s; vec4 h = lPh;
    for (int i = 0; i < 3; i++) { float n = float(i), z = 1.0 / (C * (74.0 - 19.0 * n)), g = A * (1.0 - .22 * n); p.y -= g * sin(p.x * z + h.x + .4 * a); p.x -= g * sin(p.y * z * 1.13 + h.y - .3 * a); h = h.yzwx; }
  } else if (k0 == 5) {
    float g = 7.5 * B * (1.0 - exp(-.45 * s)) * exp(-r / (120.0 * C)), c = cos(g), q = sin(g); p = vec2(P.x * c + P.y * q, -P.x * q + P.y * c); far = abs(g) * 55.0;
  } else if (k0 == 6) {
    float A = 24.0 * B * min(1.0, s) * soft3(r / 40.0), z = sin(r / (13.0 * C) - 8.0 * a); if (r > 0.0) p *= (r + A * z) / r; far = A * (1.0 + z) * 2.2;
  } else if (k0 == 7) {
    float f = .5 + .5 * wob(p.y / (10.0 * C) + lPh.x); p.x /= 1.0 + B * s * (.12 + 2.6 * f * f * f);
  } else if (k0 == 8) {
    vec2 e = size / 2.0 / U; float Z = .8 * B * min(lArea.x, 300.0) / max(e.x, e.y), m = max(abs(p.x) / e.x, abs(p.y) / e.y); far = 0.0;
    for (int i = 7; i >= 1; i--) { float z = Z * pow(.74, C * float(i - 1)) * soft3((a - .16 * float(i - 1)) / .4); if (m < z) { p = e - lTap / U + p / z; far = float(i) * D; break; } }
  } else if (k0 == 9) {
    far = 0.0;
    for (int i = 0; i < ${N}; i++) { vec4 q = lAt[i]; vec2 c = vec2(q.x + 14.0 * q.z * s, q.y - 26.0 * s), d = P - c; float R = C * (38.0 + 9.0 * float(i)) * (1.0 - exp(-1.6 * s)) * 1.7, e = R > 0.0 ? dot(d, d) / (R * R) : 2.0; if (e < 1.0) { p = c + d * (1.0 - min(.95, .8 * B) * (1.0 - e)); far = 2.0 * (1.0 - e) * D; } }
  } else if (k0 == 10) {
    float A = .62 * min(1.5, s); p.x *= 1.0 + A * B * .8 * sin(p.y / (31.0 * C) + 1.5 * a + lPh.x); p.y += 26.0 * A * B * sin(p.x / (52.0 * C) - 1.1 * a + lPh.y);
  } else if (k0 == 11) {
    float S = 30.0 * C, lane = floor(p.y / S + lPh.x), mid = (lane + .5 - lPh.x) * S, luck = .5 + .5 * wob(lane * 2.4 + lPh.y), e = (p.y - mid) * 2.0 / S;
    p.x -= thrownBy(B * s * (20.0 + 210.0 * luck * luck), p.x + 70.0); p.y = mid + (p.y - mid) * (1.0 + .7 * B * min(1.0, s) * (1.0 - e * e));
  } else if (k0 == 12) {
    float r0 = length(p + vec2(70.0, 0.0)), t0 = r0 > 0.0 ? atan(p.y, p.x + 70.0) : 0.0, w = soft3(1.5 - abs(t0) / .9), f = .5 + .5 * wob(t0 * 5.5 / C + lPh.x), t = t0 - .16 * B * min(1.0, s) * w * sin(r0 / (34.0 * C) - 1.2 * a + lPh.y);
    p = (r0 - thrownBy(B * s * w * (22.0 + 165.0 * f * f), r0 - 35.0)) * vec2(cos(t), sin(t)) - vec2(70.0, 0.0);
  } else if (k0 == 13) {
    float turn = .45 * B * soft3(a / 1.5), R = 44.0 * C;
    for (int i = 1; i < ${N}; i += 2) { vec2 o = 1.25 * lAt[i].xy, d = p - o; float g = -8.0 * turn * exp(-dot(d, d) / (R * R)), c = cos(g), v = sin(g); p = o + vec2(d.x * c + d.y * v, -d.x * v + d.y * c); }
    float g = 30.0 * turn * exp(-length(p) / (105.0 * C)), c = cos(g), v = sin(g), w = 24.0 * turn; vec2 q = vec2(p.x * c + p.y * v, -p.x * v + p.y * c);
    p = q + w * vec2(sin(q.y / (27.0 * C) + lPh.x), sin(q.x / (31.0 * C) + lPh.y));
  } else if (k0 == 14) {
    float sg = 1.0, w = 1.6 * (1.0 - exp(-a / .6));
    for (int i = 0; i < 3; i++) {
      vec2 o = i == 0 ? vec2(0.0) : i == 1 ? lAt[1].xy : lAt[3].xy, v = P - o; float d = length(v), on = soft3((400.0 * a - d) / 40.0) * min(1.0, 4.0 * B), z = sin(d / ((i == 0 ? 15.0 : i == 1 ? 11.0 : 19.0) * C) - (i == 0 ? 14.0 : i == 1 ? 9.0 : 19.0) * w);
      sg *= 1.0 + (clamp(2.5 * z, -1.0, 1.0) - 1.0) * on; p += v * 9.0 * B * min(1.0, s) * on * z / max(d, 12.0);
    }
    far = (.5 - .5 * sg) * D;
  } else if (k0 == 15) {
    float A = 34.0 * B * exp(-.45 * a), w = 1.6 * (1.0 - exp(-a / .6));
    p.y += A * (sin(p.x / (46.0 * C) + lPh.x) * sin(9.0 * w) + .7 * sin(p.x / (25.0 * C) + lPh.y) * sin(14.0 * w) + .4 * sin(p.x / (14.0 * C) + lPh.z) * sin(21.0 * w));
    p.x += .6 * A * (sin(p.y / (40.0 * C) + lPh.w) * sin(11.0 * w) + .5 * sin(p.y / (21.0 * C) + lPh.x) * sin(17.0 * w));
    p *= 1.0 + .22 * min(2.0, B) * sin(12.0 * w) * exp(-.6 * a - r / 170.0);
  }
  return vec4(p, far < 0.0 ? length(p - P) : far, edge);
}
// The same as warp(), torn() and settle(). xy: where in the picture. z: how far the paint has come. w: how much is left.
float calmDown(vec2 p) {
  if (lKind > 1.5 && lKind < 2.5) return abs(p.x) < min(lArea.x, 260.0) ? 1.0 : 0.0; if (lKind > 7.5 && lKind < 8.5 || lArea.x > 1e5) return 1.0; if (lKind > 2.5 && lKind < 3.5 && p.y < 0.0) p.y /= 1.7; if (lKind > 10.5 && lKind < 12.5 && p.x > 0.0) p.x /= 1.7; if (lKind > 6.5 && lKind < 7.5) { p.x /= 1.7; p.y *= 1.15; }
  return 1.0 - soft3((length(p) / lArea.x - .3) / .7);
}
vec2 around(vec2 at) { float c = cos(lTurn), s = sin(lTurn); vec2 q = (at - lTap) / lNow.w; return vec2(q.x * c + q.y * s, -q.x * s + q.y * c); }
vec4 warp(vec2 at, float a, vec2 size) {
  float c = cos(lTurn), s = sin(lTurn), U = lNow.w, D = 0.0, hole = 1000.0; vec2 q = around(at); a *= calmDown(q);
  if (lBlow.x > 0.0) {
    float r = length(q), t = r > 0.0 ? atan(q.y, q.x) : 0.0, n = max(0.0, a - r / lVary.x), f = lArea.z > 1.5 ? .1 + .9 * sin(t) * sin(t) : lArea.z > .5 ? .5 + .25 * (sin(5.0 * t + lPh.y) + .6 * sin(11.0 * t + lPh.z) + .4 * sin(17.0 * t + lPh.w)) : .55 + .07 * sin(2.0 * t + lPh.y) + .05 * sin(3.0 * t + lPh.z);
    D = lBlow.x * ((1.0 - exp(-3.0 * n)) * (24.0 + 125.0 * f * f) + 26.0 * n) * exp(-r / 380.0); hole = r - D; q *= r > 0.0 ? max(0.0, r - D) / r : 0.0;
  }
  vec4 f = field(q, a, size); hole = min(hole, f.w); vec2 g = vec2(f.x * c - f.y * s, f.x * s + f.y * c), p = lTap + g * U; float w = clamp(hole * U + .5, 0.0, 1.0);
  if (lBlow.y > 0.0) { float z = 13.0 * lNow.z + 5.0, hill = (sin(g.x / z + lPh.x + .9 * sin(g.y / (1.7 * z) + lPh.z)) + sin(g.y / z + lPh.y + .9 * sin(g.x / (1.6 * z) + lPh.w))) / 2.0, n = max(0.0, a - length(g) / lVary.x * .5); w *= soft3((hill + 1.2 - 2.4 * lBlow.y * clamp((n - .25) / (lArea.y > .5 ? 1.25 : .72 * lBlow.z), 0.0, 1.0)) / .1 + .5); }
  p = size - abs(mod(p, 2.0 * size) - size);
  return vec4(clamp(p, vec2(.5), size - .5), f.z + D, w);
}
float changed(float far) { float m = far / lFlow.z; if (lFlow.x > 3.5 && lFlow.x < 4.5) return min(1.0, m * 4.0) * lFlow.y; float z = 1.0 - abs(mod(m, 2.0) - 1.0); return soft3((z - .5 + lFlow.w) / (2.0 * lFlow.w)) * lFlow.y; }
`;
export const liquidUniforms = V => ({ lKind: { value: 0 }, lTurn: { value: 0 }, lClean: { value: 0 }, lNow: { value: new V[4]() }, lVary: { value: new V[4]() }, lFlow: { value: new V[4]() }, lPh: { value: new V[4]() }, lAt: { value: Array.from({ length: N }, () => new V[4]()) }, lTap: { value: new V[2]() }, lBlow: { value: new V[4]() }, lPrints: { value: 1 }, lArea: { value: new V[3]() }, lLane: { value: new Float32Array(LANES) } });
export function sendLiquid(u, L) { u.lKind.value = L.kind; u.lTurn.value = L.turn; u.lClean.value = L.clean; u.lNow.value.set(L.a, L.bend, L.cell, L.u); u.lVary.value.set(L.wave, L.split, L.vtime, L.vspeed); u.lFlow.value.set(L.flow, L.by, L.step, L.soft); u.lPh.value.set(...L.ph); L.at.forEach((q, i) => u.lAt.value[i].set(...q)); u.lTap.value.set(L.x, L.y); u.lBlow.value.set(L.burst, L.tear, L.life, L.gap); u.lPrints.value = L.prints; u.lArea.value.set(L.reach, L.rest, L.hole); if (L.lanes) u.lLane.value = L.lanes; }      // lBlow: blast, tearing, how long, time between prints
