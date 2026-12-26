export function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Mulberry32 fast deterministic PRNG for reproducible interactive simulations. */
export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalPdf(z: number, mu = 0, sd = 1): number {
  const u = (z - mu) / sd;
  return Math.exp(-0.5 * u * u) / (sd * Math.sqrt(2 * Math.PI));
}

/** Error function approximation (Abramowitz & Stegun 7.1.26, max err ~1.5e-7). */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly =
    (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  return sign * (1 - poly * Math.exp(-ax * ax));
}

export function normalCdf(z: number, mu = 0, sd = 1): number {
  return 0.5 * (1 + erf((z - mu) / (sd * Math.SQRT2)));
}

export function createLogFactorialTable(maxN: number): Float64Array {
  const out = new Float64Array(maxN + 1);
  for (let i = 1; i <= maxN; i++) {
    out[i] = out[i - 1] + Math.log(i);
  }
  return out;
}

/** Discrete linear ("open") convolution of two probability vectors. */
export function discreteConvolve(a: ArrayLike<number>, b: ArrayLike<number>): Float64Array {
  const out = new Float64Array(a.length + b.length - 1);
  for (let i = 0; i < a.length; i++) {
    const ai = a[i];
    if (ai === 0) continue;
    for (let j = 0; j < b.length; j++) {
      out[i + j] += ai * b[j];
    }
  }
  return out;
}

/** Centered continuous grid convolution normalized to unit area. */
export function convolveCenteredGrid(
  f: Float64Array,
  g: Float64Array,
  dx: number,
): Float64Array {
  const m = f.length;
  const center = Math.floor((m - 1) / 2);
  const out = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const fi = f[i] * dx;
    if (fi < 1e-9) continue;
    const base = i - center;
    for (let j = 0; j < m; j++) {
      const k = base + j;
      if (k >= 0 && k < m) out[k] += fi * g[j];
    }
  }
  return normalizeDensity(out, dx);
}

export function normalizeDensity(arr: Float64Array, dx: number): Float64Array {
  let area = 0;
  for (let i = 0; i < arr.length; i++) area += arr[i] * dx;
  const out = new Float64Array(arr.length);
  if (area <= 0) return out;
  for (let i = 0; i < arr.length; i++) out[i] = arr[i] / area;
  return out;
}

export function sampleLinear(arr: Float64Array, x: number, halfSpan: number, dx: number): number {
  const pos = (x + halfSpan) / dx;
  if (pos < 0 || pos >= arr.length - 1) return 0;
  const idx = Math.floor(pos);
  const frac = pos - idx;
  return arr[idx] * (1 - frac) + arr[idx + 1] * frac;
}

export function standardNormalSample(rng: () => number = Math.random): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
