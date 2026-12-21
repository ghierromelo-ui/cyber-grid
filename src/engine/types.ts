// ─── Core types for the Cyber-Grid rules engine ───────────────────────────────
// The engine is pure TypeScript: no DOM, no Date, no Math.random.
// Everything random goes through the seeded RNG stored in MatchState, so the
// same inputs always produce the same outputs (needed for a server-authoritative
// PvP server in Phase 2 and for replays).

export type TileId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type PlayerId = 'p1' | 'p2';
export type RigId = 'striker' | 'aegis';
export type Tag = 'blade' | 'volt' | 'cryo' | 'pulse';
export type Keyword = 'indestructible' | 'undebuffable';

export type RevealEffect =
  | 'arc' | 'cryo' | 'drain' | 'scout' | 'virus' | 'ocmod' | 'emp' | 'laser';
export type OngoingEffect =
  | 'edge' | 'lance' | 'volt' | 'barrier' | 'glitch' | 'hydro' | 'wall' | 'mirror' | 'giga';
export type FuseEffect = 'omni' | 'zero' | 'rail';

export interface ModuleDef {
  id: string;
  name: string;
  cost: number;
  power: number;
  rig: RigId | null; // null = neutral
  tags: Tag[];
  fusePiece: boolean;
  onReveal?: RevealEffect;
  ongoing?: OngoingEffect;
  text: string;
}

export interface FuseDef {
  id: string;
  name: string;
  pieces: [string, string, string];
  power: number;
  rig: RigId | null;
  keywords: Keyword[];
  onFuse: FuseEffect;
  text: string;
}

export interface RigDef {
  id: RigId;
  name: string;
  style: string;
  passiveName: string;
  passiveText: string;
  signature: [string, string, string, string];
}

/** A card in a deck or hand. Phase 2: add serial number, finish, etc. */
export interface Card {
  uid: string;
  defId: string;
}

export interface PowerMod {
  amount: number;
  source: string; // human-readable source name
}

/** A Module or fused unit on the board. */
export interface Unit {
  uid: string;
  defId: string; // ModuleDef.id or FuseDef.id
  kind: 'module' | 'fuse';
  owner: PlayerId;
  tile: TileId;
  placedTurn: number;
  permMods: PowerMod[]; // On-Reveal / On-Fuse deltas; persist for the match
  ongoingDisabled: boolean; // EMP-Pulse
}

export interface Tile {
  id: TileId;
  unit: string | null; // Unit uid
  lockedOnTurn: number | null; // Cryo-Spike lock (turn during which nobody may play here)
}

export interface Play {
  cardUid: string;
  tile: TileId;
  target?: TileId; // Cryo-Spike lock choice
}

export interface PlayerState {
  id: PlayerId;
  rig: RigId;
  deck: Card[];
  hand: Card[];
  discard: Card[];
  bandwidth: number;
  bonusBandwidthNext: number;
  extraDrawNext: number;
}

export interface MatchResult {
  winner: PlayerId | 'draw';
  reason: 'score' | 'disconnect';
  scores: Record<PlayerId, number>;
  tiles: Record<PlayerId, number>;
  stakes: number;
}

export interface MatchState {
  rng: number; // RNG state
  uidCounter: number;
  turn: number; // 1..5
  phase: 'planning' | 'overclock-response' | 'ended';
  stakes: 1 | 2 | 4;
  lastRaiser: PlayerId | null;
  pendingRaiseBy: PlayerId | null;
  tiles: Record<TileId, Tile>;
  units: Record<string, Unit>;
  players: Record<PlayerId, PlayerState>;
  result: MatchResult | null;
}

/** Visual/log events emitted by resolveTurn; the UI replays them as animation frames. */
export interface GameEvent {
  kind:
    | 'step' | 'place' | 'collide' | 'bounce' | 'reveal' | 'buff' | 'debuff'
    | 'blocked' | 'lock' | 'disable' | 'fuse' | 'destroy' | 'info';
  text: string;
  tiles: TileId[];
  owner?: PlayerId;
  /** Board after this event (units + tiles), for frame-by-frame playback. */
  frame?: { units: Record<string, Unit>; tiles: Record<TileId, Tile> };
}

export const TILES: TileId[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const MIDDLE_ROW: TileId[] = [4, 5, 6];
export const LINES: [TileId, TileId, TileId][] = [
  [1, 2, 3], [4, 5, 6], [7, 8, 9],
  [1, 4, 7], [2, 5, 8], [3, 6, 9],
  [1, 5, 9], [3, 5, 7],
];
export const MAX_TURNS = 5;
export const OPENING_HAND = 4;
