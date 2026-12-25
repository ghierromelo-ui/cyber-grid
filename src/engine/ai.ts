// ─── AI bot ───────────────────────────────────────────────────────────────────
// Sampling planner: generates many legal plans (random + greedy), simulates each
// with resolveTurn against a guessed opponent reply, and scores the result.
// It only reads public board info and its own hand, so it cannot cheat.
import { emptyAdjacent, isLocked, opponent, unitAt } from './board';
import { FUSES, moduleDef } from './content';
import { canOverclock } from './match';
import { scores } from './power';
import { resolveTurn } from './resolve';
import { rollInt } from './rng';
import type { MatchState, Play, PlayerId, TileId } from './types';
import { LINES, MAX_TURNS, TILES } from './types';

/** samples: plans tried (search breadth). noise: random value added per plan (0 = sharpest), for weaker bots. */
export interface AiOptions { samples?: number; seed?: number; noise?: number }

function openTiles(s: MatchState): TileId[] {
  return TILES.filter((t) => !s.tiles[t].unit && !isLocked(s, t));
}

/** Heuristic value of a board for player p (higher is better). */
export function evaluate(s: MatchState, p: PlayerId): number {
  const sc = scores(s);
  let v = sc[p] - sc[opponent(p)];
  if (s.phase === 'ended' && s.result) return s.result.winner === p ? 1000 + v : s.result.winner === 'draw' ? v : -1000 + v;
  // Fuse potential: 2 of 3 pieces in a line, third tile open, third piece in hand
  const hand = new Set(s.players[p].hand.map((c) => c.defId));
  for (const line of LINES) {
    for (const f of FUSES) {
      let have = 0, open: TileId | null = null, missing: string | null = null, broken = false;
      const pieces = new Set<string>(f.pieces);
      for (const t of line) {
        const u = unitAt(s, t);
        if (u && u.owner === p && u.kind === 'module' && pieces.has(u.defId)) { have++; pieces.delete(u.defId); }
        else if (!u) open = t;
        else broken = true;
      }
      if (!broken && have === 2 && open) {
        missing = [...pieces][0];
        if (hand.has(missing)) v += 4;
        else v += 1;
      }
    }
  }
  // Pending timers: value armed mines/afterimages by what they would hit
  for (const q of s.queue ?? []) {
    const sign = q.owner === p ? 1 : -1;
    const turnsLeft = MAX_TURNS - s.turn + 1;
    if (q.ticks <= turnsLeft) v += sign * Math.min(q.power, 3) * 0.8;
  }
  // Bandwidth banked for next turn (Adrenaline Bus, Overclock-Mod, Epoch-Rewind) is worth playing for
  if (s.turn <= MAX_TURNS && s.phase !== 'ended') v += 1.5 * s.players[p].bonusBandwidthNext;
  // Remaining turns favour tempo: lightly value cards left and tiles held
  const turnsLeft = MAX_TURNS - s.turn + 1;
  v += 0.15 * turnsLeft * s.players[p].hand.length;
  return v;
}

/** Random legal plan within bandwidth. */
function randomPlan(s: MatchState, p: PlayerId, r: { rng: number }): Play[] {
  const hand = s.players[p].hand.slice();
  const tiles = openTiles(s);
  let bw = s.players[p].bandwidth;
  const plan: Play[] = [];
  // shuffle hand
  for (let i = hand.length - 1; i > 0; i--) { const j = rollInt(r, i + 1); [hand[i], hand[j]] = [hand[j], hand[i]]; }
  for (const c of hand) {
    const cost = moduleDef(c.defId).cost;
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
function greedyPlan(s: MatchState, p: PlayerId, oppGuess: Play[]): Play[] {
  const plan: Play[] = [];
  let bw = s.players[p].bandwidth;
  const r = { rng: 7 };
  for (;;) {
    let best: { play: Play; v: number } | null = null;
    const used = new Set(plan.map((x) => x.tile));
    const usedCards = new Set(plan.map((x) => x.cardUid));
    for (const c of s.players[p].hand) {
      const cost = moduleDef(c.defId).cost;
      if (usedCards.has(c.uid) || cost > bw) continue;
      for (const t of openTiles(s)) {
        if (used.has(t)) continue;
        const cand = [...plan, withTarget(s, { cardUid: c.uid, tile: t }, c.defId, r)];
        const v = simulate(s, p, cand, oppGuess);
        if (!best || v > best.v) best = { play: cand[cand.length - 1], v };
      }
    }
    const base = simulate(s, p, plan, oppGuess);
    if (!best || best.v <= base) return plan;
    plan.push(best.play);
    bw -= moduleDef(s.players[p].hand.find((h) => h.uid === best!.play.cardUid)!.defId).cost;
  }
}

function simulate(s: MatchState, p: PlayerId, mine: Play[], theirs: Play[]): number {
  const plays = { [p]: mine, [opponent(p)]: theirs } as Record<PlayerId, Play[]>;
  // Mask own RNG usage so simulations don't depend on the real seed
  const { state } = resolveTurn({ ...s, rng: 12345 }, plays, { frames: false });
  return evaluate(state, p);
}

/**
 * Choose this turn's plays. The opponent's hand is hidden, so the AI plans
 * against an empty reply: it picks the best of a greedy plan and many random
 * legal plans by simulated board value.
 */
export function chooseMoves(s: MatchState, p: PlayerId, opts: AiOptions = {}): Play[] {
  const r = { rng: (opts.seed ?? s.rng ^ 0x9e3779b9) >>> 0 };
  const samples = opts.samples ?? 160;
  const candidates: Play[][] = [[], greedyPlan(s, p, [])];
  for (let i = 0; i < samples; i++) candidates.push(randomPlan(s, p, r));
  let best = candidates[0], bestV = -Infinity;
  for (const c of candidates) {
    const v = simulate(s, p, c, []) + 0.01 * rollInt(r, 50) + (opts.noise ? rollInt(r, opts.noise * 100) / 100 : 0);
    if (v > bestV) { bestV = v; best = c; }
  }
  return best;
}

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
  const turnsLeft = MAX_TURNS - s.turn + 1; // includes current
  // Each remaining turn can swing ~4 power
  return lead > -4 * turnsLeft;
}

