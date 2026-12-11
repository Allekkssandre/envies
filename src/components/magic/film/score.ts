/**
 * La bande-son du film de la révélation, jouée en Web Audio, calée sur le découpage du film.
 * Aucun fichier : cordes, célesta, cloches, timbales, chœur et vent sont synthétisés.
 */

import { CUE } from "./timeline";

type Out = "pn" | "gr" | null;

const NOTE: Record<string, number> = {
  C: -9,
  "C#": -8,
  D: -7,
  Eb: -6,
  E: -5,
  F: -4,
  "F#": -3,
  G: -2,
  Ab: -1,
  A: 0,
  Bb: 1,
  B: 2,
};

/** « D4 » → fréquence. */
function hz(name: string): number {
  const m = /^([A-G][b#]?)(\d)$/.exec(name);
  if (!m) return 440;
  const semis = NOTE[m[1]!]! + (Number(m[2]) - 4) * 12;
  return 440 * 2 ** (semis / 12);
}

function impulse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
  }
  return buf;
}

function noiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export class Score {
  private ctx: AudioContext;
  private master: GainNode;
  private wet: GainNode;
  private dry: GainNode;
  private noise: AudioBuffer;
  private t0 = 0;
  private sources: AudioScheduledSourceNode[] = [];

  constructor() {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctor();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(comp).connect(this.ctx.destination);
    const verb = this.ctx.createConvolver();
    verb.buffer = impulse(this.ctx, 4.5, 2.6);
    this.wet = this.ctx.createGain();
    this.wet.gain.value = 0.55;
    this.dry = this.ctx.createGain();
    this.dry.gain.value = 0.75;
    this.wet.connect(verb).connect(this.master);
    this.dry.connect(this.master);
    this.noise = noiseBuffer(this.ctx, 3);
  }

  get now(): number {
    return this.ctx.currentTime - this.t0;
  }

  setVolume(v: number) {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.2);
  }

  stop() {
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    window.setTimeout(() => {
      for (const s of this.sources) {
        try {
          s.stop();
        } catch {
          // déjà arrêtée
        }
      }
      void this.ctx.close();
    }, 1200);
  }

  private out(node: AudioNode, wet = 0.6) {
    const w = this.ctx.createGain();
    w.gain.value = wet;
    const d = this.ctx.createGain();
    d.gain.value = 1 - wet * 0.5;
    node.connect(w).connect(this.wet);
    node.connect(d).connect(this.dry);
  }

  private at(t: number) {
    return this.t0 + t;
  }

  private env(g: GainNode, t: number, peak: number, attack: number, hold: number, release: number) {
    const p = g.gain;
    p.setValueAtTime(0.0001, this.at(t));
    p.exponentialRampToValueAtTime(peak, this.at(t + attack));
    p.setValueAtTime(peak, this.at(t + attack + hold));
    p.exponentialRampToValueAtTime(0.0001, this.at(t + attack + hold + release));
  }

  /** Cordes tenues : scies désaccordées, filtre bas, vibrato lent. */
  strings(notes: string[], t: number, dur: number, peak = 0.05, attack = 1.6, cutoff = 1400) {
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = cutoff;
    f.Q.value = 0.6;
    g.connect(f);
    this.out(f, 0.7);
    this.env(g, t, peak, attack, Math.max(0, dur - attack - 1.5), 2.2);
    for (const n of notes) {
      for (const detune of [-9, 0, 8]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz(n);
        o.detune.value = detune;
        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = 4.6 + Math.random();
        const depth = this.ctx.createGain();
        depth.gain.value = 4;
        lfo.connect(depth).connect(o.detune);
        o.connect(g);
        o.start(this.at(t));
        lfo.start(this.at(t));
        o.stop(this.at(t + dur + 3));
        lfo.stop(this.at(t + dur + 3));
        this.sources.push(o, lfo);
      }
    }
  }

  /** Chœur : scies filtrées en formant « a ». */
  choir(notes: string[], t: number, dur: number, peak = 0.04) {
    const g = this.ctx.createGain();
    const f1 = this.ctx.createBiquadFilter();
    f1.type = "bandpass";
    f1.frequency.value = 800;
    f1.Q.value = 4;
    const f2 = this.ctx.createBiquadFilter();
    f2.type = "bandpass";
    f2.frequency.value = 1150;
    f2.Q.value = 5;
    g.connect(f1);
    g.connect(f2);
    this.out(f1, 0.85);
    this.out(f2, 0.85);
    this.env(g, t, peak, 2.2, Math.max(0, dur - 4), 3);
    for (const n of notes) {
      for (const detune of [-12, -4, 5, 13]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz(n);
        o.detune.value = detune;
        o.connect(g);
        o.start(this.at(t));
        o.stop(this.at(t + dur + 3));
        this.sources.push(o);
      }
    }
  }

  /** Célesta et cloches : partiels sinus, décroissance rapide. */
  bell(n: string, t: number, peak = 0.12, decay = 2.4) {
    const base = hz(n);
    for (const [ratio, amp] of [
      [1, 1],
      [2, 0.45],
      [3.01, 0.22],
      [4.2, 0.12],
    ] as const) {
      const o = this.ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = base * ratio;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, this.at(t));
      g.gain.exponentialRampToValueAtTime(peak * amp, this.at(t + 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, this.at(t + decay / ratio));
      o.connect(g);
      this.out(g, 0.55);
      o.start(this.at(t));
      o.stop(this.at(t + decay + 0.1));
      this.sources.push(o);
    }
  }

  /** Timbale : sinus grave qui tombe, plus un souffle. */
  timpani(t: number, peak = 0.5, n = "D2") {
    const o = this.ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(hz(n) * 1.5, this.at(t));
    o.frequency.exponentialRampToValueAtTime(hz(n), this.at(t + 0.12));
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, this.at(t));
    g.gain.exponentialRampToValueAtTime(peak, this.at(t + 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, this.at(t + 1.6));
    o.connect(g);
    this.out(g, 0.4);
    o.start(this.at(t));
    o.stop(this.at(t + 1.8));
    this.sources.push(o);
    this.noiseHit(t, 0.08, 0.15, 300);
  }

  /** Impact de bande-annonce : grave profond, souffle, longue traîne. */
  hit(t: number, peak = 0.8) {
    const o = this.ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(90, this.at(t));
    o.frequency.exponentialRampToValueAtTime(32, this.at(t + 1.2));
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, this.at(t));
    g.gain.exponentialRampToValueAtTime(peak, this.at(t + 0.015));
    g.gain.exponentialRampToValueAtTime(0.0001, this.at(t + 3.2));
    o.connect(g);
    this.out(g, 0.5);
    o.start(this.at(t));
    o.stop(this.at(t + 3.4));
    this.sources.push(o);
    this.noiseHit(t, 0.25, 1.4, 1800);
  }

  private noiseHit(t: number, peak: number, dur: number, cutoff: number) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, this.at(t));
    g.gain.exponentialRampToValueAtTime(peak, this.at(t + 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, this.at(t + dur));
    s.connect(f).connect(g);
    this.out(g, 0.6);
    s.start(this.at(t));
    s.stop(this.at(t + dur + 0.1));
    this.sources.push(s);
  }

  /** Tissu qui se déchire : souffle passe-bande qui monte, en saccades. */
  rip(t: number) {
    for (let i = 0; i < 7; i++) {
      const s = this.ctx.createBufferSource();
      s.buffer = this.noise;
      const f = this.ctx.createBiquadFilter();
      f.type = "bandpass";
      f.Q.value = 2.5;
      f.frequency.setValueAtTime(900 + i * 260, this.at(t + i * 0.055));
      f.frequency.exponentialRampToValueAtTime(3200 + i * 200, this.at(t + i * 0.055 + 0.09));
      const g = this.ctx.createGain();
      const start = t + i * 0.055 + Math.random() * 0.02;
      g.gain.setValueAtTime(0.0001, this.at(start));
      g.gain.exponentialRampToValueAtTime(0.35, this.at(start + 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, this.at(start + 0.08));
      s.connect(f).connect(g);
      this.out(g, 0.3);
      s.start(this.at(start), Math.random());
      s.stop(this.at(start + 0.1));
      this.sources.push(s);
    }
  }

  /** Vent : souffle filtré dont le filtre et le volume ondulent. */
  wind(t: number, dur: number, peak = 0.16) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 0.9;
    f.frequency.value = 500;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const depth = this.ctx.createGain();
    depth.gain.value = 320;
    lfo.connect(depth).connect(f.frequency);
    const g = this.ctx.createGain();
    s.connect(f).connect(g);
    this.out(g, 0.5);
    this.env(g, t, peak, 2.5, Math.max(0, dur - 4), 1.5);
    s.start(this.at(t));
    lfo.start(this.at(t));
    s.stop(this.at(t + dur + 0.5));
    lfo.stop(this.at(t + dur + 0.5));
    this.sources.push(s, lfo);
  }

  /** Crépitement du feu. */
  fire(t: number, dur: number) {
    for (let x = 0; x < dur; x += 0.09 + Math.random() * 0.25) {
      this.noiseHit(t + x, 0.02 + Math.random() * 0.05, 0.04, 2500 + Math.random() * 3000);
    }
  }

  /** Cordes en staccato, ostinato de bataille. */
  ostinato(notes: string[], t: number, bars: number, step = 0.2, peak = 0.07) {
    let k = 0;
    for (let x = 0; x < bars; x += step, k++) {
      const n = notes[k % notes.length]!;
      const o = this.ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = hz(n);
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 900 + (x / bars) * 2200;
      const g = this.ctx.createGain();
      const accent = k % 4 === 0 ? 1.4 : 1;
      g.gain.setValueAtTime(0.0001, this.at(t + x));
      g.gain.exponentialRampToValueAtTime(peak * accent * (0.6 + (0.6 * x) / bars), this.at(t + x + 0.01));
      g.gain.exponentialRampToValueAtTime(0.0001, this.at(t + x + step * 0.9));
      o.connect(f).connect(g);
      this.out(g, 0.35);
      o.start(this.at(t + x));
      o.stop(this.at(t + x + step));
      this.sources.push(o);
    }
  }

  /** Battement de cœur sourd, pendant le verdict. */
  heartbeat(t: number, beats: number, gap = 0.9) {
    for (let i = 0; i < beats; i++) {
      this.timpani(t + i * gap, 0.28, "A1");
      this.timpani(t + i * gap + 0.22, 0.18, "A1");
    }
  }

  /**
   * Joue toute la partition. `votes` : instants (en secondes de film) où tombent les jetons de
   * vote ; `masks` : instants où les masques tombent.
   */
  play(opts: { votes: number[]; masks: number[]; outcome: Out }) {
    this.t0 = this.ctx.currentTime + 0.15;
    const { votes, masks, outcome } = opts;

    // 1. La veste : vent, bourdon grave, déchirement, impact du titre.
    this.wind(0, CUE.council + 2, 0.2);
    this.strings(["D2", "A2"], 0.5, CUE.rip - 0.5, 0.045, 3, 600);
    this.strings(["D3", "F3"], 4, CUE.rip - 4, 0.025, 3, 900);
    this.rip(CUE.rip);
    this.hit(CUE.rip + 0.05, 0.6);
    this.hit(CUE.title, 0.9);
    this.bell("D5", CUE.title + 0.1, 0.06, 5);

    // 2. Le conseil : feu, célesta en ré mineur, cordes douces, une note par vote.
    const c = CUE.council;
    this.fire(c, CUE.battle - c);
    this.strings(["D3", "A3", "F3"], c, CUE.battle - c, 0.03, 3, 1100);
    const motif = ["D5", "F5", "A5", "G5", "F5", "E5", "D5", "A4"];
    motif.forEach((n, i) => this.bell(n, c + 1 + i * 0.62, 0.07));
    motif.forEach((n, i) => this.bell(n, c + 7.5 + i * 0.62, 0.05));
    votes.forEach((v, i) => this.bell(i % 2 ? "A5" : "D6", v, 0.05, 1.6));

    // 3. La bataille : ostinato, timbales, crescendo, chœur.
    const b = CUE.battle;
    const len = CUE.silence - b;
    this.ostinato(["D3", "D3", "F3", "D3", "Eb3", "D3", "C3", "D3"], b, len, 0.2, 0.06);
    this.ostinato(["D2", "D2", "D2", "A2"], b + len / 2, len / 2, 0.2, 0.05);
    this.strings(["D3", "A3", "D4"], b, len, 0.05, len * 0.6, 2400);
    this.choir(["D4", "F4", "A4"], b + len * 0.35, len * 0.65, 0.035);
    this.wind(b, len, 0.12);
    for (let x = 0; x < len; x += 1.6) this.timpani(b + x, 0.35 + (0.3 * x) / len);
    for (let x = len - 3; x < len; x += 0.2) this.timpani(b + x, 0.3 + (0.4 * (x - len + 3)) / 3, "D2");
    this.hit(CUE.silence - 0.05, 0.9);

    // 4. Le verdict : silence, cœur, un impact par masque.
    this.heartbeat(CUE.verdict, Math.max(4, Math.round((CUE.dawn - CUE.verdict) / 0.9) - 2));
    this.strings(["A2"], CUE.verdict, CUE.dawn - CUE.verdict, 0.02, 2, 400);
    for (const m of masks) {
      this.hit(m, 0.75);
      this.bell("D4", m + 0.05, 0.05, 4);
    }

    // 5. L'aube : résolution en majeur, ou nuit sans fin.
    const d = CUE.dawn;
    const endLen = CUE.end - d + 8;
    if (outcome === "gr") {
      this.strings(["D2", "A2", "F3"], d, endLen, 0.05, 3, 700);
      this.choir(["D3", "F3", "Ab3"], d + 2, endLen - 2, 0.035);
      this.wind(d, endLen, 0.14);
      [0, 4, 8].forEach((x) => this.timpani(d + x, 0.4, "D2"));
      ["D5", "C5", "Bb4", "A4"].forEach((n, i) => this.bell(n, d + 3 + i * 1.2, 0.05, 3));
    } else {
      this.hit(d, 0.5);
      this.strings(["D3", "A3", "F#4"], d, endLen, 0.05, 2.5, 3000);
      this.choir(["D4", "F#4", "A4"], d + 1, endLen - 1, 0.04);
      this.strings(["G3", "B3", "D4"], d + 6, 4, 0.035, 1, 3000);
      const carol = ["F#5", "A5", "D6", "C#6", "B5", "A5", "B5", "A5", "F#5", "E5", "D5"];
      carol.forEach((n, i) => this.bell(n, d + 2 + i * 0.5, 0.08, 2.6));
      carol.forEach((n, i) => this.bell(n, CUE.epilogue + 1 + i * 0.55, 0.06, 2.6));
      for (let x = 0; x < 6; x += 0.25) this.bell(x % 1 < 0.5 ? "A6" : "D7", d + 2 + x, 0.012, 0.4);
    }
    this.bell("D5", CUE.end, 0.08, 6);
    this.bell("A5", CUE.end + 0.4, 0.06, 6);
    this.bell("D6", CUE.end + 0.8, 0.05, 6);
  }
}
