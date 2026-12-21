// ─── Cred: free progression currency ─────────────────────────────────────────
// Earned by playing. Every Rig unlocks with Cred; nothing is behind a paywall
// or a random roll. Losses only cost Cred when you accepted an Overclock.
import type { MatchResult, PlayerId, RigId, Telemetry } from '../engine';

export const CRED = {
  complete: 10,      // any finished match (not when you disconnect)
  winPerStake: 20,   // win: +20 × stakes
  streakStep: 5,     // +5 per win in a row after the first, capped
  streakCap: 25,
  lossPerExtraStake: 10, // loss: −10 × (stakes − 1); a 1x loss costs nothing
} as const;

export interface CredLine { label: string; amount: number }

/** Cred for one match, with the lines shown on the result screen. */
export function credFor(r: MatchResult, me: PlayerId, streakBefore: number): { total: number; lines: CredLine[] } {
  const lines: CredLine[] = [];
  const quit = r.reason === 'disconnect' && r.winner !== me;
  if (!quit) lines.push({ label: 'Match complete', amount: CRED.complete });
  if (r.winner === me) {
    lines.push({ label: `Win at ${r.stakes}x`, amount: CRED.winPerStake * r.stakes });
    const streak = Math.max(1, streakBefore + 1);
    if (streak >= 2) lines.push({ label: `${streak} wins in a row`, amount: Math.min(CRED.streakCap, CRED.streakStep * (streak - 1)) });
  } else if (r.winner !== 'draw' && r.stakes > 1) {
    lines.push({ label: `Overclock loss at ${r.stakes}x`, amount: -CRED.lossPerExtraStake * (r.stakes - 1) });
  } else if (quit) {
    lines.push({ label: 'Disconnected', amount: 0 });
  }
  return { total: lines.reduce((a, l) => a + l.amount, 0), lines };
}

/** What one match contributes to missions and Rig telemetry. */
export interface MatchSummary {
  rig: RigId;
  won: boolean;
  finished: boolean; // false when you disconnected
  stakes: number;
  fuses: number;
  stasis: number;
  detonations: number;
  rewound: boolean;
  offMeta: boolean;
}

export function summarise(r: MatchResult, rig: RigId, t: Telemetry | undefined, offMeta: boolean): MatchSummary {
  return {
    rig, won: r.winner === 'p1', finished: !(r.reason === 'disconnect' && r.winner === 'p2'), stakes: r.stakes,
    fuses: t?.fuses.p1 ?? 0, stasis: t?.stasis.p1 ?? 0, detonations: t?.detonations.p1 ?? 0,
    rewound: r.rewound === 'p1', offMeta,
  };
}
