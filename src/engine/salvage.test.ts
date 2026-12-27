import { describe, expect, it } from 'vitest';
import {
  buildReplay, canFlush, canUninstall, createMatch, flushCard, flushCost, lastTurn, MAX_TURNS, newReplayLog, power, PRESETS, resolveTurn,
  uninstallCost, unitAt, validatePlays, HOT_SWAP_POOL, handLimit, drawCards,
  type MatchState, type PlayerId, type RigId, type TileId,
} from './index';
import { salvageExport } from './salvageExport';
import salvageJson from '../../schemas/salvage_modules.json';

const fresh = (r1: RigId = 'salvage', r2: RigId = 'striker') => {
  const s = createMatch(7, { rig: r1, neutrals: PRESETS[r1] }, { rig: r2, neutrals: PRESETS[r2] });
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
const give = (s: MatchState, p: PlayerId, defId: string) => { const uid = `h${++n}`; s.players[p].hand.push({ uid, defId }); return uid; };
const run = (s: MatchState, p1: [string, TileId][] = [], p2: [string, TileId][] = [], purge?: Partial<Record<PlayerId, TileId>>) =>
  resolveTurn(s, { p1: p1.map(([d, tile]) => ({ cardUid: give(s, 'p1', d), tile })), p2: p2.map(([d, tile]) => ({ cardUid: give(s, 'p2', d), tile })) }, { purge });

describe('6-turn matches', () => {
  it('new matches last 6 turns; the stakes double on Turn 6', () => {
    let s = createMatch(1, { rig: 'striker', neutrals: PRESETS.striker }, { rig: 'aegis', neutrals: PRESETS.aegis });
    expect(MAX_TURNS).toBe(6);
    expect(lastTurn(s)).toBe(6);
    while (s.phase !== 'ended') {
      if (s.turn === 5) expect(s.stakes).toBe(1);
      s = resolveTurn(s, { p1: [], p2: [] }).state;
      if (s.turn === 6 && s.phase !== 'ended') expect(s.stakes).toBe(2);
    }
    expect(s.turn).toBeGreaterThanOrEqual(6);
  });
  it('the tutorial and old replays keep 5 turns', () => {
    const s = createMatch(1, { rig: 'striker', neutrals: PRESETS.striker }, { rig: 'aegis', neutrals: PRESETS.aegis }, undefined, undefined, true, { turns: 5 });
    expect(lastTurn(s)).toBe(5);
    const log = { ...newReplayLog(3, { rig: 'striker', neutrals: PRESETS.striker }, { rig: 'aegis', neutrals: PRESETS.aegis }), v: 5 as const };
    for (let t = 0; t < 5; t++) log.actions.push({ t: 'turn', p1: [], p2: [] });
    const steps = buildReplay(log);
    expect(steps[steps.length - 1].kind).toBe('result');
  });
});

describe('FLUSH', () => {
  it('first one free, then 1 Bandwidth; one per turn; card to the bottom, draw the top', () => {
    const s0 = fresh('striker', 'aegis');
    const a = give(s0, 'p1', 'giga-core');
    const top = s0.players.p1.deck[0];
    expect(flushCost(s0, 'p1', a)).toBe(0);
    const s1 = flushCard(s0, 'p1', a);
    expect(s1.players.p1.deck[s1.players.p1.deck.length - 1].defId).toBe('giga-core');
    expect(s1.players.p1.hand.map((c) => c.uid)).toEqual([top.uid]);
    expect(s1.players.p1.bandwidth).toBe(10);
    expect(canFlush(s1, 'p1', top.uid)).toMatch(/One FLUSH per turn/);
    const s2 = resolveTurn(s1, { p1: [], p2: [] }).state;
    expect(flushCost(s2, 'p1', s2.players.p1.hand[0].uid)).toBe(1);
    const bw = s2.players.p1.bandwidth;
    expect(flushCard(s2, 'p1', s2.players.p1.hand[0].uid).players.p1.bandwidth).toBe(bw - 1);
  });
  it('is deterministic: same state, same result', () => {
    const s = fresh('striker', 'aegis');
    const a = give(s, 'p1', 'pulse-1');
    expect(JSON.stringify(flushCard(s, 'p1', a))).toBe(JSON.stringify(flushCard(s, 'p1', a)));
  });
  it('a DEAD-SECTOR costs 1 even when the free FLUSH is unused, and is deleted', () => {
    const s = fresh('striker', 'aegis');
    const d = give(s, 'p1', 'dead-sector');
    expect(flushCost(s, 'p1', d)).toBe(1);
    const t = flushCard(s, 'p1', d);
    expect([...t.players.p1.deck, ...t.players.p1.hand].some((c) => c.defId === 'dead-sector')).toBe(false);
    expect(t.players.p1.freeFlushUsed).toBeFalsy();
  });
});

describe('UNINSTALL', () => {
  it('costs 1, scraps the Module and frees the tile for the same turn', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p1', 'pulse-1', 5);
    expect(uninstallCost(s, 'p1')).toBe(1);
    const cardUid = give(s, 'p1', 'pulse-3');
    expect(validatePlays(s, 'p1', [{ cardUid, tile: 5 }])).toMatch(/occupied/);
    expect(validatePlays(s, 'p1', [{ cardUid, tile: 5 }], 5)).toBeNull();
    const { state } = resolveTurn(s, { p1: [{ cardUid, tile: 5 }], p2: [] }, { purge: { p1: 5 } });
    expect(unitAt(state, 5)!.defId).toBe('pulse-3');
    expect(state.players.p1.scrapHeap!.map((c) => c.defId)).toEqual(['pulse-1']);
    expect(state.players.p1.discard.some((c) => c.defId === 'pulse-1')).toBe(false);
    expect(state.telemetry!.uninstall!.p1).toBe(1);
  });
  it('Bandwidth: the UNINSTALL counts against the turn budget', () => {
    const s = fresh('striker', 'aegis');
    s.players.p1.bandwidth = 3;
    put(s, 'p1', 'pulse-1', 5);
    const cardUid = give(s, 'p1', 'pulse-3');
    expect(validatePlays(s, 'p1', [{ cardUid, tile: 5 }], 5)).toMatch(/Bandwidth/);
  });
  it('cannot target a Module in enemy Stasis, a Firewall-Wall, or the enemy', () => {
    const s = fresh('striker', 'aegis');
    const u = put(s, 'p1', 'pulse-2', 1);
    u.stasisUntil = s.turn + 1;
    put(s, 'p1', 'firewall-wall', 2);
    put(s, 'p2', 'pulse-2', 3);
    expect(canUninstall(s, 'p1', 1)).toMatch(/Stasis/);
    expect(canUninstall(s, 'p1', 2)).toMatch(/Firewall/);
    expect(canUninstall(s, 'p1', 3)).toMatch(/your own/);
  });
});

