// math.js - pure geometry and number functions. No page, no screen, no state.

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;

// WRAPPING. JavaScript's % keeps the sign of the left side: -1 % 8 is -1, which
// points outside a repeating pattern. Adding n and wrapping again gives 7.
export const mod = (x, n) => ((x % n) + n) % n;

// EASING. A cubic that starts and stops with zero speed: s(t) = 3t^2 - 2t^3.
// Its slope 6t - 6t^2 is 0 at both ends, so nothing starts or stops with a jerk.
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };

// SEEDED RANDOM (mulberry32). Math.random() cannot be replayed. An explosion is
// drawn by the graphics card while it moves and by the CPU when it freezes, so
// both must get the same "random" pieces. Same seed, same sequence.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// A random number that belongs to a place: the same (x, y) always gives the
// same value. Paper grain needs this, or the paper would boil as you draw.
export function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

// Smooth noise: random values on a grid, blended with the easing curve.
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u),
              lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}

// GOLDEN RATIO SEQUENCE. Multiples of 1/phi, keeping only the fraction, land in
// the largest gap left so far. Random picks clump; these spread out evenly
// however many you take. Used for hues and for scattering the spray can.
export const PHI = (1 + Math.sqrt(5)) / 2;
export const golden = i => mod(i / PHI, 1);

// SUNFLOWER SPIRAL (polar coordinates + golden ratio). Angle steps by the golden
// ratio. The radius grows with sqrt(i), because a disc's area grows with r^2:
// a plain linear radius would crowd the middle.
export function sunflower(i, n) {
  const a = golden(i) * TAU, r = Math.sqrt((i + 0.5) / n);
  return [Math.cos(a) * r, Math.sin(a) * r];
}

// ROTATION MATRIX.  | cos -sin | |x|
//                   | sin  cos | |y|
// The screen's y axis points down, so a positive angle turns clockwise here.
export function rotate(x, y, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

// DISTANCE FROM A POINT TO A LINE SEGMENT (dot product).
//
//        p            t = (p-a).(b-a) / |b-a|^2 is how far along a->b the
//        |            point's shadow falls. Clamp it to 0..1 so the nearest
//   a----+------b     point stays on the segment, then measure to it.
//
// This is what makes strokes solid. Stamping circles at each mouse position
// leaves gaps when the mouse moves fast. "All points within r of the segment"
// is the exact shape a round brush sweeps, whatever the speed: a capsule, which
// is also the Minkowski sum of the segment and a disc of radius r.
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  const t = len2 ? clamp(((px - ax) * dx + (py - ay) * dy) / len2) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

// QUADRATIC BEZIER for the Curve tool: B(t) = (1-t)^2 a + 2t(1-t) c + t^2 b.
export function bezier(a, c, b, n = 32) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
            u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  });
}
// The curve never touches its control point c, which feels wrong when you bend a
// line by hand. Asking for B(1/2) = m and solving gives c = 2m - (a+b)/2, and
// then the curve's middle sits exactly under the pointer.
export const bendThrough = (a, b, m) =>
  [2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2];

// THROWN PIECES WITH AIR DRAG, SOLVED EXACTLY.
//
// The usual way is to step: v += g*dt; v *= drag; x += v*dt (Euler integration).
// It drifts, depends on dt, and cannot run backwards. We need to jump to any
// moment of an explosion (freeze, scrub, replay), so we solve the equation
//     dv/dt = g - k v      gravity pulls, air resists in proportion to speed
// once with calculus and evaluate it at any t:
//     v(t) = vt + (v0 - vt) e^(-kt)              vt = g/k, terminal speed
//     x(t) = vt t + (v0 - vt) (1 - e^(-kt)) / k
// For sideways motion use g = 0. test/math.test.js checks it against tiny steps.
export function thrown(v0, g, k, t) {
  if (k < 1e-6) return v0 * t + g * t * t / 2;   // no air: the school formula
  const vt = g / k;
  return vt * t + (v0 - vt) * (1 - Math.exp(-k * t)) / k;
}

