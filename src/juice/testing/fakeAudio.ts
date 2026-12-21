/**
 * Minimal fake Web Audio graph for unit tests (jsdom has no AudioContext). Records node creation and
 * param automation so tests can assert sounds were built without real audio output.
 */

export class FakeParam {
  value = 0;
  calls: { method: string; value: number; time: number }[] = [];
  setValueAtTime(v: number, t: number) {
    this.calls.push({ method: 'set', value: v, time: t });
    this.value = v;
    return this;
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.calls.push({ method: 'linear', value: v, time: t });
    return this;
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    if (v <= 0) throw new RangeError('exponential ramp target must be > 0');
    this.calls.push({ method: 'exp', value: v, time: t });
    return this;
  }
  setTargetAtTime(v: number, t: number) {
    this.calls.push({ method: 'target', value: v, time: t });
    this.value = v;
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}

class FakeNode {
  connections: unknown[] = [];
  connect(dest: unknown) {
    this.connections.push(dest);
    return dest;
  }
  disconnect() {
    this.connections = [];
  }
}

class FakeSource extends FakeNode {
  onended: (() => void) | null = null;
  started = false;
  start() {
    this.started = true;
  }
  stop() {
    /* ended is not simulated */
  }
}

export class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: 'suspended' | 'running' | 'closed' = 'suspended';
  currentTime = 0;
  sampleRate = 8000;
  destination = new FakeNode();
  created: Record<string, number> = {};
  gains: { gain: FakeParam }[] = [];
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  private count(kind: string) {
    this.created[kind] = (this.created[kind] ?? 0) + 1;
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  suspend() {
    this.state = 'suspended';
    return Promise.resolve();
  }
  createGain() {
    this.count('gain');
    const g = Object.assign(new FakeNode(), { gain: new FakeParam() });
    this.gains.push(g);
    return g;
  }
  createOscillator() {
    this.count('osc');
    return Object.assign(new FakeSource(), { type: 'sine', frequency: new FakeParam(), detune: new FakeParam() });
  }
  createBiquadFilter() {
    this.count('filter');
    return Object.assign(new FakeNode(), { type: 'lowpass', frequency: new FakeParam(), Q: new FakeParam() });
  }
  createStereoPanner() {
    this.count('pan');
    return Object.assign(new FakeNode(), { pan: new FakeParam() });
  }
  createDynamicsCompressor() {
    this.count('comp');
    return Object.assign(new FakeNode(), {
      threshold: new FakeParam(),
      knee: new FakeParam(),
      ratio: new FakeParam(),
      attack: new FakeParam(),
      release: new FakeParam()
    });
  }
  createBuffer(_channels: number, length: number, sampleRate: number) {
    const data = new Float32Array(length);
    return { length, sampleRate, getChannelData: () => data };
  }
  createBufferSource() {
    this.count('buffer');
    return Object.assign(new FakeSource(), { buffer: null as unknown, loop: false });
  }
}

/** Install the fake on window; returns an uninstall function. */
export function installFakeAudio(): () => void {
  const w = window as unknown as { AudioContext?: unknown };
  const prev = w.AudioContext;
  FakeAudioContext.instances = [];
  w.AudioContext = FakeAudioContext;
  return () => {
    w.AudioContext = prev;
  };
}

/** Cast helper for passing the fake where a BaseAudioContext is expected. */
export function asCtx(f: FakeAudioContext): BaseAudioContext {
  return f as unknown as BaseAudioContext;
}
