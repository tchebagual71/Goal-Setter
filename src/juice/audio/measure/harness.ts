/**
 * Offline audio measurement harness. Runs the real engine/music/sfx modules against an
 * OfflineAudioContext with virtual timers, so minutes of game audio render in seconds, then analyses
 * the result (loudness, peaks, clicks, DC, node counts, scheduler tick cost). See README.md.
 *
 * Not part of the game bundle: nothing in the app imports this folder.
 */
import type { SfxName } from '../../../core/events';
import type { Settings } from '../../../core/types';
import type { MusicMood } from '../moods';
import type { StingName, StingOpts } from '../stings';
import type { DayPhase, Instrument, Voice } from '../theory';
import { analyse, countSpikes, type Metrics } from './analysis';

export interface Step {
  t: number;
  do: 'inst' | 'sfx' | 'sting' | 'duckFor' | 'mood' | 'phase' | 'home' | 'babble' | 'duck' | 'settings' | 'hide' | 'show';
  name?: string;
  opts?: { pitch?: number; volume?: number; delay?: number };
  value?: unknown;
}
export interface Scenario {
  dur: number;
  music?: boolean;
  mood?: MusicMood;
  phase?: 'dawn' | 'day' | 'dusk' | 'night';
  settings?: Record<string, unknown>;
  steps?: Step[];
  seed?: number;
  /** Analyse only [from, to] seconds. */
  from?: number;
  to?: number;
  windowS?: number;
  wav?: boolean;
  /** Mute every music voice but this one (stem check). */
  solo?: string;
  /** Replace compressors/limiter/clipper with unity gains to see what the dynamics chain is doing. */
  bypassDynamics?: boolean | 'limiter';
}

interface Result extends Metrics {
  created: number;
  disconnected: number;
  createdByKind: Record<string, number>;
  liveAtEnd: number;
  maxLive: number;
  tickMsAvg: number;
  tickMsMax: number;
  ticks: number;
  wav?: string;
}

const FS = 48000;

/* ---------- virtual timers ---------- */
interface Timer { id: number; at: number; fn: () => void; every: number | null }
let vnow = 0;
let seq = 1;
let timers: Timer[] = [];
const w = window as unknown as Record<string, unknown>;
const realPerf = performance.now.bind(performance);
w.setTimeout = (fn: () => void, ms = 0) => { timers.push({ id: seq, at: vnow + Math.max(0, ms), fn, every: null }); return seq++; };
w.setInterval = (fn: () => void, ms = 0) => { timers.push({ id: seq, at: vnow + Math.max(1, ms), fn, every: Math.max(1, ms) }); return seq++; };
w.clearTimeout = w.clearInterval = (id: number) => { timers = timers.filter((t) => t.id !== id); };

let tickTotal = 0, tickMax = 0, tickCount = 0;
function runTimers(untilMs: number): void {
  for (let guard = 0; guard < 100000; guard++) {
    let next: Timer | null = null;
    for (const t of timers) if (t.at <= untilMs && (!next || t.at < next.at)) next = t;
    if (!next) break;
    vnow = Math.max(vnow, next.at);
    if (next.every === null) timers = timers.filter((t) => t !== next);
    else next.at += next.every;
    const a = realPerf();
    try { next.fn(); } catch (e) { console.error(e); }
    const d = realPerf() - a;
    tickTotal += d; tickCount++; if (d > tickMax) tickMax = d;
  }
  vnow = untilMs;
}

/* ---------- seeded Math.random ---------- */
function seedRandom(seed: number): void {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- node accounting ---------- */
let created = 0, disconnected = 0, maxLive = 0;
let byKind: Record<string, number> = {};
const seen = new WeakSet<object>();
const proto = BaseAudioContext.prototype as unknown as Record<string, (...a: unknown[]) => AudioNode>;
let bypass: boolean | 'limiter' = false;
let dynSeen = 0;
const origGain = proto.createGain as unknown as (this: BaseAudioContext) => AudioNode;
for (const k of ['createGain', 'createOscillator', 'createBiquadFilter', 'createBufferSource', 'createStereoPanner', 'createDynamicsCompressor', 'createWaveShaper', 'createDelay', 'createConvolver']) {
  const orig = proto[k];
  proto[k] = function (this: BaseAudioContext, ...a: unknown[]) {
    let swap = false;
    if (k === 'createDynamicsCompressor') { dynSeen++; swap = bypass === true || (bypass === 'limiter' && dynSeen >= 2); }
    if (k === 'createWaveShaper') swap = !!bypass;
    const n = swap ? origGain.call(this) : orig.apply(this, a);
    if (swap) for (const prm of ['threshold', 'knee', 'ratio', 'attack', 'release']) (n as unknown as Record<string, unknown>)[prm] = { value: 0 };
    created++;
    byKind[k.slice(6)] = (byKind[k.slice(6)] ?? 0) + 1;
    if (created - disconnected > maxLive) maxLive = created - disconnected;
    return n;
  };
}
const origDisc = AudioNode.prototype.disconnect as (...a: unknown[]) => void;
(AudioNode.prototype as unknown as { disconnect: (...a: unknown[]) => void }).disconnect = function (this: AudioNode, ...a: unknown[]) {
  if (a.length === 0 && !seen.has(this)) { seen.add(this); disconnected++; }
  return origDisc.apply(this, a);
};

/* ---------- hidden simulation ---------- */
let hidden = false;
Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });

function wavBase64(chans: Float32Array[]): string {
  const n = chans[0].length;
  const buf = new ArrayBuffer(44 + n * 4);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, FS, true); v.setUint32(28, FS * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) v.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, chans[c][i])) * 32767, true);
  let s = '';
  const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

