// ─── Cyber-Grid sound: adaptive procedural music + SFX (Web Audio, no files) ──
// A 140 BPM sequencer plays original hip-hop / techno patterns from synthesized
// instruments (808, trap hats, claps, detuned pads, plucked arps, a lead).
// The arrangement moves through sections as the battle heats up, and the chord
// progression follows who is ahead. Changes land on the next bar.
import { useSyncExternalStore } from 'react';

export type Section = 'menu' | 'early' | 'mid' | 'final' | 'win' | 'lose';
export type Edge = 'core' | 'bright' | 'dark';
export type Sfx =
  | 'tap' | 'place' | 'lock' | 'reveal' | 'buff' | 'debuff' | 'destroy' | 'collide' | 'fuse'
  | 'overclock' | 'tick' | 'fire' | 'slash' | 'win' | 'lose' | 'turn' | 'deal' | 'blocked' | 'freeze'
  /** Rig Mastery stinger: Turbine Redline (replaces the Chain-Fuse hit). */
  | 'turbine';

const BPM = 140;
const STEP = 60 / BPM / 4; // one 16th note
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

interface Pat {
  kick: number[]; snare: number[]; clap: number[]; hat: 0 | 1 | 2; rolls: boolean; ohat: number[];
  bass: 'none' | '808' | 'roll'; cutoff: number; arp: boolean; lead: boolean; swing: number; drums: number;
}
const PATS: Record<Section, Pat> = {
  menu: { kick: [0, 10], snare: [8], clap: [], hat: 2, rolls: false, ohat: [], bass: '808', cutoff: 900, arp: false, lead: false, swing: 0.12, drums: 0.55 },
  early: { kick: [0, 3, 10], snare: [8], clap: [], hat: 2, rolls: false, ohat: [14], bass: '808', cutoff: 1500, arp: false, lead: false, swing: 0.08, drums: 0.8 },
  mid: { kick: [0, 3, 7, 10], snare: [8], clap: [8], hat: 1, rolls: true, ohat: [14], bass: '808', cutoff: 2400, arp: true, lead: false, swing: 0.04, drums: 0.9 },
  final: { kick: [0, 4, 8, 12], snare: [], clap: [4, 12], hat: 1, rolls: true, ohat: [2, 6, 10, 14], bass: 'roll', cutoff: 3800, arp: true, lead: true, swing: 0, drums: 1 },
  win: { kick: [0, 4, 8, 12], snare: [], clap: [4, 12], hat: 1, rolls: false, ohat: [2, 6, 10, 14], bass: 'roll', cutoff: 4200, arp: true, lead: true, swing: 0, drums: 0.9 },
  lose: { kick: [0], snare: [], clap: [], hat: 0, rolls: false, ohat: [], bass: '808', cutoff: 520, arp: false, lead: false, swing: 0, drums: 0.5 },
};
/** Chord voicings (MIDI) and bass roots, one chord per bar. */
const PROG: Record<Edge, { pad: number[]; root: number }[]> = {
  core: [
    { pad: [57, 60, 64, 67, 71], root: 45 }, { pad: [53, 57, 60, 64], root: 41 },
    { pad: [50, 53, 57, 60, 64], root: 38 }, { pad: [52, 55, 59, 62], root: 40 },
  ],
  bright: [
    { pad: [53, 57, 60, 64, 67], root: 41 }, { pad: [55, 59, 62, 67], root: 43 },
    { pad: [57, 60, 64, 69, 71], root: 45 }, { pad: [55, 60, 64, 67, 72], root: 48 },
  ],
  dark: [
    { pad: [57, 60, 64], root: 45 }, { pad: [58, 62, 65, 69], root: 46 },
    { pad: [55, 58, 62, 65], root: 43 }, { pad: [56, 59, 62, 65], root: 40 },
  ],
};

