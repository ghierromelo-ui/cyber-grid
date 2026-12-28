// ─── Match setup, validation and the Overclock stakes flow ────────────────────
import { countPassive, hasPassive } from './passives';
import { isLocked } from './board';
import { RIGS, moduleDef, NEUTRAL_IDS, neutralSlots } from './content';
import { shuffle } from './rng';
import { overclockStakes, scores, tileCounts } from './power';
import type { Card, MatchRules, MatchState, Play, PlayerId, RigId, Stakes, Tile, TileId } from './types';
import { FLUSH_COST, HAND_LIMIT, LEGACY_TURNS, MAX_COPIES_PER_DECK, MAX_SCRAP_CHARGES, MAX_STAKES, MAX_TURNS, TILES, UNINSTALL_COST } from './types';
import { cardCost, crownHolder, inStasis, ongoingOf } from './power';
import { unitAt } from './board';

export interface Loadout { rig: RigId; neutrals: string[] } // neutral ids, one copy each (MAX_COPIES_PER_DECK)

/** Copies of a card a deck may hold. */
export const copyLimit = (id: string) => Math.min(moduleDef(id).copyCap, MAX_COPIES_PER_DECK);
/** Old saves allowed 2 copies: keep the first copy of each, then fill the open slots from the Rig's preset. */
export function normalizeNeutrals(rig: RigId, neutrals: string[], preset: string[]): string[] {
  const out: string[] = [];
  for (const id of neutrals) if (NEUTRAL_IDS.includes(id) && out.filter((x) => x === id).length < copyLimit(id)) out.push(id);
  for (const id of preset) if (out.length < neutralSlots(rig) && !out.includes(id)) out.push(id);
  return out.slice(0, neutralSlots(rig));
}

