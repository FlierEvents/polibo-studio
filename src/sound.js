// sound.js - plays the recipes. The only file that touches the browser's audio.
//
//   computed samples > level > pan --+----------------> limiter > volume > speakers
//                                    |                    ^
//                                    +--> room > reverb --+
import { clamp, pitchOf } from './math.js';
import { room } from './synth.js';
import { note, scaleFor } from './tuning.js';
import { recipe, render, TUNES, tuneBeat, VOICE } from './recipes.js';
export { TUNES };

const MOST = 32;       // sounds at once; beyond that new ones are skipped
// Shortest time between two sounds of a kind, in seconds. Something rattling in a
// corner hits a hundred times a second, and that many knocks in a row is a buzz.
const GAP = { rub: .06, spray: .045, dry: .05, creature: .13, drip: .06, shards: .05, sparks: .07, bloom: .035, hop: .05, bounce: .035, land: .035, touch: .035, stamp: .035 };

export class Sound {
  constructor() { this.set = {}; this.level = 0; this.live = new Set(); this.timers = new Set(); this.last = {}; this.count = 0; }

  // The fixed part of the path. measure() builds the same one offline.
  build(ctx) {
    const G = v => new GainNode(ctx, { gain: v }), p = { ctx, dry: G(1), send: G(1), reverb: G(0), volume: G(0) };
    // A LIMITER for pile-ups: above -8 dB, 12 dB more in gives 1 dB more out.
    p.limit = new DynamicsCompressorNode(ctx, { threshold: -8, ratio: 12, knee: 6, attack: .002, release: .12 });
    p.dry.connect(p.limit); p.reverb.connect(p.limit); p.limit.connect(p.volume); p.volume.connect(ctx.destination); return p;
  }
  // CONVOLUTION. The room answers a single clap with a certain pattern. Any sound is
  // a row of claps, so its echo is that pattern started again at every sample and
  // added up. A new size gets a new node: swapping the pattern inside one clicks.
  furnish(p, size) {
    const [l, r] = room({ rate: p.ctx.sampleRate, size }), b = new AudioBuffer({ length: l.length, numberOfChannels: 2, sampleRate: p.ctx.sampleRate });
    b.copyToChannel(l, 0); b.copyToChannel(r, 1);
    const old = p.room; p.room = new ConvolverNode(p.ctx, { buffer: b, disableNormalization: true }); p.send.connect(p.room).connect(p.reverb); p.size = size;
    if (old) { p.send.disconnect(old); setTimeout(() => old.disconnect(), 3000); }      // let the old echo fade
  }
  apply(p, slow = .02) {
    const s = this.set, to = (param, v) => slow ? param.setTargetAtTime(v, p.ctx.currentTime, slow) : (param.value = v);
    to(p.volume.gain, s.sound ? s.volume : 0); to(p.reverb.gain, s.reverb); if (p.size !== s.room) this.furnish(p, s.room);
  }
  // Browsers allow sound only after a click, tap or key press, so this runs then.
  wake() {
    if (!this.path) { if (!globalThis.AudioContext) return; const ctx = new AudioContext(); this.path = this.build(ctx); this.apply(this.path, 0); this.tap = new MediaStreamAudioDestinationNode(ctx); this.path.volume.connect(this.tap); }   // the tap lets a movie record the sound
    if (this.path.ctx.state !== 'running') this.path.ctx.resume();
  }
  get ctx() { return this.path?.ctx; }
  settings(s) { this.set = s; if (this.path) this.apply(this.path); }
  get env() { return { scale: scaleFor(this.set.scale, this.level), set: this.set }; }

  // --- one game event ---
  event(e) {
    this.count++;
    if (e.type === 'page') { this.level = e.level; e = { ...e, type: 'door', open: true }; }
    if (e.type === 'freeze' || e.type === 'gone') this.hush('blast');       // stop bits that have not fallen yet
    // While a real microphone listens we stay silent, or it would hear ourselves.
    if (this.quiet || !this.ctx || !this.set.sound || !this.set.volume || this.stream) return;
    const now = this.ctx.currentTime, gap = GAP[e.type] || .02; if (now - (this.last[e.type] ?? -1) < gap) return; this.last[e.type] = now;
    this.playList(recipe(e, this.env), now + .004, e.x, ['blast', 'shards', 'resume', 'sparks'].includes(e.type) ? 'blast' : '');
  }
  // Notes due later are computed later, just ahead of time: a whole chord at once
  // could hold up a frame. The audio clock still decides exactly when they sound.
  playList(list, start, x = .5, tag = '') {
    for (const v of list) {
      const early = start + v.at - this.ctx.currentTime - .05;
      if (early <= 0) { this.voice(this.path, v, start + v.at, x); continue; }
      const t = { tag, id: setTimeout(() => { this.timers.delete(t); if (this.ctx.state === 'running') this.voice(this.path, v, start + v.at, x); }, early * 1000) }; this.timers.add(t);
    }
  }
  voice(p, v, when, x) {
    if (this.live.size >= MOST) return;
    const data = render(v, p.ctx.sampleRate), b = new AudioBuffer({ length: data.length, sampleRate: p.ctx.sampleRate }); b.copyToChannel(data, 0);
    this.chain(p, b, v.level, when, x, this.live, v.mellow);
  }
  chain(p, buffer, level, when, x, live, mellow) {
    const s = new AudioBufferSourceNode(p.ctx, { buffer }), g = new GainNode(p.ctx, { gain: level }), pan = new StereoPannerNode(p.ctx, { pan: clamp((x - .5) * 1.2, -.6, .6) });
    // A low-pass falls from 14 times the note to twice the note in half a second. It falls by
    // equal ratios, not equal steps, because that is how the ear measures pitch.
    const f = mellow && new BiquadFilterNode(p.ctx, { type: 'lowpass', frequency: Math.min(16000, mellow * 14), Q: .7 }); if (f) { f.frequency.setValueAtTime(Math.min(16000, mellow * 14), when + .02); f.frequency.exponentialRampToValueAtTime(Math.min(16000, mellow * 2), when + .5); s.connect(f).connect(g).connect(pan); } else s.connect(g).connect(pan); pan.connect(p.dry); pan.connect(p.send); s.start(when); live?.add(s);
    s.onended = () => { live?.delete(s); s.disconnect(); f?.disconnect(); g.disconnect(); pan.disconnect(); }; return s;
  }
  hush(tag) { for (const t of this.timers) if (!tag || t.tag === tag) { clearTimeout(t.id); this.timers.delete(t); } }
  // A setting moved: wait until the slider rests, then let it be heard.
  preview() { clearTimeout(this.pre); this.pre = setTimeout(() => { this.hush('sample'); if (this.ctx && this.set.sound && !this.stream) this.playList(recipe({ type: 'sample' }, this.env), this.ctx.currentTime + .01, .5, 'sample'); }, 180); }

