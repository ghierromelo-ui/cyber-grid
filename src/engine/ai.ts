// ─── AI bot ───────────────────────────────────────────────────────────────────
// Sampling planner: generates many legal plans (random + greedy), simulates each
// with resolveTurn against a guessed opponent reply, and scores the result.
// It only reads public board info and its own hand, so it cannot cheat.
import { emptyAdjacent, isLocked, opponent, unitAt, unitsOf } from './board';
import { FUSES, moduleDef } from './content';
import { canFlush, canOverclock, canUninstall, flushCost, uninstallCost } from './match';
import { cardCost, power, scores } from './power';
import { resolveTurn } from './resolve';
import { rollInt } from './rng';
import type { MatchState, Play, PlayerId, TileId } from './types';
import { FUSE_SHAPES, TILES, lastTurn } from './types';
import { fuseFits } from './terrain';

/** samples: plans tried (search breadth). noise: random value added per plan (0 = sharpest), for weaker bots. */
export interface AiOptions { samples?: number; seed?: number; noise?: number; /** Consider an UNINSTALL (chooseTurn only). */ uninstall?: boolean }

function openTiles(s: MatchState, purge?: TileId | null): TileId[] {
  return TILES.filter((t) => (t === purge || !s.tiles[t].unit) && !isLocked(s, t));
}
/** Bandwidth left for Modules after this turn's UNINSTALL. */
const budget = (s: MatchState, p: PlayerId, purge?: TileId | null) => s.players[p].bandwidth - (purge != null ? uninstallCost(s, p) : 0);

/** Heuristic value of a board for player p (higher is better). */
export function evaluate(s: MatchState, p: PlayerId): number {
  const sc = scores(s);
  let v = sc[p] - sc[opponent(p)];
  if (s.phase === 'ended' && s.result) return s.result.winner === p ? 1000 + v : s.result.winner === 'draw' ? v : -1000 + v;
  v += fusePotential(s, p) - 0.7 * fusePotential(s, opponent(p), false);
  if (s.phase !== 'ended') for (const u of Object.values(s.units)) if (u.kind === 'fuse') v += u.owner === p ? FUSE_LANDED : -FUSE_LANDED;
  // Pending timers: value armed mines/afterimages by what they would hit
  for (const q of s.queue ?? []) {
    const sign = q.owner === p ? 1 : -1;
    const turnsLeft = lastTurn(s) - s.turn + 1;
    if (q.ticks <= turnsLeft) v += sign * Math.min(q.power, 3) * 0.8;
  }
  // IGNITED tiles still burning: each tick left will hit the enemy standing there; an empty fire is fuel
  // (Slag-Furnace, Flare-Knuckle, Afterburner Core, SUPERNOVA-DRIVE).
  if (s.phase !== 'ended') for (const t of TILES) {
    const st = s.tiles[t].state;
    if (st?.kind !== 'ignited' || !st.owner) continue;
    const sign = st.owner === p ? 1 : -1;
    const ticks = Math.min(st.turns ?? 1, lastTurn(s) - s.turn + 1);
    const e = unitAt(s, t);
    v += sign * (e && e.owner !== st.owner ? FIRE_W.burn * ticks : FIRE_W.fuel);
  }
  // Bandwidth banked for next turn (Adrenaline Bus, Overclock-Mod, Epoch-Rewind) is worth playing for
  if (s.turn <= lastTurn(s) && s.phase !== 'ended') v += 1.5 * s.players[p].bonusBandwidthNext;
  // ZENITH-05: stored Charges feed the final-turn boost and its big Beams
  if (s.players[p].rig === 'zenith') v += 1.3 * (s.players[p].charge ?? 0);
  // CRUX-08: stored Kinetic feeds Glitch-Fist, Rebound-Pulse and FRACTURE-BREAKER
  if (s.players[p].rig === 'crux' && s.phase !== 'ended') v += 1.1 * (s.players[p].kinetic ?? 0);
  // Remaining turns favour tempo: lightly value cards left and tiles held
  const turnsLeft = lastTurn(s) - s.turn + 1;
  v += 0.15 * turnsLeft * s.players[p].hand.length;
  return v;
}

/** A fire's worth to its owner: per future burn tick on an enemy, or as fuel when empty. */
const FIRE_W = { burn: 1.4, fuel: 0.9 };
/** Pieces of a Chain-Fuse this player can still put down (in hand), or will draw (in deck). */
const FUSE_W = { hand: 1, deck: 0.55 };
const FUSE_SETUP = { two: 3, one: 1 };
/** A Chain-Fuse on the board: its two freed tiles and its threat are worth more than its printed Power. */
const FUSE_LANDED = 6;
/**
 * Value of half-built Chain-Fuses: lines that hold only this player's fuse pieces and open tiles.
 * Two down with the third in hand (or in the deck: Chain-Link draws it) is worth a good share of the
 * fuse; one down with both others in hand and the line open is worth a little.
 */