async function run(sc: Scenario): Promise<Result> {
  vnow = 0; timers = []; created = 0; disconnected = 0; maxLive = 0; byKind = {};
  tickTotal = 0; tickMax = 0; tickCount = 0; hidden = false;
  seedRandom(sc.seed ?? 12345);
  bypass = sc.bypassDynamics ?? false;
  dynSeen = 0;
  const off = new OfflineAudioContext(2, Math.ceil(sc.dur * FS), FS);
  const proxy = new Proxy(off, {
    get(target, prop) {
      if (prop === 'state') return hidden ? 'suspended' : 'running';
      if (prop === 'resume' || prop === 'suspend') return () => Promise.resolve();
      const v = (target as unknown as Record<string | symbol, unknown>)[prop];
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    }
  });
  w.AudioContext = function () { return proxy; };

  // module state (engine, scheduler) cannot be reset inside one bundle, so run.mjs loads a fresh page per scenario
  const engine = await import('../engine');
  const music = await import('../music');
  const sfx = await import('../sfx');
  const babble = await import('../babble');
  const stings = await import('../stings');
  const { useSettings } = await import('../../../core/settings');
  if (sc.solo) {
    const mix = await import('../mix');
    for (const k of Object.keys(mix.MUSIC_MIX.voice) as Voice[]) if (k !== sc.solo) mix.MUSIC_MIX.voice[k] = 0;
  }
  if (sc.settings) useSettings.getState().update(sc.settings as Partial<Settings>);

  let phase: DayPhase = sc.phase ?? 'day';
  music.setMusicPhaseProvider(() => phase);
  if (sc.mood) music.setMusicMood(sc.mood);
  if (sc.music !== false) music.initMusic();
  engine.unlockAudio();

  const steps = [...(sc.steps ?? [])].sort((a, b) => a.t - b.t);
  let si = 0;
  const doSteps = (t: number) => {
    while (si < steps.length && steps[si].t <= t + 1e-6) {
      const s = steps[si++];
      if (s.do === 'sfx') sfx.playSfx(s.name as SfxName, s.opts);
      else if (s.do === 'sting') stings.playSting(s.name as StingName, s.opts as StingOpts);
      else if (s.do === 'duckFor') music.duckMusicFor(Number(s.value), 1.5, 'impact');
      else if (s.do === 'inst') {
        const e = engine.getEngine();
        if (e) music.playInstrument(e, e.music, s.name as Instrument, e.ctx.currentTime + 0.01, Number(s.value ?? 660), 0.5, 1);
      }
      else if (s.do === 'mood') music.setMusicMood(s.name as MusicMood);
      else if (s.do === 'phase') phase = s.name as DayPhase;
      else if (s.do === 'home') music.setMusicInterior(!!s.value);
      else if (s.do === 'babble') {
        babble.playBabble(String(s.name), { pitch: 240, speed: 1 });
      } else if (s.do === 'duck') music.duckMusic(!!s.value, 'harness');
      else if (s.do === 'settings') useSettings.getState().update(s.value as Partial<Settings>);
      else if (s.do === 'hide' || s.do === 'show') {
        hidden = s.do === 'hide';
        document.dispatchEvent(new Event('visibilitychange'));
      }
    }
  };

  doSteps(0);
  runTimers(0);
  const STEP = 0.05;
  const schedule = (t: number): void => {
    if (t >= sc.dur - STEP) return;
    void off.suspend(t).then(() => {
      // let queued `ended` events run first so cleanup is counted like in a live page
      const ch = new MessageChannel();
      ch.port1.onmessage = () => {
        doSteps(off.currentTime);
        runTimers(off.currentTime * 1000);
        schedule(off.currentTime + STEP);
        void off.resume();
      };
      ch.port2.postMessage(0);
    });
  };
  schedule(STEP);
  const buf = await off.startRendering();
  await new Promise<void>((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
  const a = Math.floor((sc.from ?? 0) * FS);
  const b = Math.floor(Math.min(sc.to ?? sc.dur, sc.dur) * FS);
  const chans = [buf.getChannelData(0).subarray(a, b), buf.getChannelData(1).subarray(a, b)];
  const m = analyse(chans, FS, sc.windowS ?? 30);
  return {
    ...m,
    created,
    disconnected,
    createdByKind: byKind,
    liveAtEnd: created - disconnected,
    maxLive,
    tickMsAvg: tickCount ? Math.round((tickTotal / tickCount) * 1000) / 1000 : 0,
    tickMsMax: Math.round(tickMax * 100) / 100,
    ticks: tickCount,
    wav: sc.wav ? wavBase64(chans) : undefined
  };
}

/** Self-test of the click detector: a tone gated on mid-cycle must be flagged, a ramped one not. */
function detectorSelfTest(): { hard: number; soft: number } {
  const mk = (ramp: boolean): Float32Array => {
    const x = new Float32Array(FS);
    for (let i = 0; i < FS; i++) {
      const on = i > 12000.3 && i < 30000.7;
      let g = on ? 0.05 : 0;
      if (ramp && on) g *= Math.min(1, (i - 12000) / 240, (30000 - i) / 240);
      x[i] = g * Math.sin((2 * Math.PI * 440 * i) / FS + 1.3);
    }
    return x;
  };
  return { hard: countSpikes(mk(false), FS), soft: countSpikes(mk(true), FS) };
}

(window as unknown as { harness: unknown }).harness = { run, detectorSelfTest };
