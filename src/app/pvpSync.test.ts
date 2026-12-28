// Two players, one server: both screens must reach the same match whatever order they fetch in,
// and each reads the narration from their own side.
import { describe, expect, it } from 'vitest';
import { aiFlush, aiWantsOverclock, canFlush, canOverclock, chooseTurn, createMatch, mirrorState, opponent, PRESETS, type PlayerId, type RigId } from '../engine';
import type { PvpAction, PvpKind } from '../net/pvp';
import { startLockstep, step, toView, type Lockstep } from './pvpSync';

/** The server: an ordered log; a locked turn is hidden from the Rival until the Rival has locked that turn too. */
class Server {
  log: PvpAction[] = [];
  act(seat: PlayerId, kind: PvpKind, turn: number, payload: Record<string, unknown> = {}) {
    if (kind === 'turn' && this.log.some((a) => a.kind === 'turn' && a.seat === seat && a.turn === turn)) return;
    this.log.push({ seq: this.log.length + 1, seat, kind, turn, payload });
  }
  visible(seat: PlayerId) {
    return this.log.filter((a) => a.kind !== 'turn' || a.seat === seat || this.log.some((b) => b.kind === 'turn' && b.seat === seat && b.turn === a.turn));
  }
}

function play(seed: number, rigs: [RigId, RigId], lag: Record<PlayerId, number>) {
  const canon = createMatch(seed, { rig: rigs[0], neutrals: PRESETS[rigs[0]] }, { rig: rigs[1], neutrals: PRESETS[rigs[1]] }, undefined, undefined, true);
  const srv = new Server();
  const ls: Record<PlayerId, Lockstep> = { p1: startLockstep(canon), p2: startLockstep(canon) };
  const narr: Record<PlayerId, string[]> = { p1: [], p2: [] };
  const lockedTurn: Record<PlayerId, number> = { p1: 0, p2: 0 };
  const answered: Record<PlayerId, number> = { p1: 0, p2: 0 };
  for (let tick = 0; tick < 400; tick++) {
    for (const seat of ['p1', 'p2'] as PlayerId[]) {
      if (tick % lag[seat]) continue; // this client polls less often
      const r = step(ls[seat], srv.visible(seat), seat);
      ls[seat] = r.ls;
      if (r.resolved) narr[seat].push(...r.resolved.events.map((e) => e.text));
      const s = ls[seat].canon;
      if (s.phase === 'ended') continue;
      // A Rival Overclock to answer: always accept.
      if (s.phase === 'overclock-response' && s.pendingRaiseBy === opponent(seat) && answered[seat] !== s.turn * 10 + s.stakes) {
        answered[seat] = s.turn * 10 + s.stakes;
        srv.act(seat, 'ans', s.turn, { a: true });
        continue;
      }
      if (s.phase !== 'planning' || lockedTurn[seat] === s.turn) continue;
      // Plan on my own screen (I see myself as p1), then send in canonical terms.
      const mine = toView(s, seat);
      if (s.turn === 2) { const f = aiFlush(mine, 'p1') ?? mine.players.p1.hand.find((c) => !canFlush(mine, 'p1', c.uid))?.uid; if (f && !s.players[seat].flushTurn) { srv.act(seat, 'flush', s.turn, { c: f }); continue; } }
      if (s.turn === 3 && aiWantsOverclock(mine, 'p1', 3) && canOverclock(mine, 'p1') && !srv.log.some((a) => a.kind === 'oc' && a.turn === 3)) { srv.act(seat, 'oc', s.turn); continue; }
      const t = chooseTurn(mine, 'p1', { samples: 20, noise: 0 });
      srv.act(seat, 'turn', s.turn, { plays: t.plays, u: t.purge });
      lockedTurn[seat] = s.turn;
    }
    if (ls.p1.canon.phase === 'ended' && ls.p2.canon.phase === 'ended') break;
  }
  return { ls, narr, srv };
}

describe('PvP lockstep', () => {
  for (const [seed, rigs, lag] of [
    [11, ['striker', 'aegis'], { p1: 1, p2: 3 }],
    [12, ['chrono', 'zenith'], { p1: 4, p2: 1 }],
    [13, ['salvage', 'chrono'], { p1: 2, p2: 5 }],
  ] as [number, [RigId, RigId], Record<PlayerId, number>][]) {
    it(`both screens reach the same finished match (${rigs.join(' vs ')})`, () => {
      const { ls } = play(seed, rigs, lag);
      expect(ls.p1.canon.phase).toBe('ended');
      expect(JSON.stringify(ls.p2.canon)).toBe(JSON.stringify(ls.p1.canon));
      expect(ls.p2.log).toEqual(ls.p1.log);
    });
  }
  it('the guest reads the match from their side: "You" is them, and their view is the mirror', () => {
    const { ls, narr } = play(21, ['striker', 'aegis'], { p1: 1, p2: 2 });
    expect(narr.p1.some((t) => t.startsWith('You play'))).toBe(true);
    expect(narr.p2.some((t) => t.startsWith('You play'))).toBe(true);
    expect(narr.p1.filter((t) => t.startsWith('You play'))).toEqual(narr.p2.filter((t) => t.startsWith('Rival plays')).map((t) => t.replace('Rival plays', 'You play')));
    const view = toView(ls.p2.canon, 'p2');
    expect(view.players.p1.rig).toBe('aegis');
    expect(view.result!.scores.p1).toBe(ls.p2.canon.result!.scores.p2);
    expect(mirrorState(view)).toEqual(ls.p2.canon);
  });
  it('the simulated matches include FLUSHes, Overclocks and answers', () => {
    const kinds = new Set<string>();
    for (const seed of [11, 12, 13, 21, 22, 23, 24]) for (const a of play(seed, ['striker', 'zenith'], { p1: 1, p2: 2 }).srv.log) kinds.add(a.kind);
    expect([...kinds].sort()).toEqual(expect.arrayContaining(['ans', 'flush', 'oc', 'turn']));
  });
  it("a locked turn is not visible to the Rival before they lock theirs", () => {
    const srv = new Server();
    srv.act('p1', 'turn', 1, { plays: [] });
    expect(srv.visible('p2')).toHaveLength(0);
    srv.act('p2', 'turn', 1, { plays: [] });
    expect(srv.visible('p2')).toHaveLength(2);
  });
});