function fusePotential(s: MatchState, p: PlayerId, known = true): number {
  if (s.phase === 'ended' || s.turn > lastTurn(s)) return 0;
  const ps = s.players[p];
  // The opponent's hand is hidden: for them, every card not yet seen counts as "in the deck".
  const hand = known ? ps.hand.map((c) => c.defId) : [], deck = [...ps.deck, ...(known ? [] : ps.hand)].map((c) => c.defId);
  let v = 0;
  for (const line of FUSE_SHAPES) {
    const mine: string[] = [];
    let open = 0, broken = false;
    for (const t of line) {
      const u = unitAt(s, t);
      if (!u) { if (isLocked(s, t)) broken = true; else open++; }
      else if (u.owner === p && u.kind === 'module') mine.push(u.defId);
      else broken = true;
    }
    if (broken || !open || !mine.length) continue;
    let best = 0;
    for (const f of FUSES) {
      if (!fuseFits(f, line)) continue;
      const left = [...f.pieces] as string[];
      if (!mine.every((m) => { const i = left.indexOf(m); if (i < 0) return false; left.splice(i, 1); return true; })) continue;
      const w = (x: string) => (hand.includes(x) ? FUSE_W.hand : deck.includes(x) ? FUSE_W.deck : 0);
      // Less than a landed fuse is worth (FUSE_LANDED), so the AI finishes fuses rather than hoarding the last piece.
      best = Math.max(best, (left.length === 1 ? FUSE_SETUP.two : FUSE_SETUP.one) * Math.min(...left.map(w)));
    }
    v += best;
  }
  return v;
}

/** Random legal plan within bandwidth. */
function randomPlan(s: MatchState, p: PlayerId, r: { rng: number }, purge?: TileId | null): Play[] {
  const hand = s.players[p].hand.slice();
  const tiles = openTiles(s, purge);
  let bw = budget(s, p, purge);
  const plan: Play[] = [];
  // shuffle hand
  for (let i = hand.length - 1; i > 0; i--) { const j = rollInt(r, i + 1); [hand[i], hand[j]] = [hand[j], hand[i]]; }
  for (const c of hand) {
    const cost = cardCost(s, c);
    if (cost > bw || !tiles.length) continue;
    if (rollInt(r, 10) < 2) continue; // sometimes hold a card
    const t = tiles.splice(rollInt(r, tiles.length), 1)[0];
    plan.push(withTarget(s, { cardUid: c.uid, tile: t }, c.defId, r));
    bw -= cost;
  }
  return plan;
}

function withTarget(s: MatchState, pl: Play, defId: string, r: { rng: number }): Play {
  if (defId !== 'cryo-spike') return pl;
  const e = emptyAdjacent(s, pl.tile);
  return e.length ? { ...pl, target: e[rollInt(r, e.length)] } : pl;
}

/** Greedy plan: repeatedly add the single best (card, tile) placement. */
function greedyPlan(s: MatchState, p: PlayerId, oppGuess: Play[], purge?: TileId | null): Play[] {
  const plan: Play[] = [];
  let bw = budget(s, p, purge);
  const r = { rng: 7 };
  for (;;) {
    let best: { play: Play; v: number } | null = null;
    const used = new Set(plan.map((x) => x.tile));
    const usedCards = new Set(plan.map((x) => x.cardUid));
    for (const c of s.players[p].hand) {
      const cost = cardCost(s, c);
      if (usedCards.has(c.uid) || cost > bw) continue;
      for (const t of openTiles(s, purge)) {
        if (used.has(t)) continue;
        const cand = [...plan, withTarget(s, { cardUid: c.uid, tile: t }, c.defId, r)];
        const v = simulate(s, p, cand, oppGuess, purge);
        if (!best || v > best.v) best = { play: cand[cand.length - 1], v };
      }
    }
    const base = simulate(s, p, plan, oppGuess, purge);
    if (!best || best.v <= base) return plan;
    plan.push(best.play);
    bw -= cardCost(s, s.players[p].hand.find((h) => h.uid === best!.play.cardUid)!);
  }
}

function simulate(s: MatchState, p: PlayerId, mine: Play[], theirs: Play[], purge?: TileId | null): number {
  const plays = { [p]: mine, [opponent(p)]: theirs } as Record<PlayerId, Play[]>;
  // Mask own RNG usage so simulations don't depend on the real seed
  const { state } = resolveTurn({ ...s, rng: 12345 }, plays, { frames: false, purge: purge != null ? { [p]: purge } : undefined });
  return evaluate(state, p);
}

/**
 * Choose this turn's plays. The opponent's hand is hidden, so the AI plans
 * against an empty reply: it picks the best of a greedy plan and many random
 * legal plans by simulated board value.
 */
export function chooseMoves(s: MatchState, p: PlayerId, opts: AiOptions = {}): Play[] {
  return chooseTurn(s, p, { ...opts, uninstall: false }).plays;
}

