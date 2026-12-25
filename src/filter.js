// filter.js - lofi.js and blur.js again, as shaders, for whatever is moving on the
// screen: an explosion, one exploding layer, or the whole picture (Lo-fi settings).
//
// Give it a texture and it hands back a texture. Every step draws one rectangle that
// covers the hidden picture, reading the step before:
//
//   picture --> blur sideways --> blur up and down --> pixels and inks --> screen
//
// Hidden pictures keep the page's first row first, so no step has to flip anything,
// and store color x alpha (see PREMULTIPLIED ALPHA in shapes.js).
import * as THREE from 'three';
import { PASSES, REACH, WEIGHTS } from './blur.js';
import { blockSize, inksOf, isCrisp, isLofi, printOf, pushOf, stepOf } from './lofi.js';
import { SIDE, tableOf } from './screens.js';
import { mesh, quad } from './shapes.js';

const target = () => new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
const shader = (uniforms, body) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { map: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, ...uniforms },
  vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy + .5; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
  fragmentShader: 'uniform sampler2D map; uniform vec2 uSize; varying vec2 vUv;\nvec4 at(vec2 p) { return texture2D(map, (clamp(p, vec2(0.0), uSize - 1.0) + .5) / uSize); }\n' + body });
const vecs = () => Array.from({ length: 16 }, () => new THREE.Vector3());

// A 32 x 32 picture whose pixels are the thresholds of a dither pattern.
const tables = {};
const tableTexture = name => { const t = tables[name] ??= new THREE.DataTexture(tableOf(name), SIDE, SIDE, THREE.RedFormat); if (!t.version) { t.unpackAlignment = 1; t.needsUpdate = true; } return t; };

export class Filter {
  constructor() {
    this.pool = [target(), target(), target()]; this.cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1); this.scene = new THREE.Scene();
    this.blurs = shader({ uWay: { value: 0 }, uReach: { value: 0 }, uMid: { value: new THREE.Vector2() }, uW: { value: WEIGHTS } }, /* glsl */`uniform int uWay; uniform float uReach, uW[${WEIGHTS.length}]; uniform vec2 uMid;
      void main() { vec2 p = floor(vUv * uSize), go = uWay == 0 ? vec2(uReach, 0.0) : uWay == 1 ? vec2(0.0, uReach) : (p + .5 - uMid) * uReach / (uSize.y * .5); if (uWay == 3) go = vec2(-go.y, go.x);
        vec4 c = vec4(0.0); for (int i = 0; i < ${WEIGHTS.length}; i++) c += uW[i] * at(p + floor(go * float(i - ${REACH}) / ${REACH}.0 + .5)); gl_FragColor = c; }`);
    this.join = shader({ uSharp: { value: null }, uKind: { value: 0 } }, /* glsl */`uniform sampler2D uSharp; uniform int uKind;
      void main() { vec4 b = texture2D(map, vUv), s = texture2D(uSharp, vUv); gl_FragColor = uKind == 2 ? s + b * (1.0 - s.a) : uKind == 0 ? max(s, b) : vec4(min(s.rgb, b.rgb), 1.0); }`);
    this.crisp = shader({ uTable: { value: null }, uBlock: { value: 1 }, uPush: { value: 0 }, uScan: { value: 0 }, uStep: { value: 0 }, uFilm: { value: 0 }, uCount: { value: 0 }, uInk: { value: vecs() }, uPrint: { value: vecs() } }, /* glsl */`uniform sampler2D uTable; uniform float uBlock, uPush, uScan, uStep, uFilm; uniform int uCount; uniform vec3 uInk[16], uPrint[16];
      void main() { vec2 p = floor(vUv * uSize), cell = floor(p / uBlock); vec4 q = at(cell * uBlock + floor(uBlock / 2.0)); if (uFilm > .5) { if (q.a < .5) { gl_FragColor = vec4(0.0); return; } q.rgb /= q.a; }
        vec3 c = q.rgb * 255.0 + uPush * (texture2D(uTable, (mod(cell, ${SIDE}.0) + .5) / ${SIDE}.0).r - .5);
        if (uCount > 0) { float best = 1e9; vec3 pick = c; for (int i = 0; i < 16; i++) { if (i >= uCount) break; vec3 d = c - uInk[i]; float e = dot(d, d); if (e < best) { best = e; pick = uPrint[i]; } } c = pick; }
        else if (uStep > 0.0) c = uStep * floor(clamp(c, 0.0, 255.0) / uStep + .5);
        if (uScan > 0.0 && mod(floor(p.y / max(2.0, uBlock)), 2.0) > .5) c *= 1.0 - uScan;
        gl_FragColor = vec4(c / 255.0, 1.0); }`);
    this.quad = mesh(quad(), this.blurs, 0); this.scene.add(this.quad);
  }
  step(renderer, mat, tex, to) { mat.uniforms.map.value = tex; mat.uniforms.uSize.value.set(this.w, this.h); this.quad.material = mat; renderer.setRenderTarget(to); renderer.render(this.scene, this.cam); return to.texture; }
  // b is an explosion, or anything with { ctl, u, end, x, y }. Null when there is nothing to do.
  run(renderer, tex, b, t, w, h, film = false) {
    const c = b.ctl; if (!isLofi(c)) return null;
    if (this.w !== w || this.h !== h) { this.w = w; this.h = h; for (const q of this.pool) q.setSize(w, h); }
    // Three hidden pictures are enough: write to one that nobody needs to read any more.
    const free = (...busy) => this.pool.find(q => !busy.includes(q.texture)), soften = () => {
      const sharp = tex, u = this.blurs.uniforms, mix = c.blurKind === 'glow' || c.blurKind === 'bleed'; u.uReach.value = c.blur * b.u; u.uMid.value.set(b.x, b.y);
      for (const way of PASSES[c.blurKind] || PASSES.soft) { u.uWay.value = ['x', 'y', 'out', 'around'].indexOf(way); tex = this.step(renderer, this.blurs, tex, free(tex, sharp)); }
      if (mix) { const j = this.join.uniforms; j.uSharp.value = sharp; j.uKind.value = film ? 2 : c.blurKind === 'glow' ? 0 : 1; tex = this.step(renderer, this.join, tex, free(tex, sharp)); }
    };
    if (c.blur > 0 && c.blurAt !== 'after') soften();
    if (isCrisp(c)) {
      const u = this.crisp.uniforms, inks = inksOf(c); u.uTable.value = tableTexture(c.screen); u.uFilm.value = film ? 1 : 0; u.uBlock.value = blockSize(b, t); u.uPush.value = pushOf(c); u.uScan.value = c.scan; u.uStep.value = stepOf(c); u.uCount.value = inks.length;
      inks.forEach((q, i) => u.uInk.value[i].set(...q)); printOf(c).forEach((q, i) => u.uPrint.value[i].set(...q)); tex = this.step(renderer, this.crisp, tex, free(tex));
    }
    if (c.blur > 0 && c.blurAt === 'after') soften();
    renderer.setRenderTarget(null); return tex;
  }
}
