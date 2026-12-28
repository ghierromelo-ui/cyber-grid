import { describe, expect, it } from 'vitest';
import { HUD_STATES, hudArt, hudState } from './Hud';
import { RIGS, type RigId } from '../engine';

const base = { lead: 0, finalTurn: false, stakes: 1 };

describe('battle status HUD', () => {
  it('has all seven panels for every frame', () => {
    for (const rig of Object.keys(RIGS) as RigId[]) for (const s of HUD_STATES) expect(hudArt(rig, s), `${rig}-${s}`).toBeTruthy();
  });
  it('starts on Normal', () => expect(hudState(base)).toBe('normal'));
  it('shows the result first', () => {
    expect(hudState({ ...base, result: 'win', moment: 'hit' })).toBe('evil');
    expect(hudState({ ...base, result: 'lose', lead: 9 })).toBe('panic');
    expect(hudState({ ...base, result: 'draw' })).toBe('normal');
  });
  it('reacts to the moment on screen', () => {
    expect(hudState({ ...base, moment: 'hit', lead: 10 })).toBe('critical');
    expect(hudState({ ...base, moment: 'fuse', lead: -10 })).toBe('synchro');
  });
  it('follows the standing', () => {
    expect(hudState({ ...base, finalTurn: true, lead: -3 })).toBe('chaos');
    expect(hudState({ ...base, finalTurn: true, lead: -4 })).toBe('normal');
    expect(hudState({ ...base, lead: -5 })).toBe('panic');
    expect(hudState({ ...base, lead: 5 })).toBe('evil');
    expect(hudState({ ...base, stakes: 2, lead: 2 })).toBe('double');
    expect(hudState({ ...base, stakes: 2, lead: 6 })).toBe('evil');
  });
});
