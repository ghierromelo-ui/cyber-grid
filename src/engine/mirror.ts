// ─── Seat mirror for PvP ──────────────────────────────────────────────────────
// A PvP match is simulated in one canonical seat order (host = p1, guest = p2)
// so both players' engines stay identical. The screen always shows its own
// player as p1, so the guest views the canonical state through this mirror:
// every per-player record, owner and result swaps seats. Mirroring twice gives
// back the original.
import type { GameEvent, MatchResult, MatchState, PlayerId, Telemetry, Tile, TileId, Unit } from './types';

export const swapSeat = (p: PlayerId): PlayerId => (p === 'p1' ? 'p2' : 'p1');
const swapRec = <T>(r: Record<PlayerId, T>): Record<PlayerId, T> => ({ p1: r.p2, p2: r.p1 });
const swapOpt = <T>(p: T): T => (p === 'p1' || p === 'p2' ? (swapSeat(p as PlayerId) as T) : p);

const mirrorUnits = (units: Record<string, Unit>): Record<string, Unit> =>
  Object.fromEntries(Object.entries(units).map(([k, u]) => [k, { ...u, owner: swapSeat(u.owner) }]));

/** IGNITED tiles remember whose fire they are. */
const mirrorTiles = (tiles: Record<TileId, Tile>): Record<TileId, Tile> =>
  Object.fromEntries(Object.entries(tiles).map(([k, t]) => [k, t.state?.owner ? { ...t, state: { ...t.state, owner: swapSeat(t.state.owner) } } : t])) as Record<TileId, Tile>;

function mirrorResult(r: MatchResult): MatchResult {
  return { ...r, winner: swapOpt(r.winner), scores: swapRec(r.scores), tiles: swapRec(r.tiles), ...(r.rewound ? { rewound: swapSeat(r.rewound) } : {}) };
}
function mirrorTelemetry(t: Telemetry): Telemetry {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(t)) out[k] = v && typeof v === 'object' && 'p1' in v && 'p2' in v ? swapRec(v as Record<PlayerId, unknown>) : v;
  return out as unknown as Telemetry;
}

export function mirrorState(s: MatchState): MatchState {
  return {
    ...s,
    lastRaiser: s.lastRaiser && swapSeat(s.lastRaiser),
    pendingRaiseBy: s.pendingRaiseBy && swapSeat(s.pendingRaiseBy),
    units: mirrorUnits(s.units),
    tiles: mirrorTiles(s.tiles),
    players: { p1: { ...s.players.p2, id: 'p1' }, p2: { ...s.players.p1, id: 'p2' } },
    result: s.result && mirrorResult(s.result),
    ...(s.queue ? { queue: s.queue.map((q) => ({ ...q, owner: swapSeat(q.owner) })) } : {}),
    ...(s.priority ? { priority: swapSeat(s.priority) } : {}),
    ...(s.telemetry ? { telemetry: mirrorTelemetry(s.telemetry) } : {}),
  };
}

export function mirrorEvent(e: GameEvent): GameEvent {
  return {
    ...e,
    ...(e.owner ? { owner: swapSeat(e.owner) } : {}),
    ...(e.frame ? { frame: { ...e.frame, units: mirrorUnits(e.frame.units), tiles: mirrorTiles(e.frame.tiles), ...(e.frame.ps ? { ps: swapRec(e.frame.ps) } : {}) } } : {}),
  };
}
