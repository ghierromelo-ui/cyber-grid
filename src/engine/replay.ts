// ─── Match replays ────────────────────────────────────────────────────────────
// The engine is deterministic, so a replay is just the seed, both loadouts and
// the ordered list of actions. Rebuilding it re-runs the match through the same
// rules and yields a step-by-step timeline (every reveal event with its board
// frame) that a viewer can scrub through. A few KB per match instead of
// megabytes of board snapshots, and the same format works for PvP in Phase 2.
import { answerOverclock, createMatch, disconnect, flushCard, overclock, type Loadout } from './match';
import { scores } from './power';
import { resolveTurn } from './resolve';
import type { GameEvent, MatchRules, MatchState, Play, PlayerId, TileId } from './types';
import { moduleDef } from './content';
import { frameState, lastTurn } from './types';

export type ReplayAction =
  /** u: the tile each player UNINSTALLs first this turn (v6). */
  | { t: 'turn'; p1: Play[]; p2: Play[]; u?: Partial<Record<PlayerId, TileId>> }
  /** FLUSH during planning (v6): card uid sent to the bottom of the deck. */
  | { t: 'flush'; p: PlayerId; c: string }
  | { t: 'oc'; p: PlayerId }
  | { t: 'ans'; a: boolean }
  | { t: 'dc'; p: PlayerId };

/** v2: rules with CHRONO-07 and the time mechanics. v1 logs were recorded under older rules and are not replayable. */
export const REPLAY_VERSION = 7; // 7: Depth Engine v2 (priority order, tile states). 3: reworked Rig passives and opening hands. 4: final-turn double, 8x stakes, custom rules. 5: playable opening hand. 6: 6 turns, FLUSH, UNINSTALL, SALVAGE-04
/** Oldest log version that still replays under today's rules. */
export const REPLAY_MIN_VERSION = 4;
export interface ReplayLog { v: 1 | 2 | 3 | 4 | 5 | 6 | 7; seed: number; p1: Loadout; p2: Loadout; actions: ReplayAction[]; rules?: MatchRules }

export interface PlayedCard { defId: string; tile: TileId }
export interface ReplayStep {
  kind: 'start' | 'plays' | 'event' | 'end' | 'stakes' | 'result';
  /** Turn this step belongs to (1..last turn). */
  turn: number;
  text: string;
  /** Board to show for this step. */
  state: MatchState;
  event?: GameEvent;
  /** What each side played this turn (set on every step of that turn). */
  plays?: Record<PlayerId, PlayedCard[]>;
}

const lite = (l: Loadout): Loadout => ({ rig: l.rig, neutrals: [...l.neutrals] });
export const newReplayLog = (seed: number, p1: Loadout, p2: Loadout, rules?: MatchRules): ReplayLog =>
  ({ v: REPLAY_VERSION, seed, p1: lite(p1), p2: lite(p2), actions: [], ...(rules && Object.keys(rules).length ? { rules: { ...rules } } : {}) });

const who = (p: PlayerId) => (p === 'p1' ? 'You' : 'Rival');

/** Re-run a logged match and return its timeline. Throws if the log is unusable. */
export function buildReplay(log: ReplayLog): ReplayStep[] {
  let s = createMatch(log.seed, log.p1, log.p2, undefined, log.rules, log.v >= 5, { turns: log.v >= 6 ? 6 : 5, depth: log.v >= 7 });
  const steps: ReplayStep[] = [{ kind: 'start', turn: 1, text: `Match start: an empty grid, ${lastTurn(s)} turns to fill it.`, state: s }];
  for (const a of log.actions) {
    if (s.phase === 'ended') break;
    if (a.t === 'oc') {
      s = overclock(s, a.p);
      steps.push({ kind: 'stakes', turn: s.turn, text: `${who(a.p)} Overclocked: stakes ${s.stakes}x → ${s.stakes * 2}x?`, state: s });
    } else if (a.t === 'ans') {
      const by = s.pendingRaiseBy;
      s = answerOverclock(s, a.a);
      const answerer = by === 'p1' ? 'Rival' : 'You';
      steps.push({ kind: 'stakes', turn: s.turn, text: a.a ? `${answerer} accepted. Stakes now ${s.stakes}x.` : `${answerer} refused the Overclock and aborted.`, state: s });
    } else if (a.t === 'flush') {
      const c = s.players[a.p].hand.find((h) => h.uid === a.c);
      s = flushCard(s, a.p, a.c);
      steps.push({ kind: 'stakes', turn: s.turn, text: `${who(a.p)} FLUSHED ${a.p === 'p1' && c ? moduleDef(c.defId).name : 'a card'}.`, state: s });
    } else if (a.t === 'dc') {
      s = disconnect(s, a.p);
      steps.push({ kind: 'stakes', turn: s.turn, text: `${who(a.p)} aborted the match.`, state: s });
    } else {
      const played = (p: PlayerId): PlayedCard[] => a[p].flatMap((pl) => {
        const c = s.players[p].hand.find((h) => h.uid === pl.cardUid);
        return c ? [{ defId: c.defId, tile: pl.tile }] : [];
      });
      const plays = { p1: played('p1'), p2: played('p2') };
      const turn = s.turn;
      const names = (l: PlayedCard[]) => (l.length ? l.map((x) => `${moduleDef(x.defId).name} → ${x.tile}`).join(', ') : 'nothing');
      steps.push({ kind: 'plays', turn, text: `Turn ${turn}: You lock in ${names(plays.p1)}. Rival locks in ${names(plays.p2)}.`, state: s, plays });
      const res = resolveTurn(s, { p1: a.p1, p2: a.p2 }, { purge: a.u });
      for (const e of res.events) {
        if (e.kind === 'step' && e.text === 'Reveal') continue;
        const view = e.frame ? frameState(s, e.frame) : s;
        steps.push({ kind: 'event', turn, text: e.text, state: view, event: e, plays });
      }
      s = res.state;
      const sc = scores(s);
      steps.push({ kind: 'end', turn, text: `End of turn ${turn}. Grid Power: You ${sc.p1}, Rival ${sc.p2}.`, state: s, plays });
    }
  }
  if (s.result) {
    const r = s.result;
    const head = r.winner === 'draw' ? 'Draw' : r.winner === 'p1' ? 'Victory' : 'Defeat';
    const how = r.reason === 'disconnect' ? (r.winner === 'p1' ? 'Rival aborted' : 'You aborted') : `${r.scores.p1}–${r.scores.p2}, tiles ${r.tiles.p1}–${r.tiles.p2}`;
    steps.push({ kind: 'result', turn: Math.min(s.turn, lastTurn(s)), text: `${head}: ${how}. Stakes ${r.stakes}x.`, state: s });
  }
  return steps;
}

/** The final state a log leads to (for checking a log matches the match it came from). */
export function replayFinal(log: ReplayLog): MatchState {
  const st = buildReplay(log);
  return st[st.length - 1].state;
}
