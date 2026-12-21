/** Offline loudness / peak / click analysis used by the audio measurement harness. */

export interface Metrics {
  seconds: number;
  rmsDb: number;
  peakDb: number;
  truePeakDb: number;
  lufs: number;
  maxMomentaryLufs: number;
  /** Time (s) of the loudest 400 ms block. */
  maxMomentaryAt: number;
  dc: number;
  spikes: number;
  /** Gated-free K-weighted loudness per window (level creep check). */
  windowsLufs: number[];
}

const db = (x: number): number => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const r1 = (x: number): number => Math.round(x * 10) / 10;

type Biquad = [number, number, number, number, number]; // b0 b1 b2 a1 a2

/** BS.1770 K-weighting coefficients derived for any sample rate. */
function kWeight(fs: number): [Biquad, Biquad] {
  // stage 1: high shelf
  let f0 = 1681.974450955533;
  const G = 3.999843853973347;
  let Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / fs);
  const Vh = Math.pow(10, G / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const s1: Biquad = [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  // stage 2: high pass
  f0 = 38.13547087602444;
  Q = 0.5003270373238773;
  K = Math.tan((Math.PI * f0) / fs);
  a0 = 1 + K / Q + K * K;
  const s2: Biquad = [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  return [s1, s2];
}

function filt(x: Float32Array, c: Biquad): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = c[0] * x[i] + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

/** 4x oversampled peak (windowed-sinc interpolation). */
function truePeak(x: Float32Array): number {
  const taps = 12;
  const phases: Float32Array[] = [];
  for (let p = 1; p < 4; p++) {
    const h = new Float32Array(taps * 2);
    for (let k = -taps; k < taps; k++) {
      const t = k + 1 - p / 4;
      const s = t === 0 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t);
      const w = 0.5 + 0.5 * Math.cos((Math.PI * t) / taps);
      h[k + taps] = s * w;
    }
    phases.push(h);
  }
  let peak = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
  }
  // only inspect neighbourhoods that could beat the sample peak
  const thresh = peak * 0.7;
  for (let i = taps; i < x.length - taps; i++) {
    if (Math.abs(x[i]) < thresh && Math.abs(x[i + 1]) < thresh) continue;
    for (const h of phases) {
      let acc = 0;
      for (let k = -taps; k < taps; k++) acc += x[i + 1 + k] * h[taps - 1 - k];
      const a = Math.abs(acc);
      if (a > peak) peak = a;
    }
  }
  return peak;
}

/**
 * Click detector: a sample-to-sample jump far larger than everything around it (a gain or waveform
 * discontinuity). A jump counts when it is above -50 dBFS and more than 8x the RMS jump size of the
 * surrounding 6 ms (excluding its own two neighbours).
 */
export function countSpikes(x: Float32Array, fs: number): number {
  const w = Math.floor(fs * 0.003);
  const n = x.length;
  const d = new Float32Array(n);
  for (let i = 1; i < n; i++) d[i] = x[i] - x[i - 1];
  const cs = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cs[i + 1] = cs[i] + d[i] * d[i];
  let spikes = 0;
  let last = -1e9;
  for (let i = w + 2; i < n - w - 2; i++) {
    const a = Math.abs(d[i]);
    if (a < 0.00316) continue;
    const around = cs[i - 1] - cs[i - 1 - w] + (cs[i + 2 + w] - cs[i + 2]);
    const rms = Math.sqrt(around / (2 * w));
    if (a > 8 * rms + 1e-9 && i - last > w) {
      spikes++;
      last = i;
    }
  }
  return spikes;
}

export function analyse(chans: Float32Array[], fs: number, windowS = 30): Metrics {
  const n = chans[0].length;
  let sum = 0, mean = 0, peak = 0;
  for (const c of chans) {
    for (let i = 0; i < n; i++) {
      sum += c[i] * c[i];
      mean += c[i];
      const a = Math.abs(c[i]);
      if (a > peak) peak = a;
    }
  }
  const [k1, k2] = kWeight(fs);
  const kw = chans.map((c) => filt(filt(c, k1), k2));
  // 400 ms blocks, 75 % overlap
  const block = Math.floor(fs * 0.4);
  const hop = Math.floor(fs * 0.1);
  const z: number[] = [];
  const pref = kw.map((c) => {
    const p = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) p[i + 1] = p[i] + c[i] * c[i];
    return p;
  });
  for (let s = 0; s + block <= n; s += hop) {
    let e = 0;
    for (const p of pref) e += (p[s + block] - p[s]) / block;
    z.push(e);
  }
  const L = (e: number): number => -0.691 + 10 * Math.log10(Math.max(e, 1e-12));
  const abs = z.filter((e) => L(e) > -70);
  let lufs = -Infinity;
  if (abs.length) {
    const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
    const g = abs.filter((e) => L(e) > rel);
    if (g.length) lufs = L(g.reduce((a, b) => a + b, 0) / g.length);
  }
  const maxM = z.length ? L(Math.max(...z)) : -Infinity;
  const windowsLufs: number[] = [];
  const wn = Math.floor(fs * windowS);
  for (let s = 0; s + wn <= n; s += wn) {
    let e = 0;
    for (const p of pref) e += (p[s + wn] - p[s]) / wn;
    windowsLufs.push(r1(L(e)));
  }
  return {
    seconds: r1(n / fs),
    rmsDb: r1(db(Math.sqrt(sum / (n * chans.length)))),
    peakDb: r1(db(peak)),
    truePeakDb: r1(db(Math.max(...chans.map(truePeak)))),
    lufs: r1(lufs),
    maxMomentaryLufs: r1(maxM),
    maxMomentaryAt: r1((z.indexOf(Math.max(...z)) * hop) / fs),
    dc: mean / (n * chans.length),
    spikes: chans.reduce((a, c) => a + countSpikes(c, fs), 0),
    windowsLufs
  };
}
