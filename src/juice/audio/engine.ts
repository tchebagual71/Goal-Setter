/**
 * Web Audio engine: one lazily created AudioContext with a small bus graph.
 *
 *   music ─┐
 *   sfx   ─┼─► master ─► DC blocker ─► bus compressor ─► limiter ─► soft clip (ceiling) ─► destination
 *   voice ─┘
 *
 * Bus gains follow the settings store live. Everything no-ops safely when Web Audio is unavailable
 * (jsdom, very old browsers) or before the first user gesture.
 */
import { onAppPause, onAppResume } from '../../core/platform';
import { appHidden, bindAppState, noteAppUsed } from './appState';
import { useSettings } from '../../core/settings';
import type { Settings } from '../../core/types';
import { BUS_COMPRESSOR, DC_BLOCK_HZ, LIMITER, MIX, softClipCurve } from './mix';

export interface AudioEngine {
  ctx: AudioContext;
  master: GainNode;
  music: GainNode;
  sfx: GainNode;
  voice: GainNode;
  /** 2 s of white noise shared by every noise-based sound. */
  noise: AudioBuffer;
}

type AudioCtor = new (opts?: AudioContextOptions) => AudioContext;

let engine: AudioEngine | null = null;
let failed = false;
let unlocked = false;
let duckLevel = 1;
let settingsUnsub: (() => void) | null = null;
let visibilityBound = false;
/** When the context was last seen leaving 'running' while the page was visible (an iOS interruption), else null. */
let stalledSince: number | null = null;
const unlockCallbacks = new Set<() => void>();

/** One-shot sounds asked for while the context has been stalled this long are dropped, not queued up. */
export const STALL_DROP_MS = 300;

export function getAudioCtor(): AudioCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 0x1234567;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 4294967296) * 2 - 1;
  }
  return buf;
}

function setParam(param: AudioParam, value: number, ctx: AudioContext, tc = 0.05): void {
  const v = Number.isFinite(value) ? Math.max(0, value) : 0;
  param.cancelScheduledValues(ctx.currentTime);
  param.setTargetAtTime(v, ctx.currentTime, tc);
}

function applySettings(s: Settings): void {
  if (!engine) return;
  const { ctx } = engine;
  setParam(engine.master.gain, s.masterVolume * MIX.master, ctx);
  setParam(engine.music.gain, s.musicVolume * MIX.music * duckLevel, ctx, 0.25);
  setParam(engine.sfx.gain, s.sfxVolume * MIX.sfx, ctx);
  setParam(engine.voice.gain, s.voiceVolume * MIX.voice, ctx);
}

/** master ─► DC blocker ─► bus compressor ─► limiter ─► soft clip ─► destination. */
export function connectMasterChain(ctx: BaseAudioContext, master: AudioNode): void {
  const dyn = (o: { threshold: number; knee: number; ratio: number; attack: number; release: number }): DynamicsCompressorNode => {
    const n = ctx.createDynamicsCompressor();
    n.threshold.value = o.threshold;
    n.knee.value = o.knee;
    n.ratio.value = o.ratio;
    n.attack.value = o.attack;
    n.release.value = o.release;
    return n;
  };
  const comp = dyn(BUS_COMPRESSOR);
  const limiter = dyn(LIMITER);
  // FM voices whose modulator sits on the carrier frequency (the e-piano) leave a little DC behind;
  // remove it before the dynamics so it cannot eat headroom or push a small speaker off centre.
  const dcBlock = ctx.createBiquadFilter();
  dcBlock.type = 'highpass';
  dcBlock.frequency.value = DC_BLOCK_HZ;
  dcBlock.Q.value = 0.707;
  master.connect(dcBlock);
  dcBlock.connect(comp);
  comp.connect(limiter);
  let tail: AudioNode = limiter;
  if (typeof ctx.createWaveShaper === 'function') {
    const clip = ctx.createWaveShaper();
    clip.curve = softClipCurve() as Float32Array<ArrayBuffer>;
    limiter.connect(clip);
    tail = clip;
  }
  tail.connect(ctx.destination);
}

function create(): AudioEngine | null {
  if (engine || failed) return engine;
  const Ctor = getAudioCtor();
  if (!Ctor) {
    failed = true;
    return null;
  }
  try {
    const ctx = new Ctor({ latencyHint: 'interactive' });
    const master = ctx.createGain();
    const music = ctx.createGain();
    const sfx = ctx.createGain();
    const voice = ctx.createGain();
    music.connect(master);
    sfx.connect(master);
    voice.connect(master);
    connectMasterChain(ctx, master);
    for (const g of [master, music, sfx, voice]) g.gain.value = 0;
    engine = { ctx, master, music, sfx, voice, noise: makeNoise(ctx) };
    applySettings(useSettings.getState().settings);
    settingsUnsub = useSettings.subscribe((st) => applySettings(st.settings));
    bindVisibility();
    bindStateWatch(ctx);
    return engine;
  } catch {
    failed = true;
    engine = null;
    return null;
  }
}

