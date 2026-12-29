// view.js - shows the Studio with three.js. It reads the state and never changes
// it: delete this file and the rules still work (that is how the tests run).
//
// Layers, back to front: desk, page, blast pieces, paint added after a freeze,
// stickers, moving paint, black guides.
import { liquidAt, WHOLE } from './liquid.js';
import * as THREE from 'three';
import { BLAST, PAGE_MARGIN } from './config.js';
import { backOf, MODES, pose, rounded } from './blast.js';
import { REAL } from './brushes.js';
import { placed } from './tips.js';
import { motion } from './game.js';
import { points } from './free.js';
import { rotate } from './math.js';
import { handles, penLoop } from './select.js';
import { isPlain } from './layers.js';
import { lookNow } from './patterns.js';
import { Stack } from './stack.js';
import { Filter } from './filter.js';
import { isCrisp, isLofi } from './lofi.js';
import { desk, flatRect, Ink, mesh, sheet, Shards, Sprites, texUniforms, toTexture, withoutDots } from './shapes.js';

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;    // see the color note in shapes.js
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);
    this.world = new THREE.Group(); this.clip = { value: new THREE.Vector2() };   // everything inside uses page pixels
    this.desk = desk(); this.edge = flatRect([.72, .72, .70, 1], 1); this.white = flatRect([1, 1, 1, 1], 2);
    this.page = sheet(3); this.over = sheet(5); this.frame = new THREE.Group(); this.back = new THREE.Scene(); this.back.add(this.desk); this.scene.add(this.frame, this.world); this.lens = { z: 1, x: 0, y: 0 }; this.frame.add(this.edge); this.world.add(this.white, this.page, this.over);
    this.shards = new Shards(this.world, 4, this.clip); this.crude = sheet(4.5); this.world.add(this.crude); this.filter = new Filter();
    this.aside = new THREE.Scene(); this.asideCam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1); this.sheetPaper = flatRect([1, 1, 1, 1], 0); this.aside.add(this.sheetPaper, mesh(this.shards.g, this.shards.mat, 1));

    this.items = new Sprites(this.world, 6); this.moving = new Sprites(this.world, 7); this.items.clip = this.moving.clip = this.clip;
    this.ink = new Ink(this.scene, 9); this.at = { x: 0, y: 0, k: 1 }; this.shake = 0; this.pages = new Map(); this.stack = new Stack(this.shards); this.renderer.setClearColor(0, 0);
    // The explosion shader is by far the largest, and the graphics card prepares it the first
    // time it draws with it. So draw one triangle of no size now, not at the first explosion.
    this.shards.begin(); this.shards.kind(0, false); this.shards.tri(...Array(12).fill(0), 1, 1, 1); this.shards.end(); this.renderer.render(this.shards.m, this.cam);
  }
  resize(w, h) {
    // One canvas pixel per screen pixel, or the browser would stretch the picture and
    // blur the dots. The canvas may end a fraction short of the window; that is fine.
    const k = Math.min(4, devicePixelRatio || 1), c = this.renderer.domElement; this.renderer.setPixelRatio(k); this.renderer.setSize(w, h, false); c.style.width = c.width / k + 'px'; c.style.height = c.height / k + 'px'; w = c.width / k; h = c.height / k;
    Object.assign(this.cam, { right: w, bottom: h }); this.cam.updateProjectionMatrix(); }
  // Fit the page inside a rectangle of the window, keeping its shape and landing
  // on whole pixels so its border stays crisp.
  fit(g, r) { this.room = r; const c = this.win = g.canvas; this.size = [c.w, c.h]; const k = Math.min(r.width / c.w, r.height / c.h); this.base = { k, x: Math.round(r.left + (r.width - c.w * k) / 2), y: Math.round(r.top + (r.height - c.h * k) / 2) }; this.look(g); }
  // THE LENS. z = how many times larger than fitted, (x, y) = how far the page is pushed.
  // The page may be pushed about, but never out of sight.
  look(g) {
    const L = this.lens, { room: r, base: b } = this, k = b.k * L.z, w = this.size[0] * k, h = this.size[1] * k, keep = 70, x0 = b.x + (this.size[0] * b.k - w) / 2, y0 = b.y + (this.size[1] * b.k - h) / 2;
    if (Math.abs(L.z - 1) < .02 && !L.held) { L.z = 1; L.x = L.y = 0; }
    // A page large enough to cover the room goes on covering it, so no desk creeps in at the
    // edges while you look around. A smaller one may be pushed about, but never out of sight.
    const X = w >= r.width ? Math.min(r.left, Math.max(r.right - w, x0 + L.x)) : Math.min(r.right - keep, Math.max(r.left + keep - w, x0 + L.x));
    const Y = h >= r.height ? Math.min(r.top, Math.max(r.bottom - h, y0 + L.y)) : Math.min(r.bottom - keep, Math.max(r.top + keep - h, y0 + L.y));
    L.x = X - x0; L.y = Y - y0; this.at = { k, x: Math.round(X - this.win.x * k), y: Math.round(Y - this.win.y * k) }; g.zoom = L.z;
  }
  // A new page opens on the part in view, with the rest waiting past the edges. See PAGE_MARGIN.
  start(g) { this.lens = { z: PAGE_MARGIN, x: 0, y: 0 }; this.look(g); }
  // ZOOM ABOUT A POINT. The spot under the finger must stay under it. Before and after,
  //      screen = at + k page      so      new at = screen - (new k / old k) (screen - old at)
  // Zooming out stops at 1, the whole page: there is nothing further out to see.
  zoom(g, z, sx, sy) { const L = this.lens, was = this.at, [px, py] = this.toPage(sx, sy); L.z = Math.min(16, Math.max(1, z)); const k = this.base.k * L.z, b = this.base; L.x = sx - (px - this.win.x) * k - (b.x + this.size[0] * (b.k - k) / 2); L.y = sy - (py - this.win.y) * k - (b.y + this.size[1] * (b.k - k) / 2); if (was) this.look(g); }
  pan(g, dx, dy) { this.lens.x += dx; this.lens.y += dy; this.lens.held = true; this.look(g); }
  unzoom(g) { this.lens = { z: 1, x: 0, y: 0 }; this.look(g); }
  toPage(x, y) { return [(x - this.at.x) / this.at.k, (y - this.at.y) / this.at.k]; }
  toScreen(x, y) { return [x * this.at.k + this.at.x, y * this.at.k + this.at.y]; }

  draw(g, dt, ui = {}) {
    const s = lookNow(g.settings), { x, y, k } = this.at;
    this.desk.material.uniforms.uDots.value = s.bgDots; this.desk.material.uniforms.uRatio.value = texUniforms.uTexSize.value = Math.max(1, Math.round(s.texSize * this.renderer.getPixelRatio()));     // whole screen pixels, always
    texUniforms.uTexStyle.value = ['dots', 'checker', 'lines', 'none'].indexOf(s.texStyle); texUniforms.uTexStrength.value = s.texStrength;
    // SHAKE: a wobble whose size decays exponentially, e^(-6t).
    this.shake *= Math.exp(-6 * dt); const j = this.shake * 7, tt = performance.now() / 1000;
    this.world.position.set(x + j * Math.sin(tt * 61), y + j * Math.sin(tt * 47 + 1), 0); this.world.scale.set(k, k, 1); this.frame.position.copy(this.world.position); this.frame.scale.copy(this.world.scale); this.clip.value.set(g.w, g.h);
    this.edge.material.uniforms.uBox.value.set(this.win.x - 1 / k, this.win.y - 1 / k, this.win.w + 2 / k, this.win.h + 2 / k); this.white.material.uniforms.uBox.value.set(0, 0, g.w, g.h);
    // Plain paper alone is drawn straight to the screen. Anything more goes through the
    // layer stack first, which hands back one finished picture.
    const seen = g.layers.filter(l => l.visible), all = g.moving, plain = seen.length === 1 && isPlain(seen[0]) && seen[0].page.solid && !all?.parts.some(q => q.how) ? seen[0] : null;
    const mv = plain && all?.parts.find(q => q.id === plain.id) ? { ...all, ...all.parts.find(q => q.id === plain.id) } : null, live = mv && !g.blast;      // live: a frozen explosion on the move, so its still picture on the page must not show
    if (plain) { this.show(this.upload(plain.page)); this.stack.key = ''; } else { if (all) this.build(all, g.w, g.h); this.show(this.stackUp(g, all)); }
    for (const [p, t] of this.pages) if (!g.layers.some(l => l.page === p)) { t.dispose(); this.pages.delete(p); }
    this.page.material.uniforms.uSize.value.set(g.w, g.h);
    this.page.visible = !live; if (live) this.white.material.uniforms.uColor.value.set(...mv.b.paper.map(v => v / 255), 1); this.blast(g, mv); this.screen(g, mv); this.overlay(g, mv?.over);
    this.items.begin();
    for (const it of g.items) { const m = g.playing ? motion(it, g.playT, g.w, g.u) : { x: it.x, y: it.y, rot: it.rot, sx: 1, sy: 1 };
      this.items.add(g.itemBitmap(it), m.x, m.y, it.w * m.sx * (it.flip ? -1 : 1), it.h * m.sy, m.rot, it.alpha ?? 1, it.art); }
    this.items.end(); this.moving.begin();
    for (const p of g.sprites) this.moving.add(p.bmp, p.x, p.y, p.w * p.scale * p.scaleX * (p.flip ? -1 : 1), p.h * p.scale, p.rot, p.alpha, true);
    this.moving.end(); this.guides(g, ui);
    // The desk first, everywhere. Then the page, but only inside its own space: enlarged,
    // it must slide under the edges of the tools like a photo under a frame.
    const R = this.renderer, r = this.room, tight = this.lens.z !== 1 || this.lens.x || this.lens.y; R.render(this.back, this.cam); R.autoClear = false;
    // Paint outside the canvas is there, but it does not show.
    const c = this.win, cut = c.w !== g.w || c.h !== g.h; if (r && (tight || cut)) {
      let x0 = r.left - 3, y0 = r.top - 3, x1 = r.right + 3, y1 = r.bottom + 3; if (cut) { x0 = Math.max(x0, x + c.x * k - 1); y0 = Math.max(y0, y + c.y * k - 1); x1 = Math.min(x1, x + (c.x + c.w) * k + 1); y1 = Math.min(y1, y + (c.y + c.h) * k + 1); }
      R.setScissorTest(true); R.setScissor(x0, this.cam.bottom - y1, Math.max(0, x1 - x0), Math.max(0, y1 - y0)); } R.render(this.scene, this.cam); R.setScissorTest(false); R.autoClear = true;
  }
  // Everything the picture on the screen depends on, but not the cursor, the lens or the
  // shaking. Two lists that differ mean the picture changed. Ask before draw(), which
  // forgets which paint is new.
  seen(g) {
    const s = lookNow(g.settings), c = g.canvas, m = g.moving; if (g.layers.some(l => l.page.fresh && (l.visible || g.layers.some(q => q.visible && q.mask?.id === l.id)))) this.painted = (this.painted || 0) + 1;
    return [this.painted, c.x, c.y, c.w, c.h, s.texStyle, s.texStrength, s.texSize, m?.b, m?.t, m?.over, ...g.layers.flatMap(l => [l.page, l.visible, l.opacity, l.blend, JSON.stringify(l.mask)]),
      ...g.items.flatMap(i => [g.itemBitmap(i), i.x, i.y, i.w, i.h, i.rot, i.flip, i.alpha, i.motion && g.playing && g.playT]), ...g.sprites.flatMap(p => [p.bmp, p.x, p.y, p.w, p.scale, p.scaleX, p.rot, p.alpha])];
  }
  // The whole canvas on its own, without cursor, zoom or shaking, copied into another
  // drawing area. The next draw() puts the screen back.
  copyTo(g, ctx, W, H) {
    const { lens, shake } = this, d = this.renderer.getPixelRatio(), v = g.canvas; this.shake = 0; this.unzoom(g); this.draw(g, 0, { hide: true });
    const [x, y] = this.toScreen(v.x, v.y), w = v.w * this.at.k, h = v.h * this.at.k, k = Math.min(W / w, H / h); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(this.renderer.domElement, Math.round(x * d), Math.round(y * d), w * d, h * d, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k); this.lens = lens; this.shake = shake; this.look(g);
  }
  // A hidden picture of any size, and a camera over the page with its first row first.
  hide(w, h, g) { const t = this.hidden ??= {}, q = t[w + 'x' + h] ??= new THREE.WebGLRenderTarget(w, h, { samples: 4, depthBuffer: false }); for (const k in t) if (t[k] !== q && Object.keys(t).length > 2) { t[k].dispose(); delete t[k]; } Object.assign(this.asideCam, { right: g.w, top: g.h }); this.asideCam.updateProjectionMatrix(); return q; }
  // Send only the rectangle that changed. A brush stroke touches a few percent of the
  // page, and re-sending eight million bytes per frame would stutter on phones.
  upload(p) {
    let t = this.pages.get(p); if (!t) { this.pages.set(p, t = toTexture({ w: p.w, h: p.h, data: new Uint8Array(p.data.buffer) }, false)); p.fresh = null; this.sent = true; return t; }
    if (!p.fresh) return t; const { x0, y0, x1, y1 } = p.fresh; p.fresh = null; this.sent = true; t.clearUpdateRanges();
    // three.js sends each range as one strip of a single row, so give it one per row.
    if ((x1 - x0) * (y1 - y0) < p.w * p.h * .5) for (let y = y0; y <= y1; y++) t.addUpdateRange((y * p.w + x0) * 4, (x1 - x0 + 1) * 4);
    t.needsUpdate = true; return t;
  }
  show(tex) { this.page.material.uniforms.map.value = tex; }
  stackUp(g, mv) { this.sent = false; for (const l of g.layers) if (l.visible || g.layers.some(q => q.visible && q.mask?.id === l.id)) this.upload(l.page); return this.stack.render(this.renderer, g, mv, p => this.upload(p), this.sent); }
  // Lo-fi explosions take a detour through a hidden picture; see filter.js.
  screen(g, mv) {
    this.crude.visible = !!mv && isLofi(mv.b.ctl); if (!this.crude.visible) return; this.shards.m.visible = false; const t = this.hide(g.w, g.h, g), u = this.crude.material.uniforms;
    this.sheetPaper.material.uniforms.uColor.value.set(...mv.b.paper.map(v => v / 255), 1); this.sheetPaper.material.uniforms.uBox.value.set(0, 0, g.w, g.h);
    this.renderer.setRenderTarget(t); withoutDots(() => this.renderer.render(this.aside, this.asideCam)); this.renderer.setRenderTarget(null);
    u.map.value = this.filter.run(this.renderer, t.texture, mv.b, mv.t, g.w, g.h); u.uSize.value.set(g.w, g.h); if (isCrisp(mv.b.ctl)) u.uHard.value.set(g.w, g.h); else u.uHard.value.set(0, 0);
  }
  overlay(g, o) {
    if (this.overBmp !== o) { this.overBmp = o; this.over.material.uniforms.map.value?.dispose(); this.over.material.uniforms.map.value = o ? toTexture(o) : null; if (o) this.over.material.uniforms.uSize.value.set(o.w, o.h); }
    this.over.visible = !!o;
  }
  blast(g, mv) {
    this.shards.m.visible = !!mv; if (!mv) { if (this.blastSrc) { this.blastTex.dispose(); this.blastSrc = null; } return; }
    if (this.blastSrc !== mv.src) { this.blastTex?.dispose(); this.blastSrc = mv.src; this.blastTex = toTexture(mv.src, false); }
    const u = this.shards.mat.uniforms; u.map.value = this.blastTex; u.uSee.value = u.uFilm.value = 0; this.shards.mixing(mv.b, backOf(mv.b, mv.src, false) ? this.blastTex : null); this.build(mv, g.w, g.h);
  }
  // Turn the pieces at this moment into triangles. Every layer they play on shares them.
  build(mv, W, H) {
    const { b, t } = mv, sh = this.shards, holes = b.ctl.behind !== 'white' && mv.parts?.some(q => q.src.see);     // colored paper must not shine through a layer's clear spots before a piece leaves
    sh.mat.uniforms.uUnit.value = b.u; sh.mat.uniforms.uBorder.value = MODES[b.mode].flat && !MODES[b.mode].stars ? 0 : BLAST.border * mv.b.ctl.border; sh.begin();
    for (const p of b.pieces) {
      const s = pose(b, p, t); if (!s || s.alpha <= 0 || s.sx < .01) continue;
      const pts = s.round ? rounded(p.pts, s.round) : p.pts, pic = p.loc ? pts.map(q => rotate(q[0], q[1], p.tilt)) : pts, n = pts.length, c = Math.cos(s.rot), q = Math.sin(s.rot), col = s.mix ? s.color : null, mix = s.mix, seams = MODES[b.mode].seams && !p.extra, alpha = s.alpha, moved = s.moved ? p.window ? 2 : 1 : 0, { x, y, sx, sy } = s;
      sh.kind(p.star && p.last ? 2 : p.extra || p.star && !p.window ? 1 : 0, !!(p.star && (p.last || p.window)) && !(p.window && p.soft) || (!!holes || b.ctl.echo === 'stay') && !s.moved && !p.echo, p.weave, p.skin, p.star ? 1 : p.sheet ? 2 : 0); if (p.sheet) sh.liquid(b, liquidAt(b, p, t, mv.src));
      const X = v => x + v[0] * sx * c - v[1] * sy * q, Y = v => y + v[0] * sx * q + v[1] * sy * c;
      for (let i = 0; i < n; i++) {        // a fan of triangles from the center
        const a = pts[i], d = pts[(i + 1) % n], pa = pic[i], pd = pic[(i + 1) % n], ax = X(a), ay = Y(a), dx = X(d), dy = Y(d), len = Math.hypot(dx - ax, dy - ay); if (len < 1e-6) continue;
        const glass = p.star && !p.last && (p.glass || p.soft); if (glass) { sh.tri(x, y, 0, 0, ax, ay, 0, 0, dx, dy, 0, 0, 1, alpha, p.window ? 2 : 1, p.window ? null : col, 1, false, p.soft || 0, p.glass || 0, p.layer); continue; }
        const seam = seams && !(i & 1), h = seam ? 99 : Math.abs((x - ax) * (dy - ay) - (y - ay) * (dx - ax)) / len;       // height of the triangle: twice its area / base
        if (p.window) sh.tri(x, y, x / W, y / H, ax, ay, ax / W, ay / H, dx, dy, dx / W, dy / H, h, alpha, moved);   // looks straight through to the picture
        else sh.tri(x, y, p.cx / W, p.cy / H, ax, ay, (p.cx + pa[0]) / W, (p.cy + pa[1]) / H, dx, dy, (p.cx + pd[0]) / W, (p.cy + pd[1]) / H, h, alpha, moved, col, mix, seam, s.moved ? p.chunk : 0, p.cx, p.cy);
      }
    }
    sh.end();
  }
  guides(g, ui) {
    const ink = this.ink, k = this.at.k, th = .8 * g.settings.cursorSize, S = p => this.toScreen(...p); ink.begin();
    if (!ui.hide && !g.blast && !g.playing) {
      const grabs = (q, full) => {
        const p = points(q, 22 * g.u / Math.max(1, g.zoom)).map(S); ink.path(p.slice(0, 4), th * .7, true); if (!full) return; ink.line(...p[4], ...p[8], th * .7); const z = g.settings.cursorSize;
        for (let i = 0; i < 9; i++) { const R = (i < 4 || i === 8 ? 6 : 4.5) * z; ink.line(...p[i], ...p[i], R); if (i !== 8) ink.line(...p[i], ...p[i], R - 1.8, 1); }
      };
      if (g.sel && (g.tool === 'grab' && g.opts.grab.what !== 'layer' || g.tool === 'text')) { for (const i of g.items) if (g.also.includes(i.id)) grabs(g.quadOf(i)); grabs(g.quadOf(g.sel), true); }
      if (g.tool === 'grab' && g.opts.grab.what === 'layer') { const q = g.layerQuad(); if (q) grabs(q, true); }
      // The curve pen: the outline so far, a dot on every node, thin arms to its handles.
      if (g.nib) { const n = g.nib, auto = g.adv.select.curve; ink.path(penLoop(n.nodes, n.closed, auto).map(S), th, n.closed); n.nodes.forEach((q, i) => { const p = S(q.p); if (q.out || n.grab?.i === i) { const [a, b] = handles(n.nodes, i, n.closed, auto).map(S); ink.line(...a, ...b, .7); ink.line(...a, ...a, 2.6); ink.line(...b, ...b, 2.6); } ink.line(...p, ...p, 4); }); if (!n.closed && n.nodes.length > 2) ink.ring(...S(n.nodes[0].p), 9, th); }
      if (g.stroke && g.tool === 'select' && !g.nib) { const p = g.pickPath(g.stroke), k = Math.ceil(p.length / 500); ink.path(p.filter((_, i) => i % k === 0).map(S), th, g.opts.select.how !== 'magnet'); }
      if (g.poly) { const q = g.poly.map(S); if (g.hover) q.push(S(g.hover)); ink.path(q, th); ink.ring(...q[0], 9, th); }
      if (g.stroke && g.tool === 'cut') ink.path((g.opts.cut.shape === 'free' ? g.stroke.pts.filter((_, i, a) => i % Math.ceil(a.length / 200) === 0) : g.cutPath(g.stroke)).map(S), th, true);
      // The clone stamp's source: a ring and cross where the copy is read from.
      if (g.tool === 'clone' && g.cloneAt && !(g.opts.clone.from === 'before' && g.live)) { const live = g.cloneTo && g.hover && (g.stroke || g.opts.clone.follow), [x, y] = S(live ? g.cloneSource(...g.hover) : g.cloneAt); ink.ring(x, y, 8, th); ink.line(x - 13, y, x + 13, y, th * .8); ink.line(x, y - 13, x, y + 13, th * .8); }
      if (g.hover && ui.cursor) {
        const [x, y] = S(g.hover), t = g.tool, z = g.settings.cursorSize;
        if (ui.picking || t === 'fill' || t === 'select' || t === 'cut' || t === 'text' || t === 'mix' && g.opts.mix.mode === 'mega') { ink.line(x - 9, y, x - 3, y, th); ink.line(x + 3, y, x + 9, y, th); ink.line(x, y - 9, x, y - 3, th); ink.line(x, y + 3, x, y + 9, th); }
        else if (t === 'blast') { const a = g.adv.blast.area; if (MODES[g.opts.blast.mode].sheet && a < WHOLE && !g.blast) ink.ring(x, y, a * g.u * k, th * .7); ink.line(x, y, x, y, 10 * z); ink.line(x + 6 * z, y - 8 * z, x + 9 * z, y - 13 * z, 2 * z); ink.line(x + 9 * z, y - 13 * z, x + 14 * z, y - 15 * z, 1 * z); const f = performance.now() / 60 | 0; for (let i = 0; i < 4; i++) { const a = i * 1.57 + (f & 1) * .8; ink.line(x + 15 * z + 3 * Math.cos(a), y - 16 * z + 3 * Math.sin(a), x + 15 * z + 6 * Math.cos(a), y - 16 * z + 6 * Math.sin(a), .8); } }
        else if (t === 'stamp') { const r = g.stampSize * k / 2; ink.path([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]], th * .7, true); }
        else if (g.tip && !(t === 'brush' && !REAL[g.opts.brush.kind])) { const q = g.tip, own = g.stroke?.twins?.[0][1] || g.stroke?.own?.[0]; for (const p of placed(q.edge, x, y, Math.max(3, g.radius * k * (t === 'clone' ? 1.6 : 1)), q.turn + (q.follow ? own?.ang || 0 : 0))) ink.path(p, th, true); }
        else if (t !== 'grab') ink.ring(x, y, Math.max(3, (t === 'mix' ? Math.max(10 * g.u, g.radius * 2.4) : t === 'smear' ? Math.max(4 * g.u, g.radius * 1.6) : t === 'clone' ? g.radius * 1.6 : g.radius) * k), th);
      }
    }
    if (g.picked && !g.blast && !g.playing && !g.nib && !ui.hide) this.ants(g, th);
    ink.end();
  }
  // MARCHING ANTS. Walk along the outline and draw 5 pixels, skip 5, over and over. Start
  // a little later each frame and the dashes seem to crawl, which no painted line does.
  ants(g, th) {
    const D = 5; let left = 1400;
    for (const loop of g.picked.loops) {
      const p = loop.map(q => this.toScreen(...q)); let run = g.calm ? 0 : performance.now() / 45 % (2 * D);
      for (let i = 1; i < p.length && left > 0; i++) {
        const [ax, ay] = p[i - 1], dx = p[i][0] - ax, dy = p[i][1] - ay, l = Math.hypot(dx, dy) || 1;
        for (let t = 0; t < l && left > 0;) { const on = run % (2 * D) < D, go = Math.min(D - run % D, l - t); if (on) { this.ink.line(ax + dx * t / l, ay + dy * t / l, ax + dx * (t + go) / l, ay + dy * (t + go) / l, th * .7); left--; } t += go; run += go; }
      }
    }
  }
}