// ── Settings (persisted) ──
type Settings = { music: boolean; sfx: boolean };
const KEY = 'cybergrid.audio';
let settings: Settings = (() => {
  try { return { music: true, sfx: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { music: true, sfx: true }; }
})();
const listeners = new Set<() => void>();
function emit() { listeners.forEach((l) => l()); }
export function useAudioSettings() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => settings);
}

class Engine {
  ctx: AudioContext | null = null;
  private out!: GainNode; private music!: GainNode; private fx!: GainNode; private duck!: GainNode;
  private verb!: GainNode; private delay!: GainNode; private noise!: AudioBuffer; private shaper!: WaveShaperNode;
  private timer: number | null = null; private nextT = 0; private step = 0;
  section: Section = 'menu'; private pending: Section | null = null; edge: Edge = 'core';
  private playSection: Section = 'menu'; private playEdge: Edge = 'core';

  /** Must run inside a user gesture the first time (iOS / autoplay rules). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.out = ctx.createGain(); this.out.gain.value = 0.9;
      this.out.connect(comp).connect(ctx.destination);
      this.music = ctx.createGain(); this.music.gain.value = settings.music ? 0.5 : 0; this.music.connect(this.out);
      this.fx = ctx.createGain(); this.fx.gain.value = settings.sfx ? 0.75 : 0; this.fx.connect(this.out);
      this.duck = ctx.createGain(); this.duck.connect(this.music);
      // white noise source
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const nd = this.noise.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      // reverb (generated impulse) and a dotted-8th delay
      const conv = ctx.createConvolver();
      const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6; }
      conv.buffer = ir;
      this.verb = ctx.createGain(); this.verb.gain.value = 0.35; this.verb.connect(conv).connect(this.out);
      const dl = ctx.createDelay(1); dl.delayTime.value = STEP * 3;
      const fb = ctx.createGain(); fb.gain.value = 0.38;
      const dlf = ctx.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2600;
      this.delay = ctx.createGain(); this.delay.gain.value = 0.3;
      this.delay.connect(dl).connect(dlf).connect(fb).connect(dl); dlf.connect(this.music);
      // soft clipper for the 808 so it reads on phone speakers
      this.shaper = ctx.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = (i / 512) - 1; curve[i] = Math.tanh(x * 3.2); }
      this.shaper.curve = curve;
      const bassOut = ctx.createGain(); bassOut.gain.value = 0.55; this.shaper.connect(bassOut).connect(this.duck);
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume();
      });
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (settings.music) this.start();
  }

  private start() {
    if (!this.ctx || this.timer !== null) return;
    this.nextT = this.ctx.currentTime + 0.08; this.step = 0;
    this.playSection = this.section; this.pending = null;
    this.timer = window.setInterval(() => this.pump(), 25);
  }
  private stop() { if (this.timer !== null) { clearInterval(this.timer); this.timer = null; } }

  setSection(s: Section) {
    if (s === this.section) return;
    this.section = s;
    this.pending = s;
  }
  setEdge(e: Edge) { this.edge = e; }

  setMusic(on: boolean) {
    settings = { ...settings, music: on }; save();
    if (!this.ctx) return;
    this.music.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.08);
    if (on) this.start(); else window.setTimeout(() => { if (!settings.music) this.stop(); }, 400);
  }
  setSfx(on: boolean) {
    settings = { ...settings, sfx: on }; save();
    if (this.ctx) this.fx.gain.setTargetAtTime(on ? 0.75 : 0, this.ctx.currentTime, 0.05);
  }

  // ── Sequencer ──
  private pump() {
    const ctx = this.ctx!;
    while (this.nextT < ctx.currentTime + 0.14) {
      const s = this.step % 16;
      if (s === 0) {
        if (this.pending) {
          const from = this.playSection;
          this.playSection = this.pending; this.pending = null;
          if (from !== this.playSection) this.impact(this.nextT, 0.6, this.duck);
        }
        this.playEdge = this.playSection === 'win' ? 'bright' : this.playSection === 'lose' ? 'dark' : this.edge;
      }
      const p = PATS[this.playSection];
      const t = this.nextT + (s % 2 === 1 ? p.swing * STEP : 0);
      this.playStep(s, Math.floor(this.step / 16), t, p);
      this.nextT += STEP;
      this.step++;
    }
  }
  private playStep(s: number, bar: number, t: number, p: Pat) {
    const ch = PROG[this.playEdge][bar % 4];
    const v = p.drums;
    if (p.kick.includes(s)) this.kick(t, v);
    if (p.snare.includes(s)) this.snare(t, v);
    if (p.clap.includes(s)) this.clap(t, v * 0.9);
    if (p.ohat.includes(s)) this.hat(t, true, v * 0.5);
    else if (p.hat === 1 || (p.hat === 2 && s % 2 === 0)) {
      if (p.rolls && bar % 2 === 1 && (s === 13 || s === 15)) { this.hat(t, false, v * 0.35); this.hat(t + STEP / 3, false, v * 0.3); this.hat(t + (2 * STEP) / 3, false, v * 0.3); }
      else this.hat(t, false, v * (s % 4 === 0 ? 0.42 : 0.28));
    }
    // bass
    const root = ch.root - 12;
    if (p.bass === '808' && p.kick.includes(s)) this.bass808(t, root, s === 0 ? STEP * 6 : STEP * 3, this.playSection === 'mid' && s === 10 ? root + 12 : undefined);
    if (p.bass === 'roll' && s % 4 !== 0) this.bass808(t, root + (s % 4 === 3 ? 12 : 0), STEP * 0.9);
    // pads: one long chord per bar
    if (s === 0) this.pad(t, ch.pad, STEP * 16, p.cutoff);
    // arp
    if (p.arp) {
      const seq = [0, 1, 2, 3, 2, 1, 3, 4];
      const n = ch.pad[seq[s % 8] % ch.pad.length] + 12;
      if (s % 2 === 0 || this.playSection === 'final' || this.playSection === 'win') this.pluck(t, n, s % 4 === 0 ? 0.2 : 0.13);
    }
    // lead motif
    if (p.lead) {
      const motif: Record<number, number> = { 0: 0, 3: 1, 6: 2, 10: 1, 12: 3 };
      if (s in motif) {
        const top = [...ch.pad].sort((a, b) => b - a);
        this.lead(t, top[motif[s] % top.length] + 12, s === 12 ? STEP * 4 : STEP * 2.5);
      }
    }
    if (this.playSection === 'menu' && s === 0 && bar % 2 === 0) this.pluck(t + STEP * 6, ch.pad[ch.pad.length - 1] + 12, 0.12);
  }

  // ── Instruments ──
  private env(g: GainNode, t: number, peak: number, a: number, d: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  private src(t: number, dur: number) {
    const n = this.ctx!.createBufferSource(); n.buffer = this.noise; n.loop = true;
    n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.05); return n;
  }
  private kick(t: number, v: number, dest: AudioNode = this.music) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    this.env(g, t, v * 0.95, 0.002, 0.38);
    o.connect(g).connect(dest); o.start(t); o.stop(t + 0.45);
    // sidechain duck on pads/bass
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setValueAtTime(0.35, t); this.duck.gain.linearRampToValueAtTime(1, t + 0.2);
  }
  private snare(t: number, v: number) {
    const ctx = this.ctx!;
    const n = this.src(t, 0.25), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.7;
    this.env(g, t, v * 0.6, 0.002, 0.2);
    n.connect(f).connect(g); g.connect(this.music); g.connect(this.verb);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    this.env(og, t, v * 0.4, 0.002, 0.1); o.connect(og).connect(this.music); o.start(t); o.stop(t + 0.15);
  }
  private clap(t: number, v: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.1;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    [0, 0.011, 0.022].forEach((o) => { g.gain.setValueAtTime(v * 0.55, t + o); g.gain.exponentialRampToValueAtTime(0.05, t + o + 0.009); });
    g.gain.setValueAtTime(v * 0.5, t + 0.033); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    this.src(t, 0.25).connect(f).connect(g); g.connect(this.music); g.connect(this.verb);
  }
  private hat(t: number, open: boolean, v: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass'; f.frequency.value = open ? 6500 : 8000;
    this.env(g, t, v * 0.5, 0.001, open ? 0.22 : 0.035);
    this.src(t, open ? 0.3 : 0.06).connect(f).connect(g).connect(this.music);
  }
  private bass808(t: number, note: number, dur: number, slideTo?: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(midi(note), t);
    if (slideTo !== undefined) o.frequency.exponentialRampToValueAtTime(midi(slideTo), t + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.006);
    g.gain.setValueAtTime(0.7, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.shaper); o.start(t); o.stop(t + dur + 0.02);
  }
  private pad(t: number, notes: number[], dur: number, cutoff: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff * 0.6, t); f.frequency.linearRampToValueAtTime(cutoff, t + dur * 0.5); f.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.25);
    g.gain.setValueAtTime(0.06, t + dur - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
    f.connect(g); g.connect(this.duck); g.connect(this.verb);
    for (const n of notes) for (const det of [-9, 8]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.15);
    }
  }
  private pluck(t: number, note: number, v: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = midi(note);
    f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.16);
    this.env(g, t, v * 0.5, 0.003, 0.2);
    o.connect(f).connect(g); g.connect(this.music); g.connect(this.delay);
    o.start(t); o.stop(t + 0.3);
  }
  private lead(t: number, note: number, dur: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 2600; f.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.02);
    g.gain.setValueAtTime(0.07, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    lfo.frequency.value = 5.5; lg.gain.value = 12; lfo.connect(lg);
    for (const [type, det] of [['sawtooth', -6], ['square', 7]] as const) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = midi(note); o.detune.value = det;
      lg.connect(o.detune); o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    }
    lfo.start(t); lfo.stop(t + dur + 0.05);
    f.connect(g); g.connect(this.music); g.connect(this.delay); g.connect(this.verb);
  }
  private impact(t: number, v: number, dest: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.6);
    this.env(g, t, v, 0.003, 0.8); o.connect(g).connect(dest); o.start(t); o.stop(t + 0.9);
    const f = ctx.createBiquadFilter(), ng = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.7);
    this.env(ng, t, v * 0.5, 0.002, 0.7);
    this.src(t, 0.8).connect(f).connect(ng); ng.connect(dest); ng.connect(this.verb);
  }
  private riser(t: number, dur: number, v: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    this.src(t, dur + 0.1).connect(f).connect(g); g.connect(this.fx); g.connect(this.verb);
  }
  private tone(t: number, type: OscillatorType, f0: number, f1: number, dur: number, v: number, dest: AudioNode = this.fx) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, v, 0.004, dur); o.connect(g); g.connect(dest); g.connect(this.verb); o.start(t); o.stop(t + dur + 0.05);
  }
  private noiseHit(t: number, type: BiquadFilterType, f0: number, f1: number, dur: number, v: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = type; f.Q.value = 1.4; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, v, 0.003, dur);
    this.src(t, dur + 0.05).connect(f).connect(g); g.connect(this.fx); g.connect(this.verb);
  }

  /** Cosmetic sound pack ('core' or the shop's 'retro' chiptune set) and phone haptics. */
  private pack: 'core' | 'retro' = 'core';
  private haptics = false;
  setPack(p: 'core' | 'retro') { this.pack = p; }
  setHaptics(on: boolean) { this.haptics = on; }
  private buzz(name: Sfx) {
    if (!this.haptics || typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
    const pat: Partial<Record<Sfx, number[]>> = { lock: [18], fuse: [30, 40, 60], destroy: [45], overclock: [20, 30, 20, 30, 60], win: [40, 60, 40, 60, 120], collide: [15] };
    if (pat[name]) try { navigator.vibrate(pat[name]!); } catch { /* unsupported */ }
  }
  private retro(name: Sfx, t: number) {
    const sq = (n: number[], gap: number, dur: number, v = 0.09) => n.forEach((m, i) => this.tone(t + i * gap, 'square', midi(m), midi(m), dur, v));
    switch (name) {
      case 'tap': sq([96], 0, 0.03, 0.06); break;
      case 'deal': sq([84, 91], 0.03, 0.03, 0.05); break;
      case 'place': sq([72, 79], 0.04, 0.05); break;
      case 'lock': sq([79, 84, 91], 0.05, 0.05); break;
      case 'turn': sq([67, 74, 79, 86], 0.06, 0.06, 0.07); break;
      case 'reveal': sq([60, 67, 72, 79, 84], 0.04, 0.05); break;
      case 'buff': sq([84, 88, 91, 96], 0.04, 0.05, 0.07); break;
      case 'debuff': sq([79, 74, 67, 60], 0.05, 0.06); break;
      case 'blocked': sq([91, 91], 0.08, 0.05, 0.07); break;
      case 'freeze': sq([96, 100, 103], 0.05, 0.08, 0.05); break;
      case 'destroy': this.noiseHit(t, 'lowpass', 3000, 200, 0.3, 0.5); sq([55, 48], 0.07, 0.1); break;
      case 'collide': sq([72, 66], 0.03, 0.06); break;
      case 'fuse': sq([60, 64, 67, 72, 76, 79, 84], 0.05, 0.07); break;
      case 'turbine': sq([48, 55, 60, 67, 72, 79, 84, 91, 96], 0.035, 0.06); break;
      case 'overclock': sq([84, 79, 84, 79, 91], 0.08, 0.07); break;
      case 'tick': sq([100], 0, 0.02, 0.05); break;
      case 'fire': sq([96, 84, 72], 0.03, 0.04); break;
      case 'slash': sq([91, 98], 0.03, 0.06, 0.07); break;
      case 'win': sq([72, 76, 79, 84, 88, 91, 96], 0.08, 0.09); break;
      case 'lose': sq([67, 63, 60, 55], 0.16, 0.14); break;
    }
  }

  /** A frame's passive stinger (Rig Mastery): a short signature phrase over a filtered sweep. */
  stinger(d: { wave: OscillatorType; notes: number[]; gap: number; dur: number; sweep: [number, number]; noise: BiquadFilterType; hit: boolean }) {
    if (!this.ctx || !settings.sfx) return;
    const t = this.ctx.currentTime + 0.01;
    const wave: OscillatorType = this.pack === 'retro' ? 'square' : d.wave;
    d.notes.forEach((n, i) => this.tone(t + i * d.gap, wave, midi(n), midi(n), d.dur, 0.08));
    this.noiseHit(t, d.noise, d.sweep[0], d.sweep[1], 0.35, 0.28);
    if (d.hit) this.impact(t + d.notes.length * d.gap, 0.8, this.fx);
  }

  sfx(name: Sfx) {
    this.buzz(name);
    if (!this.ctx || !settings.sfx) return;
    const t = this.ctx.currentTime + 0.01;
    if (this.pack === 'retro') return this.retro(name, t);
    switch (name) {
      case 'tap': this.tone(t, 'sine', 1400, 1100, 0.05, 0.15); break;
      case 'deal': this.noiseHit(t, 'bandpass', 2500, 5000, 0.08, 0.15); break;
      case 'place': this.tone(t, 'triangle', 900, 300, 0.12, 0.3); this.noiseHit(t, 'lowpass', 1200, 200, 0.1, 0.3); break;
      case 'lock': this.noiseHit(t, 'bandpass', 400, 5000, 0.35, 0.35); this.tone(t + 0.3, 'square', 1320, 1320, 0.08, 0.12); break;
      case 'turn': this.noiseHit(t, 'bandpass', 6000, 500, 0.45, 0.3); this.tone(t, 'sine', 220, 880, 0.3, 0.12); break;
      case 'reveal': this.riser(t, 0.35, 0.3); this.impact(t + 0.35, 0.7, this.fx); break;
      case 'buff': [0, 4, 7, 12].forEach((n, i) => this.tone(t + i * 0.05, 'square', midi(76 + n), midi(76 + n), 0.09, 0.08)); break;
      case 'debuff': this.tone(t, 'sawtooth', 700, 110, 0.35, 0.18); break;
      case 'blocked': this.tone(t, 'sine', 1800, 1700, 0.4, 0.14); this.tone(t, 'sine', 2700, 2600, 0.3, 0.08); break;
      case 'freeze': this.noiseHit(t, 'highpass', 9000, 3000, 0.5, 0.25); [88, 91, 95].forEach((n, i) => this.tone(t + i * 0.06, 'sine', midi(n), midi(n), 0.3, 0.06)); break;
      case 'destroy': this.impact(t, 0.9, this.fx); this.noiseHit(t, 'lowpass', 6000, 120, 0.6, 0.6); break;
      case 'collide': this.tone(t, 'square', 523, 480, 0.18, 0.14); this.tone(t, 'square', 789, 700, 0.18, 0.1); this.noiseHit(t, 'highpass', 3000, 3000, 0.12, 0.35); break;
      case 'turbine':
        // Turbine spool-up whine into a redline scream and a heavy hit.
        this.tone(t, 'sawtooth', 90, 1400, 0.75, 0.07);
        this.tone(t + 0.05, 'square', 180, 2800, 0.7, 0.035);
        this.noiseHit(t, 'bandpass', 400, 6000, 0.8, 0.25);
        [45, 52, 57, 64].forEach((n) => this.tone(t + 0.75, 'sawtooth', midi(n + 12), midi(n), 0.6, 0.07));
        this.impact(t + 0.75, 1.2, this.fx); break;
      case 'fuse':
        this.riser(t, 0.5, 0.4);
        [57, 64, 69, 72, 76].forEach((n) => this.tone(t + 0.5, 'sawtooth', midi(n), midi(n), 0.9, 0.06));
        this.impact(t + 0.5, 1, this.fx); break;
      case 'overclock':
        for (let i = 0; i < 4; i++) this.tone(t + i * 0.16, 'square', i % 2 ? 880 : 1175, i % 2 ? 880 : 1175, 0.14, 0.12);
        this.impact(t + 0.64, 0.9, this.fx); break;
      case 'tick': this.tone(t, 'square', 2200, 2000, 0.03, 0.08); break;
      case 'fire': this.tone(t, 'square', 1900, 160, 0.2, 0.2); this.noiseHit(t, 'bandpass', 3000, 600, 0.18, 0.3); break;
      case 'slash': this.noiseHit(t, 'highpass', 2000, 9000, 0.25, 0.35); this.tone(t + 0.05, 'sine', 2600, 2400, 0.5, 0.08); break;
      case 'win': [60, 64, 67, 72, 76, 79].forEach((n, i) => this.tone(t + i * 0.09, 'square', midi(n), midi(n), 0.3, 0.1)); this.impact(t + 0.55, 0.6, this.fx); break;
      case 'lose': [67, 63, 60, 55].forEach((n, i) => this.tone(t + i * 0.18, 'triangle', midi(n), midi(n - 0.5), 0.4, 0.14)); break;
    }
  }
}

function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ } emit(); }

export const audio = new Engine();

// Unlock on the first gesture anywhere (required by iOS Safari and autoplay rules).
if (typeof window !== 'undefined') {
  const unlock = () => { audio.unlock(); window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}
