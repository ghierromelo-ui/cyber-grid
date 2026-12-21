// ─── Match setup, validation and the Overclock stakes flow ────────────────────
import { isLocked } from './board';
import { RIGS, moduleDef, NEUTRAL_IDS } from './content';
import { shuffle } from './rng';
import { scores, tileCounts } from './power';
import type { Card, MatchState, Play, PlayerId, RigId, Tile, TileId } from './types';
import { OPENING_HAND, TILES } from './types';

export interface Loadout { rig: RigId; neutrals: string[] } // 8 neutral ids

export function validateLoadout(l: Loadout): string | null {
  if (l.neutrals.length !== 8) return 'Pick exactly 8 neutral Modules.';
  if (new Set(l.neutrals).size !== 8) return 'Each Module can only be picked once.';
  if (l.neutrals.some((id) => !NEUTRAL_IDS.includes(id))) return 'Only neutral Modules can fill the open slots.';
  return null;
}

export function deckList(l: Loadout): string[] {
  return [...RIGS[l.rig].signature, ...l.neutrals];
}

/** fixedOrder: exact deck order per player (tutorials); otherwise decks are shuffled. */
export function createMatch(seed: number, p1: Loadout, p2: Loadout, fixedOrder?: Record<PlayerId, string[]>): MatchState {
  const tiles = Object.fromEntries(TILES.map((id) => [id, { id, unit: null, lockedOnTurn: null } as Tile])) as Record<TileId, Tile>;
  const s: MatchState = {
    rng: seed >>> 0, uidCounter: 0, turn: 1, phase: 'planning', stakes: 1, lastRaiser: null, pendingRaiseBy: null,
    tiles, units: {}, result: null,
    players: {
      p1: { id: 'p1', rig: p1.rig, deck: [], hand: [], discard: [], bandwidth: 1, bonusBandwidthNext: 0, extraDrawNext: 0 },
      p2: { id: 'p2', rig: p2.rig, deck: [], hand: [], discard: [], bandwidth: 1, bonusBandwidthNext: 0, extraDrawNext: 0 },
    },
  };
  for (const [p, l] of [['p1', p1], ['p2', p2]] as [PlayerId, Loadout][]) {
    const list = fixedOrder?.[p] ?? deckList(l);
    const cards: Card[] = list.map((defId, i) => ({ uid: `${p}c${i}`, defId }));
    s.players[p].deck = fixedOrder ? cards : shuffle(s, cards);
    drawCards(s, p, OPENING_HAND);
  }
  return s;
}

export function drawCards(s: MatchState, p: PlayerId, n: number) {
  const ps = s.players[p];
  for (let i = 0; i < n && ps.deck.length; i++) ps.hand.push(ps.deck.shift()!);
}

/** Returns an error string, or null if the set of plays is legal this turn. */
export function validatePlays(s: MatchState, p: PlayerId, plays: Play[]): string | null {
  if (s.phase !== 'planning') return 'Not in planning phase.';
  const ps = s.players[p];
  let cost = 0;
  const tiles = new Set<TileId>();
  for (const pl of plays) {
    const c = ps.hand.find((h) => h.uid === pl.cardUid);
    if (!c) return 'Card not in hand.';
    if (s.tiles[pl.tile].unit) return `Tile ${pl.tile} is occupied.`;
    if (isLocked(s, pl.tile)) return `Tile ${pl.tile} is frozen.`;
    if (tiles.has(pl.tile)) return `You already queued a Module on tile ${pl.tile}.`;
    tiles.add(pl.tile);
    cost += moduleDef(c.defId).cost;
  }
  if (new Set(plays.map((x) => x.cardUid)).size !== plays.length) return 'Duplicate card.';
  if (cost > ps.bandwidth) return 'Not enough Bandwidth.';
  return null;
}

export function playCost(s: MatchState, p: PlayerId, plays: Play[]) {
  return plays.reduce((a, pl) => a + moduleDef(s.players[p].hand.find((h) => h.uid === pl.cardUid)!.defId).cost, 0);
}

// ── Overclock: doubling-cube rules ──
export function canOverclock(s: MatchState, p: PlayerId) {
  return s.phase === 'planning' && s.stakes < 4 && s.lastRaiser !== p;
}

export function overclock(s: MatchState, p: PlayerId): MatchState {
  if (!canOverclock(s, p)) return s;
  return { ...s, phase: 'overclock-response', pendingRaiseBy: p };
}

/** The non-raising player answers. accept → stakes double; decline → they Disconnect at the old stakes. */
export function answerOverclock(s: MatchState, accept: boolean): MatchState {
  if (s.phase !== 'overclock-response' || !s.pendingRaiseBy) return s;
  const raiser = s.pendingRaiseBy;
  if (accept) return { ...s, phase: 'planning', stakes: (s.stakes * 2) as 2 | 4, lastRaiser: raiser, pendingRaiseBy: null };
  return disconnect({ ...s, pendingRaiseBy: null }, raiser === 'p1' ? 'p2' : 'p1');
}

/** Voluntary retreat: the quitter loses at the current stakes. */
export function disconnect(s: MatchState, quitter: PlayerId): MatchState {
  const winner: PlayerId = quitter === 'p1' ? 'p2' : 'p1';
  return {
    ...s, phase: 'ended', pendingRaiseBy: null,
    result: { winner, reason: 'disconnect', scores: scores(s), tiles: tileCounts(s), stakes: s.stakes },
  };
}
