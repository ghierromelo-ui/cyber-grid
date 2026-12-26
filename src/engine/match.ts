// ─── Match setup, validation and the Overclock stakes flow ────────────────────
import { countPassive } from './passives';
import { isLocked } from './board';
import { RIGS, moduleDef, NEUTRAL_IDS, neutralSlots } from './content';
import { shuffle } from './rng';
import { overclockStakes, scores, tileCounts } from './power';
import type { Card, MatchRules, MatchState, Play, PlayerId, RigId, Stakes, Tile, TileId } from './types';
import { HAND_LIMIT, MAX_STAKES, TILES } from './types';

export interface Loadout { rig: RigId; neutrals: string[] } // neutral ids, copies allowed up to each card's copyCap

export function validateLoadout(l: Loadout): string | null {
  const slots = neutralSlots(l.rig);
  if (l.neutrals.some((id) => !NEUTRAL_IDS.includes(id))) return 'Only neutral Modules can fill the open slots.';
  if (l.neutrals.length !== slots) return `Pick exactly ${slots} neutral Modules.`;
  const counts = new Map<string, number>();
  for (const id of l.neutrals) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    const cap = moduleDef(id).copyCap;
    if (n > cap) return `${moduleDef(id).name}: at most ${cap} ${cap === 1 ? 'copy' : 'copies'}.`;
  }
  return null;
}

export function deckList(l: Loadout): string[] {
  return [...RIGS[l.rig].signature, ...l.neutrals];
}

/**
 * fixedOrder: exact deck order per player (tutorials); otherwise decks are shuffled.
 * playableOpener: make sure each opening hand holds a card that player can afford on turn 1
 * (the cheapest card in the deck swaps in, no extra randomness). Replays from v5 on use it.
 */
export function createMatch(seed: number, p1: Loadout, p2: Loadout, fixedOrder?: Record<PlayerId, string[]>, rules?: MatchRules, playableOpener = false): MatchState {
  const tiles = Object.fromEntries(TILES.map((id) => [id, { id, unit: null, lockedOnTurn: null } as Tile])) as Record<TileId, Tile>;
  const s: MatchState = {
    rng: seed >>> 0, uidCounter: 0, turn: 1, phase: 'planning', stakes: 1, lastRaiser: null, pendingRaiseBy: null,
    tiles, units: {}, result: null, queue: [], ...(rules && Object.keys(rules).length ? { rules: { ...rules } } : {}),
    telemetry: { fuses: { p1: 0, p2: 0 }, rewinds: { p1: 0, p2: 0 }, stasis: { p1: 0, p2: 0 }, detonations: { p1: 0, p2: 0 } },
    players: {
      p1: { id: 'p1', rig: p1.rig, deck: [], hand: [], discard: [], bandwidth: 1, bonusBandwidthNext: 0, extraDrawNext: 0, lastPlaced: [] },
      p2: { id: 'p2', rig: p2.rig, deck: [], hand: [], discard: [], bandwidth: 1, bonusBandwidthNext: 0, extraDrawNext: 0, lastPlaced: [] },
    },
  };
  for (const [p, l] of [['p1', p1], ['p2', p2]] as [PlayerId, Loadout][]) {
    const list = fixedOrder?.[p] ?? deckList(l);
    const cards: Card[] = list.map((defId, i) => ({ uid: `${p}c${i}`, defId }));
    s.players[p].deck = fixedOrder ? cards : shuffle(s, cards);
    const handN = RIGS[s.players[p].rig].openingHand + clampBonus(rules?.handBonus);
    const bw = RIGS[s.players[p].rig].baseBandwidth + clampBonus(rules?.bandwidthBonus);
    if (playableOpener && !fixedOrder) ensurePlayable(s.players[p].deck, handN, bw);
    drawCards(s, p, handN);
    s.players[p].bandwidth = bw;
  }
  return s;
}

/** If none of the first `n` cards costs `bw` or less, swap the cheapest later card into the last hand slot. */
function ensurePlayable(deck: Card[], n: number, bw: number) {
  const cost = (c: Card) => moduleDef(c.defId).cost;
  if (deck.slice(0, n).some((c) => cost(c) <= bw)) return;
  let best = -1;
  for (let i = n; i < deck.length; i++) if (cost(deck[i]) <= bw && (best < 0 || cost(deck[i]) < cost(deck[best]))) best = i;
  if (best < 0) return;
  const k = Math.min(n, deck.length) - 1;
  [deck[k], deck[best]] = [deck[best], deck[k]];
}

const clampBonus = (n?: number) => Math.max(0, Math.min(2, Math.floor(n ?? 0)));
/** Extra Bandwidth per turn from custom rules. */
export const bandwidthBonus = (s: MatchState) => clampBonus(s.rules?.bandwidthBonus);

export function drawCards(s: MatchState, p: PlayerId, n: number) {
  const ps = s.players[p];
  const limit = HAND_LIMIT;
  for (let i = 0; i < n && ps.deck.length; i++) {
    if (ps.hand.length >= limit) { countPassive(s, p, 'stat.handLimit'); break; }
    ps.hand.push(ps.deck.shift()!);
  }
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
  return s.phase === 'planning' && s.rules?.overclock !== false && s.stakes < MAX_STAKES && s.lastRaiser !== p;
}

export function overclock(s: MatchState, p: PlayerId): MatchState {
  if (!canOverclock(s, p)) return s;
  return { ...s, phase: 'overclock-response', pendingRaiseBy: p };
}

/** The non-raising player answers. accept → stakes double; decline → they Abort at the reduced stakes. */
export function answerOverclock(s: MatchState, accept: boolean): MatchState {
  if (s.phase !== 'overclock-response' || !s.pendingRaiseBy) return s;
  const raiser = s.pendingRaiseBy;
  if (accept) return { ...s, phase: 'planning', stakes: (s.stakes * 2) as Stakes, lastRaiser: raiser, pendingRaiseBy: null };
  return disconnect({ ...s, pendingRaiseBy: null }, raiser === 'p1' ? 'p2' : 'p1');
}

/** Stakes an Abort would cost now: the final-turn double is not charged, so retreating always costs less than losing. */
export const abortStakes = (s: MatchState): Stakes => overclockStakes(s) as Stakes;

/** Abort (voluntary retreat): the quitter loses at the reduced stakes (see abortStakes). */
export function disconnect(s: MatchState, quitter: PlayerId): MatchState {
  const winner: PlayerId = quitter === 'p1' ? 'p2' : 'p1';
  return {
    ...s, phase: 'ended', pendingRaiseBy: null,
    result: { winner, reason: 'disconnect', scores: scores(s), tiles: tileCounts(s), stakes: abortStakes(s), overclock: overclockStakes(s) },
  };
}
