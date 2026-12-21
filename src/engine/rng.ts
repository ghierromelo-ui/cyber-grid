// Mulberry32: tiny, fast, deterministic. State is a single uint32 kept in MatchState.
export function next(state: number): [number, number] {
  let t = (state + 0x6d2b79f5) >>> 0;
  let r = Math.imul(t ^ (t >>> 15), t | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return [((r ^ (r >>> 14)) >>> 0) / 4294967296, t];
}

/** Random integer in [0, n) using and advancing the match RNG. */
export function rollInt(s: { rng: number }, n: number): number {
  const [v, ns] = next(s.rng);
  s.rng = ns;
  return Math.floor(v * n);
}

export function shuffle<T>(s: { rng: number }, arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rollInt(s, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
