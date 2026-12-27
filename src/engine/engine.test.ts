import { describe, expect, it } from 'vitest';
import {
  answerOverclock, canOverclock, chooseMoves, createMatch, overclock, PRESETS, power, resolveTurn, scores,
  unitAt, validatePlays, isLocked, aiWantsOverclock,
  type MatchState, type PlayerId, type TileId,
} from './index';

const fresh = (rig1: 'striker' | 'aegis' = 'striker', rig2: 'striker' | 'aegis' = 'aegis') => {
  const s = createMatch(42, { rig: rig1, neutrals: PRESETS[rig1] }, { rig: rig2, neutrals: PRESETS[rig2] });
  s.players.p1.hand = []; s.players.p2.hand = [];
  s.players.p1.bandwidth = 10; s.players.p2.bandwidth = 10;
  return s;
};
let n = 0;
const put = (s: MatchState, p: PlayerId, defId: string, tile: TileId) => {
  const uid = `t${++n}`;
  s.units[uid] = { uid, defId, kind: 'module', owner: p, tile, placedTurn: 0, permMods: [], ongoingDisabled: false };
  s.tiles[tile].unit = uid;
  return s.units[uid];
};
const give = (s: MatchState, p: PlayerId, defId: string) => {
  const uid = `h${++n}`;
  s.players[p].hand.push({ uid, defId });
  return uid;
};
const run = (s: MatchState, p1: [string, TileId, TileId?][] = [], p2: [string, TileId, TileId?][] = []) => {
  const mk = (p: PlayerId, list: [string, TileId, TileId?][]) => list.map(([d, tile, target]) => ({ cardUid: give(s, p, d), tile, target }));
  return resolveTurn(s, { p1: mk('p1', p1), p2: mk('p2', p2) });
};
const pw = (s: MatchState, t: TileId) => power(s, unitAt(s, t)!);

describe('placement & collisions', () => {
  it('higher cost wins, loser returns to hand with refund', () => {
    const { state } = run(fresh(), [['pulse-3', 5]], [['pulse-1', 5]]);
    expect(unitAt(state, 5)!.owner).toBe('p1');
    expect(state.players.p2.hand.map((c) => c.defId)).toContain('pulse-1');
    expect(state.players.p2.bandwidth).toBe(2 + 1); // turn 2 + refund 1
  });
  it('equal cost: both bounce', () => {
    const { state } = run(fresh(), [['pulse-2', 5]], [['virus-bug', 5]]);
    expect(unitAt(state, 5)).toBeNull();
    expect(state.players.p1.bandwidth).toBe(4);
    expect(state.players.p2.bandwidth).toBe(4);
  });
});

describe('effects', () => {
  it('Arc-Blade debuffs and destroys a unit at 0 power', () => {
    const s = fresh('striker', 'striker');
    put(s, 'p2', 'hydro-node', 1);
    const { state } = run(s, [['arc-blade', 2]]);
    expect(unitAt(state, 1)).toBeNull();
    expect(state.players.p2.discard.map((c) => c.defId)).toContain('hydro-node');
  });
  it('Barrier-Bit blocks debuffs on adjacent allies', () => {
    const s = fresh();
    put(s, 'p2', 'pulse-1', 1);
    put(s, 'p2', 'barrier-bit', 4);
    const { state } = run(s, [['arc-blade', 2]]);
    expect(pw(state, 1)).toBe(2);
  });
  it('Glitch-Mine drops power to 0 without destroying', () => {
    const s = fresh('striker', 'striker');
    put(s, 'p1', 'glitch-mine', 1);
    put(s, 'p2', 'pulse-1', 2);
    const { state } = run(s);
    expect(unitAt(state, 2)).not.toBeNull();
    expect(pw(state, 2)).toBe(0);
  });
  it('Cryo lock blocks the next turn only', () => {
    const s = fresh('striker', 'aegis');
    const { state } = run(s, [], [['cryo-spike', 5, 2]]);
    expect(isLocked(state, 2)).toBe(true);
    expect(validatePlays(state, 'p1', [{ cardUid: give(state, 'p1', 'pulse-1'), tile: 2 }])).toMatch(/frozen/);
    const next = run(state).state;
    expect(isLocked(next, 2)).toBe(false);
  });
  it('Giga-Core penalty and EMP turning it off', () => {
    const s = fresh();
    put(s, 'p2', 'giga-core', 5);
    expect(pw(s, 5)).toBe(10 - 8);
    const { state } = run(s, [['emp-pulse', 2]]);
    expect(pw(state, 5)).toBe(10); // EMP removed the ongoing penalty
  });
  it('Laser-Turret hits the mirrored tile', () => {
    const s = fresh('striker', 'striker');
    put(s, 'p2', 'pulse-3', 9);
    const { state } = run(s, [['laser-turret', 1]]);
    expect(pw(state, 9)).toBe(4);
  });
  it('Data-Drain steals from strongest adjacent enemy', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p1', 'pulse-3', 2);
    put(s, 'p1', 'pulse-1', 4);
    const { state } = run(s, [], [['data-drain', 1]]);
    expect(pw(state, 2)).toBe(4);
    expect(pw(state, 1)).toBe(6); // 4 printed + 2 stolen
  });
  it('Mirror-Node copies printed power', () => {
    const s = fresh('striker', 'striker');
    put(s, 'p1', 'mirror-node', 1);
    put(s, 'p1', 'pulse-3', 2);
    expect(pw(s, 1)).toBe(6);
  });
});

