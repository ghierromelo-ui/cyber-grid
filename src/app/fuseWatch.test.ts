import { describe, expect, it } from 'vitest';
import type { Telemetry } from '../engine';
import { tallyFuses, watchStatus } from './fuseWatch';

const tel = (p1: string[], p2: string[]) => ({ fuses: { p1: p1.length, p2: p2.length }, fused: { p1, p2 } }) as unknown as Telemetry;

describe('fuse watch', () => {
  it('tallies each fused card once per match, for both seats', () => {
    let s = tallyFuses(undefined, tel(['rail-beam', 'rail-beam'], ['omni-blade']), { p1: 'aegis', p2: 'striker' }, 'p1');
    s = tallyFuses(s, tel([], ['rail-beam']), { p1: 'striker', p2: 'aegis' }, 'p1');
    expect(s['aegis:rail-beam']).toEqual({ n: 2, won: 1 });
    expect(s['striker:omni-blade']).toEqual({ n: 1, won: 0 });
  });
  it('flags AEGIS-09 RAIL-BEAM only over its limit and with enough matches', () => {
    expect(watchStatus({ 'aegis:rail-beam': { n: 10, won: 10 } })[0].flag).toBe(false);
    expect(watchStatus({ 'aegis:rail-beam': { n: 40, won: 30 } })[0].flag).toBe(false);
    expect(watchStatus({ 'aegis:rail-beam': { n: 40, won: 38 } })[0].flag).toBe(true);
  });
  it('the engine records which fuses landed', async () => {
    const { createMatch, resolveTurn, PRESETS } = await import('../engine');
    let s = createMatch(1, { rig: 'striker', neutrals: PRESETS.striker }, { rig: 'aegis', neutrals: PRESETS.aegis });
    s.telemetry!.fused = undefined;
    expect(resolveTurn(s, { p1: [], p2: [] }).state.telemetry!.fused).toBeUndefined();
  });
});