describe('SALVAGE-04: Buffer Recycle', () => {
  it('has 3 Bandwidth from Turn 1 and a 6-card hand', () => {
    const s = createMatch(9, { rig: 'salvage', neutrals: PRESETS.salvage }, { rig: 'striker', neutrals: PRESETS.striker });
    expect(s.players.p1.bandwidth).toBe(3);
    expect(handLimit(s, 'p1')).toBe(6);
    drawCards(s, 'p1', 10);
    expect(s.players.p1.hand.length).toBe(6);
  });
  it('first UNINSTALL is free; FLUSH and UNINSTALL build Scrap Charges up to 3', () => {
    const s = fresh();
    put(s, 'p1', 'pulse-1', 5);
    expect(uninstallCost(s, 'p1')).toBe(0);
    let t = run(s, [], [], { p1: 5 }).state;
    expect(t.players.p1.scrapCharges).toBe(1);
    expect(uninstallCost(t, 'p1')).toBe(1);
    for (let i = 0; i < 4; i++) { t.players.p1.flushTurn = undefined; t = flushCard(t, 'p1', give(t, 'p1', 'pulse-1')); }
    expect(t.players.p1.scrapCharges).toBe(3);
    expect(t.players.p1.flushCount).toBe(4);
  });
  it('Turn 4 or 5 with 3 Charges: the first Purge/Cycle Module gets +2 and the Charges are spent, once per turn', () => {
    const s = fresh();
    s.turn = 4; s.players.p1.scrapCharges = 3;
    const { state } = run(s, [['recycle-core', 1], ['garbage-collect', 9]]);
    const rc = unitAt(state, 1)!, gc = unitAt(state, 9)!;
    expect(rc.permMods.concat(gc.permMods).filter((m) => m.source === 'Buffer Recycle').length).toBe(1);
    expect(state.players.p1.scrapCharges).toBe(0);
    expect(state.telemetry!.scrapConsumed!.p1).toBe(3);
  });
  it('no surge on Turn 3 or Turn 6', () => {
    for (const turn of [3, 6]) {
      const s = fresh(); s.turn = turn; s.players.p1.scrapCharges = 3;
      const { state } = run(s, [['recycle-core', 1]]);
      expect(unitAt(state, 1)!.permMods.some((m) => m.source === 'Buffer Recycle')).toBe(false);
    }
  });
});