describe('chain-fuses', () => {
  it('OMNI-BLADE fuses in any order and destroys every enemy in its row', () => {
    const s = fresh('striker', 'striker');
    put(s, 'p1', 'lance-blade', 2);
    put(s, 'p1', 'edge-blade', 8);
    put(s, 'p2', 'pulse-3', 4); // 6 Power: strong, still destroyed
    put(s, 'p2', 'pulse-2', 6);
    put(s, 'p2', 'pulse-1', 1); // other row: survives
    const { state } = run(s, [['arc-blade', 5]]);
    expect(unitAt(state, 5)!.defId).toBe('omni-blade');
    expect(unitAt(state, 2)).toBeNull();
    expect(unitAt(state, 8)).toBeNull();
    expect(unitAt(state, 4)).toBeNull();
    expect(unitAt(state, 6)).toBeNull();
    expect(unitAt(state, 1)).not.toBeNull();
  });
  it('OMNI-BLADE fused along a row leaves the other rows alone', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p1', 'edge-blade', 4);
    put(s, 'p1', 'lance-blade', 6);
    put(s, 'p2', 'barrier-bit', 2);
    const { state } = run(s, [['arc-blade', 5]]);
    expect(unitAt(state, 5)!.defId).toBe('omni-blade');
    expect(unitAt(state, 2)).not.toBeNull();
  });
  it('RAIL-BEAM is not protected: an enemy OMNI-BLADE row destroys it, and it destroys the OMNI-BLADE', () => {
    const s = fresh('striker', 'striker');
    put(s, 'p1', 'pulse-1', 2);
    put(s, 'p1', 'pulse-3', 8);
    put(s, 'p2', 'edge-blade', 1);
    put(s, 'p2', 'lance-blade', 7);
    const r = run(s, [['pulse-2', 5]], [['arc-blade', 4]]);
    expect(r.events.some((e) => e.kind === 'fuse' && e.fuseId === 'rail-beam')).toBe(true);
    expect(r.events.some((e) => e.kind === 'fuse' && e.fuseId === 'omni-blade')).toBe(true);
    expect(unitAt(r.state, 5)).toBeNull(); // RAIL-BEAM shredded by OMNI-BLADE's row
    expect(unitAt(r.state, 4)).toBeNull(); // OMNI-BLADE (14) vaporised by RAIL-BEAM
  });
  it('RAIL-BEAM destroys the strongest enemy with 15 Power or less', () => {
    const s = fresh('striker', 'striker');
    put(s, 'p1', 'pulse-1', 1);
    put(s, 'p1', 'pulse-3', 9);
    put(s, 'p2', 'pulse-3', 3); // 6 Power: the strongest
    put(s, 'p2', 'pulse-2', 7);
    const r = run(s, [['pulse-2', 5]]);
    expect(unitAt(r.state, 5)!.defId).toBe('rail-beam');
    expect(unitAt(r.state, 3)).toBeNull();
    expect(unitAt(r.state, 7)).not.toBeNull();
  });
  it('RAIL-BEAM fuses on a diagonal', () => {
    const s2 = fresh('striker', 'aegis');
    put(s2, 'p1', 'pulse-1', 1);
    put(s2, 'p1', 'pulse-3', 9);
    put(s2, 'p2', 'cryo-spike', 2);
    put(s2, 'p2', 'barrier-bit', 3);
    put(s2, 'p2', 'pulse-1', 7);
    const r = run(s2, [['pulse-2', 5]], [['glitch-mine', 4]]);
    expect(unitAt(r.state, 5)!.defId).toBe('rail-beam');
    // 11 Power, -2 from the Glitch-Mine next to it (RAIL-BEAM took Cryo-Spike: ties go to the lowest tile).
    expect(pw(r.state, 5)).toBe(9);
  });
  it('hits name their attacker: the Virus-Bug tile is the debuff\'s `from`', () => {
    const s = fresh('striker', 'striker');
    put(s, 'p2', 'pulse-3', 9);
    const r = run(s, [['virus-bug', 1]]);
    const hit = r.events.find((e) => e.kind === 'debuff')!;
    expect([hit.from, hit.tiles[0]]).toEqual([1, 9]);
  });
  it('a bent chain (L-shape) fuses on its corner tile', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p1', 'edge-blade', 2);
    put(s, 'p1', 'arc-blade', 1);
    const r = run(s, [['lance-blade', 4]]);
    expect(unitAt(r.state, 1)!.defId).toBe('omni-blade');
    expect(unitAt(r.state, 2)).toBeNull();
    expect(unitAt(r.state, 4)).toBeNull();
  });
  it('Chain-Link: with a chain started, the turn\'s draw is a missing piece (same number of cards)', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p1', 'edge-blade', 1);
    put(s, 'p1', 'arc-blade', 2);
    s.players.p1.deck = [{ uid: 'd1', defId: 'pulse-1' }, { uid: 'd2', defId: 'hydro-node' }, { uid: 'd3', defId: 'lance-blade' }];
    const r = run(s);
    expect(r.state.players.p1.hand.map((c) => c.defId)).toEqual(['lance-blade']);
    expect(r.state.players.p1.deck.map((c) => c.defId)).toEqual(['pulse-1', 'hydro-node']);
    expect(r.events.some((e) => e.text.startsWith('Chain-Link'))).toBe(true);
  });
  it('Chain-Link does nothing when the chain is blocked or the piece is already in hand', () => {
    const blocked = fresh('striker', 'aegis');
    put(blocked, 'p1', 'edge-blade', 1); put(blocked, 'p1', 'arc-blade', 2); put(blocked, 'p2', 'pulse-1', 3);
    put(blocked, 'p2', 'pulse-1', 4); put(blocked, 'p2', 'pulse-1', 5); put(blocked, 'p2', 'pulse-1', 6);
    blocked.players.p1.deck = [{ uid: 'd1', defId: 'pulse-1' }, { uid: 'd3', defId: 'lance-blade' }];
    expect(run(blocked).state.players.p1.hand.map((c) => c.defId)).toEqual(['pulse-1']);
    const held = fresh('striker', 'aegis');
    put(held, 'p1', 'edge-blade', 1); put(held, 'p1', 'arc-blade', 2);
    held.players.p1.hand = [{ uid: 'hl', defId: 'lance-blade' }];
    held.players.p1.deck = [{ uid: 'd1', defId: 'pulse-1' }, { uid: 'd3', defId: 'lance-blade' }];
    expect(run(held).state.players.p1.hand.map((c) => c.defId)).toEqual(['lance-blade', 'pulse-1']);
  });
  it('ZERO-KELVIN hits every enemy', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p2', 'cryo-spike', 7);
    put(s, 'p2', 'barrier-bit', 8);
    put(s, 'p1', 'pulse-3', 1);
    put(s, 'p1', 'pulse-2', 3);
    const { state } = run(s, [], [['glitch-mine', 9]]);
    expect(unitAt(state, 8)!.defId).toBe('zero-kelvin');
    expect(pw(state, 1)).toBe(4);
    expect(pw(state, 3)).toBe(2);
  });
});

