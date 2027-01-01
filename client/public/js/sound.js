// Real field recordings, mixed live from the weather. Beds are looped with a baked crossfade so there is no audible seam.
import { clamp, sstep } from './sky.js';
// name: [crossfade seconds, level trim, bus]
const BEDS = { 'rain-light': [2, 1, 'out'], 'rain-heavy': [2, .95, 'out'], 'rain-window': [2, .95, 'near'], 'rain-tent': [2, 1.15, 'near'], 'rain-car': [1.2, 1.05, 'near'], 'rain-umbrella': [2, 1.25, 'near'], 'rain-leaves': [2, 1.35, 'near'], wind: [3, .6, 'out'], 'wind-howl': [3, .6, 'out'], 'wind-trees': [3, .55, 'near'], 'snow-steps': [.4, .8, 'near'], waves: [4, .8, 'out'], birds: [2, .55, 'out'], crickets: [3, .55, 'out'], frogs: [1, .5, 'out'], wipers: [.1, .55, 'near'] };
export const SPOTS = [['open', 'Open air'], ['window', 'By a window'], ['tent', 'In a tent'], ['car', 'In a car'], ['umbrella', 'Under an umbrella'], ['trees', 'Under trees'], ['walk', 'Walking in snow']];
const MUFFLE = { open: 20000, window: 1500, tent: 5200, car: 950, umbrella: 15000, trees: 12000, walk: 20000 };

export class Sound {
  constructor() { this.on = false; this.L = {}; this.spot = 'open'; this.mix = {}; this.base = new URL('../sounds/', import.meta.url).href; }
  async start() {
    if (!this.ctx) { const X = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = X.createGain(); this.master.gain.value = 0; const cmp = X.createDynamicsCompressor(); cmp.threshold.value = -14; cmp.ratio.value = 5; cmp.release.value = .35; this.master.connect(cmp).connect(X.destination);
      this.near = X.createGain(); this.near.connect(this.master); this.out = X.createBiquadFilter(); this.out.type = 'lowpass'; this.out.Q.value = .3; this.out.frequency.value = MUFFLE[this.spot]; this.out.connect(this.master); this.an = X.createAnalyser(); this.an.fftSize = 64; this.master.connect(this.an); this.bins = new Uint8Array(this.an.frequencyBinCount); for (const n of [1, 2, 3]) this.buffer('thunder-' + n); }
    this.on = true; clearTimeout(this.off); await this.ctx.resume(); this.fade(1, 1.2); this.apply(.8);
    if ('mediaSession' in navigator) { navigator.mediaSession.setActionHandler?.('pause', () => this.stop()); }
  }
  stop(sec = .8) { if (!this.ctx) return; this.on = false; this.fade(0, sec); clearTimeout(this.off); this.off = setTimeout(() => !this.on && this.ctx.suspend(), sec * 1000 + 200); this.timer = null; clearTimeout(this.tid); this.onstop?.(); }
  sleep(min) { clearTimeout(this.tid); this.timer = min || null; if (min) this.tid = setTimeout(() => this.stop(25), min * 60000 - 25000); }
  fade(v, s) { const g = this.master.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + s); }
  buffer(n) { return this.L['b:' + n] ??= fetch(this.base + n + '.mp3').then(r => { if (!r.ok) throw Error(n); return r.arrayBuffer(); }).then(b => this.ctx.decodeAudioData(b)).catch(e => { delete this.L['b:' + n]; throw e; }); }
  seam(b, x) { // fold the tail into the head with an equal-power crossfade
    const r = b.sampleRate, skip = Math.floor(.06 * r), n = Math.floor(x * r), len = b.length - skip * 2 - n, o = this.ctx.createBuffer(b.numberOfChannels, len, r);
    for (let c = 0; c < b.numberOfChannels; c++) { const s = b.getChannelData(c), d = o.getChannelData(c); for (let i = 0; i < len; i++) d[i] = s[skip + i]; for (let i = 0; i < n; i++) { const t = i / n * Math.PI / 2; d[i] = s[skip + i] * Math.sin(t) + s[skip + len + i] * Math.cos(t); } } return o; }
  async bed(n) { const l = this.L[n] = { g: this.ctx.createGain(), want: 0 }; l.g.gain.value = 0; l.g.connect(BEDS[n][2] === 'out' ? this.out : this.near); try { const b = this.seam(await this.buffer(n), BEDS[n][0]); delete this.L['b:' + n]; const s = l.s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(l.g); s.start(0, Math.random() * b.duration); l.g.gain.setTargetAtTime(l.want, this.ctx.currentTime, .6); } catch (e) { delete this.L[n]; } }
  set(env) { this.env = env; const { rain: r, storm, snow, wind, elev, temp, sea, recent } = env, sp = this.spot, m = {}, wet = r > .02, R = wet ? .32 + .68 * Math.pow(r, .7) : 0, H = sstep(.3, .9, r), day = sstep(-5, 2, elev), dawn = Math.exp(-(((elev - 6) / 14) ** 2));
    const shelter = { window: 'rain-window', tent: 'rain-tent', car: 'rain-car', umbrella: 'rain-umbrella', trees: 'rain-leaves' }[sp];
    if (wet) { m['rain-light'] = R * (shelter ? .4 : 1); m['rain-heavy'] = H * (shelter ? .32 : .85); if (shelter) m[shelter] = R; if (sp === 'car') m.wipers = .5; }
    m.wind = sstep(8, 38, wind) * .9 + snow * .25; m['wind-howl'] = sstep(28, 60, wind) * .8 + snow * .3 + storm * .25; if (sp === 'trees') m['wind-trees'] = .25 + sstep(4, 35, wind) * .8;
    if (sp === 'walk') m['snow-steps'] = .85; if (sea) m.waves = .4 + sstep(10, 40, wind) * .35;
    const calm = (1 - clamp(r * 4)) * (1 - clamp(snow * 3)) * (1 - storm); if (temp > 3) m.birds = calm * day * (.3 + .7 * dawn); if (temp > 12) m.crickets = calm * (1 - day) * .9; if (temp > 15 && recent) m.frogs = (1 - day) * (1 - H) * .6;
    this.mix = m; if (this.on) this.apply(.9); }
  apply(tc) { const t = this.ctx.currentTime; this.out.frequency.setTargetAtTime(MUFFLE[this.spot], t, .25); for (const n in BEDS) { const v = (this.mix[n] || 0) * BEDS[n][1]; let l = this.L[n]; if (!l) { if (v < .015) continue; this.bed(n); l = this.L[n]; } l.want = v; if (l.s) l.g.gain.setTargetAtTime(v, t, tc); } }
  async thunder({ near, pan }) { if (!this.on) return; const X = this.ctx, n = near > .75 ? 3 : near > .4 ? 1 : 2; let b; try { b = await this.buffer('thunder-' + n); } catch { return; } const s = X.createBufferSource(), f = X.createBiquadFilter(), g = X.createGain(), p = X.createStereoPanner?.(); s.buffer = b; s.playbackRate.value = .86 + Math.random() * .22; f.type = 'lowpass'; f.frequency.value = 420 + 9000 * near * near; g.gain.value = .35 + .85 * near; s.connect(f).connect(g); if (p) { p.pan.value = pan * .7; g.connect(p).connect(this.out); } else g.connect(this.out); s.start(X.currentTime + .15 + (1 - near) * 3.2); }
  level() { if (!this.on || !this.an) return 0; this.an.getByteFrequencyData(this.bins); let s = 0; for (const b of this.bins) s += b; return s / this.bins.length / 255; }
}