export interface AiTurn { plays: Play[]; purge: TileId | null }
/** Plays plus an optional UNINSTALL: it weighs purging each of its 2 weakest Modules to reuse the tile. */
export function chooseTurn(s: MatchState, p: PlayerId, opts: AiOptions = {}): AiTurn {
  const r = { rng: (opts.seed ?? s.rng ^ 0x9e3779b9) >>> 0 };
  const samples = opts.samples ?? 160;
  const candidates: AiTurn[] = [{ plays: [], purge: null }, { plays: greedyPlan(s, p, []), purge: null }];
  for (let i = 0; i < samples; i++) candidates.push({ plays: randomPlan(s, p, r), purge: null });
  const purgeable = opts.uninstall === false ? [] : unitsOf(s, p).filter((u) => !canUninstall(s, p, u.tile)).sort((a, b) => power(s, a) - power(s, b) || a.tile - b.tile).slice(0, 2);
  for (const u of purgeable) {
    if (budget(s, p, u.tile) < 0) continue;
    candidates.push({ plays: greedyPlan(s, p, [], u.tile), purge: u.tile });
    for (let i = 0; i < samples / 8; i++) candidates.push({ plays: randomPlan(s, p, r, u.tile), purge: u.tile });
  }
  let best = candidates[0], bestV = -Infinity;
  for (const c of candidates) {
    const v = simulate(s, p, c.plays, [], c.purge) + 0.01 * rollInt(r, 50) + (opts.noise ? rollInt(r, opts.noise * 100) / 100 : 0);
    if (v > bestV) { bestV = v; best = c; }
  }
  return best;
}

/**
 * FLUSH to take before planning, or null. Deterministic rule of thumb: always dump a DEAD-SECTOR;
 * use the free FLUSH on a card too expensive to play before the match ends; SALVAGE-04 also pays to
 * cycle when it has Bandwidth to spare, to build Scrap Charges.
 */
export function aiFlush(s: MatchState, p: PlayerId): string | null {
  const ps = s.players[p];
  const hand = ps.hand;
  if (!hand.length) return null;
  const dead = hand.find((c) => moduleDef(c.defId).token);
  if (dead && !canFlush(s, p, dead.uid)) return dead.uid;
  const left = lastTurn(s) - s.turn;
  const maxBw = ps.bandwidth + left; // rough: Bandwidth grows by 1 a turn
  const dud = hand.filter((c) => moduleDef(c.defId).cost > maxBw).sort((a, b) => moduleDef(b.defId).cost - moduleDef(a.defId).cost)[0]
    ?? (left <= 1 ? hand.filter((c) => moduleDef(c.defId).cost > ps.bandwidth).sort((a, b) => moduleDef(b.defId).cost - moduleDef(a.defId).cost)[0] : undefined);
  if (dud && flushCost(s, p, dud.uid) === 0 && !canFlush(s, p, dud.uid)) return dud.uid;
  if (ps.rig === 'salvage' && s.turn >= 2 && (ps.scrapCharges ?? 0) < 3) {
    const cheapest = Math.min(...hand.map((c) => moduleDef(c.defId).cost));
    const spare = ps.bandwidth - flushCost(s, p) >= Math.max(1, cheapest);
    // Cycle the weakest card (never a finisher): lowest Power, then cheapest.
    const pick = dud ?? hand.filter((c) => moduleDef(c.defId).power <= 2 && !isOwnFusePiece(ps.rig, c.defId)).sort((a, b) => moduleDef(a.defId).power - moduleDef(b.defId).power || moduleDef(a.defId).cost - moduleDef(b.defId).cost)[0];
    if (pick && (flushCost(s, p) === 0 || spare) && !canFlush(s, p, pick.uid)) return pick.uid;
  }
  return null;
}

/** A piece of this Rig's own Chain-Fuse: worth keeping, never cycled away. */
const isOwnFusePiece = (rig: string, defId: string) => FUSES.some((f) => f.rig === rig && (f.pieces as readonly string[]).includes(defId));

/** Should the AI raise the stakes at the start of this planning phase? */
export function aiWantsOverclock(s: MatchState, p: PlayerId, seed = 1): boolean {
  if (!canOverclock(s, p) || s.turn < 2) return false;
  const lead = evaluate(s, p);
  const r = { rng: (s.rng ^ seed) >>> 0 };
  const threshold = s.turn >= 4 ? 6 : 9;
  return lead > threshold + rollInt(r, 4);
}

/** Should the AI accept the opponent's raise? */
export function aiAcceptsOverclock(s: MatchState, p: PlayerId): boolean {
  const lead = evaluate(s, p);
  const turnsLeft = lastTurn(s) - s.turn + 1; // includes current
  // Each remaining turn can swing ~4 power
  return lead > -4 * turnsLeft;
}

