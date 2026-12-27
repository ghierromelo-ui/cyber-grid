import { describe, expect, it } from 'vitest';
import { newProfile, TUTORIAL_REWARD } from './profile';
import { itemById } from './shop';
import { finishTutorial } from './tutorialReward';

describe('tutorial reward', () => {
  it('pays Cred and the Cadet Emblem once, and equips the emblem', () => {
    const p = newProfile('NeonFox', 'Volt', 'striker');
    const a = finishTutorial(p);
    expect(a.tutorialDone).toBe(true);
    expect(a.cred).toBe(p.cred + TUTORIAL_REWARD.cred);
    expect(a.owned?.[TUTORIAL_REWARD.item]).toBe(1);
    expect(a.equipped?.emblem).toBe(TUTORIAL_REWARD.item);
    const b = finishTutorial(a);
    expect(b).toBe(a); // replaying pays nothing
  });
  it('players who finished before the reward existed get it on a replay', () => {
    const old = { ...newProfile('Old', 'Bot', 'aegis'), tutorialDone: true };
    expect(finishTutorial(old).cred).toBe(old.cred + TUTORIAL_REWARD.cred);
  });
  it('the Cadet Emblem cannot be bought', () => {
    expect(itemById(TUTORIAL_REWARD.item)?.price).toBeNull();
  });
});
