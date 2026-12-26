// ─── Fuse watch: how often each fused card wins the match it lands in ────────
// Tallied per Rig and fuse in every player's profile (both seats: the player
// and the Rival bot), and in the balance report from bot-vs-bot matches.
// WATCH names the pairs to keep an eye on and the win rate that needs a look.
import type { PlayerId, RigId, Telemetry } from '../engine';

export interface FuseStat { n: number; won: number }
export type FuseStats = Record<string, FuseStat>;

/** AEGIS-09's RAIL-BEAM after the 12-Power change: 75% in the balance report (148 matches). */
export const WATCH = [{ rig: 'aegis' as RigId, fuse: 'rail-beam', limit: 0.88, simulated: 0.75 }];
export const fuseKey = (rig: RigId, fuse: string) => `${rig}:${fuse}`;

/** Add one finished match: each fuse a side landed counts once, and as won if that side won. */
export function tallyFuses(stats: FuseStats | undefined, tel: Telemetry | undefined, rigs: Record<PlayerId, RigId>, winner: PlayerId | 'draw'): FuseStats {
  const out: FuseStats = { ...(stats ?? {}) };
  for (const p of ['p1', 'p2'] as PlayerId[]) {
    for (const f of new Set(tel?.fused?.[p] ?? [])) {
      const k = fuseKey(rigs[p], f);
      const cur = out[k] ?? { n: 0, won: 0 };
      out[k] = { n: cur.n + 1, won: cur.won + (winner === p ? 1 : 0) };
    }
  }
  return out;
}

/** Watch status: needs at least `min` matches before it can raise a flag. */
export function watchStatus(stats: FuseStats | undefined, min = 30) {
  return WATCH.map((w) => {
    const s = stats?.[fuseKey(w.rig, w.fuse)] ?? { n: 0, won: 0 };
    const rate = s.n ? s.won / s.n : null;
    return { ...w, ...s, rate, flag: rate !== null && s.n >= min && rate > w.limit };
  });
}
