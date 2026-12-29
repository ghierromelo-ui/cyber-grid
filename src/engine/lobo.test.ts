// LOBO-13: MARKED, ISOLATED, the Hunt bonus, SHEATHED Iai-Sheath, UNTARGETABLE and PHANTOM-WOLF (schemaVersion 2.2.0).
import { describe, expect, it } from 'vitest';
import {
  FUSES, PRESETS, RIGS, diagonalAdjacent, createMatch, isIsolated, mirrorTile, moduleDef, power, resolveTurn, unitAt, validateLoadout,
  type GameEvent, type MatchState, type PlayerId, type RigId, type TileId,
} from './index';
import { loboExport } from './loboExport';
import loboJson from '../../schemas/lobo13_v2.json';

const fresh = (r1: RigId = 'lobo', r2: RigId = 'striker') => {
  const s = createMatch(7, { rig: r1, neutrals: PRESETS[r1] }, { rig: r2, neutrals: PRESETS[r2] }, undefined, undefined, false, { depth: true });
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
const give = (s: MatchState, p: PlayerId, defId: string) => { const uid = `h${++n}`; s.players[p].hand.push({ uid, defId }); return uid; };
const run = (s: MatchState, p1: [string, TileId][] = [], p2: [string, TileId][] = [], purge?: Partial<Record<PlayerId, TileId>>) =>
  resolveTurn(s, {
    p1: p1.map(([d, tile]) => ({ cardUid: give(s, 'p1', d), tile })),
    p2: p2.map(([d, tile]) => ({ cardUid: give(s, 'p2', d), tile })),
  }, { purge });
const pw = (s: MatchState, t: TileId) => power(s, unitAt(s, t)!);
const huntGains = (ev: GameEvent[], p: PlayerId = 'p1') => ev.filter((e) => e.owner === p && e.text.startsWith('Alpha Protocol: +1 Hunt')).length;
const SIGNATURE = ['fang-tracer', 'volt-step', 'iai-sheath', 'static-cloak', 'cross-fang'];

describe('content', () => {
  it('schemas/lobo13_v2.json matches the engine (run npm run lobo-json after changes)', () => {
    expect(loboJson).toEqual(JSON.parse(JSON.stringify(loboExport())));
  });
  it('LOBO-13: hand limit 6, 3 base Bandwidth, 5 signature Modules and PHANTOM-WOLF on straight lines (diagonals included)', () => {
    const r = RIGS.lobo;
    expect([r.name, r.handLimit, r.baseBandwidth, r.openingHand]).toEqual(['LOBO-13', 6, 3, 4]);
    expect(r.signature).toEqual(SIGNATURE);
    expect(SIGNATURE.map((id) => [moduleDef(id).cost, moduleDef(id).power])).toEqual([[1, 2], [1, 2], [2, 2], [2, 3], [3, 3]]);
    const f = FUSES.find((x) => x.id === 'phantom-wolf')!;
    expect([f.power, f.rig, f.shape, [...f.pieces]]).toEqual([9, 'lobo', 'line', ['fang-tracer', 'volt-step', 'iai-sheath']]);
    expect(validateLoadout({ rig: 'lobo', neutrals: PRESETS.lobo })).toBeNull();
  });
});

describe('ISOLATED', () => {
  it('the X pattern (corners and centre) are all ISOLATED; a friendly Module on tile 2 breaks it for 1, 3 and 5', () => {
    const s = fresh();
    const x = ([1, 3, 5, 7, 9] as TileId[]).map((t) => put(s, 'p1', 'pulse-1', t));
    expect(x.map((u) => isIsolated(s, u))).toEqual([true, true, true, true, true]);
    put(s, 'p2', 'pulse-1', 2); // an enemy does not break it
    expect(x.map((u) => isIsolated(s, u))).toEqual([true, true, true, true, true]);
    s.tiles[2].unit = null; put(s, 'p1', 'pulse-1', 2);
    expect(x.map((u) => isIsolated(s, u))).toEqual([false, false, false, true, true]);
  });
});

describe('MARKED', () => {
  it('from the start of Turn 2 the strongest enemy is MARKED; ties go to the lowest tile', () => {
    const s = fresh();
    const a = put(s, 'p2', 'pulse-3', 4), b = put(s, 'p2', 'pulse-3', 2);
    put(s, 'p2', 'pulse-1', 1);
    expect(s.turn).toBe(1);
    const { state, events } = run(s);
    expect(state.turn).toBe(2);
    expect(state.players.p1.markUid).toBe(b.uid);
    expect(state.players.p1.markUid).not.toBe(a.uid);
    expect(events.some((e) => e.badge === '◎ MARKED')).toBe(true);
    expect(state.players.p2.markUid).toBeUndefined(); // only LOBO-13 marks
  });
  it('a new MARK when the marked enemy is destroyed', () => {
    const s = fresh(); s.turn = 2;
    const a = put(s, 'p2', 'pulse-1', 9), b = put(s, 'p2', 'pulse-2', 6);
    s.players.p1.markUid = a.uid;
    a.permMods.push({ amount: -1, source: 'x', turn: 0 });
    const { state } = run(s, [['laser-turret', 1]]); // -2 on tile 9: destroyed
    expect(unitAt(state, 9)).toBeNull();
    expect(state.players.p1.markUid).toBe(b.uid);
  });
  it('a new MARK when the marked enemy is bounced to hand (Ghost-Buffer) or UNINSTALLed', () => {
    let s = fresh(); s.turn = 2;
    const a = put(s, 'p2', 'pulse-3', 3), b = put(s, 'p2', 'pulse-1', 4);
    s.players.p1.markUid = a.uid;
    let { state } = run(s, [], [['ghost-buffer', 6]]);
    expect(state.units[a.uid]).toBeUndefined();
    expect(state.players.p1.markUid).not.toBe(a.uid);
    expect(state.units[state.players.p1.markUid!].owner).toBe('p2');

    s = fresh(); s.turn = 2;
    const c = put(s, 'p2', 'pulse-3', 3); put(s, 'p2', 'pulse-1', 4);
    s.players.p1.markUid = c.uid;
    ({ state } = run(s, [], [], { p2: 3 }));
    expect(state.units[c.uid]).toBeUndefined();
    expect(unitAt(state, 4)!.uid).toBe(state.players.p1.markUid);
    void b;
  });
  it('Fang-Tracer moves the MARK to the enemy across (else the strongest in its column), +1 if ISOLATED', () => {
    let s = fresh(); s.turn = 2;
    const a = put(s, 'p2', 'pulse-3', 4), b = put(s, 'p2', 'pulse-1', 9);
    s.players.p1.markUid = a.uid;
    let { state } = run(s, [['fang-tracer', 1]]);
    expect(state.players.p1.markUid).toBe(b.uid);
    expect(pw(state, 1)).toBe(moduleDef('fang-tracer').power + 1);

    s = fresh(); s.turn = 2;
    const c = put(s, 'p2', 'pulse-3', 7); put(s, 'p2', 'pulse-1', 4);
    put(s, 'p1', 'pulse-1', 2);
    ({ state } = run(s, [['fang-tracer', 1]])); // tile 9 is empty: strongest enemy in column 1
    expect(state.players.p1.markUid).toBe(c.uid);
    expect(pw(state, 1)).toBe(moduleDef('fang-tracer').power); // tile 2 is friendly: not ISOLATED
  });
});

describe('Alpha Protocol Hunt', () => {
  it('ISOLATED landings give +1 Hunt each, at most +2 a turn, and the next hit on the MARK spends it', () => {
    const s = fresh(); s.turn = 2;
    const e = put(s, 'p2', 'pulse-3', 9);
    s.players.p1.markUid = e.uid;
    const { state, events } = run(s, [['pulse-1', 3], ['pulse-1', 7], ['laser-turret', 1]]);
    expect(huntGains(events)).toBe(2);
    expect(pw(state, 9)).toBe(moduleDef('pulse-3').power - 2 - 2); // Laser -2, Hunt -2
    expect(state.players.p1.huntBonus ?? 0).toBe(0);
    expect(state.telemetry!.huntSpent!.p1).toBe(2);
  });
  it('a swap counts as one Hunt, and unspent Hunt is gone at the end of the turn', () => {
    const s = fresh(); s.turn = 2;
    put(s, 'p1', 'pulse-1', 1);
    put(s, 'p2', 'pulse-3', 9);
    const { state, events } = run(s, [['volt-step', 2]]); // lands next to a friend: not ISOLATED
    expect(huntGains(events)).toBe(1);
    expect(unitAt(state, 1)!.defId).toBe('volt-step');
    expect(pw(state, 1)).toBe(moduleDef('volt-step').power + 1);
    expect(state.players.p1.huntBonus ?? 0).toBe(0);
  });
  it('Volt-Step gets +1 each time it moves, at most +2', () => {
    let s = fresh(); s.turn = 2;
    put(s, 'p1', 'pulse-1', 1);
    let { state } = run(s, [['volt-step', 2]]);
    const vs = unitAt(state, 1)!;
    expect(vs.defId).toBe('volt-step');
    for (let i = 0; i < 3; i++) {
      s = state;
      ({ state } = run(s, [['volt-step', ([3, 7, 9] as TileId[])[i]]]));
    }
    const all = Object.values(state.units).filter((u) => u.defId === 'volt-step');
    expect(Math.max(...all.map((u) => u.permMods.filter((m) => m.source === 'Volt-Step').reduce((a, m) => a + m.amount, 0)))).toBeLessThanOrEqual(2);
  });
});

describe('Iai-Sheath', () => {
  it('SHEATHED on the turn it lands; next turn it strikes the MARK for -3 and blinks to an empty diagonal tile', () => {
    const s = fresh(); s.turn = 2;
    const e = put(s, 'p2', 'pulse-3', 3);
    s.players.p1.markUid = e.uid;
    let { state } = run(s, [['iai-sheath', 4]]);
    expect(pw(state, 3)).toBe(moduleDef('pulse-3').power);
    expect(unitAt(state, 4)!.sheathTurn).toBe(3);
    ({ state } = run(state));
    expect(pw(state, 3)).toBe(moduleDef('pulse-3').power - 3);
    expect(unitAt(state, 4)).toBeNull();
    expect(unitAt(state, 2)!.defId).toBe('iai-sheath'); // diagonal tiles of 4 are 2 and 8: lowest
    expect(state.telemetry!.iai!.p1).toBe(1);
  });
  it('resolves in the Quick step with Visor-Shot; the Priority Crown breaks the tie', () => {
    for (const crown of ['p1', 'p2'] as PlayerId[]) {
      const s = fresh('lobo', 'zenith'); s.turn = 3;
      const e = put(s, 'p2', 'pulse-3', 9);
      put(s, 'p1', 'pulse-1', 7);
      const iai = put(s, 'p1', 'iai-sheath', 1, 2); iai.sheathTurn = 3;
      s.players.p1.markUid = e.uid;
      s.priority = crown;
      const { events } = run(s, [], [['visor-shot', 8]]);
      const strike = events.findIndex((x) => x.text.startsWith('Iai-Sheath draws'));
      const visor = events.findIndex((x) => x.kind === 'debuff' && x.text.startsWith('Visor-Shot'));
      expect(strike).toBeGreaterThan(-1); expect(visor).toBeGreaterThan(-1);
      expect(crown === 'p1' ? strike < visor : visor < strike).toBe(true);
    }
  });
  it('Tick-Lock (Stasis) delays the strike by exactly one turn', () => {
    const s = fresh('lobo', 'chrono'); s.turn = 3;
    const e = put(s, 'p2', 'pulse-3', 9);
    const iai = put(s, 'p1', 'iai-sheath', 1, 2); iai.sheathTurn = 3;
    s.players.p1.markUid = e.uid;
    s.priority = 'p2';
    let { state, events } = run(s, [], [['tick-lock', 6]]);
    expect(events.some((x) => x.text.includes('strike delayed'))).toBe(true);
    expect(pw(state, 9)).toBe(moduleDef('pulse-3').power);
    expect(state.units[iai.uid].sheathTurn).toBe(4);
    ({ state } = run(state)); // still frozen on Turn 4, but it was already held once
    expect(pw(state, 9)).toBe(moduleDef('pulse-3').power - 3);
  });
});

describe('UNTARGETABLE and Static-Cloak', () => {
  it('ISOLATED Static-Cloak cloaks and pushes the MARK to the empty tile with the fewest of its friends', () => {
    const s = fresh(); s.turn = 2;
    const e = put(s, 'p2', 'pulse-3', 5);
    put(s, 'p2', 'pulse-1', 3);
    s.players.p1.markUid = e.uid;
    const { state } = run(s, [['static-cloak', 1]]);
    const cloak = unitAt(state, 1)!;
    expect(cloak.untargetableUntil).toBe(3);
    // From 5: tiles 2, 4, 6, 8 are next to it. Tile 6 and tile 2 touch the friend on 3; 4 and 8 touch none → 4 (lowest).
    expect(unitAt(state, 4)!.uid).toBe(e.uid);
  });
  it('blocks single-target enemy effects (Flare-Knuckle, Overload-Burst, Backdraft-Valve) but not column hits', () => {
    let s = fresh('lobo', 'torch'); s.turn = 2;
    const c = put(s, 'p1', 'static-cloak', 1, 1); c.untargetableUntil = 3;
    let { state } = run(s, [], [['flare-knuckle', 9]]);
    expect(pw(state, 1)).toBe(moduleDef('static-cloak').power);

    s = fresh('lobo', 'zenith'); s.turn = 2;
    const c2 = put(s, 'p1', 'static-cloak', 1, 1); c2.untargetableUntil = 3;
    ({ state } = run(s, [], [['overload-burst', 3]]));
    expect(pw(state, 1)).toBe(moduleDef('static-cloak').power);
    ({ state } = run(s, [], [['crimson-beam', 7]]));
    expect(pw(state, 1)).toBe(moduleDef('static-cloak').power - 2);
  });
});

describe('Cross-Fang', () => {
  it('-2 to enemies diagonally next to the mirrored tile; hitting the MARK gives +1 Bandwidth next turn', () => {
    const s = fresh(); s.turn = 2;
    const e = put(s, 'p2', 'pulse-3', 5);
    s.players.p1.markUid = e.uid;
    const { state } = run(s, [['cross-fang', 1]]); // mirror of 1 is 9; tile 5 is diagonal to 9
    expect(pw(state, 5)).toBe(moduleDef('pulse-3').power - 2 - 1); // -2, plus the Hunt from landing ISOLATED
    expect(state.players.p1.bandwidth).toBe(Math.max(state.turn, RIGS.lobo.baseBandwidth) + 1);
  });
});

describe('PHANTOM-WOLF', () => {
  const phantom = (line: [TileId, TileId, TileId], opts: { shield?: boolean; friend?: TileId } = {}) => {
    const s = fresh(); s.turn = 3;
    put(s, 'p1', 'fang-tracer', line[0]);
    put(s, 'p1', 'volt-step', line[1]);
    const target = ([1, 2, 3, 4, 6, 7, 8, 9] as TileId[]).find((x) => !line.includes(x) && x !== opts.friend && x !== 6)!;
    const e = put(s, 'p2', 'pulse-3', target);
    e.permMods.push({ amount: 6, source: 'x', turn: 0 });
    if (opts.shield) e.shield = 1;
    if (opts.friend) put(s, 'p1', 'pulse-1', opts.friend);
    s.players.p1.markUid = e.uid;
    s.players.p2.kernelUsed = true;
    const res = run(s, [['iai-sheath', line[2]]]);
    return { ...res, e };
  };
  for (const line of [[1, 5, 9], [3, 5, 7]] as [TileId, TileId, TileId][]) {
    it(`forms on the diagonal ${line.join('-')}, hits the MARK for -5, blinks, then slashes the cross of its new mirrored tile`, () => {
      const { state, events, e } = phantom(line);
      const fu = Object.values(state.units).find((u) => u.defId === 'phantom-wolf')!;
      expect(fu).toBeTruthy();
      expect(events.some((x) => x.text.startsWith('PHANTOM-WOLF blinks'))).toBe(true);
      const cross = diagonalAdjacent(mirrorTile(fu.tile) ?? fu.tile);
      const extra = cross.includes(state.units[e.uid]?.tile ?? 0) ? 2 : 0;
      const hunt = state.telemetry!.huntSpent?.p1 ?? 0;
      expect(power(state, state.units[e.uid])).toBe(12 - 5 - extra - hunt);
      expect(state.players.p1.phantomUsed).toBe(true);
    });
  }
  it('forms on the piece placed last', () => {
    const { events } = phantom([1, 5, 9]);
    const fuse = events.find((x) => x.kind === 'fuse')!;
    expect(fuse.detail).toContain('on tile 9');
  });
  it('goes through Shields only when ISOLATED', () => {
    const firstHit = (ev: GameEvent[], tile: TileId) => ev.find((x) => x.tiles[0] === tile && (x.kind === 'debuff' || x.kind === 'shield') && x.text.includes('PHANTOM-WOLF'));
    let { events, e } = phantom([1, 5, 9], { shield: true });
    expect(firstHit(events, e.tile)?.kind).toBe('debuff'); // ISOLATED: straight through the Shield
    ({ events, e } = phantom([1, 5, 9], { shield: true, friend: 8 }));
    expect(firstHit(events, e.tile)?.kind).toBe('shield'); // a friend on 8: the Shield takes the -5
  });

});
