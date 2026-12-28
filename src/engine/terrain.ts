// ─── IGNITED terrain (TORCH-23 and the terrain neutrals) ──────────────────────
// Pure helpers on a MatchState's tiles. resolve.ts wraps them with the events
// players see; tests and the AI can call them directly.
import type { FuseDef, MatchState, PlayerId, TileId } from './types';
import { FUSE_SHAPES, IGNITE_TURNS, LINES, MAX_IGNITED, TILES } from './types';

export const isIgnited = (s: MatchState, t: TileId) => s.tiles[t].state?.kind === 'ignited';

/** Every IGNITED tile, oldest first (the order the 4-tile cap puts them out in). */
export const ignitedTiles = (s: MatchState): TileId[] =>
  TILES.filter((t) => isIgnited(s, t)).sort((a, b) => (s.tiles[a].state!.seq ?? 0) - (s.tiles[b].state!.seq ?? 0) || a - b);

/**
 * Light one tile for IGNITE_TURNS end-of-turn ticks. Re-lighting a burning tile refreshes its timer and moves it
 * to the back of the queue without adding to the count. Lighting a 5th puts out the oldest first.
 * Returns the tile that went out to make room, if any.
 */
export function lightTile(s: MatchState, t: TileId, by: string, owner: PlayerId): TileId | null {
  let out: TileId | null = null;
  if (!isIgnited(s, t)) {
    const live = ignitedTiles(s);
    if (live.length >= MAX_IGNITED) { out = live[0]; delete s.tiles[out].state; }
  }
  s.igniteSeq = (s.igniteSeq ?? 0) + 1;
  s.tiles[t].state = { kind: 'ignited', until: s.turn + IGNITE_TURNS - 1, by, owner, turns: IGNITE_TURNS, seq: s.igniteSeq };
  return out;
}

/** Put out the IGNITED tiles among `tiles`. Returns exactly how many went out. */
export function extinguishTiles(s: MatchState, tiles: TileId[]): number {
  let n = 0;
  for (const t of new Set(tiles)) if (isIgnited(s, t)) { delete s.tiles[t].state; n++; }
  return n;
}

/** Can this Chain-Fuse form in this shape? SUPERNOVA-DRIVE needs a straight line. */
export const fuseFits = (f: FuseDef, shape: readonly TileId[]) => f.shape !== 'line' || LINES.some((l) => l === shape);
/** Shapes a fuse can form in. */
export const shapesOf = (f: FuseDef) => (f.shape === 'line' ? LINES : FUSE_SHAPES);
