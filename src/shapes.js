// shapes.js - shaders and instanced shapes used by view.js.
//
// COLOR NOTE. three.js normally converts textures to linear light and back
// ("color management"). Paint pixels here are already the exact values to show,
// and a frozen blast must match the moving one to the last digit, so these
// shaders pass display values straight through and skip both conversions.
import { LIQUID_GLSL, liquidUniforms, sendLiquid } from './liquid.js';
import * as THREE from 'three';
import { BLEND_GLSL, BLEND_ORDER } from './blend.js';
import { ALONG, EDGES, recolorOf, SKINS } from './blast.js';
import { PIXEL } from './config.js';
import { SIDE, tableOf } from './screens.js';
import { WEAVE_GLSL } from './weaves.js';

// The same dot rule as patterns.js addDots(), written for the graphics card. It uses
// gl_FragCoord, the address of the real screen pixel, so a dot is always a whole
// number of pixels and never moves, turns or blurs with what is under it.
export const DITHER = /* glsl */`
uniform float uTexStyle, uTexStrength, uTexSize;
vec3 dotted(vec3 c) {
  if (uTexStrength <= 0.0) return c;
  vec2 g = mod(floor(gl_FragCoord.xy / uTexSize), 2.0);
  float on = uTexStyle < .5 ? (1.0 - g.x) * (1.0 - g.y) : uTexStyle < 1.5 ? 1.0 - mod(g.x + g.y, 2.0) : uTexStyle < 2.5 ? 1.0 - g.y : 0.0;
  float a = on * uTexStrength * clamp((.988 - min(c.r, min(c.g, c.b))) * 12.75, 0.0, 1.0);
  return dot(c, vec3(.3, .59, .11)) < .294 ? c + (1.0 - c) * a * .55 : c * (1.0 - a * .6);
}`;
export const texUniforms = { uTexStyle: { value: 0 }, uTexStrength: { value: .25 }, uTexSize: { value: 1 } };
// Hidden pictures (layers, lo-fi) must stay pure. Dots go on once, at the very end.
export const withoutDots = f => { const u = texUniforms.uTexStrength, was = u.value; u.value = 0; try { return f(); } finally { u.value = was; } };

const base = { depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide };
// PREMULTIPLIED ALPHA: store color x alpha. Then blending two neighbours at a
// picture's edge cannot pull in the black hidden behind fully clear pixels.
const premul = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

export const quad = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
export function mesh(geo, mat, order) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; return m; }

export function toTexture(bmp, premultiply = true) {
  let d = bmp.data;
  if (premultiply) { d = new Uint8Array(d.length); for (let i = 0; i < d.length; i += 4) { const a = bmp.data[i + 3]; d[i] = bmp.data[i] * a / 255; d[i + 1] = bmp.data[i + 1] * a / 255; d[i + 2] = bmp.data[i + 2] * a / 255; d[i + 3] = a; } }
  const t = new THREE.DataTexture(d, bmp.w, bmp.h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// The desk behind the page: light gray with a very fine, even dot grid. The dot
// position comes from mod(), so one shader covers any window without an image.
export const desk = () => mesh(quad(), new THREE.ShaderMaterial({ ...base, transparent: false,
  uniforms: { uDots: { value: .1 }, uRatio: { value: 1 }, uH: { value: 1 } },
  vertexShader: 'void main() { gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
  fragmentShader: /* glsl */`uniform float uDots, uRatio;
    void main() { vec2 p = mod(floor(gl_FragCoord.xy / uRatio), 2.0); float dot = step(p.x, .5) * step(p.y, .5);
      gl_FragColor = vec4(mix(vec3(.9255, .9255, .9176), vec3(.12), dot * uDots), 1.0); }` }), 0);

// One picture on a rectangle: the page itself, or the layer painted over a blast.
export const sheet = order => mesh(quad(), new THREE.ShaderMaterial({ ...base, ...premul,
  uniforms: { map: { value: null }, uHard: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2(1, 1) }, ...texUniforms },      // uHard: the picture's size in pixels when they must stay square, or 0 for smooth
  vertexShader: 'uniform vec2 uSize; varying vec2 vUv; void main() { vUv = position.xy + .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(vUv * uSize, 0.0, 1.0); }',
  fragmentShader: DITHER + 'uniform sampler2D map; uniform vec2 uHard; varying vec2 vUv; void main() { vec4 c = texture2D(map, uHard.x > 0.0 ? (floor(vUv * uHard) + .5) / uHard : vUv); if (c.a > 0.0) c.rgb = dotted(c.rgb / c.a) * c.a; gl_FragColor = c; }' }), order);
export const flatRect = (color, order) => mesh(quad(), new THREE.ShaderMaterial({ ...base, uniforms: { uColor: { value: new THREE.Vector4(...color) }, uBox: { value: new THREE.Vector4() } },
  vertexShader: 'uniform vec4 uBox; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(uBox.xy + (position.xy + .5) * uBox.zw, 0.0, 1.0); }',
  fragmentShader: 'uniform vec4 uColor; void main() { gl_FragColor = uColor; }' }), order);

function instanced(attrs, cap) {
  const q = quad(), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position);
  for (const [name, n] of Object.entries(attrs)) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); }
  g.instanceCount = 0; return g;
}