function bindVisibility(): void {
  if (visibilityBound || typeof document === 'undefined') return;
  visibilityBound = true;
  bindAppState();
  onAppPause(() => {
    if (!engine) return;
    // our own suspend is not a stall
    stalledSince = null;
    void engine.ctx.suspend().catch(() => undefined);
  });
  onAppResume(() => {
    if (engine && unlocked) void engine.ctx.resume().catch(() => undefined);
  });
}

function tryResume(): void {
  if (!engine || !unlocked || appHidden()) return;
  if ((engine.ctx.state as string) === 'running' || (engine.ctx.state as string) === 'closed') return;
  void engine.ctx.resume().catch(() => undefined);
}

/**
 * iOS can move a running context to 'suspended' or 'interrupted' on its own (a call, Siri, another app's audio,
 * the silent first gesture). Watch for it: note when it happened, ask for the sound back right away, and again
 * whenever the page comes to the front. The gesture listener in init.ts keeps asking on every touch as well.
 */
function bindStateWatch(ctx: AudioContext): void {
  if (typeof ctx.addEventListener !== 'function') return;
  ctx.addEventListener('statechange', () => {
    if ((ctx.state as string) === 'running') {
      stalledSince = null;
      return;
    }
    if (unlocked && !appHidden()) {
      if (stalledSince === null) stalledSince = performance.now();
      tryResume();
    }
  });
  // (coming back to the app is covered by onAppResume; focus also returns after a call or a system sheet)
  if (typeof window !== 'undefined') window.addEventListener('focus', tryResume);
}

/** iOS: a silent buffer started inside a gesture is what actually opens the output. */
function nudge(e: AudioEngine): void {
  try {
    const src = e.ctx.createBufferSource();
    src.buffer = e.ctx.createBuffer(1, 1, e.ctx.sampleRate);
    src.connect(e.ctx.destination);
    src.start();
  } catch {
    /* ignore: purely a best-effort unlock nudge */
  }
}

/** Create/resume the AudioContext. Must be called from a user gesture the first time (autoplay policy). */
export function unlockAudio(): void {
  const e = create();
  if (!e) return;
  noteAppUsed();
  const firstTime = !unlocked;
  unlocked = true;
  const wasStalled = stalledSince !== null;
  if (e.ctx.state !== 'running' && !appHidden()) {
    void e.ctx.resume().catch(() => undefined);
  }
  // The first gesture, and any gesture that finds the context stalled, repeats the nudge.
  if (firstTime || wasStalled) nudge(e);
  if (firstTime) for (const cb of unlockCallbacks) cb();
}

export function isAudioUnlocked(): boolean {
  return unlocked && engine !== null;
}

/** Register a callback that runs once audio is first unlocked (immediately if already unlocked). */
export function onAudioUnlocked(cb: () => void): () => void {
  if (unlocked && engine) cb();
  else unlockCallbacks.add(cb);
  return () => unlockCallbacks.delete(cb);
}

/** The engine if sound can be scheduled right now, else null. */
export function getEngine(): AudioEngine | null {
  if (!engine || !unlocked) return null;
  const state = engine.ctx.state as string;
  if (state === 'closed') return null;
  if (state !== 'running' && appHidden()) return null;
  // Stalled for a while (an interruption): drop the sound instead of letting a backlog burst out on resume.
  // A context that is merely starting up after the first gesture is not stalled and plays as soon as it runs.
  if (state !== 'running' && stalledSince !== null && performance.now() - stalledSince > STALL_DROP_MS) {
    tryResume();
    return null;
  }
  return engine;
}

/** The engine even while suspended (used by the music scheduler to keep timing). */
export function peekEngine(): AudioEngine | null {
  return unlocked ? engine : null;
}

/** Lower music under dialogue/celebrations (0..1, 1 = no duck). */
export function setMusicDuck(level: number): void {
  duckLevel = Math.min(1, Math.max(0, level));
  if (engine) {
    const s = useSettings.getState().settings;
    setParam(engine.music.gain, s.musicVolume * MIX.music * duckLevel, engine.ctx, 0.3);
  }
}

/** Test helper: forget the engine so a fresh environment can be simulated. */
export function __resetEngineForTests(): void {
  settingsUnsub?.();
  settingsUnsub = null;
  engine = null;
  failed = false;
  unlocked = false;
  stalledSince = null;
  duckLevel = 1;
  unlockCallbacks.clear();
}
