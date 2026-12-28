// ─── PvP lockstep: turn the shared action log into the same match on both screens ──
// Pure functions, no network. Both players feed the actions they can see (in
// server order) through `step`; non-turn actions (FLUSH, Overclock, answers,
// aborts) apply as they come, and a turn resolves once both players' locked
// turns for it are known. The state here is canonical (host = p1); each screen
// shows it through `toView`, so it always sees itself as p1.
import {
  answerOverclock, disconnect, flushCard, mirrorEvent, mirrorState, opponent, overclock, resolveTurn, setViewer,
  type GameEvent, type MatchState, type Play, type PlayerId, type ReplayAction, type TileId,
} from '../engine';
import type { PvpAction } from '../net/pvp';

export interface TurnPayload { plays: Play[]; u?: TileId | null }
export interface Lockstep {
  canon: MatchState;
  /** Seqs already applied (or stored, for turn rows). */
  done: number[];
  /** Locked turns seen so far, by turn and seat. */
  turns: Record<number, Partial<Record<PlayerId, TurnPayload>>>;
  /** The canonical replay log (host = p1). */
  log: ReplayAction[];
}
export const startLockstep = (canon: MatchState): Lockstep => ({ canon, done: [], turns: {}, log: [] });

export const toView = (s: MatchState, seat: PlayerId) => (seat === 'p1' ? s : mirrorState(s));
export const toCanon = toView; // the mirror is its own inverse
export const eventsToView = (e: GameEvent[], seat: PlayerId) => (seat === 'p1' ? e : e.map(mirrorEvent));

function applyOne(s: MatchState, a: PvpAction): { s: MatchState; log?: ReplayAction } {
  if (s.phase === 'ended') return { s };
  switch (a.kind) {
    case 'flush': {
      const c = String(a.payload.c ?? '');
      const n = flushCard(s, a.seat, c);
      return n === s ? { s } : { s: n, log: { t: 'flush', p: a.seat, c } };
    }
    case 'oc': { const n = overclock(s, a.seat); return n === s ? { s } : { s: n, log: { t: 'oc', p: a.seat } }; }
    case 'ans': {
      if (s.phase !== 'overclock-response' || s.pendingRaiseBy !== opponent(a.seat)) return { s };
      const acc = a.payload.a === true;
      return { s: answerOverclock(s, acc), log: { t: 'ans', a: acc } };
    }
    case 'dc': return { s: disconnect(s, a.seat), log: { t: 'dc', p: a.seat } };
    default: return { s };
  }
}

export interface StepResult {
  ls: Lockstep;
  /** The non-turn actions changed the match (show the new state). */
  changed: boolean;
  /** A turn resolved: the canonical before-state and its events (canonical seats; narration written for `seat`). */
  resolved?: { before: MatchState; after: MatchState; events: GameEvent[] };
}

/**
 * Apply what can be applied now, in seq order: non-turn actions of the current turn, and the turn itself once both
 * locked turns are in. Anything for a later turn waits (it is only applied after this turn resolves), so both screens
 * see the same order whatever they fetch when. Resolves at most one turn per call: play it back, then call again.
 */
export function step(ls0: Lockstep, visible: PvpAction[], seat: PlayerId): StepResult {
  let ls = { ...ls0, done: [...ls0.done], turns: { ...ls0.turns }, log: [...ls0.log] };
  let changed = false;
  const todo = visible.filter((a) => !ls.done.includes(a.seq)).sort((a, b) => a.seq - b.seq);
  for (const a of todo) {
    if (a.kind === 'turn') {
      ls.turns[a.turn] = { ...ls.turns[a.turn], [a.seat]: { plays: (a.payload.plays as Play[]) ?? [], u: (a.payload.u as TileId | null) ?? null } };
      ls.done.push(a.seq);
      continue;
    }
    if (a.turn > ls.canon.turn && ls.canon.phase !== 'ended') break; // next turn's actions wait for this turn
    const r = applyOne(ls.canon, a);
    ls.done.push(a.seq);
    if (r.log) { ls.canon = r.s; ls.log.push(r.log); changed = true; }
  }
  const t = ls.turns[ls.canon.turn];
  if (ls.canon.phase === 'planning' && t?.p1 && t.p2) {
    const before = ls.canon;
    const u: Partial<Record<PlayerId, TileId>> = {};
    if (t.p1.u != null) u.p1 = t.p1.u;
    if (t.p2.u != null) u.p2 = t.p2.u;
    setViewer(seat);
    let res;
    try { res = resolveTurn(before, { p1: t.p1.plays, p2: t.p2.plays }, { purge: u }); } finally { setViewer('p1'); }
    ls.log.push({ t: 'turn', p1: t.p1.plays, p2: t.p2.plays, ...(u.p1 || u.p2 ? { u } : {}) });
    ls = { ...ls, canon: res.state };
    // Later-turn actions that waited can apply now: the caller steps again after the playback.
    return { ls, changed: true, resolved: { before, after: res.state, events: res.events } };
  }
  return { ls, changed };
}