// STICKERS AND MOVING PAINT, INSTANCED. Neighbours that share a picture are sent
// as one draw call: one rectangle, plus a short list of where to put copies.
// Sending 300 bubbles one by one would cost 300 calls per frame.
export class Sprites {
  constructor(parent, order) { this.parent = parent; this.order = order; this.runs = []; this.tex = new Map(); this.frame = 0; }
  begin() { this.used = 0; this.last = null; this.frame++; }
  add(bmp, x, y, w, h, rot, alpha, dither) {
    let r = this.runs[this.used - 1];
    if (this.last !== bmp || r.geometry.instanceCount >= 64) {
      r = this.runs[this.used++];
      if (!r) { r = mesh(instanced({ iBox: 4, iTurn: 4 }, 64), new THREE.ShaderMaterial({ ...base, ...premul, uniforms: { map: { value: null }, uClip: this.clip, ...texUniforms },
        vertexShader: /* glsl */`attribute vec4 iBox, iTurn; varying vec2 vUv, vPage; varying vec2 vMisc;
          void main() { vUv = position.xy + .5; vec2 p = position.xy * iBox.zw;       // size first, then turn, then move
            vPage = iBox.xy + vec2(p.x * iTurn.x - p.y * iTurn.y, p.x * iTurn.y + p.y * iTurn.x); vMisc = iTurn.zw;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(vPage, 0.0, 1.0); }`,
        fragmentShader: DITHER + /* glsl */`uniform sampler2D map; uniform vec2 uClip; varying vec2 vUv, vPage, vMisc;
          void main() { if (vPage.x < 0.0 || vPage.y < 0.0 || vPage.x > uClip.x || vPage.y > uClip.y) discard;
            vec4 c = texture2D(map, vUv) * vMisc.x; if (c.a > 0.0) c.rgb = dotted(c.rgb / c.a) * c.a; gl_FragColor = c; }` }), this.order + this.runs.length * .001);
        this.runs.push(r); this.parent.add(r); }
      let t = this.tex.get(bmp); if (!t) this.tex.set(bmp, t = { t: toTexture(bmp) }); t.used = this.frame;
      r.material.uniforms.map.value = t.t; r.geometry.instanceCount = 0; r.visible = true; this.last = bmp;
    }
    const g = r.geometry, i = g.instanceCount++; g.attributes.iBox.setXYZW(i, x, y, w, h); g.attributes.iTurn.setXYZW(i, Math.cos(rot), Math.sin(rot), alpha, dither ? 1 : 0);
  }
  end() {
    this.runs.forEach((r, i) => { r.visible = i < this.used; if (r.visible) r.geometry.attributes.iBox.needsUpdate = r.geometry.attributes.iTurn.needsUpdate = true; });
    for (const [b, t] of this.tex) if (this.frame - t.used > (b.brief ? 3 : 300)) { t.t.dispose(); this.tex.delete(b); }
  }
}

