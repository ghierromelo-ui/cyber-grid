// CRUX-08: FRACTURED, GLITCH, Kinetic, FRACTURE-BREAKER and the v3 neutrals (schemaVersion 2.3.0).
import { describe, expect, it } from 'vitest';
import {
  FUSES, GLITCH_FOREVER, MAX_KINETIC, PRESETS, RIGS, createMatch, firstToResolve, moduleDef, power, resolveTurn, unitAt, validateLoadout,
  type MatchState, type PlayerId, type RigId, type TileId,
} from './index';
import { cruxExport } from './cruxExport';
import cruxJson from '../../schemas/crux08_and_neutrals_v3.json';

const fresh = (r1: RigId = 'crux', r2: RigId = 'striker') => {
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
const run = (s: MatchState, p1: [string, TileId][] = [], p2: [string, TileId][] = [], purge?: Partial<Record<PlayerId, TileId>>) => {
  for (const p of ['p1', 'p2'] as PlayerId[]) s.players[p].bandwidth = 10;
  return resolveTurn(s, {
    p1: p1.map(([d, tile]) => ({ cardUid: give(s, 'p1', d), tile })),
    p2: p2.map(([d, tile]) => ({ cardUid: give(s, 'p2', d), tile })),
  }, { purge });
};
const pw = (s: MatchState, t: TileId) => power(s, unitAt(s, t)!);
const SIGNATURE = ['scar-plate', 'intercept-wall', 'glitch-fist', 'spite-core', 'rebound-pulse'];
const NEUTRALS = ['fuse-catalyst', 'echo-mimic', 'null-spike', 'pulse-tuner', 'vector-relay', 'medic-drone', 'spike-capacitor', 'overclock-siphon'];

describe('content', () => {
  it('schemas/crux08_and_neutrals_v3.json matches the engine (run npm run crux-json after changes)', () => {
    expect(cruxJson).toEqual(JSON.parse(JSON.stringify(cruxExport())));
  });
  it('CRUX-08: hand limit 6, 3 base Bandwidth, 5 signature Modules and FRACTURE-BREAKER on straight lines', () => {
    const r = RIGS.crux;
    expect([r.name, r.handLimit, r.baseBandwidth, r.openingHand]).toEqual(['CRUX-08', 6, 3, 4]);
    expect(r.signature).toEqual(SIGNATURE);
    expect(SIGNATURE.map((id) => [moduleDef(id).cost, moduleDef(id).power])).toEqual([[1, 2], [2, 3], [2, 3], [3, 3], [4, 4]]);
    const f = FUSES.find((x) => x.id === 'fracture-breaker')!;
    expect([f.power, f.rig, f.shape, [...f.pieces]]).toEqual([10, 'crux', 'line', ['scar-plate', 'intercept-wall', 'glitch-fist']]);
    expect(validateLoadout({ rig: 'crux', neutrals: PRESETS.crux })).toBeNull();
  });
  it('the 8 v3 neutrals are unrestricted and match the spec stats', () => {
    expect(NEUTRALS.map((id) => [moduleDef(id).rig, moduleDef(id).cost, moduleDef(id).power])).toEqual([
      [null, 2, 1], [null, 3, 1], [null, 2, 2], [null, 2, 2], [null, 1, 2], [null, 1, 1], [null, 2, 2], [null, 3, 3]]);
    for (const rig of Object.keys(RIGS) as RigId[]) expect(validateLoadout({ rig, neutrals: [...NEUTRALS, ...PRESETS[rig]].slice(0, 12 - RIGS[rig].signature.length) })).toBeNull();
  });
});

describe('FRACTURED and Kinetic', () => {
  it('a hit that a Shield blocks gives no FRACTURED and no Kinetic; the same hit unshielded gives both', () => {
    for (const shielded of [true, false]) {
      const s = fresh();
      const u = put(s, 'p1', 'pulse-2', 1);
      if (shielded) u.shield = 1;
      const { state } = run(s, [], [['laser-turret', 9]]);
      const v = state.units[u.uid];
      expect(!!v.fractured).toBe(!shielded);
      expect(state.players.p1.kinetic ?? 0).toBe(shielded ? 0 : 1);
      expect(power(state, v)).toBe(shielded ? 4 : 2);
    }
  });
  it('only CRUX-08 gains Kinetic, but any Rig\'s Modules get FRACTURED', () => {
    const s = fresh('striker', 'crux');
    const u = put(s, 'p1', 'pulse-2', 1);
    const { state } = run(s, [], [['laser-turret', 9]]);
    expect(state.units[u.uid].fractured).toBe(true);
    expect(state.players.p1.kinetic ?? 0).toBe(0);
  });
  it('a hit that destroys the Module is no FRACTURE and no Kinetic', () => {
    const s = fresh();
    put(s, 'p1', 'pulse-1', 1);
    const { state } = run(s, [], [['laser-turret', 9]]);
    expect(unitAt(state, 1)).toBeNull();
    expect(state.players.p1.kinetic ?? 0).toBe(0);
  });
  it('Scar-Plate gives exactly +1 Kinetic: -1 to the strongest friend, +2 to itself', () => {
    const s = fresh();
    const f = put(s, 'p1', 'pulse-2', 2);
    const { state, events } = run(s, [['scar-plate', 1]]);
    expect(state.players.p1.kinetic).toBe(1);
    expect(events.filter((e) => e.text.startsWith('Kinetic Fracture')).length).toBe(1);
    expect(power(state, state.units[f.uid])).toBe(3);
    expect(state.units[f.uid].fractured).toBe(true);
    expect(pw(state, 1)).toBe(4);
  });
  it('Kinetic stops at 4', () => {
    const s = fresh();
    s.players.p1.kinetic = MAX_KINETIC;
    put(s, 'p1', 'pulse-2', 2);
    const { state } = run(s, [['scar-plate', 1]]);
    expect(state.players.p1.kinetic).toBe(MAX_KINETIC);
  });
  it('FRACTURED clears once the Module is back to its printed Power (Medic-Drone, +1 Shield for a FRACTURED one)', () => {
    const s = fresh();
    const u = put(s, 'p1', 'pulse-2', 1);
    u.permMods.push({ amount: -2, source: 'test' }); u.fractured = true;
    const { state } = run(s, [['medic-drone', 2]]);
    const v = state.units[u.uid];
    expect([power(state, v), !!v.fractured, v.shield]).toEqual([4, false, 1]);
  });
});

describe('CRUX-08 Modules', () => {
  it('Intercept-Wall catches a single-target hit on its row, 1 weaker, and hits back for -2', () => {
    const s = fresh();
    const w = put(s, 'p1', 'intercept-wall', 5);
    const x = put(s, 'p1', 'pulse-2', 6);
    const { state } = run(s, [], [['laser-turret', 4]]);
    expect(power(state, state.units[x.uid])).toBe(4);
    expect(power(state, state.units[w.uid])).toBe(2);
    expect(pw(state, 4)).toBe(4); // Laser-Turret 6 - 2
    expect(state.players.p1.kinetic).toBe(1);
    expect(state.telemetry!.intercepts!.p1).toBe(1);
  });
  it('Intercept-Wall + Prism-Splitter + an Echo-Mimic Wall: every Wall redirects at most once, no loop', () => {
    const s = fresh();
    put(s, 'p1', 'intercept-wall', 4);
    const m = put(s, 'p1', 'echo-mimic', 6); m.mimicOf = 'intercept-wall';
    put(s, 'p1', 'pulse-3', 5);
    put(s, 'p1', 'pulse-3', 7); put(s, 'p1', 'pulse-3', 9);
    put(s, 'p2', 'prism-splitter', 8);
    const { state } = run(s, [], [['crimson-beam', 2], ['laser-turret', 3]]);
    expect(state.telemetry!.intercepts!.p1).toBeLessThanOrEqual(2);
    for (const u of Object.values(state.units).filter((x) => x.owner === 'p1' && (x.defId === 'intercept-wall' || x.mimicOf))) expect(u.interceptTurn ?? 1).toBe(1);
  });
  it('Glitch-Fist: GLITCH until the end of next turn, and -2 per Kinetic spent (at most 2)', () => {
    const s = fresh();
    s.players.p1.kinetic = 3;
    put(s, 'p2', 'volt-node', 9); put(s, 'p2', 'pulse-3', 8);
    const r1 = run(s, [['glitch-fist', 1]]);
    expect(r1.state.players.p1.kinetic).toBe(1);
    expect(unitAt(r1.state, 9)).toBeNull(); // 2 - 4: destroyed
    expect(r1.state.telemetry!.glitches!.p1).toBe(1);
  });
  it('Glitch-Fist\'s GLITCH lasts through the next turn', () => {
    const s = fresh();
    const v = put(s, 'p2', 'volt-node', 9); const b = put(s, 'p2', 'pulse-1', 8);
    const a = run(s, [['glitch-fist', 1]]).state; // turn 1 → 2
    expect(a.turn).toBe(2);
    expect(a.units[v.uid].glitchUntil).toBe(2);
    expect(power(a, a.units[b.uid])).toBe(2); // still off during turn 2
    const c = run(a).state; // turn 2 → 3
    expect(power(c, c.units[b.uid])).toBe(4);
  });
  it('Spite-Core counts FRACTURED on both sides (at most +5), then -1 to everything else in its row', () => {
    const s = fresh();
    const f1 = put(s, 'p1', 'pulse-3', 4); f1.permMods.push({ amount: -1, source: 't' }); f1.fractured = true;
    const f2 = put(s, 'p2', 'pulse-3', 6); f2.permMods.push({ amount: -1, source: 't' }); f2.fractured = true;
    const { state } = run(s, [['spite-core', 5]]);
    expect(pw(state, 5)).toBe(5);
    expect([pw(state, 4), pw(state, 6)]).toEqual([4, 4]);
    expect(state.players.p1.kinetic).toBe(1); // its own row-mate survived the hit
  });
  it('Rebound-Pulse spends all Kinetic: mends FRACTURED friends up to printed Power and hits its column (at most -4)', () => {
    const s = fresh();
    s.players.p1.kinetic = 3;
    const f = put(s, 'p1', 'pulse-2', 1); f.permMods.push({ amount: -2, source: 't' }); f.fractured = true;
    put(s, 'p2', 'pulse-3', 5); put(s, 'p2', 'pulse-3', 8);
    const { state } = run(s, [['rebound-pulse', 2]]);
    expect(state.players.p1.kinetic).toBe(0);
    expect([power(state, state.units[f.uid]), !!state.units[f.uid].fractured]).toEqual([4, false]);
    expect([pw(state, 5), pw(state, 8)]).toEqual([3, 3]);
  });
  it('FRACTURE-BREAKER: GLITCHes enemy Ongoings, spends Kinetic, -(4 + Kinetic + FRACTURED) to the row across, once per match', () => {
    const s = fresh();
    s.players.p1.kinetic = 4;
    put(s, 'p1', 'scar-plate', 1); put(s, 'p1', 'intercept-wall', 2);
    const c = put(s, 'p1', 'pulse-2', 5); c.permMods.push({ amount: -1, source: 't' }); c.fractured = true;
    put(s, 'p2', 'pulse-3', 9).permMods.push({ amount: 4, source: 't' }); put(s, 'p2', 'pulse-3', 7);
    const vn = put(s, 'p2', 'volt-node', 4);
    const { state } = run(s, [['glitch-fist', 3]]);
    expect(unitAt(state, 2)!.defId).toBe('fracture-breaker');
    expect(state.players.p1.breakerUsed).toBe(true);
    expect(state.players.p1.kinetic).toBe(0);
    expect(state.units[vn.uid].glitchUntil).toBe(2);
    expect(pw(state, 9)).toBe(10 - (4 + 2 + 1)); // Glitch-Fist spent 2 of the 4 Kinetic first
    expect(unitAt(state, 7)).toBeNull();
  });
  it('FRACTURE-BREAKER: damage is capped at -9, and an empty row across moves the hit to the strongest enemy row', () => {
    const s = fresh();
    s.players.p1.kinetic = 4;
    put(s, 'p1', 'scar-plate', 1); put(s, 'p1', 'intercept-wall', 2);
    for (const t of [4, 6, 7, 8] as TileId[]) { const f = put(s, 'p1', 'pulse-3', t); f.permMods.push({ amount: -1, source: 't' }); f.fractured = true; }
    put(s, 'p2', 'pulse-3', 5).permMods.push({ amount: 10, source: 't' });
    const r = run(s, [['glitch-fist', 3]]);
    expect(unitAt(r.state, 2)!.defId).toBe('fracture-breaker');
    // 4 + Kinetic + 4 FRACTURED is over the cap, and the row across (7-9) holds no enemy: the middle row takes -9.
    expect(r.events.some((e) => e.text.includes('-9 to the strongest enemy row'))).toBe(true);
  });
});

describe('GLITCH (Null-Spike)', () => {
  it('permanent: stays on turn after turn, +2 only when it switched off a working Ongoing', () => {
    const s = fresh('striker', 'striker');
    const v = put(s, 'p2', 'volt-node', 9); const b = put(s, 'p2', 'pulse-1', 8);
    let st = run(s, [['null-spike', 1]]).state;
    expect(st.units[v.uid].glitchUntil).toBe(GLITCH_FOREVER);
    expect(pw(st, 1)).toBe(4);
    for (let i = 0; i < 3; i++) st = run(st).state;
    expect(power(st, st.units[b.uid])).toBe(2); // no Volt-Node aura
    for (const setup of ['plain', 'glitched', 'emp'] as const) {
      const x = fresh('striker', 'striker');
      const e = put(x, 'p2', setup === 'plain' ? 'pulse-1' : 'volt-node', 9);
      if (setup === 'glitched') e.glitchUntil = 5;
      if (setup === 'emp') e.ongoingDisabled = true;
      expect(pw(run(x, [['null-spike', 1]]).state, 1)).toBe(2);
    }
  });
  it('clears only when the Module leaves the grid: bounced and played again, its Ongoing works', () => {
    const s = fresh('striker', 'striker');
    put(s, 'p2', 'volt-node', 9); put(s, 'p2', 'pulse-1', 8);
    const a = run(s, [['null-spike', 1]]).state;
    const b = run(a, [], [['ghost-buffer', 3]]).state;
    expect(unitAt(b, 9)).toBeNull();
    const card = b.players.p2.hand.find((c) => c.defId === 'volt-node')!;
    b.players.p2.bandwidth = 10;
    const c = resolveTurn(b, { p1: [], p2: [{ cardUid: card.uid, tile: 9 }] }).state;
    expect(unitAt(c, 9)!.glitchUntil).toBeUndefined();
    expect(pw(c, 8)).toBe(4);
  });
});

describe('Fuse-Catalyst and Echo-Mimic guards', () => {
  it('Fuse-Catalyst stands in for one missing piece; two Catalysts and one piece cannot fuse; GLITCH switches it off', () => {
    const ok = fresh('striker');
    put(ok, 'p1', 'edge-blade', 1); put(ok, 'p1', 'arc-blade', 2);
    expect(unitAt(run(ok, [['fuse-catalyst', 3]]).state, 2)!.defId).toBe('omni-blade');
    const two = fresh('striker');
    put(two, 'p1', 'edge-blade', 1); put(two, 'p1', 'fuse-catalyst', 2);
    const st = run(two, [['fuse-catalyst', 3]]).state;
    expect(Object.values(st.units).some((u) => u.kind === 'fuse')).toBe(false);
    const gl = fresh('striker');
    put(gl, 'p1', 'edge-blade', 1); put(gl, 'p1', 'arc-blade', 2);
    const cat = put(gl, 'p1', 'fuse-catalyst', 3); cat.glitchUntil = 3;
    expect(Object.values(run(gl).state.units).some((u) => u.kind === 'fuse')).toBe(false);
    const dup = fresh('striker');
    put(dup, 'p1', 'edge-blade', 1); put(dup, 'p1', 'edge-blade', 2);
    expect(Object.values(run(dup, [['fuse-catalyst', 3]]).state.units).some((u) => u.kind === 'fuse')).toBe(false);
  });
  it('Echo-Mimic cannot copy Fuse-Catalyst; it copies the priciest Ongoing it can, once per match', () => {
    const s = fresh('striker');
    s.players.p1.lastPlayed = ['fuse-catalyst'];
    const a = run(s, [['echo-mimic', 1]]).state;
    expect(unitAt(a, 1)!.mimicOf).toBeUndefined();
    expect(a.players.p1.mimicUsed).toBeFalsy();
    const t = fresh('striker');
    t.players.p1.lastPlayed = ['fuse-catalyst', 'volt-node'];
    put(t, 'p1', 'pulse-1', 2);
    const b = run(t, [['echo-mimic', 1]]).state;
    expect(unitAt(b, 1)!.mimicOf).toBe('volt-node');
    expect(pw(b, 2)).toBe(4);
    expect(b.players.p1.mimicUsed).toBe(true);
  });
});

describe('v3 neutrals', () => {
  it('Spike-Capacitor: survives an enemy hit → -1 to the attacker, +1 to itself', () => {
    const s = fresh('striker', 'zenith');
    put(s, 'p1', 'spike-capacitor', 1);
    const { state } = run(s, [], [['visor-shot', 3]]);
    expect([pw(state, 1), pw(state, 3)]).toEqual([2, 1]);
  });
  it('Vector-Relay moves a friend diagonally onto an ISOLATED tile: +1', () => {
    const s = fresh('striker');
    const u = put(s, 'p1', 'pulse-2', 5);
    const { state } = run(s, [['vector-relay', 2]]);
    expect(state.units[u.uid].tile).toBe(7);
    expect(power(state, state.units[u.uid])).toBe(5);
  });
  it('Pulse-Tuner draws the best of the top 3 and puts the rest on the bottom', () => {
    const s = fresh('striker');
    s.players.p1.deck = ['pulse-1', 'pulse-3', 'hydro-node', 'giga-core'].map((defId, i) => ({ uid: `k${i}`, defId }));
    const st = run(s, [['pulse-tuner', 1]]).state;
    expect(st.players.p1.hand.some((c) => c.defId === 'pulse-3')).toBe(true);
    expect(st.players.p1.deck.slice(-2).map((c) => c.defId)).toEqual(['pulse-1', 'hydro-node']);
  });
  it('Overclock-Siphon takes the Crown after an Overclock, but a working enemy Clock-Anchor still decides the order', () => {
    const none = fresh('striker');
    expect(pw(run(none, [['overclock-siphon', 1]]).state, 1)).toBe(3);
    for (const glitched of [false, true]) {
      const s = fresh('striker');
      s.stakes = 2;
      put(s, 'p2', 'pulse-3', 7); put(s, 'p2', 'pulse-3', 8); put(s, 'p2', 'pulse-3', 9);
      const a = put(s, 'p2', 'clock-anchor', 4);
      if (glitched) a.glitchUntil = GLITCH_FOREVER;
      const st = run(s, [['overclock-siphon', 1]]).state;
      expect(pw(st, 1)).toBe(5);
      expect(st.priority).toBe('p1');
      expect(firstToResolve(st)).toEqual({ first: 'p1', why: glitched ? 'crown' : 'anchor' });
    }
  });
});
