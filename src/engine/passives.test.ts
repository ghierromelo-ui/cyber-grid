// Every Rig passive clause, tested with that Rig in BOTH seats: the player's bot
// (p1) and the rival bot (p2) must get exactly the same passive.
import { describe, expect, it } from 'vitest';
import {
  createMatch, KERNEL_TILES, PASSIVE_CLAUSES, PRESETS, power, powerBreakdown, resolveTurn, RIGS, unitAt,
  type MatchState, type PlayerId, type RigId, type TileId,
} from './index';

const other = (p: PlayerId): PlayerId => (p === 'p1' ? 'p2' : 'p1');
/** A blank match with `rig` in seat `me` and `vs` in the other seat. */
function seat(rig: RigId, me: PlayerId, vs: RigId) {
  const [r1, r2] = me === 'p1' ? [rig, vs] : [vs, rig];
  const s = createMatch(7, { rig: r1, neutrals: PRESETS[r1] }, { rig: r2, neutrals: PRESETS[r2] });
  for (const p of ['p1', 'p2'] as PlayerId[]) { s.players[p].hand = []; s.players[p].bandwidth = 10; }
  return s;
}
let n = 0;
const put = (s: MatchState, p: PlayerId, defId: string, tile: TileId) => {
  const uid = `t${++n}`;
  s.units[uid] = { uid, defId, kind: 'module', owner: p, tile, placedTurn: 0, permMods: [], ongoingDisabled: false };
  s.tiles[tile].unit = uid;
  return s.units[uid];
};
type L = [string, TileId, TileId?][];
const run = (s: MatchState, me: PlayerId, mine: L = [], theirs: L = []) => {
  const mk = (p: PlayerId, list: L) => list.map(([d, tile, target]) => {
    const uid = `h${++n}`; s.players[p].hand.push({ uid, defId: d });
    return { cardUid: uid, tile, target };
  });
  const plays = { [me]: mk(me, mine), [other(me)]: mk(other(me), theirs) } as Record<PlayerId, ReturnType<typeof mk>>;
  return resolveTurn(s, plays);
};
const pw = (s: MatchState, t: TileId) => power(s, unitAt(s, t)!);
const fired = (s: MatchState, p: PlayerId, clause: string) => s.telemetry!.passive?.[p]?.[clause] ?? 0;

