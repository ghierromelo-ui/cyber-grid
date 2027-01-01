// ─── Cred: free progression currency ─────────────────────────────────────────
// Earned by playing. Every Rig unlocks with Cred; nothing is behind a paywall
// or a random roll. Cred is never lost: ranked stakes are paid in Clock-Shards.
import type { MatchResult, PlayerId, RigId, Telemetry } from '../engine';

export const CRED = {
  complete: 10,      // any finished match (not when you Abort)
  winBase: 15,       // win: +15 …
  winPerStake: 5,    // … +5 × stakes (ranked); Sandbox pays the 1x amount
  streakStep: 5,     // +5 per ranked win in a row after the first, capped
  streakCap: 25,
} as const;
/** Flux-Dust (shared upgrade material) per match. */
export const DUST = { complete: 10, winPerStake: 5 } as const;

export type RewardMode = 'ladder' | 'sandbox' | 'breach' | 'port' | 'pvp';
export interface CredLine { label: string; amount: number }

/**
 * Cred for one match. Cred is never lost: the ranked wager is Clock-Shards.
 * Ladder pays by stakes, Sandbox a flat amount, Breach pays node bounties
 * instead (added by the caller) and Port Direct pays nothing.
 */
export function credFor(r: MatchResult, me: PlayerId, streakBefore: number, mode: RewardMode = 'ladder'): { total: number; lines: CredLine[] } {
  const lines: CredLine[] = [];
  if (mode === 'breach' || mode === 'port') return { total: 0, lines };
  const quit = r.reason === 'disconnect' && r.winner !== me;
  if (!quit) lines.push({ label: 'Match complete', amount: CRED.complete });
  if (r.winner === me) {
    const stakes = mode === 'ladder' ? r.stakes : 1;
    lines.push({ label: mode === 'ladder' ? `Win at ${r.stakes}x` : 'Win', amount: CRED.winBase + CRED.winPerStake * stakes });
    const streak = Math.max(1, streakBefore + 1);
    if (mode === 'ladder' && streak >= 2) lines.push({ label: `${streak} wins in a row`, amount: Math.min(CRED.streakCap, CRED.streakStep * (streak - 1)) });
  } else if (quit) lines.push({ label: 'Aborted', amount: 0 });
  return { total: lines.reduce((a, l) => a + l.amount, 0), lines };
}

/** Clock-Shards won or lost (Pulse Ladder only). Abort results already carry the reduced stakes. */
export function shardsFor(r: MatchResult, me: PlayerId, mode: RewardMode): number {
  if (mode !== 'ladder' || r.winner === 'draw') return 0;
  return r.winner === me ? r.stakes : -r.stakes;
}

/** Flux-Dust for one match (Port Direct pays none; Breach adds node bounties on top). */
export function dustFor(r: MatchResult, me: PlayerId, mode: RewardMode): number {
  if (mode === 'port') return 0;
  const quit = r.reason === 'disconnect' && r.winner !== me;
  if (quit) return 0;
  return DUST.complete + (r.winner === me ? DUST.winPerStake * (mode === 'ladder' ? r.stakes : 1) : 0);
}

/** What one match contributes to missions and Rig telemetry. */
export interface MatchSummary {
  rig: RigId;
  won: boolean;
  finished: boolean; // false when you disconnected
  stakes: number;
  /** Stakes from Overclocks alone (1 = never Overclocked). */
  overclock: number;
  fuses: number;
  stasis: number;
  detonations: number;
  rewound: boolean;
  offMeta: boolean;
  /** Battle Hub mode (missions that need a mode). */
  mode?: RewardMode;
  /** Your final Grid Power, and your lead over the Rival (negative when behind). */
  power?: number;
  margin?: number;
  /** Modules you played (ids, repeats kept), your FLUSHes, UNINSTALLs, ZENITH Charges spent, SALVAGE Scrap used. */
  played?: string[];
  flushes?: number;
  uninstalls?: number;
  chargeSpent?: number;
  /** Tiles you set on fire (IGNITED). */
  ignites?: number;
  /** LOBO-13 Iai-Sheath strikes. */
  iaiStrikes?: number;
  /** CRUX-08 Kinetic spent (Glitch-Fist, Rebound-Pulse, FRACTURE-BREAKER). */
  kineticSpent?: number;
  scrapUsed?: number;
  /** Chain-Fuses you landed, by fuse id. */
  fused?: string[];
  /** The Rival's Rig, and the Rig Mastery XP this match earned (0 when the Rig has no track). */
  rival?: RigId;
  masteryXp?: number;
}

export function summarise(r: MatchResult, rig: RigId, t: Telemetry | undefined, offMeta: boolean, mode?: RewardMode,
  extra: Pick<MatchSummary, 'played' | 'rival' | 'masteryXp'> = {}): MatchSummary {
  return {
    ...extra,
    flushes: t?.flush?.p1 ?? 0, uninstalls: t?.uninstall?.p1 ?? 0, chargeSpent: t?.chargeSpent?.p1 ?? 0, ignites: t?.ignites?.p1 ?? 0, iaiStrikes: t?.iai?.p1 ?? 0, kineticSpent: t?.kineticSpent?.p1 ?? 0,
    scrapUsed: t?.scrapConsumed?.p1 ?? 0, fused: t?.fused?.p1 ?? [],
    mode, power: r.scores.p1, margin: r.scores.p1 - r.scores.p2,
    rig, won: r.winner === 'p1', finished: !(r.reason === 'disconnect' && r.winner === 'p2'), stakes: r.stakes, overclock: r.overclock ?? r.stakes,
    fuses: t?.fuses.p1 ?? 0, stasis: t?.stasis.p1 ?? 0, detonations: t?.detonations.p1 ?? 0,
    rewound: r.rewound === 'p1', offMeta,
  };
}
