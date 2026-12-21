/**
 * Tiny synthesis toolkit shared by sfx, babble and music. Every voice cleans itself up on `ended`.
 */

export interface Env {
  /** Seconds to reach peak. */
  attack?: number;
  /** Total length in seconds (exponential release to silence at the end). */
  dur: number;
  /** Peak gain. */
  gain: number;
  /** Optional sustain: hold this fraction of peak until `dur - release`. */
  sustain?: number;
  release?: number;
}

function envelope(g: GainNode, t: number, env: Env): number {
  const a = Math.max(0.002, env.attack ?? 0.005);
  const end = t + Math.max(a + 0.01, env.dur);
  const p = g.gain;
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(env.gain, t + a);
  if (env.sustain !== undefined) {
    const rel = Math.max(0.02, env.release ?? 0.2);
    const holdUntil = Math.max(t + a, end - rel);
    p.setTargetAtTime(env.gain * env.sustain, t + a, 0.08);
    p.setValueAtTime(env.gain * env.sustain, holdUntil);
  }
  p.exponentialRampToValueAtTime(0.0001, end);
  return end;
}

function autoClean(src: AudioScheduledSourceNode, nodes: AudioNode[], onEnd?: () => void): void {
  src.onended = () => {
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {
        /* already disconnected */
      }
    }
    onEnd?.();
  };
}

export interface ToneOpts extends Env {
  type?: OscillatorType;
  freq: number;
  /** Glide to this frequency over `glide` seconds (default: whole note). */
  freqEnd?: number;
  glide?: number;
  detune?: number;
  filter?: { type: BiquadFilterType; freq: number; q?: number; freqEnd?: number };
  pan?: number;
  onEnd?: () => void;
}

/** One oscillator through an envelope (and optional filter). Returns end time. */
export function tone(ctx: BaseAudioContext, dest: AudioNode, t: number, o: ToneOpts): number {
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.freqEnd !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t + (o.glide ?? o.dur));
  if (o.detune) osc.detune.value = o.detune;
  const g = ctx.createGain();
  g.gain.value = 0;
  const nodes: AudioNode[] = [osc, g];
  let head: AudioNode = osc;
  if (o.filter) {
    const f = ctx.createBiquadFilter();
    f.type = o.filter.type;
    f.frequency.setValueAtTime(o.filter.freq, t);
    if (o.filter.freqEnd !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.filter.freqEnd), t + o.dur);
    f.Q.value = o.filter.q ?? 0.7;
    head.connect(f);
    head = f;
    nodes.push(f);
  }
  head.connect(g);
  let out: AudioNode = g;
  if (o.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = o.pan;
    g.connect(p);
    out = p;
    nodes.push(p);
  }
  out.connect(dest);
  const end = envelope(g, t, o);
  osc.start(t);
  osc.stop(end + 0.03);
  autoClean(osc, nodes, o.onEnd);
  return end;
}

export interface BellOpts {
  freq: number;
  dur: number;
  gain: number;
  /** Modulator ratio (3.5 = glassy bell, 2 = warm, 1.4 = metallic). */
  ratio?: number;
  /** Modulation depth relative to carrier frequency. */
  index?: number;
  pan?: number;
  onEnd?: () => void;
}

/** Two-operator FM bell: bright attack that mellows as the index decays. */
export function fmBell(ctx: BaseAudioContext, dest: AudioNode, t: number, o: BellOpts): number {
  const car = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();
  const g = ctx.createGain();
  g.gain.value = 0;
  const ratio = o.ratio ?? 3.5;
  const index = o.index ?? 1.6;
  car.frequency.value = o.freq;
  mod.frequency.value = o.freq * ratio;
  modGain.gain.setValueAtTime(o.freq * index, t);
  modGain.gain.exponentialRampToValueAtTime(Math.max(1, o.freq * index * 0.05), t + o.dur * 0.7);
  mod.connect(modGain);
  modGain.connect(car.frequency);
  car.connect(g);
  const nodes: AudioNode[] = [car, mod, modGain, g];
  let out: AudioNode = g;
  if (o.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = o.pan;
    g.connect(p);
    out = p;
    nodes.push(p);
  }
  out.connect(dest);
  const end = envelope(g, t, { attack: 0.003, dur: o.dur, gain: o.gain });
  car.start(t);
  mod.start(t);
  car.stop(end + 0.03);
  mod.stop(end + 0.03);
  autoClean(car, nodes, o.onEnd);
  return end;
}

export interface NoiseOpts extends Env {
  filter: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  q?: number;
  pan?: number;
  onEnd?: () => void;
}

/** Filtered noise burst (whooshes, shakers, splashes, steps). */
export function noise(ctx: BaseAudioContext, buffer: AudioBuffer, dest: AudioNode, t: number, o: NoiseOpts): number {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.filter;
  f.frequency.setValueAtTime(o.freq, t);
  if (o.freqEnd !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t + o.dur);
  f.Q.value = o.q ?? 1;
  const g = ctx.createGain();
  g.gain.value = 0;
  src.connect(f);
  f.connect(g);
  const nodes: AudioNode[] = [src, f, g];
  let out: AudioNode = g;
  if (o.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = o.pan;
    g.connect(p);
    out = p;
    nodes.push(p);
  }
  out.connect(dest);
  const end = envelope(g, t, o);
  src.start(t, Math.random() * 1.5);
  src.stop(end + 0.03);
  autoClean(src, nodes, o.onEnd);
  return end;
}

/** Soft wooden mallet (marimba-ish): fundamental + quickly decaying 4th harmonic. */
export function marimba(ctx: BaseAudioContext, dest: AudioNode, t: number, freq: number, gain: number, dur = 0.5, pan?: number): number {
  tone(ctx, dest, t, { type: 'sine', freq: freq * 4, dur: Math.min(0.08, dur), gain: gain * 0.25, attack: 0.002, pan });
  return tone(ctx, dest, t, { type: 'sine', freq, dur, gain, attack: 0.003, pan });
}

/** Plucked string: bright triangle with a closing low-pass. */
export function pluck(ctx: BaseAudioContext, dest: AudioNode, t: number, freq: number, gain: number, dur = 0.6, pan?: number): number {
  return tone(ctx, dest, t, {
    type: 'triangle',
    freq,
    dur,
    gain,
    attack: 0.003,
    pan,
    filter: { type: 'lowpass', freq: Math.min(9000, freq * 8), freqEnd: Math.max(200, freq * 1.5), q: 1.2 }
  });
}

export const semi = (n: number): number => Math.pow(2, n / 12);