// BLACK GUIDE LINES. Each instance is a capsule: all points within r of a
// segment, found per pixel with the same segment distance as math.js. A dot is a
// capsule of length 0 and a ring is many short ones, so one shape draws it all.
export class Ink {
  constructor(parent, order) {
    this.cap = 4000; this.g = instanced({ iSeg: 4, iR: 2 }, this.cap);
    this.m = mesh(this.g, new THREE.ShaderMaterial({ ...base,
      vertexShader: /* glsl */`attribute vec4 iSeg; attribute vec2 iR; varying vec2 vP; varying vec4 vSeg; varying vec2 vR;
        void main() { vec2 lo = min(iSeg.xy, iSeg.zw) - iR.x - 1.5, hi = max(iSeg.xy, iSeg.zw) + iR.x + 1.5; vP = mix(lo, hi, position.xy + .5); vSeg = iSeg; vR = iR; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0); }`,
      fragmentShader: /* glsl */`varying vec2 vP; varying vec4 vSeg; varying vec2 vR;
        void main() { vec2 d = vSeg.zw - vSeg.xy, p = vP - vSeg.xy; float t = clamp(dot(p, d) / max(dot(d, d), 1e-6), 0.0, 1.0); gl_FragColor = vec4(vec3(vR.y), clamp(vR.x + .5 - length(p - d * t), 0.0, 1.0)); }` }), order);
    parent.add(this.m); this.list = [];
  }
  begin() { this.list.length = 0; }
  line(ax, ay, bx, by, r = 1, white = 0) { this.list.push([ax, ay, bx, by, r, white]); }
  path(pts, r, close) { for (let i = close ? 0 : 1; i < pts.length; i++) { const a = pts[(i || pts.length) - 1], b = pts[i]; this.line(...a, ...b, r); } }
  ring(x, y, R, r) { const n = Math.min(72, Math.max(16, R | 0)); this.path(Array.from({ length: n }, (_, i) => [x + R * Math.cos(i * Math.PI * 2 / n), y + R * Math.sin(i * Math.PI * 2 / n)]), r, true); }
  end() {   // a pale copy underneath keeps black lines visible on dark pictures
    const all = [...this.list.map(l => [...l.slice(0, 4), l[4] + 1, 1]), ...this.list].slice(-this.cap), { iSeg, iR } = this.g.attributes;
    all.forEach((l, i) => { iSeg.setXYZW(i, l[0], l[1], l[2], l[3]); iR.setXY(i, l[4], l[5]); }); this.g.instanceCount = all.length; iSeg.needsUpdate = iR.needsUpdate = true;
  }
}

// All dither patterns under one another in a single tall picture, 32 x 32 each.
function skinSheet() { const d = new Uint8Array(SIDE * SIDE * SKINS.length); SKINS.forEach((k, i) => i && d.set(tableOf(k), i * SIDE * SIDE)); const t = new THREE.DataTexture(d, SIDE, SIDE * SKINS.length, THREE.RedFormat); t.unpackAlignment = 1; t.needsUpdate = true; return t; }

