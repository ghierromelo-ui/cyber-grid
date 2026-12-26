// CHRONO-07 after a player unlocks it: the Shop adds a starter deck, the match is
// built the way App.tsx builds it, and both Temporal Buffer clauses fire for the
// player's seat against each Rival, as often as for the bot.
import { describe, expect, it } from 'vitest';
import { aiAcceptsOverclock, aiWantsOverclock, answerOverclock, canOverclock, chooseMoves, createMatch, overclock, PRESETS, resolveTurn, type PlayerId, type RigId } from '../engine';
import { itemById } from './shop';

function play(seed: number, rival: RigId) {
  const deck = { rig: 'chrono' as RigId, neutrals: PRESETS.chrono }; // what buying rig-chrono adds
  let s = createMatch(seed, deck, { rig: rival, neutrals: PRESETS[rival] });
  while (s.phase !== 'ended') {
    for (const p of ['p1', 'p2'] as PlayerId[]) if (s.phase === 'planning' && canOverclock(s, p) && aiWantsOverclock(s, p, seed + s.turn)) {
      s = overclock(s, p); s = answerOverclock(s, aiAcceptsOverclock(s, p === 'p1' ? 'p2' : 'p1'));
    }
    if (s.phase === 'ended') break;
    s = resolveTurn(s, { p1: chooseMoves(s, 'p1', { samples: 8, seed: seed * 31 + s.turn }), p2: chooseMoves(s, 'p2', { samples: 8, seed: seed * 37 + s.turn }) }, { frames: false }).state;
  }
  return s;
}

describe('CHRONO-07 once unlocked', () => {
  it('is sold in the Shop as a frame', () => {
    expect(itemById('rig-chrono')?.rig).toBe('chrono');
  });
  for (const rival of ['striker', 'aegis'] as RigId[]) {
    it(`Temporal Buffer fires for the player against ${rival}`, () => {
      const n = { timeLink: 0, rewind: 0 }; let wins = 0;
      const N = 60;
      for (let seed = 1; seed <= N; seed++) {
        const s = play(seed, rival);
        const t = s.telemetry!.passive?.p1 ?? {};
        if (t['chrono.timeLink']) n.timeLink++;
        if (t['chrono.rewind']) n.rewind++;
        if (s.result!.winner === 'p1') wins++;
      }
      expect(n.timeLink).toBeGreaterThan(N * 0.4);
      expect(n.rewind).toBeGreaterThan(0);
      expect(wins / N).toBeGreaterThan(0.25);
      expect(wins / N).toBeLessThan(0.75);
    });
  }
});
