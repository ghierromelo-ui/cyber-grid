import { describe, expect, it } from 'vitest';
import {
  createMatch, chooseMoves, PRESETS, power, resolveTurn, unitAt, validateLoadout, drawCards, buildReplay, replayFinal, newReplayLog,
  type MatchState, type PlayerId, type RigId, type TileId,
} from './index';

const fresh = (r1: RigId = 'chrono', r2: RigId = 'striker') => {
  const s = createMatch(7, { rig: r1, neutrals: PRESETS[r1] }, { rig: r2, neutrals: PRESETS[r2] });
  s.players.p1.hand = []; s.players.p2.hand = [];
  s.players.p1.bandwidth = 10; s.players.p2.bandwidth = 10;
  return s;
};
let n = 0;
const put = (s: MatchState, p: PlayerId, defId: string, tile: TileId, placedTurn = 0) => {
  const uid = `t${++n}`;
  s.units[uid] = { uid, defId, kind: 'module', owner: p, tile, placedTurn, permMods: [], ongoingDisabled: false };
  s.tiles[tile].unit = uid;
  return s.units[uid];
};
const give = (s: MatchState, p: PlayerId, defId: string, echoed = false) => {
  const uid = `h${++n}`;
  s.players[p].hand.push(echoed ? { uid, defId, echoed } : { uid, defId });
  return uid;
};
type L = [string, TileId, TileId?][];
const run = (s: MatchState, p1: L = [], p2: L = []) => {
  const mk = (p: PlayerId, list: L) => list.map(([d, tile, target]) => ({ cardUid: give(s, p, d), tile, target }));
  return resolveTurn(s, { p1: mk('p1', p1), p2: mk('p2', p2) });
};
const pw = (s: MatchState, t: TileId) => power(s, unitAt(s, t)!);

describe('Stasis and Quick', () => {
  it('Tick-Lock is Quick: it cancels a same-turn enemy On-Reveal and locks the target', () => {
    const s = fresh();
    put(s, 'p1', 'pulse-3', 9);
    const { state, events } = run(s, [['tick-lock', 1]], [['laser-turret', 2]]);
    // Laser (cost 4) would hit tile 8; it is the strongest enemy, so Tick-Lock froze it first
    expect(events.some((e) => e.kind === 'blocked' && /Stasis: On-Reveal skipped/.test(e.text))).toBe(true);
    expect(pw(state, 2)).toBe(6 - 1);
    expect(state.players.p2.delayed).toBe(true);
    const later = run(run(state).state).state; // Stasis lasted through next turn, then ends
    expect(pw(later, 2)).toBe(6);
  });
  it('Stasis switches Ongoing off and blocks Chain-Fuse', () => {
    const s = fresh('chrono', 'striker');
    put(s, 'p2', 'volt-node', 5);
    put(s, 'p2', 'pulse-1', 4);
    expect(pw(s, 4)).toBe(4);
    const { state } = run(s, [['tick-lock', 9, 5]]); // aimed at the Volt-Node
    expect(unitAt(state, 5)!.stasisUntil).toBe(2);
    expect(pw(state, 4)).toBe(2);
  });
  it('Haste-Bus: adjacent allies are Quick, Time allies +1', () => {
    const s = fresh();
    put(s, 'p1', 'haste-bus', 5);
    put(s, 'p2', 'pulse-1', 1);
    // Arc-Blade cost 2 would normally go after Virus-Bug... both cost 2; Quick puts p1's Phase-Echo first anyway
    const { state } = run(s, [['phase-echo', 4]]);
    expect(pw(state, 4)).toBe(3 + 1);
  });
});