  // --- the picture's own sound ---
  // LOOK-AHEAD. A page timer can be late by a tenth of a second when the page is
  // busy, which ruins a rhythm. So a timer only looks every 50 ms and books all
  // beats of the next 200 ms on the audio clock, which is never late.
  startPage(id) {
    this.stopPage(); if (!this.ctx || !id || id === 'none' || !this.set.sound) return; this.page = id;
    if (id.buffer) { const s = new AudioBufferSourceNode(this.ctx, { buffer: id.buffer, loop: true }); s.connect(this.path.dry); s.start(); this.pageStop = () => { s.stop(); s.disconnect(); }; return; }
    let i = 0, next = this.ctx.currentTime + .08;
    const book = () => { const now = this.ctx.currentTime; if (next < now) next = now + .02;
      while (next < now + .2) { const b = tuneBeat(id, i++, this.env); if (!b) return; this.playList(b.list, next, .5, 'page'); next += b.seconds; } };
    book(); const t = setInterval(book, 50); this.pageStop = () => { clearInterval(t); this.hush('page'); };
  }
  stopPage() { this.pageStop?.(); this.pageStop = this.page = null; }
  // Pausing stops the tune; whatever is already sounding rings out.
  pause(p) { if (p) { this.held = this.page; this.hush(); this.stopPage(); } else if (this.held) { this.startPage(this.held); this.held = null; } }

  // --- microphone ---
  async listen() {
    this.wake(); this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.an = new AnalyserNode(this.ctx, { fftSize: 2048 }); this.ctx.createMediaStreamSource(this.stream).connect(this.an); this.wave = new Float32Array(2048);
  }
  deafen() { this.stream?.getTracks().forEach(t => t.stop()); this.stream = this.an = null; }
  // Loudness is the RMS: square every sample, average, take the root. A plain
  // average would be zero, because a wave spends equal time above and below.
  hear() {
    if (!this.an) return null; this.an.getFloatTimeDomainData(this.wave); let s = 0; for (const v of this.wave) s += v * v;
    return { level: Math.min(1, Math.sqrt(s / this.wave.length) * 5), pitch: pitchOf(this.wave, this.ctx.sampleRate) };
  }
  // A made-up voice for trying Sound Art without a microphone. It sings for real.
  pretend(t) {
    const n = Math.floor(t * 1.6), level = Math.max(0, .35 + .3 * Math.sin(t * 5.1) + .2 * Math.sin(t * 13)) * (Math.sin(t * .8) > -.8 ? 1 : 0), hz = note(this.env.scale, VOICE[n % 8]);
    if (n !== this.sung && level > .1) { this.sung = n; this.event({ type: 'voice', hz, level }); } return { level, pitch: hz };
  }
  async record() { if (!this.stream) await this.listen(); const r = new MediaRecorder(this.stream), parts = []; r.ondataavailable = e => parts.push(e.data); r.start(); return () => new Promise(ok => { r.onstop = async () => { this.deafen(); ok(await this.decode(await new Blob(parts).arrayBuffer())); }; r.stop(); }); }
  async decode(buf) { this.wake(); return { buffer: await this.ctx.decodeAudioData(buf) }; }

  // Play one event into memory instead of the speakers, through the same path, and
  // report what came out. Used by scripts/measure.mjs.
  async measure(e, seconds = 3, rand) {
    const p = this.build(new OfflineAudioContext(2, 48000 * seconds, 48000)); this.apply(p, 0); const t0 = performance.now(), list = recipe(e, { ...this.env, ...rand && { rand } });
    const parts = list.map(v => { const data = render(v, 48000), b = new AudioBuffer({ length: data.length, sampleRate: 48000 }); b.copyToChannel(data, 0); return [b, v]; }), ms = performance.now() - t0;
    for (const [b, v] of parts) this.chain(p, b, v.level, .5 + v.at, e.x ?? .5, null, v.mellow);      // half a second in: a limiter that has just been made is still settling
    const out = await p.ctx.startRendering(); return { ms, sounds: list.length, left: out.getChannelData(0), right: out.getChannelData(1) };
  }
}