export function validateLoadout(l: Loadout): string | null {
  const slots = neutralSlots(l.rig);
  if (l.neutrals.some((id) => !NEUTRAL_IDS.includes(id))) return 'Only neutral Modules can fill the open slots.';
  if (l.neutrals.length !== slots) return `Pick exactly ${slots} neutral Modules.`;
  const counts = new Map<string, number>();
  for (const id of l.neutrals) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    const cap = copyLimit(id);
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
export interface MatchOptions {
  /** Turns in the match (default MAX_TURNS). Replays before v6 and the tutorial use 5. */
  turns?: number;
  /** Depth Engine v2 rules: priority order and tile states (default on; replays before v7 turn it off). */
  depth?: boolean;
}
export function createMatch(seed: number, p1: Loadout, p2: Loadout, fixedOrder?: Record<PlayerId, string[]>, rules?: MatchRules, playableOpener = false, opts: MatchOptions = {}): MatchState {
  const tiles = Object.fromEntries(TILES.map((id) => [id, { id, unit: null, lockedOnTurn: null } as Tile])) as Record<TileId, Tile>;
  const s: MatchState = {
    rng: seed >>> 0, uidCounter: 0, turn: 1, ...((opts.turns ?? MAX_TURNS) !== LEGACY_TURNS ? { maxTurns: opts.turns ?? MAX_TURNS } : {}), phase: 'planning', stakes: 1, lastRaiser: null, pendingRaiseBy: null,
    tiles, units: {}, result: null, queue: [], ...(rules && Object.keys(rules).length ? { rules: { ...rules } } : {}), ...(opts.depth !== false ? { depth: 2 as const } : {}),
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
  if (s.depth) s.priority = crownHolder(s);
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
  const limit = handLimit(s, p);
  for (let i = 0; i < n && ps.deck.length; i++) {
    if (ps.hand.length >= limit) { countPassive(s, p, 'stat.handLimit'); break; }
    ps.hand.push(ps.deck.shift()!);
  }
}

export const handLimit = (s: MatchState, p: PlayerId) => RIGS[s.players[p].rig].handLimit ?? HAND_LIMIT;

// ── FLUSH and UNINSTALL: planning actions for every Rig (fully deterministic) ──
/** Bandwidth the next FLUSH costs this player (the first of the match is free; DEAD-SECTOR always costs 1). */
export function flushCost(s: MatchState, p: PlayerId, cardUid?: string): number {
  const c = cardUid ? s.players[p].hand.find((h) => h.uid === cardUid) : undefined;
  if (c && moduleDef(c.defId).token) return FLUSH_COST;
  return s.players[p].freeFlushUsed ? FLUSH_COST : 0;
}
/** Why this FLUSH is not allowed now, or null. `spent`: Bandwidth already committed this turn. */
export function canFlush(s: MatchState, p: PlayerId, cardUid: string, spent = 0): string | null {
  const ps = s.players[p];
  if (s.phase !== 'planning') return 'Only while planning.';
  if (ps.flushTurn === s.turn) return 'One FLUSH per turn.';
  const c = ps.hand.find((h) => h.uid === cardUid);
  if (!c) return 'That card is not in your hand.';
  if (!ps.deck.length && !moduleDef(c.defId).token) return 'Your deck is empty.';
  if (flushCost(s, p, cardUid) + spent > ps.bandwidth) return 'Not enough Bandwidth.';
  return null;
}
/**
 * FLUSH: the card goes to the bottom of your deck (a DEAD-SECTOR is deleted instead), then you draw the top card.
 * Happens at once during planning: it only touches your own hidden hand and deck. Returns a new state.
 */
export function flushCard(input: MatchState, p: PlayerId, cardUid: string, spent = 0): MatchState {
  if (canFlush(input, p, cardUid, spent)) return input;
  const s: MatchState = JSON.parse(JSON.stringify(input));
  const ps = s.players[p];
  const cost = flushCost(s, p, cardUid);
  const i = ps.hand.findIndex((h) => h.uid === cardUid);
  const [card] = ps.hand.splice(i, 1);
  if (!moduleDef(card.defId).token) ps.deck.push(card);
  if (ps.deck.length) ps.hand.push(ps.deck.shift()!);
  if (cost === 0) ps.freeFlushUsed = true;
  ps.bandwidth -= cost;
  ps.flushTurn = s.turn;
  noteCycle(s, p, 'flush', card);
  return s;
}
/** Shared by FLUSH, UNINSTALL and the Modules that do the same: counters and SALVAGE-04's Scrap Charges. */
export function noteCycle(s: MatchState, p: PlayerId, kind: 'flush' | 'uninstall', flushed?: Card) {
  const ps = s.players[p];
  // The Scrap Heap is open information: FLUSHed cards are logged too (UNINSTALLs are added where they leave the grid).
  if (flushed) (ps.scrapHeap ??= []).push({ uid: `f${flushed.uid}`, defId: flushed.defId, via: 'flush', turn: s.turn });
  if (kind === 'flush') ps.flushCount = (ps.flushCount ?? 0) + 1; else ps.uninstallCount = (ps.uninstallCount ?? 0) + 1;
  const tel = s.telemetry;
  if (tel) { tel[kind] ??= { p1: 0, p2: 0 }; tel[kind]![p]++; }
  if (hasPassive(s, p, 'salvage.charges') && (ps.scrapCharges ?? 0) < MAX_SCRAP_CHARGES) {
    ps.scrapCharges = (ps.scrapCharges ?? 0) + 1;
    countPassive(s, p, 'salvage.charges');
  }
}
/** Bandwidth an UNINSTALL costs now (SALVAGE-04's first one each match is free). */
export function uninstallCost(s: MatchState, p: PlayerId): number {
  return hasPassive(s, p, 'salvage.freeUninstall') && !s.players[p].freeUninstallUsed ? 0 : UNINSTALL_COST;
}
/** Why player p cannot UNINSTALL the Module on this tile, or null. */
export function canUninstall(s: MatchState, p: PlayerId, tile: TileId): string | null {
  if (s.phase !== 'planning') return 'Only while planning.';
  const u = unitAt(s, tile);
  if (!u || u.owner !== p) return 'Pick one of your own Modules.';
  if (u.kind !== 'module') return 'A Chain-Fuse cannot be uninstalled.';
  if (inStasis(s, u)) return 'It is in Stasis: it cannot be uninstalled.';
  if (ongoingOf(u, s) === 'wall') return 'Firewall-Wall cannot be moved.';
  return null;
}

/** Returns an error string, or null if the set of plays is legal this turn. `purge`: the tile you UNINSTALL first, if any. */
export function validatePlays(s: MatchState, p: PlayerId, plays: Play[], purge?: TileId | null): string | null {
  if (s.phase !== 'planning') return 'Not in planning phase.';
  const ps = s.players[p];
  let cost = 0;
  if (purge != null) {
    const why = canUninstall(s, p, purge);
    if (why) return why;
    cost += uninstallCost(s, p);
  }
  const tiles = new Set<TileId>();
  for (const pl of plays) {
    const c = ps.hand.find((h) => h.uid === pl.cardUid);
    if (!c) return 'Card not in hand.';
    if (s.tiles[pl.tile].unit && pl.tile !== purge) return `Tile ${pl.tile} is occupied.`;
    if (isLocked(s, pl.tile)) return `Tile ${pl.tile} is frozen.`;
    if (tiles.has(pl.tile)) return `You already queued a Module on tile ${pl.tile}.`;
    tiles.add(pl.tile);
    cost += cardCost(s, c);
  }
  if (new Set(plays.map((x) => x.cardUid)).size !== plays.length) return 'Duplicate card.';
  if (cost > ps.bandwidth) return 'Not enough Bandwidth.';
  return null;
}

export function playCost(s: MatchState, p: PlayerId, plays: Play[]) {
  return plays.reduce((a, pl) => a + cardCost(s, s.players[p].hand.find((h) => h.uid === pl.cardUid)!), 0);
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
