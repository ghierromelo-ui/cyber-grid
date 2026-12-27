import { describe, expect, it } from 'vitest';
import { createMatch, PRESETS, power, resolveTurn, unitAt, type MatchState, type PlayerId, type TileId } from '../engine';
import { withPayoffs } from './payoffs';

const fresh = () => {
  const s = createMatch(42, { rig: 'striker', neutrals: PRESETS.striker }, { rig: 'aegis', neutrals: PRESETS.aegis });
  s.players.p1.hand = []; s.players.p2.hand = [];
  s.players.p1.bandwidth = 10; s.players.p2.bandwidth = 10;
  return s;
};
let n = 0;
const put = (s: MatchState, p: PlayerId, defId: string, tile: TileId) => {
  const uid = `t${++n}`;
  s.units[uid] = { uid, defId, kind: 'module', owner: p, tile, placedTurn: 0, permMods: [], ongoingDisabled: false };
  s.tiles[tile].unit = uid;
};
const run = (s: MatchState, p1: [string, TileId][], p2: [string, TileId][] = []) => {
  const mk = (p: PlayerId, l: [string, TileId][]) => l.map(([defId, tile]) => { const uid = `h${++n}`; s.players[p].hand.push({ uid, defId }); return { cardUid: uid, tile }; });
  const r = resolveTurn(s, { p1: mk('p1', p1), p2: mk('p2', p2) });
  return { ...r, shown: withPayoffs(s, r.events) };
};

describe('payoff steps', () => {
  it('a Volt-Node landing next to a friend gets its own "combo" step for the boost', () => {
    const s = fresh(); put(s, 'p1', 'pulse-2', 4);
    const { shown, state } = run(s, [['volt-node', 5]]);
    const p = shown.filter((e) => e.payoff);
    expect(p).toHaveLength(1);
    expect(p[0].beneficiary).toBe('p1');
    const c = p[0].payoff!.find((x) => x.tile === 4)!;
    expect(c.to - c.from).toBe(2); expect(c.to).toBe(power(state, unitAt(state, 4)!));
    expect(c.why).toMatch(/Volt-Node aura \+2/);
    // It comes right after the placement and reuses its frame.
    const i = shown.indexOf(p[0]);
    expect(shown[i - 1].kind).toBe('place');
    expect(p[0].frame).toBe(shown[i - 1].frame);
  });
  it('a card that lands with its own bonus shows printed Power first, then the bonus', () => {
    const s = fresh(); put(s, 'p2', 'pulse-1', 3);
    const { shown } = run(s, [['lance-blade', 6]]);
    const c = shown.filter((e) => e.payoff).flatMap((e) => e.payoff!).find((x) => x.tile === 6);
    expect(c?.why).toMatch(/Enemy in column/);
    expect(c!.to - c!.from).toBe(2);
  });
  it('adds nothing when no ongoing Power changes, and never drops engine events', () => {
    const s = fresh();
    const { shown, events } = run(s, [['pulse-3', 1]], [['pulse-1', 9]]);
    expect(shown.filter((e) => !e.payoff)).toEqual(events);
    expect(shown.some((e) => e.payoff)).toBe(false);
  });
});