for (const me of ['p1', 'p2'] as PlayerId[]) {
  const them = other(me);
  describe(`passives in seat ${me}`, () => {
    it('STRIKER refund: first full line of three gives +1 Bandwidth next turn, once', () => {
      const s = seat('striker', me, 'aegis');
      put(s, me, 'pulse-1', 1); put(s, me, 'pulse-1', 2);
      const a = run(s, me, [['pulse-1', 3]]).state;
      expect(a.players[me].bandwidth).toBe(2 + 1);
      expect(fired(a, me, 'striker.refund')).toBe(1);
      put(a, me, 'pulse-1', 4); put(a, me, 'pulse-1', 5);
      const b = run(a, me, [['pulse-1', 6]]).state; // a second line: no second refund
      expect(b.players[me].bandwidth).toBe(3);
      expect(fired(b, me, 'striker.refund')).toBe(1);
    });
    it('STRIKER refund also triggers on the first Chain-Fuse', () => {
      const s = seat('striker', me, 'aegis');
      put(s, me, 'edge-blade', 4); put(s, me, 'lance-blade', 6);
      const a = run(s, me, [['arc-blade', 5]]).state;
      expect(a.players[me].bandwidth).toBe(2 + 1);
    });
    it('STRIKER refund does not fire for the other Rigs', () => {
      const s = seat('aegis', me, 'striker');
      put(s, me, 'pulse-1', 1); put(s, me, 'pulse-1', 2);
      const a = run(s, me, [['pulse-1', 3]]).state;
      expect(a.players[me].bandwidth).toBe(2);
    });
    it('STRIKER final boost: Blade/Pulse next to a Blade +1, landing at the final scan', () => {
      const s = seat('striker', me, 'aegis');
      put(s, me, 'edge-blade', 5); put(s, me, 'pulse-1', 4);
      s.turn = 6; expect(pw(s, 4)).toBe(2); // final turn, scan not reached yet
      s.players[me].scanBoost = true; expect(pw(s, 4)).toBe(3);
      expect(pw(s, 5)).toBe(2);
    });
    it('final-scan passives visibly add their Power when announced (frame before vs. after)', () => {
      const s = seat('striker', me, 'aegis');
      put(s, me, 'edge-blade', 5); put(s, me, 'pulse-1', 4);
      s.turn = 6;
      const r = run(s, me);
      const i = r.events.findIndex((e) => e.kind === 'passive' && e.text.startsWith('Adrenaline Bus'));
      expect(i).toBeGreaterThan(-1);
      const before = r.events.slice(0, i).reverse().find((e) => e.frame)?.frame;
      const at = (f: NonNullable<typeof before>) => power({ ...s, ...f, players: f === r.events[i].frame ? r.state.players : s.players } as MatchState, f.units[f.tiles[4].unit!]);
      expect(before ? at(before) : pw(s, 4)).toBe(2);
      expect(at(r.events[i].frame!)).toBe(3);
      expect(pw(r.state, 4)).toBe(3);
      expect(r.state.result).toBeTruthy();
    });
    it('AEGIS first block: the first enemy debuff is blocked, the next one lands', () => {
      const s = seat('aegis', me, 'striker');
      put(s, me, 'pulse-2', 4); put(s, me, 'pulse-2', 2);
      const a = run(s, me, [], [['arc-blade', 1]]); // -1 to tiles 2 and 4: the first is blocked
      expect(a.events.some((e) => e.kind === 'passive' && /Hardened Kernel blocks/.test(e.text))).toBe(true);
      expect([pw(a.state, 2), pw(a.state, 4)].sort()).toEqual([3, 4]);
      expect(fired(a.state, me, 'aegis.firstBlock')).toBe(1);
    });
    it('AEGIS first block stops Stasis too', () => {
      const s = seat('aegis', me, 'chrono');
      put(s, me, 'pulse-3', 5);
      const a = run(s, me, [], [['tick-lock', 1]]).state;
      expect(unitAt(a, 5)!.stasisUntil).toBeUndefined();
    });
    it('AEGIS intact: on the final turn, undebuffed Modules on the centre cross get +1', () => {
      const s = seat('aegis', me, 'striker');
      expect(KERNEL_TILES).toEqual([2, 4, 5, 6, 8]);
      put(s, me, 'pulse-1', 5); put(s, me, 'pulse-1', 1);
      const hit = put(s, me, 'pulse-2', 2);
      hit.permMods.push({ amount: -1, source: 'Arc-Blade' });
      s.turn = 6; expect(pw(s, 5)).toBe(2);
      s.players[me].scanBoost = true;
      expect(pw(s, 5)).toBe(3); // centre, untouched
      expect(pw(s, 1)).toBe(2); // corner: not on the cross
      expect(pw(s, 2)).toBe(3); // debuffed: no bonus (4 - 1)
    });
    it('CHRONO time link: from Turn 3, Time Modules next to a friend get +1', () => {
      const s = seat('chrono', me, 'striker');
      put(s, me, 'tick-lock', 5); put(s, me, 'pulse-1', 4); put(s, me, 'tick-lock', 9);
      s.turn = 2; expect(pw(s, 5)).toBe(2);
      s.turn = 3;
      expect(pw(s, 5)).toBe(2); // linked, but not announced yet
      for (const u of Object.values(s.units)) u.tbLinked = true; // resolve announces it on the board
      expect(pw(s, 5)).toBe(3);
      expect(pw(s, 9)).toBe(2); // alone
      expect(pw(s, 4)).toBe(2); // not a Time Module
      expect(powerBreakdown(s, unitAt(s, 5)!).lines.some((l) => l.label === 'Temporal Buffer')).toBe(true);
    });
    it('CHRONO time link: from Turn 3 a mine with a friendly neighbour ticks twice', () => {
      const s = seat('chrono', me, 'striker');
      s.turn = 3;
      put(s, me, 'pulse-1', 4); put(s, them, 'pulse-3', 6);
      const a = run(s, me, [['hourglass-mine', 5]]).state;
      expect(unitAt(a, 5)).toBeNull(); // detonated the same turn
      expect(pw(a, 6)).toBe(2);
      expect(fired(a, me, 'chrono.timeLink')).toBeGreaterThanOrEqual(1);
    });
    it('CHRONO time link: the +1 lands visibly as its own event, and the timer speed-up is shown', () => {
      const s = seat('chrono', me, 'striker');
      s.turn = 3;
      put(s, me, 'pulse-1', 4); put(s, them, 'pulse-3', 6);
      const { events } = run(s, me, [['hourglass-mine', 5]]);
      const link = events.find((e) => e.kind === 'passive' && e.text.startsWith('Temporal Buffer') && e.tiles.includes(5) && !e.badge)!;
      expect(link).toBeTruthy();
      const i = events.indexOf(link);
      const before = events[i - 1].frame!.units, after = link.frame!.units;
      const uid = Object.values(after).find((u) => u.tile === 5)!.uid;
      expect(before[uid].tbLinked).toBeFalsy();
      expect(after[uid].tbLinked).toBe(true);
      expect(events.some((e) => e.kind === 'passive' && e.badge === '⧗ ticks ×2')).toBe(true);
    });
    it('CHRONO rewind: a close final-scan loss becomes a tie decided on tiles, once, stakes down', () => {
      const s = seat('chrono', me, 'striker');
      s.turn = 6; s.stakes = 4;
      put(s, me, 'pulse-1', 1); put(s, me, 'pulse-1', 2); put(s, me, 'pulse-1', 7); // 6 Power, 3 tiles
      put(s, them, 'pulse-3', 9); put(s, them, 'pulse-1', 8); // 8 Power, 2 tiles: a 2-point loss
      const { state, events } = run(s, me);
      expect(events.some((e) => e.kind === 'rewind')).toBe(true);
      expect(state.result!.winner).toBe(me); // more tiles
      expect(state.result!.rewound).toBe(me);
      expect(state.result!.stakes).toBe(2);
      expect(fired(state, me, 'chrono.rewind')).toBe(1);
    });
    it('CHRONO rewind cannot save a big loss or a tiebreaker loss', () => {
      const big = seat('chrono', me, 'striker');
      big.turn = 6;
      put(big, me, 'pulse-1', 1); put(big, them, 'pulse-3', 9);
      expect(run(big, me).state.result!.winner).toBe(them); // 4-point loss: too far
      const tie = seat('chrono', me, 'striker');
      tie.turn = 6;
      put(tie, me, 'pulse-1', 1); put(tie, them, 'pulse-1', 9); put(tie, them, 'hydro-node', 5);
      const r = run(tie, me).state.result!; // 2 vs 3: a 1-point loss, but tiles 1-2
      expect(r.rewound).toBe(me);
      expect(r.winner).toBe(them);
    });
    it('every passive that changes no Power still shows a result on the board or meter (badge)', () => {
      // AEGIS block
      const ag = seat('aegis', me, 'striker');
      put(ag, me, 'pulse-2', 4); put(ag, me, 'pulse-2', 2);
      const blk = run(ag, me, [], [['arc-blade', 1]]).events.find((e) => /Hardened Kernel blocks/.test(e.text))!;
      expect(blk.badge).toMatch(/blocked/);
      // ZENITH bank: the frame carries the new Charge so the meter moves at the event
      const z = seat('zenith', me, 'striker');
      z.turn = 2; put(z, me, 'pulse-1', 1);
      const ze = run(z, me).events;
      const bank = ze.find((e) => /Visor Overcharge: \+1 Charge/.test(e.text))!;
      expect(bank.badge).toMatch(/Charge/);
      expect(bank.frame!.ps![me].charge).toBe(1);
      expect(ze[ze.indexOf(bank) - 1].frame!.ps![me].charge).toBe(0);
      // SALVAGE: an UNINSTALL by Garbage-Collect shows Buffer Recycle with the new Scrap Charge
      const sv = seat('salvage', me, 'striker');
      sv.turn = 3; put(sv, me, 'pulse-1', 1);
      const se = run(sv, me, [['garbage-collect', 2]]).events;
      const rec = se.find((e) => e.kind === 'passive' && /Buffer Recycle/.test(e.text))!;
      expect(rec.badge).toMatch(/Scrap/);
      expect(rec.frame!.ps![me].scrapCharges).toBe(1);
      // STRIKER refund
      const st = seat('striker', me, 'aegis');
      st.turn = 2; put(st, me, 'pulse-1', 1); put(st, me, 'pulse-1', 2);
      const ref = run(st, me, [['pulse-1', 3]]).events.find((e) => /Adrenaline Bus: first full line/.test(e.text))!;
      expect(ref.badge).toBe('+1 Bandwidth next turn');
    });
  });
}

describe('Rig stats', () => {
  it('opening hand and Bandwidth floor are applied in both seats', () => {
    for (const rig of Object.keys(RIGS) as RigId[]) for (const me of ['p1', 'p2'] as PlayerId[]) {
      const vs: RigId = rig === 'striker' ? 'aegis' : 'striker';
      const [r1, r2] = me === 'p1' ? [rig, vs] : [vs, rig];
      const s = createMatch(3, { rig: r1, neutrals: PRESETS[r1] }, { rig: r2, neutrals: PRESETS[r2] });
      expect(s.players[me].hand).toHaveLength(RIGS[rig].openingHand);
      expect(s.players[me].bandwidth).toBe(RIGS[rig].baseBandwidth);
    }
  });
  it('every passive clause is named in the audit list', () => {
    expect(Object.keys(PASSIVE_CLAUSES).sort()).toEqual(Object.keys(RIGS).sort());
  });
});
