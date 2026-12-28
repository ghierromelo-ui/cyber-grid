import { describe, expect, it } from 'vitest';
import { RIGS, buildReplay, createMatch, moduleDef, newReplayLog, type RigId } from './index';

const NEUTRALS = ['laser-turret', 'giga-core', 'pulse-3', 'firewall-wall', 'virus-bug', 'pulse-2'];

describe('playable opening hand', () => {
  it('every opening hand holds a card that player can afford on turn 1', () => {
    for (const rig of Object.keys(RIGS) as RigId[]) {
      for (let seed = 1; seed <= 400; seed++) {
        const s = createMatch(seed, { rig, neutrals: NEUTRALS }, { rig: 'aegis', neutrals: NEUTRALS }, undefined, undefined, true);
        for (const p of ['p1', 'p2'] as const) {
          const ps = s.players[p];
          expect(ps.hand.some((c) => moduleDef(c.defId).cost <= ps.bandwidth), `${rig} seed ${seed} ${p}`).toBe(true);
        }
      }
    }
  });
  it('keeps the same cards in the deck, only the order changes', () => {
    const a = createMatch(7, { rig: 'striker', neutrals: NEUTRALS }, { rig: 'aegis', neutrals: NEUTRALS });
    const b = createMatch(7, { rig: 'striker', neutrals: NEUTRALS }, { rig: 'aegis', neutrals: NEUTRALS }, undefined, undefined, true);
    const ids = (s: typeof a) => [...s.players.p1.hand, ...s.players.p1.deck].map((c) => c.defId).sort();
    expect(ids(b)).toEqual(ids(a));
  });
  it('old v4 replays still deal the old way, new ones the new way', () => {
    const lo = { rig: 'striker' as RigId, neutrals: NEUTRALS };
    const v5 = newReplayLog(11, lo, lo);
    expect(v5.v).toBe(7);
    expect(buildReplay(v5)[0].state.players.p1.hand).toEqual(createMatch(11, lo, lo, undefined, undefined, true).players.p1.hand);
    expect(buildReplay({ ...v5, v: 4 })[0].state.players.p1.hand).toEqual(createMatch(11, lo, lo).players.p1.hand);
  });
});