describe('Echo, Rewind and timers', () => {
  it('Phase-Echo repeats the cheapest Module from last turn at 75% and refires its On-Reveal', () => {
    const s = fresh();
    put(s, 'p2', 'pulse-3', 2);
    s.players.p1.lastPlaced = ['virus-bug', 'giga-core'];
    const { state } = run(s, [['phase-echo', 7]]);
    const u = unitAt(state, 7)!;
    expect(u.echoOf).toBe('virus-bug');
    expect(pw(state, 7)).toBe(1); // floor(2 * .75)
    expect(pw(state, 2)).toBe(4); // virus fired again
  });
  it('Epoch-Rewind returns up to 2 Modules from last turn, Echoed; Echoed pieces cannot fuse', () => {
    const s = fresh();
    s.turn = 2;
    put(s, 'p1', 'tick-lock', 1, 1);
    put(s, 'p1', 'haste-bus', 2, 1);
    put(s, 'p1', 'pulse-3', 4, 1);
    put(s, 'p1', 'giga-core', 5, 1);
    const { state } = run(s, [['epoch-rewind', 9]]);
    const back = state.players.p1.hand.filter((c) => c.echoed).map((c) => c.defId).sort();
    expect(back).toEqual(['pulse-3', 'tick-lock']); // costliest ≤3 first, ties by lowest tile; Giga-Core (5) stays
    expect(unitAt(state, 5)?.defId).toBe('giga-core');
  });
  it('Echoed cards cannot Chain-Fuse', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p1', 'edge-blade', 4);
    put(s, 'p1', 'lance-blade', 6);
    const uid = give(s, 'p1', 'arc-blade', true);
    const { state } = resolveTurn(s, { p1: [{ cardUid: uid, tile: 5 }], p2: [] });
    expect(unitAt(state, 5)?.defId).toBe('arc-blade');
    expect(unitAt(state, 5)?.echoed).toBe(true);
  });
  it('Hourglass-Mine survives at 0, detonates after 2 turns, hits row and column, Slows', () => {
    const s = fresh('chrono', 'striker');
    put(s, 'p2', 'pulse-3', 2); // column of tile 5
    put(s, 'p2', 'pulse-2', 6); // row of tile 5
    const a = run(s, [['hourglass-mine', 5]]).state;
    expect(unitAt(a, 5)?.defId).toBe('hourglass-mine');
    expect(a.queue![0].ticks).toBe(1);
    const b = run(a).state;
    expect(unitAt(b, 5)).toBeNull(); // spent
    expect(pw(b, 2)).toBe(2); // 6 - 4
    expect(unitAt(b, 6)).toBeNull(); // 4 - 4 → destroyed
    expect(b.players.p2.slowNext).toBe(true);
    expect(b.telemetry!.detonations.p1).toBe(1);
  });
  it('Temporal Buffer: from Turn 3 a mine with a friendly neighbour ticks twice', () => {
    const s = fresh('chrono', 'striker');
    s.turn = 3;
    put(s, 'p1', 'pulse-1', 4);
    put(s, 'p2', 'pulse-3', 6);
    const a = run(s, [['hourglass-mine', 5]]).state;
    expect(unitAt(a, 5)).toBeNull();
    expect(pw(a, 6)).toBe(2);
  });
  it('EMP-Pulse defuses an Hourglass-Mine', () => {
    const s = fresh('chrono', 'aegis');
    const a = run(s, [['hourglass-mine', 5]], [['emp-pulse', 4]]).state;
    expect(unitAt(a, 5)).toBeNull(); // defused trap is 0 Power, so it is destroyed
    expect(a.queue).toHaveLength(0);
  });
});

describe('combo neutrals', () => {
  it('Sync-Relay links with a differently tagged ally: both +2', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p1', 'sync-relay', 5);
    put(s, 'p1', 'pulse-3', 4);
    put(s, 'p1', 'pulse-1', 6);
    expect(pw(s, 5)).toBe(4);
    expect(pw(s, 4)).toBe(8); // strongest partner
    expect(pw(s, 6)).toBe(2);
  });
  it('Flux-Capacitor: +3 when Overclocked, else an extra draw for Turn 5', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p1', 'flux-capacitor', 1);
    expect(pw(s, 1)).toBe(1);
    s.stakes = 2;
    expect(pw(s, 1)).toBe(4);
    s.stakes = 1; s.turn = 4;
    s.players.p1.deck = [{ uid: 'a', defId: 'pulse-1' }, { uid: 'b', defId: 'pulse-2' }, { uid: 'c', defId: 'pulse-3' }];
    const { state } = run(s);
    expect(state.players.p1.hand).toHaveLength(2);
  });
  it('Cadence-Blade +2 once an enemy was delayed', () => {
    const s = fresh('chrono', 'striker');
    put(s, 'p1', 'cadence-blade', 1);
    expect(pw(s, 1)).toBe(3);
    s.players.p2.delayed = true;
    expect(pw(s, 1)).toBe(5);
  });
});

