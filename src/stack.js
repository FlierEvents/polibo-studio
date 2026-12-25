// stack.js - the layer stack on the graphics card. It gives the same picture as
// composite() in layers.js, but fast enough to do again for every frame while an
// explosion is moving inside one of the layers. view.js uses it only when there is
// more than plain paper to show.
//
// Every hidden picture here is stored with its first row at the top of the page, like
// the paint itself, so no step has to flip anything.
import { liquidAt } from './liquid.js';
import * as THREE from 'three';
import { BLEND_GLSL, BLEND_ORDER } from './blend.js';
import { backOf } from './blast.js';
import { byId, WAYS } from './layers.js';
import { Filter } from './filter.js';
import { flatRect, mesh, quad, toTexture, withoutDots } from './shapes.js';

const target = (samples = 0) => new THREE.WebGLRenderTarget(1, 1, { samples, depthBuffer: false });
const pass = (uniforms, body) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms,
  vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy + .5; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }', fragmentShader: 'varying vec2 vUv;\n' + body });
const names = BLEND_ORDER;

export class Stack {
  constructor(shards) {
    this.shards = shards; this.tex = new Map(); this.spin = [target(), target()]; this.spin[0].texture.magFilter = this.spin[1].texture.magFilter = THREE.LinearFilter;
    this.rough = target(4); this.done = []; this.key = '';
    this.cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    this.stage = new THREE.Scene(); this.paper = flatRect([1, 1, 1, 1], 0); this.pieces = mesh(shards.g, shards.pair, 1); this.stage.add(this.paper, this.pieces);
    // One layer laid on what is below it. The lines match composite() one for one.
    this.lay = pass({ uBelow: { value: null }, uTop: { value: null }, uMask: { value: null }, uMode: { value: 0 }, uOpacity: { value: 1 }, uWay: { value: 0 }, uFlip: { value: false }, uPre: { value: false } }, BLEND_GLSL + /* glsl */`
      uniform sampler2D uBelow, uTop, uMask; uniform int uMode, uWay; uniform float uOpacity; uniform bool uFlip, uPre;
      void main() {
        vec3 b = texture2D(uBelow, vUv).rgb; vec4 s = texture2D(uTop, vUv); if (uPre && s.a > 0.0) s.rgb = min(vec3(1.0), s.rgb / s.a);
        float a = s.a * uOpacity;
        if (uWay > 0) { vec4 k = texture2D(uMask, vUv); float light = dot(k.rgb, vec3(.299, .587, .114)), m = k.a; if (uWay == 2) m *= light; if (uWay == 3) m *= 1.0 - light; a *= uFlip ? 1.0 - m : m; }
        gl_FragColor = vec4(b + (meet(uMode, b, s.rgb) - b) * a, 1.0);
      }`);
    // Paint added after a freeze stays put: where the page now differs from how it
    // looked at the freeze, show the page, and elsewhere the moving pieces.
    // Inside a selection (uHow 1) the moving picture shows only where uPick is bright. Flying
    // out of one (uHow 2) it lies on uRest, the layer without the selected part.
    this.late = pass({ uNow: { value: null }, uThen: { value: null }, uMoving: { value: null }, uPick: { value: null }, uRest: { value: null }, uHow: { value: 0 } }, /* glsl */`uniform sampler2D uNow, uThen, uMoving, uPick, uRest; uniform int uHow;
      void main() { vec4 n = texture2D(uNow, vUv), d = abs(n - texture2D(uThen, vUv)); vec4 m = texture2D(uMoving, vUv); if (uHow > 0) { vec4 o = texture2D(uRest, vUv); o.rgb *= o.a; m = uHow == 1 ? mix(o, m, texture2D(uPick, vUv).r) : m + o * (1.0 - m.a); } if (m.a > 0.0) m.rgb = min(vec3(1.0), m.rgb / m.a); gl_FragColor = max(max(d.r, d.g), max(d.b, d.a)) > .002 ? n : m; }`);
    this.one = new THREE.Scene(); this.quad = mesh(quad(), this.lay, 0); this.one.add(this.quad);
  }
  size(w, h) {
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; for (const t of [...this.spin, this.rough, ...this.done]) t.setSize(w, h);
    Object.assign(this.cam, { right: w, top: h }); this.cam.updateProjectionMatrix(); this.paper.material.uniforms.uBox.value.set(0, 0, w, h); this.key = '';
  }
  // A picture as a texture, sent once and kept. Pages are kept up to date by view.js.
  still(bmp, data = bmp.data, see = false) { let t = this.tex.get(data); if (!t) this.tex.set(data, t = { t: toTexture({ w: this.w, h: this.h, data }, see) }); t.used = true; return t.t; }
  run(renderer, mat, to) { this.quad.material = mat; renderer.setRenderTarget(to); renderer.render(this.one, this.cam); }