describe('overclock', () => {
  it('doubling cube flow', () => {
    let s = fresh();
    s = overclock(s, 'p1');
    expect(s.phase).toBe('overclock-response');
    s = answerOverclock(s, true);
    expect(s.stakes).toBe(2);
    expect(canOverclock(s, 'p1')).toBe(false);
    expect(canOverclock(s, 'p2')).toBe(true);
    s = answerOverclock(overclock(s, 'p2'), false);
    expect(s.phase).toBe('ended');
    expect(s.result).toMatchObject({ winner: 'p2', reason: 'disconnect', stakes: 2 });
  });
});

describe('full AI vs AI match', () => {
  it('plays 6 turns to a result, deterministically', () => {
    const play = () => {
      let s = createMatch(7, { rig: 'striker', neutrals: PRESETS.striker }, { rig: 'aegis', neutrals: PRESETS.aegis });
      while (s.phase !== 'ended') {
        const plays = { p1: chooseMoves(s, 'p1', { samples: 40 }), p2: chooseMoves(s, 'p2', { samples: 40 }) };
        expect(validatePlays(s, 'p1', plays.p1)).toBeNull();
        expect(validatePlays(s, 'p2', plays.p2)).toBeNull();
        void aiWantsOverclock(s, 'p1');
        s = resolveTurn(s, plays).state;
      }
      return s;
    };
    const a = play(), b = play();
    expect(a.result).toEqual(b.result);
    expect(scores(a)).toEqual(a.result!.scores);
  });
});