describe('PARADOX-EDGE and rewind', () => {
  it('fuses Tick-Lock + Haste-Bus + Cadence-Blade, strikes, then the afterimage strikes again', () => {
    const s = fresh('chrono', 'striker');
    put(s, 'p1', 'tick-lock', 4);
    put(s, 'p1', 'cadence-blade', 6);
    put(s, 'p2', 'pulse-3', 2);
    put(s, 'p2', 'pulse-2', 8);
    const a = run(s, [['haste-bus', 5]]).state;
    expect(unitAt(a, 5)?.defId).toBe('paradox-edge');
    expect(pw(a, 2)).toBe(1);   // -5
    expect(a.queue).toHaveLength(1);
    const b = run(a).state;
    expect(unitAt(b, 8)).toBeNull(); // afterimage: 4 - 5 → destroyed
    expect(b.telemetry!.fuses.p1).toBe(1);
  });
  it('STRIKER refunds 1 Bandwidth on its first fuse', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p1', 'edge-blade', 4);
    put(s, 'p1', 'lance-blade', 6);
    const a = run(s, [['arc-blade', 5]]).state;
    expect(a.players.p1.bandwidth).toBe(2 + 1);
  });
  it('Temporal Buffer rewinds a losing final turn once: destroyed Modules back at 1, stakes down', () => {
    const s = fresh('chrono', 'striker');
    s.turn = 5; s.stakes = 4;
    put(s, 'p1', 'pulse-1', 1);
    put(s, 'p1', 'pulse-1', 3);
    put(s, 'p2', 'pulse-3', 9);
    const { state, events } = run(s, [], [['arc-blade', 2]]); // destroys tiles 1 and 3? pulse-1 = 2 → 1, not destroyed
    expect(events.some((e) => e.kind === 'rewind')).toBe(true);
    expect(state.result!.stakes).toBe(2);
    expect(state.result!.rewound).toBe('p1');
    expect(state.players.p1.rewindUsed).toBe(true);
  });
});

describe('deckbuilding + limits', () => {
  it('copy caps: 2 of most neutrals, 1 of high-impact tempo cards; CHRONO has 7 open slots', () => {
    expect(validateLoadout({ rig: 'chrono', neutrals: PRESETS.chrono })).toBeNull();
    expect(validateLoadout({ rig: 'striker', neutrals: ['pulse-1', 'pulse-1', 'pulse-2', 'pulse-2', 'pulse-3', 'pulse-3', 'hydro-node', 'mirror-node'] })).toBeNull();
    expect(validateLoadout({ rig: 'striker', neutrals: ['pulse-1', 'pulse-1', 'pulse-1', 'pulse-2', 'pulse-3', 'hydro-node', 'mirror-node', 'sync-relay'] })).toMatch(/at most 2/);
    expect(validateLoadout({ rig: 'striker', neutrals: ['giga-core', 'giga-core', 'pulse-2', 'pulse-2', 'pulse-3', 'hydro-node', 'mirror-node', 'sync-relay'] })).toMatch(/at most 1/);
    expect(validateLoadout({ rig: 'chrono', neutrals: PRESETS.striker })).toMatch(/exactly 7/);
  });
  it('CHRONO-07 hand limit is 6', () => {
    const s = fresh('chrono', 'striker');
    s.players.p1.deck = Array.from({ length: 10 }, (_, i) => ({ uid: `x${i}`, defId: 'pulse-1' }));
    drawCards(s, 'p1', 10);
    expect(s.players.p1.hand).toHaveLength(6);
  });
});

describe('determinism with the new rigs', () => {
  it('AI vs AI matches replay exactly for every rig pairing', () => {
    const rigs: RigId[] = ['striker', 'aegis', 'chrono'];
    for (const a of rigs) for (const b of rigs) {
      const l1 = { rig: a, neutrals: PRESETS[a] }, l2 = { rig: b, neutrals: PRESETS[b] };
      let s = createMatch(99, l1, l2);
      const log = newReplayLog(99, l1, l2);
      while (s.phase !== 'ended') {
        const p1 = chooseMoves(s, 'p1', { samples: 8 }), p2 = chooseMoves(s, 'p2', { samples: 8 });
        log.actions.push({ t: 'turn', p1, p2 });
        s = resolveTurn(s, { p1, p2 }).state;
      }
      expect(replayFinal(log).result).toEqual(s.result);
      expect(buildReplay(log).length).toBeGreaterThan(5);
    }
  });
});
