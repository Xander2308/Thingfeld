/** mulberry32: deterministischer Zufall, Zustand = Seed. */
function step(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, next];
}

export function nextInt(seed: number, maxExclusive: number): [number, number] {
  const [v, next] = step(seed);
  return [Math.floor(v * maxExclusive), next];
}

export function shuffle<T>(arr: T[], seed: number): [T[], number] {
  const out = [...arr];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    const [j, n] = nextInt(s, i + 1);
    s = n;
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [out, s];
}