  // One exploding layer at this moment, as a texture of its own.
  explode(renderer, g, mv, part, n, pageTex) {
    const page = byId(g.layers, part.id).page, film = g.isFilm(mv.b, page, part), c = mv.b.ctl, u = this.shards.mat.uniforms, out = this.done[n] ??= target(); if (out.width !== this.w || out.height !== this.h) out.setSize(this.w, this.h);
    this.paper.visible = !film; this.paper.material.uniforms.uColor.value.set(...mv.b.paper.map(v => v / 255), 1);
    u.map.value = this.still(part.src, part.src.data, !!part.src.see); u.uSee.value = part.src.see ? 1 : 0; u.uFilm.value = film ? 1 : 0; const back = backOf(mv.b, part.src, film); this.shards.mixing(mv.b, back ? this.still(page, back, back === part.src.data && !!part.src.see) : null);
    const wet = mv.b.pieces.find(p => p.sheet); if (wet) { const { lanes } = liquidAt(mv.b, wet, mv.t, part.src); if (lanes) u.lLane.value = lanes; }      // drips start at the edges of this layer's own paint
    renderer.setRenderTarget(this.rough); renderer.render(this.stage, this.cam); let tex = this.rough.texture;
    this.filter ??= new Filter(); tex = this.filter.run(renderer, tex, mv.b, mv.t, this.w, this.h, film) || tex;
    const q = this.late.uniforms; q.uNow.value = pageTex(page); q.uThen.value = part.still ? this.still(page, part.still) : q.uNow.value; q.uMoving.value = tex; q.uHow.value = part.how === 'in' ? 1 : part.how ? 2 : 0; q.uRest.value = part.how ? this.still(page, part.rest) : q.uNow.value; q.uPick.value = part.how === 'in' ? this.still(page, part.shown) : q.uNow.value; this.run(renderer, this.late, out);
    return out.texture;
  }
  render(...a) { return withoutDots(() => this.redo(...a)); }
  redo(renderer, g, mv, pageTex, fresh) {
    this.size(g.w, g.h); const L = g.layers, shown = L.filter(l => l.visible), need = new Set(shown.flatMap(l => [l.id, l.mask?.id]));
    const parts = mv ? mv.parts.filter(q => need.has(q.id)) : [], key = JSON.stringify([shown.map(l => [l.id, l.opacity, l.blend, l.mask]), L.length]);
    if (!fresh && !parts.length && key === this.key) return this.last; this.key = parts.length ? '' : key;
    for (const t of this.tex.values()) t.used = false;
    const moving = new Map(parts.map((q, i) => [q.id, this.explode(renderer, g, mv, q, i, pageTex)])), pic = l => moving.get(l.id) || pageTex(l.page), u = this.lay.uniforms;
    let [a, b] = this.spin; renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(a); renderer.clear(); renderer.setClearColor(0, 0);
    for (const l of shown) {
      const m = l.mask && byId(L, l.mask.id); u.uBelow.value = a.texture; u.uTop.value = pic(l); u.uMode.value = names.indexOf(l.blend); u.uOpacity.value = l.opacity; u.uWay.value = m ? Object.keys(WAYS).indexOf(l.mask.by) + 1 : 0; u.uFlip.value = !!l.mask?.flip; u.uMask.value = m ? pic(m) : u.uTop.value;
      this.run(renderer, this.lay, b); [a, b] = [b, a];
    }
    renderer.setRenderTarget(null); for (const [d, t] of this.tex) if (!t.used && parts.length) { t.t.dispose(); this.tex.delete(d); }
    return this.last = a.texture;
  }
}