// CUT A POLYGON WITH A STRAIGHT LINE (Sutherland-Hodgman).
// Keep the side where (p - m).n <= 0; the dot product's sign says which side.
// Where an edge crosses, the new corner is at the share of the edge used up by
// the time the signed distance reaches zero: t = da / (da - db).
export function clipHalf(poly, mx, my, nx, ny) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = (a[0] - mx) * nx + (a[1] - my) * ny;
    const db = (b[0] - mx) * nx + (b[1] - my) * ny;
    if (da <= 0) out.push(a);
    if (da * db < 0) {
      const t = da / (da - db);
      out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
    }
  }
  return out;
}

// VORONOI CELLS: every seed owns the points nearer to it than to any other.
//
//      .  |   .        Points nearer A than B lie on A's side of the line
//     A   |  B         halfway between them. So start from the whole page and
//      .  |            cut it once per other seed. What is left is A's cell.
//
// The cells fit together with no gaps or overlaps, which is exactly what broken
// pieces need. Sorting neighbours by distance lets us stop early: a seed more
// than twice as far as the cell's farthest corner cannot cut it any more.
export function voronoi(seeds, w, h) {
  return seeds.map((s, i) => {
    let cell = [[0, 0], [w, 0], [w, h], [0, h]];
    const near = seeds.map((q, j) => [Math.hypot(q[0] - s[0], q[1] - s[1]), j])
      .filter(q => q[1] !== i).sort((a, b) => a[0] - b[0]);
    for (const [d, j] of near) {
      const reach = Math.max(...cell.map(c => Math.hypot(c[0] - s[0], c[1] - s[1])));
      if (d > 2 * reach) break;
      const q = seeds[j];
      cell = clipHalf(cell, (s[0] + q[0]) / 2, (s[1] + q[1]) / 2, q[0] - s[0], q[1] - s[1]);
      if (cell.length < 3) break;
    }
    return cell;
  }).filter(c => c.length > 2);
}

// SHOELACE: area and balance point of a polygon. Each edge makes a triangle with
// the origin; half the cross product is its signed area, and the parts outside
// the shape cancel. Pieces must spin around their balance point or they wobble.
export function centroid(poly) {
  let A = 0, x = 0, y = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    const c = ax * by - bx * ay;
    A += c; x += (ax + bx) * c; y += (ay + by) * c;
  }
  return Math.abs(A) < 1e-9 ? [poly[0][0], poly[0][1], 0] : [x / (3 * A), y / (3 * A), Math.abs(A) / 2];
}

// EVEN-ODD TEST: walk right from the point and count edges crossed. Odd = inside.
export function inPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if (ay > py !== by > py && px < (bx - ax) * (py - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

// PITCH BY AUTOCORRELATION, for Sound Art. Slide a copy of the wave along
// itself. When the shift equals one full cycle the two line up and their dot
// product peaks. Counting zero crossings is simpler, but a voice crosses zero
// several times per cycle and reads as much too high.
export function pitchOf(buf, rate, lo = 70, hi = 1000) {
  const n = buf.length >> 1;
  let e = 0;
  for (let i = 0; i < n; i++) e += buf[i] * buf[i];
  if (e / n < 1e-5) return 0;
  const from = Math.floor(rate / hi), to = Math.min(n - 1, Math.ceil(rate / lo));
  const c = [];
  let best = 0;
  for (let s = from; s <= to; s++) {
    let sum = 0, e2 = 0;
    for (let i = 0; i < n; i++) { sum += buf[i] * buf[i + s]; e2 += buf[i + s] ** 2; }
    c[s] = sum / Math.sqrt(e * e2 + 1e-12);
    if (c[s] > best) best = c[s];
  }
  if (best < 0.5) return 0;
  // Two cycles line up just as well as one, so take the FIRST good peak.
  for (let s = from + 1; s < to; s++)
    if (c[s] > best * 0.9 && c[s] >= c[s - 1] && c[s] >= c[s + 1]) return rate / s;
  return 0;
}

// MUSICAL PITCH. An octave doubles the frequency and has 12 equal steps, so each
// step multiplies by the twelfth root of 2. Twelve of them make exactly 2.
export const semitone = (n, base = 440) => base * 2 ** (n / 12);
