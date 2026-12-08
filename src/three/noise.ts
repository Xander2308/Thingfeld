/** Deterministisches Rauschen und Hilfsfunktionen für die Landschaft. */

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

const hash = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Wertrauschen in [-1, 1]. */
export function vnoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1;
}

export function fbm(x: number, z: number, oct = 4): number {
  let a = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    a += amp * vnoise(x * f, z * f);
    f *= 2.03;
    amp *= 0.5;
  }
  return a;
}

/** Gratiges Rauschen für Berge in [0, 1]. */
export function ridged(x: number, z: number, oct = 5): number {
  let a = 0;
  let amp = 0.5;
  let f = 1;
  let w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(vnoise(x * f, z * f));
    n *= n * w;
    w = Math.min(1, n * 2);
    a += n * amp;
    f *= 2.1;
    amp *= 0.5;
  }
  return a;
}

/** Abstand zu einer Strecke und Lage t ∈ [0,1] des Fußpunkts. */
export function segDistT(px: number, pz: number, ax: number, az: number, bx: number, bz: number): [number, number] {
  const abx = bx - ax;
  const abz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / (abx * abx + abz * abz || 1)));
  return [Math.hypot(px - (ax + abx * t), pz - (az + abz * t)), t];
}

export function sdRoundRect(x: number, z: number, hw: number, hd: number, r: number): number {
  const qx = Math.abs(x) - hw + r;
  const qz = Math.abs(z) - hd + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}
