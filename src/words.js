// words.js - draws the words of a word layer: letters, spacing, style, and then the bend.
import { hex, shade } from './colors.js';
import { bendBitmap, kerning, LOOKS, looksApart, nearest } from './wordart.js';

const paper = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return [c, c.getContext('2d', { willReadFrequently: true })]; };

// The sides of a letter: for each row, the room between its ink and the edges of its box.
const EM = 64, ROWS = Math.round(EM * 1.4), kept = new Map();
function sides(ch, face) {
  const key = face + ch; if (kept.has(key)) return kept.get(key); const [c, x] = paper(EM * 3, ROWS); x.font = face.replace('SIZE', EM + 'px'); const wide = x.measureText(ch).width; x.fillText(ch, EM, EM); const d = x.getImageData(0, 0, c.width, ROWS).data, left = [], right = [];
  for (let y = 0; y < ROWS; y++) { let a = Infinity, b = -Infinity; for (let i = 0; i < c.width; i++) if (d[(y * c.width + i) * 4 + 3] > 100) { a = Math.min(a, i); b = i; } left.push(a === Infinity ? a : (a - EM) / EM); right.push(b === -Infinity ? Infinity : (wide + EM - b - 1) / EM); }
  const s = { left, right }; if (kept.size > 600) kept.clear(); if (document.fonts.check(face.replace('SIZE', '20px'))) kept.set(key, s); return s;
}

// w: a word layer's settings. px: letter height in pixels. Gives back { w, h, data }.
export function drawWords(w, px) {
  const L = LOOKS[w.look] || LOOKS.squash, face = `${L.weight} SIZE "${L.font}", sans-serif`, lines = (w.text || ' ').replace(/\s+$/, '').split('\n').slice(0, 12).map(l => [...l.slice(0, 80)]), [, probe] = paper(1, 1);
  // Very long lines at a very large size: draw them smaller. The layer stretches them back.
  let size = px, set; for (let turn = 0; turn < 2; turn++) {
    probe.font = face.replace('SIZE', size + 'px');
    set = lines.map(l => {
      const near = l.map((ch, i) => { const n = l[i + 1]; if (!n || ch === ' ' || n === ' ') return null; const r = sides(ch, face).right, k = sides(n, face).left; return { apart: looksApart(r, k, .3), near: nearest(r, k) }; }), more = kerning(near, w.kern, .02); let x = 0;
      return { at: l.map((ch, i) => { const here = x; x += probe.measureText(ch).width + (more[i] + L.space + (i < l.length - 1 ? w.space : 0)) * size; return [ch, here]; }), wide: Math.max(size * .2, x) };
    });
    const wide = Math.max(...set.map(l => l.wide)); if (wide < 2600) break; size *= 2500 / wide;
  }
  const wide = Math.max(...set.map(l => l.wide)), deep = w.style === 'stack' ? .16 : w.style === 'shadow' ? .07 : 0, edge = w.style === 'outline' ? .06 : 0, pad = Math.ceil(size * (.12 + edge)), W = wide + pad * 2 + deep * size, H = (size * (1.28 + L.leading * (lines.length - 1)) + deep * size) * L.tall + pad * 2, [c, x] = paper(W, H);
  const put = (ctx, how, dx = 0, dy = 0) => { ctx.setTransform(1, 0, 0, L.tall, pad + dx, pad + dy); ctx.font = face.replace('SIZE', size + 'px'); ctx.lineJoin = 'round'; set.forEach((l, i) => { const x0 = (wide - l.wide) / 2, y = size * (.98 + i * L.leading); for (const [ch, at] of l.at) if (ch !== ' ') how === 'stroke' ? ctx.strokeText(ch, x0 + at, y) : ctx.fillText(ch, x0 + at, y); }); ctx.setTransform(1, 0, 0, 1, 0, 0); };
  const one = hex(w.c1), two = hex(w.c2); x.fillStyle = one; x.strokeStyle = two;
  if (w.style === 'shadow') { x.fillStyle = two; put(x, 'fill', deep * size, deep * size); x.fillStyle = one; }
  // STACKED: the same words again and again, each a little nearer, darkest at the back.
  if (w.style === 'stack') { const n = Math.max(4, Math.ceil(deep * size / 1.5)); for (let i = n; i > 0; i--) { x.fillStyle = hex(shade(w.c2, .95 - .45 * i / n)); put(x, 'fill', deep * size * i / n, deep * size * i / n); } x.fillStyle = one; }
  if (w.style === 'outline') { x.lineWidth = edge * 2 * size; put(x, 'stroke'); }
  if (w.style === 'hollow') { x.strokeStyle = one; x.lineWidth = size * .05; put(x, 'stroke'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; const [t, tx] = paper(W, H); tx.fillStyle = '#000'; put(tx, 'fill'); tx.globalCompositeOperation = 'destination-out'; tx.lineWidth = size * .05; put(tx, 'stroke'); x.drawImage(t, 0, 0); x.globalCompositeOperation = 'source-over'; }
  else put(x, 'fill');
  // Two colors inside the letters: paint only where there already is ink.
  if (w.style === 'stripes') { x.globalCompositeOperation = 'source-atop'; x.fillStyle = two; const s = Math.max(2, size * L.tall * .1); for (let y = pad; y < H; y += s * 2) x.fillRect(0, y + s, W, s); }
  if (w.style === 'fade') { x.globalCompositeOperation = 'source-atop'; const f = x.createLinearGradient(0, pad + size * .2 * L.tall, 0, H - pad - size * .25 * L.tall); f.addColorStop(0, one); f.addColorStop(1, two); x.fillStyle = f; x.fillRect(0, 0, W, H); }
  const d = x.getImageData(0, 0, c.width, c.height), b = bendBitmap({ w: c.width, h: c.height, data: d.data }, L.warp, w.warp, Math.max(2, Math.max(...lines.map(l => l.length)))); b.scale = size / px; return b;
}