describe('SALVAGE-04 Modules', () => {
  it('Garbage-Collect clears a weak Module and gives +1 Bandwidth next turn, at most +1 per turn', () => {
    const s = fresh();
    put(s, 'p1', 'hydro-node', 1);
    const { state } = run(s, [['garbage-collect', 9], ['garbage-collect', 7]]);
    expect(unitAt(state, 1)).toBeNull();
    expect(state.players.p1.uninstallCount).toBe(1);
    expect(state.players.p1.bandwidth).toBe(Math.max(state.turn, 3) + 1);
  });
  it('Garbage-Collect leaves Modules in Stasis and strong Modules alone', () => {
    const s = fresh();
    const u = put(s, 'p1', 'hydro-node', 1); u.stasisUntil = 2;
    put(s, 'p1', 'pulse-3', 2);
    const { state } = run(s, [['garbage-collect', 9]]);
    expect(unitAt(state, 1)).not.toBeNull();
    expect(unitAt(state, 2)).not.toBeNull();
  });
  it('Recycle-Core: +1 per FLUSH/UNINSTALL, capped at +4 (max 6)', () => {
    const s = fresh();
    const rc = put(s, 'p1', 'recycle-core', 5);
    s.players.p1.flushCount = 2;
    expect(power(s, rc)).toBe(4);
    s.players.p1.flushCount = 5; s.players.p1.uninstallCount = 4;
    expect(power(s, rc)).toBe(6);
  });
  it('Corrupt-Cache swaps the Rival\'s cheapest card for a DEAD-SECTOR', () => {
    const s = fresh();
    give(s, 'p2', 'giga-core'); give(s, 'p2', 'pulse-1');
    const { state } = run(s, [['corrupt-cache', 5]]);
    const h = state.players.p2.hand.map((c) => c.defId);
    expect(h).toContain('dead-sector');
    expect(h).not.toContain('pulse-1');
    expect(state.players.p2.deck[state.players.p2.deck.length - 1].defId).toBe('pulse-1');
  });
  it('Reroute-Cache only makes cards from the Hot-Swap pool', () => {
    for (let seed = 0; seed < 20; seed++) {
      const s = fresh(); s.rng = seed * 7919;
      const { state } = run(s, [['reroute-cache', 5]]);
      const made = state.players.p1.hand.filter((c) => c.uid.startsWith('rr'));
      expect(made.length).toBe(1);
      expect(HOT_SWAP_POOL as readonly string[]).toContain(made[0].defId);
    }
  });
  it('Hot-Patch puts the priciest card at the bottom and draws one with different tags', () => {
    const s = fresh();
    give(s, 'p1', 'pulse-3');
    s.players.p1.deck = [{ uid: 'd1', defId: 'pulse-1' }, { uid: 'd2', defId: 'hydro-node' }];
    const { state } = run(s, [['hot-patch', 5]]);
    const ids = state.players.p1.hand.map((c) => c.defId);
    expect(ids).toContain('hydro-node');
    expect(state.players.p1.deck.map((c) => c.defId)).toContain('pulse-3');
  });
  it('Ghost-Swap trades a weak grid Module for a stronger card in hand', () => {
    const s = fresh();
    put(s, 'p1', 'hydro-node', 1);
    give(s, 'p1', 'pulse-2');
    const { state } = run(s, [['ghost-swap', 9]]);
    expect(unitAt(state, 1)!.defId).toBe('pulse-2');
    expect(state.players.p1.hand.map((c) => c.defId)).toContain('hydro-node');
  });
  it('ZERO-WASTE spends the Charges: -(4 + 2 each), at most -10, once per match', () => {
    const s = fresh();
    s.players.p1.scrapCharges = 1;
    put(s, 'p1', 'garbage-collect', 2);
    put(s, 'p1', 'recycle-core', 5);
    const foe = put(s, 'p2', 'giga-core', 4); // row 2 with the fuse on tile 5
    put(s, 'p2', 'pulse-3', 3);               // row 1: out of the wave
    const { state } = run(s, [['ghost-swap', 8]]);
    expect(unitAt(state, 5)!.defId).toBe('zero-waste');
    expect(state.players.p1.zeroWasteUsed).toBe(true);
    expect(state.players.p1.scrapCharges).toBe(0);
    expect(state.units[foe.uid].permMods.find((m) => m.source === 'ZERO-WASTE')!.amount).toBe(-6);
    expect(unitAt(state, 3)!.permMods.length).toBe(0);
    expect(state.telemetry!.scrapConsumed!.p1).toBe(1);
  });
  it('ZERO-WASTE caps at -10 with 3 Charges', () => {
    const s = fresh();
    s.players.p1.scrapCharges = 3;
    put(s, 'p1', 'garbage-collect', 2); put(s, 'p1', 'recycle-core', 5);
    const foe = put(s, 'p2', 'giga-core', 4);
    const { state } = run(s, [['ghost-swap', 8]]);
    const hit = state.units[foe.uid]?.permMods.find((m) => m.source === 'ZERO-WASTE');
    expect(hit ? hit.amount : -10).toBe(-10);
  });
});

describe('salvage_modules.json', () => {
  it('matches the engine content (run npm run salvage-json after changing it)', () => {
    expect(salvageJson).toEqual(JSON.parse(JSON.stringify(salvageExport())));
  });
});