import { TUTORIAL_RIVAL, TUTORIAL_STEPS, createTutorialMatch, tutorialPlays, tutorialPurge } from './tutorial';
import { flushCard as flushT } from './match';
describe('tutorial script', () => {
  it('plays out as the lessons describe', () => {
    let s = createTutorialMatch();
    const kinds: string[][] = [];
    for (let t = 1; t <= 6; t++) {
      const want = tutorialPlays(t);
      if (t === 5) {
        // FLUSH lesson: Hydro-Node goes under the deck, Laser-Turret comes in, for free.
        const hydro = s.players.p1.hand.find((h) => h.defId === 'hydro-node')!;
        const bw = s.players.p1.bandwidth;
        s = flushT(s, 'p1', hydro.uid);
        expect(s.players.p1.hand.map((h) => h.defId)).toContain('laser-turret');
        expect(s.players.p1.bandwidth).toBe(bw);
      }
      const pick = (p: 'p1' | 'p2', list: { defId: string; tile: TileId }[]) => {
        const used = new Set<string>();
        return list.map(({ defId, tile }) => {
          const c = s.players[p].hand.find((h) => h.defId === defId && !used.has(h.uid))!;
          expect(c, `${p} T${t} has ${defId}`).toBeTruthy();
          used.add(c.uid);
          return { cardUid: c.uid, tile };
        });
      };
      const plays = { p1: pick('p1', want), p2: pick('p2', TUTORIAL_RIVAL[t]) };
      expect(validatePlays(s, 'p1', plays.p1, tutorialPurge(t))).toBeNull();
      expect(validatePlays(s, 'p2', plays.p2)).toBeNull();
      const purge = tutorialPurge(t);
      const r = resolveTurn(s, plays, purge ? { purge: { p1: purge } } : undefined);
      if (purge) expect(Object.values(r.state.units).find((u) => u.tile === purge)?.defId).toBe('pulse-3');
      kinds.push(r.events.map((e) => e.kind));
      s = r.state;
    }
    expect(kinds[1]).toContain('destroy'); // T2 Hydro destroyed
    expect(kinds[2]).toContain('collide'); // T3 collision
    expect(kinds[3]).toContain('fuse'); // T4 OMNI-BLADE
    expect(kinds[3].filter((k) => k === 'destroy').length).toBe(2); // shreds the whole middle row (tiles 4 and 6)
    expect(s.result!.winner).toBe('p1');
  });
  it('every action step names what to do, and each turn ends with Lock in', () => {
    for (const st of TUTORIAL_STEPS) {
      if (st.do === 'select' || st.do === 'place' || st.do === 'open' || st.do === 'flush') expect(st.card, st.title).toBeTruthy();
      if (st.do === 'open-tile' || st.do === 'uninstall') expect(st.tile, st.title).toBeTruthy();
      if (st.do === 'place') expect(st.tile, st.title).toBeTruthy();
      expect(st.text.length, st.title).toBeLessThan(170);
    }
    for (let t = 1; t <= 6; t++) expect(TUTORIAL_STEPS.filter((x) => x.turn === t && x.do === 'lock')).toHaveLength(1);
  });
});

import { buildReplay, newReplayLog, replayFinal } from './replay';
describe('replays', () => {
  it('rebuild a logged match exactly, overclocks included', () => {
    for (const seed of [7, 99, 2024]) {
      const p1 = { rig: 'striker' as const, neutrals: PRESETS.striker };
      const p2 = { rig: 'aegis' as const, neutrals: PRESETS.aegis };
      let s = createMatch(seed, p1, p2);
      const log = newReplayLog(seed, p1, p2);
      while (s.phase !== 'ended') {
        if (s.turn === 2 && canOverclock(s, 'p1')) {
          s = overclock(s, 'p1'); log.actions.push({ t: 'oc', p: 'p1' });
          s = answerOverclock(s, true); log.actions.push({ t: 'ans', a: true });
        }
        const plays = { p1: chooseMoves(s, 'p1', { samples: 30 }), p2: chooseMoves(s, 'p2', { samples: 30 }) };
        log.actions.push({ t: 'turn', ...plays });
        s = resolveTurn(s, plays).state;
      }
      const copy = JSON.parse(JSON.stringify(log));
      expect(replayFinal(copy).result).toEqual(s.result);
      const steps = buildReplay(copy);
      expect(steps[0].kind).toBe('start');
      expect(steps.at(-1)!.kind).toBe('result');
      expect(steps.filter((x) => x.kind === 'end')).toHaveLength(6);
      expect(steps.some((x) => x.kind === 'stakes')).toBe(true);
    }
  });
  it('handles a disconnect', () => {
    const p1 = { rig: 'aegis' as const, neutrals: PRESETS.aegis };
    const p2 = { rig: 'striker' as const, neutrals: PRESETS.striker };
    const log = newReplayLog(5, p1, p2);
    log.actions.push({ t: 'dc', p: 'p1' });
    const st = buildReplay(log);
    expect(st.at(-1)!.state.result!.winner).toBe('p2');
  });
});
