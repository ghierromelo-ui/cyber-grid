// TORCH-23, the IGNITED tile state and the six terrain / movement neutrals (schemaVersion 2.1.0).
import { describe, expect, it } from 'vitest';
import {
  FUSES, IGNITE_TURNS, MAX_IGNITED, NEUTRAL_IDS, PRESETS, RIGS, conduitFire, createMatch, extinguishTiles, ignitedTiles, isIgnited,
  lightTile, moduleDef, power, resolveTurn, unitAt, validateLoadout,
  type MatchState, type PlayerId, type RigId, type TileId,
} from './index';
import { torchExport } from './torchExport';
import torchJson from '../../schemas/torch23_and_neutrals_v2.json';

const fresh = (r1: RigId = 'torch', r2: RigId = 'striker') => {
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
const NEUTRALS = ['cryo-scrubber', 'mirage-relay', 'thermal-conduit', 'magnet-rail', 'ash-harvester', 'overload-vent'];
const SIGNATURE = ['cinder-vent', 'ember-cloak', 'flare-knuckle', 'backdraft-valve', 'slag-furnace'];

describe('content', () => {
  it('schemas/torch23_and_neutrals_v2.json matches the engine (run npm run torch-json after changes)', () => {
    expect(torchJson).toEqual(JSON.parse(JSON.stringify(torchExport())));
  });
  it('TORCH-23: 100 HP frame, hand limit 6, 3 base Bandwidth, 5 signature Modules and SUPERNOVA-DRIVE', () => {
    const r = RIGS.torch;
    expect([r.name, r.handLimit, r.baseBandwidth]).toEqual(['TORCH-23', 6, 3]);
    expect(r.signature).toEqual(SIGNATURE);
    expect(SIGNATURE.map((id) => [moduleDef(id).cost, moduleDef(id).power])).toEqual([[1, 3], [2, 2], [2, 3], [3, 3], [4, 4]]);
    const f = FUSES.find((x) => x.id === 'supernova-drive')!;
    expect([f.power, f.rig, f.shape, [...f.pieces]]).toEqual([9, 'torch', 'line', ['cinder-vent', 'ember-cloak', 'flare-knuckle']]);
    expect(validateLoadout({ rig: 'torch', neutrals: PRESETS.torch })).toBeNull();
  });
  it('the 6 new neutrals are unrestricted with their printed stats', () => {
    expect(NEUTRALS.map((id) => [moduleDef(id).cost, moduleDef(id).power])).toEqual([[1, 2], [1, 1], [2, 1], [2, 2], [2, 2], [3, 3]]);
    for (const id of NEUTRALS) { expect(moduleDef(id).rig).toBeNull(); expect(NEUTRAL_IDS).toContain(id); }
    expect(validateLoadout({ rig: 'aegis', neutrals: [...NEUTRALS, 'pulse-1', 'pulse-2'] })).toBeNull();
  });
});

describe('IGNITED', () => {
  it('global cap of 4, oldest out first; re-lighting refreshes and moves to the back without adding', () => {
    const s = fresh();
    for (const t of [1, 2, 3, 4] as TileId[]) expect(lightTile(s, t, 'test', 'p1')).toBeNull();
    expect(ignitedTiles(s)).toEqual([1, 2, 3, 4]);
    s.tiles[1].state!.turns = 1;
    expect(lightTile(s, 1, 'test', 'p1')).toBeNull(); // refresh: count stays 4
    expect(ignitedTiles(s)).toEqual([2, 3, 4, 1]);
    expect(s.tiles[1].state!.turns).toBe(IGNITE_TURNS);
    expect(lightTile(s, 9, 'test', 'p1')).toBe(2); // 5th: tile 2 (now the oldest) goes out
    expect(ignitedTiles(s)).toEqual([3, 4, 1, 9]);
    expect(ignitedTiles(s)).toHaveLength(MAX_IGNITED);
  });
  it('extinguishTiles returns exactly how many went out', () => {
    const s = fresh();
    lightTile(s, 1, 'test', 'p1'); lightTile(s, 2, 'test', 'p1');
    expect(extinguishTiles(s, [1, 2, 3, 1])).toBe(2);
    expect(ignitedTiles(s)).toEqual([]);
  });
  it('Cinder-Vent lights the mirrored tile; the enemy there burns -1 at each of the 2 end-of-turn ticks, then it goes out', () => {
    const s = fresh();
    put(s, 'p2', 'pulse-3', 9);
    const before = pw(s, 9);
    let { state } = run(s, [['cinder-vent', 1]]);
    expect(pw(state, 9)).toBe(before - 1);
    expect(state.tiles[9].state).toMatchObject({ kind: 'ignited', owner: 'p1', turns: 1 });
    ({ state } = run(state));
    expect(pw(state, 9)).toBe(before - 2);
    expect(isIgnited(state, 9)).toBe(false);
  });
  it('Cinder-Vent and Flare-Knuckle have no mirrored tile on the centre', () => {
    const s = fresh();
    const { state } = run(s, [['cinder-vent', 5]]);
    expect(ignitedTiles(state)).toEqual([]);
  });
  it('burn strips a Shield first and never goes through it', () => {
    const s = fresh('torch', 'aegis');
    s.players.p2.kernelUsed = true;
    const u = put(s, 'p2', 'pulse-3', 9); u.shield = 1;
    const before = pw(s, 9);
    lightTile(s, 9, 'Cinder-Vent', 'p1');
    const { state } = run(s);
    expect(state.units[u.uid].shield ?? 0).toBe(0);
    expect(pw(state, 9)).toBe(before);
  });
  it('a burn that takes a Module to 0 destroys it, and Ash-Harvester counts it', () => {
    const s = fresh();
    put(s, 'p2', 'pulse-1', 9).permMods.push({ amount: -1, source: 'x', turn: 0 });
    const ash = put(s, 'p1', 'ash-harvester', 1);
    lightTile(s, 9, 'Cinder-Vent', 'p1');
    const { state } = run(s);
    expect(unitAt(state, 9)).toBeNull();
    expect(power(state, state.units[ash.uid])).toBe(3);
  });
  it('Afterburner Core: TORCH-23 Modules never burn, and the first one played onto a fire each turn gets +1', () => {
    const s = fresh('torch', 'torch');
    lightTile(s, 2, 'Cinder-Vent', 'p2'); lightTile(s, 4, 'Cinder-Vent', 'p2');
    const { state } = run(s, [['pulse-3', 2], ['pulse-2', 4]]);
    expect(pw(state, 2)).toBe(moduleDef('pulse-3').power + 1);
    expect(pw(state, 4)).toBe(moduleDef('pulse-2').power);
    expect(isIgnited(state, 2)).toBe(true); // fires keep burning
  });
});

describe('TORCH-23 Modules', () => {
  it('Flare-Knuckle: -3 across; on a burning tile it also puts it out and gives +1 Bandwidth next turn', () => {
    const s = fresh();
    put(s, 'p2', 'pulse-3', 9); put(s, 'p2', 'pulse-3', 8);
    const g = moduleDef('pulse-3').power;
    lightTile(s, 9, 'Cinder-Vent', 'p1');
    const { state } = run(s, [['flare-knuckle', 1], ['flare-knuckle', 2]]);
    expect(pw(state, 9)).toBe(g - 3);
    expect(pw(state, 8)).toBe(g - 3);
    expect(isIgnited(state, 9)).toBe(false);
    expect(state.players.p1.bandwidth).toBe(Math.max(state.turn, RIGS.torch.baseBandwidth) + 1);
  });
  it('Backdraft-Valve pulls an enemy onto the fire in its row for -2', () => {
    const s = fresh();
    put(s, 'p2', 'pulse-3', 3);
    const g = pw(s, 3);
    lightTile(s, 2, 'Cinder-Vent', 'p1');
    const { state } = run(s, [['backdraft-valve', 1]]);
    expect(unitAt(state, 3)).toBeNull();
    expect(pw(state, 2)).toBe(g - 2 - 1); // pulled in (-2), then burned at the end of the turn (-1)
  });
  it('Backdraft-Valve and Magnet-Rail fail cleanly on Stasis and on a centre Relay-Anchor', () => {
    let s = fresh();
    const a = put(s, 'p2', 'pulse-3', 3); a.stasisUntil = s.turn + 1;
    lightTile(s, 2, 'Cinder-Vent', 'p1');
    let r = run(s, [['backdraft-valve', 1]]);
    expect(unitAt(r.state, 3)?.defId).toBe('pulse-3');
    s = fresh();
    put(s, 'p2', 'relay-anchor', 5);
    lightTile(s, 6, 'Cinder-Vent', 'p1');
    r = run(s, [['backdraft-valve', 4]]);
    expect(unitAt(r.state, 5)?.defId).toBe('relay-anchor');
    s = fresh();
    const b = put(s, 'p2', 'pulse-1', 7); b.stasisUntil = s.turn + 1;
    r = run(s, [['magnet-rail', 1]]);
    expect(unitAt(r.state, 7)?.defId).toBe('pulse-1');
    expect(unitAt(r.state, 4)).toBeNull();
    s = fresh();
    put(s, 'p2', 'relay-anchor', 5);
    r = run(s, [['magnet-rail', 2]]);
    expect(unitAt(r.state, 5)?.defId).toBe('relay-anchor');
  });
  it('Magnet-Rail pulls the weakest enemy in its column 1 tile toward its row', () => {
    const s = fresh('striker');
    put(s, 'p2', 'pulse-1', 7);
    const { state } = run(s, [['magnet-rail', 1]]);
    expect(unitAt(state, 4)?.defId).toBe('pulse-1');
  });
  it('Slag-Furnace: +2 per fire (at most +6), then puts them all out', () => {
    const s = fresh();
    for (const t of [1, 2, 3, 4] as TileId[]) lightTile(s, t, 'Cinder-Vent', 'p1');
    const { state } = run(s, [['slag-furnace', 9]]);
    expect(pw(state, 9)).toBe(4 + 6);
    expect(ignitedTiles(state)).toEqual([]);
  });
  it('Ember-Cloak spreads a fire to a neighbouring enemy first and grows (at most +3)', () => {
    const s = fresh();
    put(s, 'p2', 'pulse-3', 6);
    const c = put(s, 'p1', 'ember-cloak', 5);
    c.permMods.push({ amount: 3, source: 'Ember-Cloak', turn: 0 });
    lightTile(s, 2, 'Cinder-Vent', 'p1');
    const { state } = run(s);
    expect(isIgnited(state, 6)).toBe(true);
    expect(power(state, state.units[c.uid])).toBe(2 + 3);
  });
  it('SUPERNOVA-DRIVE: straight lines only; lights its row and column and hits every burning enemy for -(2 + fires), at most -6', () => {
    const s = fresh();
    put(s, 'p1', 'cinder-vent', 1); put(s, 'p1', 'ember-cloak', 2);
    for (const t of [5, 8] as TileId[]) put(s, 'p2', 'pulse-3', t).permMods.push({ amount: 10, source: 'x', turn: 0 });
    lightTile(s, 4, 'test', 'p1'); lightTile(s, 7, 'test', 'p1'); lightTile(s, 6, 'test', 'p1');
    const g = pw(s, 5);
    const { state } = run(s, [['flare-knuckle', 3]]);
    expect(unitAt(state, 2)?.defId).toBe('supernova-drive');
    // The enemies' tiles are lit last, so the 4-tile cap never puts them out.
    expect(new Set(ignitedTiles(state).slice(-2))).toEqual(new Set([5, 8]));
    expect(pw(state, 5)).toBe(g - 6 - 1);
    const bent = fresh();
    put(bent, 'p1', 'cinder-vent', 1); put(bent, 'p1', 'ember-cloak', 2);
    expect(unitAt(run(bent, [['flare-knuckle', 5]]).state, 2)?.defId).toBe('ember-cloak');
  });
});

describe('terrain neutrals', () => {
  it('Cryo-Scrubber clears every tile state in its row, +2 if it cleared any', () => {
    const s = fresh('striker', 'torch');
    lightTile(s, 2, 'Cinder-Vent', 'p2'); s.tiles[3].state = { kind: 'scorched', until: s.turn + 1, by: 'x' };
    let { state } = run(s, [['cryo-scrubber', 1]]);
    expect([state.tiles[2].state, state.tiles[3].state]).toEqual([undefined, undefined]);
    expect(pw(state, 1)).toBe(4);
    ({ state } = run(fresh('striker'), [['cryo-scrubber', 1]]));
    expect(pw(state, 1)).toBe(2);
  });
  it('Mirage-Relay swaps the two mirrored tile states, turns left included', () => {
    const s = fresh('striker', 'torch');
    lightTile(s, 9, 'Cinder-Vent', 'p2'); s.tiles[9].state!.turns = 1;
    const { state } = run(s, [['mirage-relay', 1]]);
    expect(isIgnited(state, 9)).toBe(false);
    expect(isIgnited(state, 1)).toBe(false); // it moved under the Relay with 1 tick left, which ran out tonight
  });
  it('Thermal-Conduit: once per turn, and never set off by another Thermal-Conduit', () => {
    const s = fresh();
    const c = put(s, 'p2', 'thermal-conduit', 9);
    const ev: unknown[] = [];
    expect(conduitFire(s, 9, 'Thermal-Conduit', (e) => ev.push(e))).toBeNull();
    expect(conduitFire(s, 9, 'Cinder-Vent', (e) => ev.push(e))).toBe(6);
    expect(conduitFire(s, 9, 'Ember-Cloak', (e) => ev.push(e))).toBeNull();
    expect(c.conduitTurn).toBe(s.turn);
    expect(s.tiles[6].state?.kind).toBe('overcharged');
    // In a match: Cinder-Vent lighting its tile sets it off.
    const m = fresh();
    put(m, 'p2', 'thermal-conduit', 9);
    expect(run(m, [['cinder-vent', 1]]).state.tiles[6].state?.kind).toBe('overcharged');
  });
  it('Ash-Harvester counts an UNINSTALL and stops at +4', () => {
    const s = fresh('salvage');
    const h = put(s, 'p1', 'ash-harvester', 1);
    put(s, 'p1', 'pulse-1', 5);
    let { state } = run(s, [], [], { p1: 5 });
    expect(power(state, state.units[h.uid])).toBe(3);
    state.units[h.uid].permMods.push({ amount: 2, source: 'Ash-Harvester', turn: 1 });
    put(state, 'p2', 'pulse-1', 9); put(state, 'p2', 'pulse-1', 7);
    lightTile(state, 9, 'x', 'p1'); lightTile(state, 7, 'x', 'p1');
    state.units[unitAt(state, 9)!.uid].permMods.push({ amount: -moduleDef('pulse-1').power + 1, source: 'x', turn: 1 });
    state.units[unitAt(state, 7)!.uid].permMods.push({ amount: -moduleDef('pulse-1').power + 1, source: 'x', turn: 1 });
    ({ state } = run(state));
    expect([unitAt(state, 9), unitAt(state, 7)]).toEqual([null, null]);
    expect(power(state, state.units[h.uid])).toBe(2 + 4);
  });
  it('Overload-Vent: ZENITH-05 spends Charges, TORCH-23 puts out fires; -2 each, never more than -4', () => {
    let s = fresh('zenith');
    s.players.p1.charge = 3;
    put(s, 'p2', 'pulse-3', 9);
    const g = pw(s, 9);
    let { state } = run(s, [['overload-vent', 1]]);
    expect(pw(state, 9)).toBe(g - 4);
    expect(state.players.p1.charge).toBe(1 + 1); // spent 2 of 3, then Visor Overcharge banks 1 for the unspent Bandwidth
    s = fresh('torch');
    for (const t of [2, 3, 4] as TileId[]) lightTile(s, t, 'Cinder-Vent', 'p1');
    put(s, 'p2', 'pulse-3', 9);
    ({ state } = run(s, [['overload-vent', 1]]));
    expect(pw(state, 9)).toBe(g - 4);
    expect(ignitedTiles(state)).toHaveLength(1);
    s = fresh('zenith');
    s.players.p1.charge = 1;
    put(s, 'p2', 'pulse-3', 9);
    ({ state } = run(s, [['overload-vent', 1]]));
    expect(pw(state, 9)).toBe(g - 2);
  });
});
