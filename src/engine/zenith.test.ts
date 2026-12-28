import { describe, expect, it } from 'vitest';
import { createMatch, power, PRESETS, resolveTurn, unitAt, type MatchState, type PlayerId, type RigId, type TileId } from './index';

const fresh = (r1: RigId = 'zenith', r2: RigId = 'striker') => {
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
const give = (s: MatchState, p: PlayerId, defId: string) => { const uid = `h${++n}`; s.players[p].hand.push({ uid, defId }); return uid; };
const run = (s: MatchState, p1: [string, TileId][] = [], p2: [string, TileId][] = []) =>
  resolveTurn(s, { p1: p1.map(([d, tile]) => ({ cardUid: give(s, 'p1', d), tile })), p2: p2.map(([d, tile]) => ({ cardUid: give(s, 'p2', d), tile })) });

describe('ZENITH-05 Visor Overcharge', () => {
  it('banks 1 Charge when a turn ends with Bandwidth unspent, up to 3', () => {
    const s = fresh();
    s.players.p1.bandwidth = 3;
    let r = run(s, [['pulse-1', 1]]).state;
    expect(r.players.p1.charge).toBe(1);
    r.players.p1.charge = 3; r.players.p1.bandwidth = 5;
    r = resolveTurn(r, { p1: [], p2: [] }).state;
    expect(r.players.p1.charge).toBe(3);
  });
  it('spending every point of Bandwidth banks nothing; other rigs never bank', () => {
    const s = fresh('zenith', 'aegis');
    s.players.p1.bandwidth = 1; s.players.p2.bandwidth = 1;
    const r = run(s, [['pulse-1', 1]]).state;
    expect(r.players.p1.charge ?? 0).toBe(0);
    expect(r.players.p2.charge ?? 0).toBe(0);
  });
  it('final turn: the biggest Beam Module gets +1 per Charge held (Laser-Turret counts)', () => {
    const s = fresh();
    s.turn = 6; s.players.p1.charge = 2; s.players.p1.scanBoost = true;
    const laser = put(s, 'p1', 'laser-turret', 1);
    const shot = put(s, 'p1', 'visor-shot', 2);
    expect(power(s, laser)).toBe(6 + 2);
    expect(power(s, shot)).toBe(2);
    s.players.p1.scanBoost = false;
    expect(power(s, laser)).toBe(6);
  });
});

describe('ZENITH-05 Modules', () => {
  it('Visor-Shot hits the strongest enemy in its row for 1', () => {
    const s = fresh();
    const a = put(s, 'p2', 'pulse-2', 2), b = put(s, 'p2', 'pulse-3', 3), c = put(s, 'p2', 'pulse-3', 4);
    const r = run(s, [['visor-shot', 1]]).state;
    expect(power(r, r.units[b.uid])).toBe(5);
    expect(power(r, r.units[a.uid])).toBe(4);
    expect(power(r, r.units[c.uid])).toBe(6);
  });
  it('Crimson-Beam hits every enemy in its column for 2', () => {
    const s = fresh();
    const a = put(s, 'p2', 'pulse-3', 4), b = put(s, 'p2', 'pulse-3', 7), c = put(s, 'p2', 'pulse-3', 2);
    const r = run(s, [['crimson-beam', 1]]).state;
    expect(power(r, r.units[a.uid])).toBe(4);
    expect(power(r, r.units[b.uid])).toBe(4);
    expect(power(r, r.units[c.uid])).toBe(6);
  });
  it('Arm-Cannon grows +1 a turn it stays, at most +3', () => {
    const s = fresh();
    const u = put(s, 'p1', 'arm-cannon', 5, 1);
    s.turn = 1; expect(power(s, u)).toBe(2);
    s.turn = 3; expect(power(s, u)).toBe(4);
    s.turn = 6; expect(power(s, u)).toBe(5);
  });
  it('Capacitor-Belt adds a Charge; Overload-Burst spends them all for 2 + 2 each', () => {
    const s = fresh();
    s.players.p1.charge = 1;
    const foe = put(s, 'p2', 'pulse-3', 3);
    let r = run(s, [['capacitor-belt', 7]]).state;
    expect(r.players.p1.charge).toBe(2 + 1); // +1 belt, +1 bank (Bandwidth left)
    r.players.p1.bandwidth = 4;
    r = resolveTurn(r, { p1: [{ cardUid: give(r, 'p1', 'overload-burst'), tile: 1 }], p2: [] }).state;
    expect(r.units[foe.uid]).toBeUndefined(); // 6 - 8 → destroyed
    expect(r.players.p1.charge).toBe(0);
  });
  it('ZENITH-RAY fuses from its three pieces and hits its row and column for 3 + Charges', () => {
    const s = fresh();
    s.players.p1.charge = 2;
    const rowFoe = put(s, 'p2', 'giga-core', 6);
    put(s, 'p2', 'pulse-3', 9);
    const r = run(s, [['visor-shot', 1], ['arm-cannon', 4], ['crimson-beam', 7]]).state;
    const fz = unitAt(r, 4)!;
    expect(fz.defId).toBe('zenith-ray');
    expect(r.telemetry!.chargeSpent!.p1).toBe(2);
    expect(r.players.p1.charge).toBe(1); // spent 2, then banked 1 from unspent Bandwidth
    expect(r.units[rowFoe.uid].permMods.some((m) => m.source === 'ZENITH-RAY' && m.amount === -5)).toBe(true);
  });
});

describe('Overload-Burst pierces', () => {
  it('ignores Barrier-Bit and Hardened Kernel', () => {
    const s = fresh('zenith', 'aegis');
    s.players.p1.charge = 1;
    const foe = put(s, 'p2', 'pulse-3', 3);
    put(s, 'p2', 'barrier-bit', 2);
    const r = run(s, [['overload-burst', 9]]).state;
    expect(r.units[foe.uid].permMods.some((m) => m.amount === -4)).toBe(true);
    expect(r.players.p2.kernelUsed).toBeFalsy();
  });
});
