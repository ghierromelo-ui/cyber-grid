// ─── Rig passives: one switch per clause ─────────────────────────────────────
// Every clause is always on in the game. The passive audit (npm run passives)
// turns one clause off at a time to measure how much it is worth, so no part
// of a passive is dead text.
import type { MatchState, PlayerId, RigId } from './types';

export const PASSIVE_CLAUSES = {
  striker: ['refund', 'finalBoost'],
  aegis: ['firstBlock', 'intact'],
  chrono: ['timeLink', 'rewind'],
  salvage: ['freeUninstall', 'charges', 'surge'],
  zenith: ['bank', 'focus'],
  torch: ['immune', 'afterburn'],
  lobo: ['mark', 'hunt'],
  crux: ['kinetic'],
} as const satisfies Record<RigId, readonly string[]>;
export type PassiveClause = { [R in RigId]: `${R}.${(typeof PASSIVE_CLAUSES)[R][number]}` }[RigId];

const off = new Set<PassiveClause>();
/** Audit only: switch a clause off (or back on). */
export function setPassiveClause(c: PassiveClause, on: boolean) { if (on) off.delete(c); else off.add(c); }

/** Does player p's Rig have this live passive clause? */
export function hasPassive(s: MatchState, p: PlayerId, c: PassiveClause) {
  return s.players[p].rig === c.slice(0, c.indexOf('.')) && !off.has(c);
}

/** Telemetry: a Rig passive clause did something for player p. */
export function countPassive(s: MatchState, p: PlayerId, clause: string) {
  if (!s.telemetry) return;
  s.telemetry.passive ??= { p1: {}, p2: {} };
  s.telemetry.passive[p][clause] = (s.telemetry.passive[p][clause] ?? 0) + 1;
}
