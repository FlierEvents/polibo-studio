// recorder.js - clips of the picture being made.
//
// A MOVIE WITHOUT THE WAITING. An ordinary recorder follows the clock on the wall, so
// thinking about the next stroke is filmed too. This one takes a frame only when the
// picture changes. The frames are packed as video straight away, but WHEN each one is shown
// is decided at the end, by timeline(). Easing needs that: a gesture can only slow down
// toward its end once it is known where that end is.
import { BufferTarget, canEncodeVideo, CanvasSource, EncodedVideoPacketSource, Mp4OutputFormat, NullTarget, Output, Quality } from 'mediabunny';

export const FPS = 30, STILL = .1;      // STILL: the longest one frame lasts inside a gesture, however long the hand rests

// EASING, BACKWARD. An ease says how far along a gesture is at a given time. Here every
// frame knows how far along it is and wants its time, so these are the inverses of
// 1 - cos, sin, and half a cosine wave. All run from 0 to 1, so a gesture keeps its length.
const WHEN = { none: s => s, in: s => Math.acos(1 - s) * 2 / Math.PI, out: s => Math.asin(s) * 2 / Math.PI, both: s => Math.acos(1 - 2 * s) / Math.PI };

// frames: { at, first }, the recorder's clock when each was taken, and whether it begins a
// new gesture. Gives back when each one is shown, and how long the clip lasts.
export function timeline(frames, { end = 0, live = false, pause = 0, ease = 'none' } = {}) {
  if (live) return { at: frames.map(f => f.at), length: Math.max(end, frames.at(-1).at + 1 / FPS) };
  const at = []; let from = 0;
  for (let i = 0; i < frames.length;) {
    let n = i + 1; const steps = [0]; while (n < frames.length && !frames[n].first) { steps.push(steps.at(-1) + Math.min(STILL, frames[n].at - frames[n - 1].at)); n++; }
    const long = steps.at(-1) + 1 / FPS; if (i) from += pause;
    for (const s of steps) at.push(from + WHEN[ease](s / long) * long);
    from += long; i = n;
  }
  return { at, length: from };
}

// The size of a clip: even numbers, and no larger than 4K, which is as far as H.264 is sure to go.
export function clipSize(w, h) { const k = Math.min(1, 3840 / Math.max(w, h), 2160 / Math.min(w, h)); return [w * k & ~1, h * k & ~1]; }

const quality = new Quality({ bitrate: 8e6 });
export class Recorder {
  clips = []; made = 0; now = null;      // now: the clip being recorded
  async start(w, h) {
    const [W, H] = clipSize(w, h); if (!globalThis.VideoEncoder || !await canEncodeVideo('avc', { width: W, height: H, quality })) return false;
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), packets = [], out = new Output({ format: new Mp4OutputFormat(), target: new NullTarget() });
    const source = new CanvasSource(canvas, { codec: 'avc', quality, onEncodedPacket: (packet, meta) => packets.push([packet, meta]) });
    out.addVideoTrack(source); await out.start();
    this.now = { canvas, x: canvas.getContext('2d'), packets, out, source, frames: [], time: 0, waiting: 0, paused: false, dirty: true, first: false, seen: [] }; return true;
  }
  pause(on) { const c = this.now; c.paused = on; if (!on) c.first = true; }
  // A hand came down: whatever changes next belongs to a new gesture.
  press() { if (this.now) this.now.first = true; }
  // Call once for every frame on the screen. look: everything the picture depends on, as a
  // list. take(x, W, H) draws the picture into the clip.
  tick(dt, look, take) {
    const c = this.now; if (!c) return; if (!c.paused) c.time += dt;
    if (look.length !== c.seen.length || look.some((v, i) => v !== c.seen[i])) { c.dirty = true; c.seen = look; }
    // More than three frames waiting means the encoder is behind. The change is not lost, only shown a little later.
    if (c.paused || !c.dirty || c.waiting > 3 || c.frames.length && c.time - c.frames.at(-1).at < .9 / FPS) return; this.take(take);
  }
  take(take) {
    const c = this.now, n = c.frames.length; take(c.x, c.canvas.width, c.canvas.height); c.frames.push({ at: n ? c.time : 0, first: c.first && n > 1 }); if (!n) c.time = 0; c.dirty = c.first = false;
    c.waiting++; c.source.add(n / FPS, 1 / FPS).catch(e => c.error = e).finally(() => c.waiting--);
  }
  length(how) { const c = this.now; return c?.frames.length ? timeline(c.frames, { ...how, end: c.time }).length : 0; }
  // Give every packed frame its real time and write the file.
  async stop(how, take) {
    const c = this.now; if (c.dirty && !c.paused) this.take(take); this.now = null; await c.out.finalize(); if (c.error) throw c.error;
    const { at, length } = timeline(c.frames, { ...how, end: c.time }), out = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() }), track = new EncodedVideoPacketSource('avc'); out.addVideoTrack(track); await out.start();
    for (const [p, meta] of c.packets) { const i = Math.round(p.timestamp * FPS); await track.add(p.clone({ timestamp: at[i], duration: (at[i + 1] ?? length) - at[i] }), meta); }
    await out.finalize(); const clip = { name: `Clip ${++this.made}`, length, blob: new Blob([out.target.buffer], { type: 'video/mp4' }) }; this.clips.push(clip); return clip;
  }
  remove(clip) { this.clips = this.clips.filter(c => c !== clip); }
}