// EXPLODING PIECES. Every piece has its own outline, so instead of copies of one
// shape we send all triangles in one buffer, rebuilt each frame from pose().
// `rim` is the distance to the piece's edge in page pixels. It runs straight from
// 0 at the edge to its full value at the center, which is exactly how the
// graphics card fills in a triangle, so the dark border costs nothing extra.
export class Shards {
  constructor(parent, order, clip) {
    this.cap = 0; this.mat = new THREE.ShaderMaterial({ ...base, ...premul, uniforms: { map: { value: null }, uClip: clip, uBorder: { value: 1.4 }, uSee: { value: 0 }, uFilm: { value: 0 }, uUnit: { value: 1 }, uUnder: { value: null }, uDeep: { value: 0 }, uBack: { value: new THREE.Vector3(1, 1, 1) }, uMeet: { value: 0 }, uBy: { value: 0 }, uThin: { value: 1 }, uSkins: { value: skinSheet() }, uSkin: { value: new THREE.Vector3(1, 1, 0) }, uGlass: { value: new THREE.Vector4(1, 3, 0, 0) }, uChange: { value: new THREE.Vector3() }, uDuoA: { value: new THREE.Vector3() }, uDuoB: { value: new THREE.Vector3(1, 1, 1) }, ...liquidUniforms({ 2: THREE.Vector2, 3: THREE.Vector3, 4: THREE.Vector4 }), ...texUniforms },
      vertexShader: /* glsl */`attribute vec4 aAt, aLook, aCol, aBit; varying vec4 vAt, vLook, vCol, vBit;
        void main() { vAt = aAt; vLook = aLook; vCol = aCol; vBit = aBit; gl_Position = projectionMatrix * modelViewMatrix * vec4(aAt.xy, 0.0, 1.0); }`,
      fragmentShader: DITHER + WEAVE_GLSL + BLEND_GLSL + LIQUID_GLSL + /* glsl */`uniform sampler2D uUnder, uSkins; uniform vec3 uSkin, uDuoA, uDuoB; uniform vec4 uGlass; uniform vec3 uChange; uniform float uDeep, uBy, uThin; uniform vec3 uBack; uniform int uMeet; uniform sampler2D map; uniform vec2 uClip; uniform float uBorder, uSee, uFilm, uUnit; varying vec4 vAt, vLook, vCol, vBit;
        // The same rules as glassy() in blast.js. uGlass: strength, shades, hue turn, kind of edge.
        vec3 glassy(int k, vec3 c, vec3 own, float layer) {
          float n = uGlass.y - 1.0, l = dot(c, vec3(.3, .59, .11)); vec3 q = min(vec3(n), floor(c * uGlass.y)) / n;
          if (k == 1) return 1.0 - c; if (k == 2) return q; if (k == 3) return 1.0 - q;
          if (k == 4) { float a = uGlass.z * (layer + 1.0), co = cos(a), si = sin(a) / sqrt(3.0), m = (c.r + c.g + c.b) / 3.0 * (1.0 - co); return clamp(c * co + (c.brg - c.gbr) * si + m, 0.0, 1.0); }
          if (k == 5) return c.gbr; if (k == 6) return l < .5 ? own * (.2 + 1.6 * l) : own + (1.0 - own) * (2.0 * l - 1.0); if (k == 7) return mix(uDuoA, uDuoB, l); return vec3(l);
        }
        // The same as liquidPixel() in blast.js.
        vec4 clean(vec2 at) { vec4 q = texture2D(map, at / uClip); if (uSee > .5) q.rgb = q.a > 0.0 ? q.rgb / q.a : vec3(0.0); else q.a = 1.0; return q; }
        vec4 liquid(vec2 at, out float a) {
          vec3 sum = vec3(0.0); float full = 0.0, calm = calmDown(around(at)); bool over = lKind > 1.5 && lKind < 2.5, thin = lClean > .5 && (lPrints > 1.5 || over) && uSee < .5; if (calm <= 0.0) { vec4 q = clean(at); a = q.a; return vec4(q.rgb, 1.0); }
          for (int i = 0; i < 9; i++) {
            float n = float(i), t = lNow.x - n * lBlow.w; if (n > lPrints - .5 || full > .996 || i > 0 && t <= 0.0) break;
            vec4 o = warp(at, t, uClip); if (o.w <= 0.0) continue; vec4 p = clean(o.xy); float far = o.z + n * lFlow.z * min(1.0, calm * 3.0);
            if (i == 0 && lVary.y > 0.0) { vec4 r = clean(warp(at, t * (1.0 - .3 * lVary.y), uClip).xy), l = clean(warp(at, t * (1.0 + .3 * lVary.y), uClip).xy); if (r.a > 0.0) p.r = r.r; if (l.a > 0.0) p.b = l.b; }
            float ink = 1.0 - min(p.r, min(p.g, p.b)), cover = o.w * p.a, k = lFlow.x > .5 ? changed(far) : 0.0; if (lClean > .5) k *= soft3(ink * 1.7);
            if (k > 0.0) p.rgb = mix(p.rgb, glassy(int(lFlow.x + .5), p.rgb, p.rgb, lFlow.x > 3.5 && lFlow.x < 4.5 ? far / lFlow.z - 1.0 : 0.0), k);
            if (thin) { float thick = clamp(ink * 6.0, 0.0, 1.0); if (thick < .004) continue; if (thick < 1.0) p.rgb = clamp((p.rgb - (1.0 - thick)) / thick, 0.0, 1.0); cover *= thick; }
            float add = (1.0 - full) * cover; sum += p.rgb * add; full += add;
          }
          if (over && full < 1.0) { vec4 q = clean(at); float add = (1.0 - full) * q.a; sum += q.rgb * add; full += add; }
          a = full; return vec4(full > 0.0 ? sum / full : vec3(1.0), 1.0);
        }
        void main() { if (vAt.x < 0.0 || vAt.y < 0.0 || vAt.x > uClip.x || vAt.y > uClip.y) discard;
          float sort = mod(floor(vBit.w + .5), 4.0); int cloth = int(mod(floor((vBit.w + .5) / 4.0), 16.0)); float skin = mod(floor((vBit.w + .5) / 64.0), 16.0), star = floor((vBit.w + .5) / 1024.0); bool sheet = star > 1.5; if (sheet) star = 0.0; bool big = star > .5 && (vBit.x > .5 || vBit.z > .004);       // four small numbers packed into one
          vec2 uv = vAt.zw, spot = uv * uClip - vBit.xy; if (vBit.z >= 1.0) { vec2 l = uv * uClip - vBit.xy; uv = clamp((floor(l / vBit.z + .5) * vBit.z + vBit.xy), vec2(.5), uClip - .5) / uClip; }
          // uSee: the picture has clear spots, and sort says whether this piece has the
          // picture's shape (0) or is solid ink (1). On film the last sheet of paper (2) rubs out.
          vec4 p = texture2D(map, uv); float a = 1.0; if (big) p = texture2D(map, vAt.xy / uClip); if (uSee > .5) { p.rgb = p.a > 0.0 ? p.rgb / p.a : vec3(0.0); if (sort < .5 || big && vBit.x > .5) a = p.a; }
          if (sheet && vLook.z > .5) { a = 1.0; p = liquid(uv * uClip, a); }
          if (uFilm > .5 && sort > 1.5) { gl_FragColor = vec4(0.0); return; }
          if (uChange.x > .5 && !sheet && star < .5 && sort < .5 && vLook.z > .5) { float far = uChange.z > 0.0 ? length(vAt.xy - vAt.zw * uClip) / uChange.z : 1.0; bool hue = uChange.x > 3.5 && uChange.x < 4.5; p.rgb = mix(p.rgb, glassy(int(uChange.x + .5), p.rgb, vec3(0.0), far - 1.0), uChange.y * (hue ? 1.0 : min(1.0, far))); }
          vec3 c = mix(p.rgb, vCol.rgb, vCol.a); if (big && vBit.x > .5) c = mix(vCol.rgb, glassy(int(vBit.x + .5), p.rgb, vCol.rgb, vBit.y), uGlass.x);
          if (big && vBit.z > .004) {
            float r = clamp(vLook.x / vBit.z, 0.0, 1.0); r = r * r * (3.0 - 2.0 * r); if (uGlass.w > 1.5 && uGlass.w < 2.5) r = floor(r * 4.0 + .5) / 4.0;
            if (uGlass.w > 2.5) { vec2 g = mod(floor(vAt.xy / (2.0 * uUnit)), ${SIDE}.0); r = r > (floor(texture2D(uSkins, (g + vec2(.5, .5 + ${SKINS.indexOf('usual')}.0 * ${SIDE}.0)) / vec2(${SIDE}.0, ${SIDE * SKINS.length}.0)).r * 255.0 + .5) + .5) / 256.0 ? 1.0 : 0.0; } a *= r;
          }
          float k = vLook.z > .5 && !big ? (uBorder > 0.0 && vLook.x < uBorder ? .62 : 1.0) : 1.0;
          if (cloth > 0 && vLook.z > .5) { float on = clamp(weave(cloth, spot / uUnit) * uUnit + .5, 0.0, 1.0) * clamp((.988 - min(c.r, min(c.g, c.b))) * 12.75, 0.0, 1.0); c = mix(c, dot(c, vec3(.3, .59, .11)) > .4314 ? c * .68 : c + (1.0 - c) * .3, on); }
          // Mixing with the layers below, or with the paper where there are none.
          if (vLook.z > .5 && vLook.z < 1.5 && sort < 1.5) { if (uBy > 0.0) c = mix(c, meet(uMeet, uDeep > .5 ? texture2D(uUnder, vAt.xy / uClip).rgb : uBack, c), uBy); a *= uThin; }
          // Dithered pieces: see dither() in blast.js. x = size of a dot, y = steps, z = how much.
          if (skin > .5 && vLook.z > .5 && vLook.z < 1.5 && sort < 1.5) { vec2 g = mod(floor((star > .5 ? vAt.xy : spot) / uSkin.x), ${SIDE}.0); float T = (floor(texture2D(uSkins, (g + vec2(.5, .5 + skin * ${SIDE}.0)) / vec2(${SIDE}.0, ${SIDE * SKINS.length}.0)).r * 255.0 + .5) + .5) / 256.0; c = mix(c, floor(clamp(c, 0.0, 1.0) * uSkin.y + T) / uSkin.y, uSkin.z); }
          // The picture that stays behind goes out dot by dot: its alpha is the share still there.
          float there = vLook.y; if (skin > .5 && vLook.z < .5) { vec2 g = mod(floor(vAt.xy / (${PIXEL.toFixed(2)} * uUnit)), ${SIDE}.0); there = there > (floor(texture2D(uSkins, (g + vec2(.5, .5 + skin * ${SIDE}.0)) / vec2(${SIDE}.0, ${SIDE * SKINS.length}.0)).r * 255.0 + .5) + .5) / 256.0 ? 1.0 : 0.0; }
          gl_FragColor = vec4(dotted(c * k), 1.0) * there * a; }` });
    // Ordinary pieces cover what is below. On film some must REPLACE it, clear spots
    // included: windows and the last sheet. Same shader, with mixing switched off.
    const swap = this.mat.clone(); swap.uniforms = this.mat.uniforms; swap.blending = THREE.NoBlending; this.pair = [this.mat, swap]; this.runs = [];
    this.g = new THREE.BufferGeometry(); this.m = mesh(this.g, this.mat, order); parent.add(this.m); this.grow(6000);
  }
  grow(n) { this.g.dispose(); this.cap = n; for (const k of ['aAt', 'aLook', 'aCol', 'aBit']) { const a = new THREE.BufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, a); } this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); }
  begin() { this.n = 0; this.runs = []; this.sort = 0; }
  // What the next triangles are: 0 picture, 1 ink, 2 last paper; and whether they replace.
  kind(sort, swap, weave = 0, skin = 0, star = 0) { this.sort = sort + 4 * weave + 64 * skin + 1024 * star; const r = this.runs.at(-1); if (r?.swap !== swap) this.runs.push({ swap, from: this.n }); }
  // One triangle: center, then two rim corners.
  tri(cx, cy, cu, cv, ax, ay, au, av, bx, by, bu, bv, h, alpha, tex, col, mix = 1, seam = false, chunk = 0, bx0 = 0, by0 = 0) {
    if (this.n + 3 > this.cap) { const old = ['aAt', 'aLook', 'aCol', 'aBit'].map(k => this.g.attributes[k].array); this.grow(this.cap * 2); ['aAt', 'aLook', 'aCol', 'aBit'].forEach((k, i) => this.g.attributes[k].array.set(old[i])); }
    const A = this.g.attributes.aAt.array, L = this.g.attributes.aLook.array, C = this.g.attributes.aCol.array, B = this.g.attributes.aBit.array; let i = this.n * 4; this.n += 3;
    const put = (x, y, u, v, d) => { A[i] = x; A[i + 1] = y; A[i + 2] = u; A[i + 3] = v; L[i] = d; L[i + 1] = alpha; L[i + 2] = tex; B[i] = bx0; B[i + 1] = by0; B[i + 2] = chunk; B[i + 3] = this.sort; if (col) { C[i] = col[0] / 255; C[i + 1] = col[1] / 255; C[i + 2] = col[2] / 255; C[i + 3] = mix; } else C[i + 3] = 0; i += 4; };
    const e = seam ? h : 0;      // a seam is not a rim: keep it far from the border everywhere
    put(cx, cy, cu, cv, h); put(ax, ay, au, av, e); put(bx, by, bu, bv, e);
  }
  liquid(b, L) { sendLiquid(this.mat.uniforms, L); }
  // How this explosion mixes with what is behind it.
  mixing(b, under) { const u = this.mat.uniforms, { meet, by } = b.ctl; u.uMeet.value = Math.max(0, BLEND_ORDER.indexOf(meet)); u.uBy.value = meet === 'normal' || meet === 'show' ? 0 : by; u.uThin.value = meet === 'show' ? 1 - by : 1; u.uBack.value.set(...b.paper.map(v => v / 255)); u.uUnder.value = under; u.uDeep.value = under ? 1 : 0; u.uChange.value.set(recolorOf(b.ctl), b.ctl.recolorBy, b.ctl.along === 'yes' ? ALONG * b.u : 0); u.uSkin.value.set(b.ctl.skinCell * b.u, b.ctl.skinSteps - 1, b.ctl.skinBy); const { c1, c2 } = b.ctl, l = c => .3 * c[0] + .59 * c[1] + .11 * c[2], [d, e] = l(c1) < l(c2) ? [c1, c2] : [c2, c1]; u.uGlass.value.set(b.ctl.glassBy, b.ctl.levels, b.ctl.hueBy * Math.PI / 180, EDGES.indexOf(b.ctl.edge)); u.uDuoA.value.set(...d.map(v => v / 255)); u.uDuoB.value.set(...e.map(v => v / 255)); }
  end() { this.g.setDrawRange(0, this.n); this.g.clearGroups(); this.runs.forEach((r, i) => this.g.addGroup(r.from, (this.runs[i + 1]?.from ?? this.n) - r.from, r.swap ? 1 : 0)); for (const k of ['aAt', 'aLook', 'aCol', 'aBit']) this.g.attributes[k].needsUpdate = true; }
}

