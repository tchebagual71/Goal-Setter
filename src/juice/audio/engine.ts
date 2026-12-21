/**
 * Web Audio engine: one lazily created AudioContext with a small bus graph.
 *
 *   music ─┐
 *   sfx   ─┼─► master ─► compressor ─► limiter ─► destination
 *   voice ─┘
 *
 * Bus gains follow the settings store live. Everything no-ops safely when Web Audio is unavailable
 * (jsdom, very old browsers) or before the first user gesture.
 */
import { useSettings } from '../../core/settings';
import type { Settings } from '../../core/types';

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
const unlockCallbacks = new Set<() => void>();

/** Relative mix levels so a full-volume setting never clips and music sits under the sfx. */
const MIX = { master: 0.9, music: 0.42, sfx: 0.85, voice: 0.55 } as const;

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
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 10;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.005;
    comp.release.value = 0.22;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;
    music.connect(master);
    sfx.connect(master);
    voice.connect(master);
    master.connect(comp);
    comp.connect(limiter);
    limiter.connect(ctx.destination);
    for (const g of [master, music, sfx, voice]) g.gain.value = 0;
    engine = { ctx, master, music, sfx, voice, noise: makeNoise(ctx) };
    applySettings(useSettings.getState().settings);
    settingsUnsub = useSettings.subscribe((st) => applySettings(st.settings));
    bindVisibility();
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
  document.addEventListener('visibilitychange', () => {
    if (!engine) return;
    if (document.hidden) {
      void engine.ctx.suspend().catch(() => undefined);
    } else if (unlocked) {
      void engine.ctx.resume().catch(() => undefined);
    }
  });
}

/** Create/resume the AudioContext. Must be called from a user gesture the first time (autoplay policy). */
export function unlockAudio(): void {
  const e = create();
  if (!e) return;
  const firstTime = !unlocked;
  unlocked = true;
  if (e.ctx.state !== 'running' && !(typeof document !== 'undefined' && document.hidden)) {
    void e.ctx.resume().catch(() => undefined);
  }
  if (firstTime) {
    // iOS: play a silent buffer inside the gesture to fully unlock output.
    try {
      const src = e.ctx.createBufferSource();
      src.buffer = e.ctx.createBuffer(1, 1, e.ctx.sampleRate);
      src.connect(e.ctx.destination);
      src.start();
    } catch {
      /* ignore: purely a best-effort unlock nudge */
    }
    for (const cb of unlockCallbacks) cb();
  }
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
  if (state !== 'running' && typeof document !== 'undefined' && document.hidden) return null;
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
  duckLevel = 1;
  unlockCallbacks.clear();
}
