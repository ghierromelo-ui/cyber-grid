import type { MatchState, PlayerId, TileId, Unit } from './types';

const ADJ: Record<TileId, TileId[]> = {
  1: [2, 4], 2: [1, 3, 5], 3: [2, 6],
  4: [1, 5, 7], 5: [2, 4, 6, 8], 6: [3, 5, 9],
  7: [4, 8], 8: [5, 7, 9], 9: [6, 8],
};

export const adjacent = (t: TileId): TileId[] => ADJ[t];
const DIAG: Record<TileId, TileId[]> = { 1: [5], 2: [4, 6], 3: [5], 4: [2, 8], 5: [1, 3, 7, 9], 6: [2, 8], 7: [5], 8: [4, 6], 9: [5] };
/** Tiles touching this one corner to corner (LOBO-13: Cross-Fang, Iai-Sheath's blink). */
export const diagonalAdjacent = (t: TileId): TileId[] => DIAG[t];
export const column = (t: TileId) => ((t - 1) % 3) as 0 | 1 | 2;
export const row = (t: TileId) => Math.floor((t - 1) / 3) as 0 | 1 | 2;
/** Laser-Turret target: point mirror through the centre. Tile 5 has none. */
export const mirrorTile = (t: TileId): TileId | null => (t === 5 ? null : ((10 - t) as TileId));
export const opponent = (p: PlayerId): PlayerId => (p === 'p1' ? 'p2' : 'p1');

export function unitAt(s: MatchState, t: TileId): Unit | null {
  const uid = s.tiles[t].unit;
  return uid ? s.units[uid] : null;
}

export function neighbours(s: MatchState, u: Unit): Unit[] {
  return adjacent(u.tile).map((t) => unitAt(s, t)).filter((x): x is Unit => !!x);
}

export const friendlyNeighbours = (s: MatchState, u: Unit) => neighbours(s, u).filter((n) => n.owner === u.owner);
export const enemyNeighbours = (s: MatchState, u: Unit) => neighbours(s, u).filter((n) => n.owner !== u.owner);

export function emptyAdjacent(s: MatchState, t: TileId): TileId[] {
  return adjacent(t).filter((a) => !s.tiles[a].unit);
}

export const unitsOf = (s: MatchState, p: PlayerId) => Object.values(s.units).filter((u) => u.owner === p);

export function isLocked(s: MatchState, t: TileId) {
  return s.tiles[t].lockedOnTurn === s.turn;
}
