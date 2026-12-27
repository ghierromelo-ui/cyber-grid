import { TUTORIAL_REWARD, walletOf, withWallet, type Profile } from './profile';
import { shopReduce } from './shop';

/** Mark the tutorial done and pay its one-time reward (Cred + Cadet Emblem) if it was never paid. */
export function finishTutorial(p: Profile): Profile {
  if (p.tutorialReward) return p.tutorialDone ? p : { ...p, tutorialDone: true };
  const paid = { ...p, tutorialDone: true, tutorialReward: true, cred: p.cred + TUTORIAL_REWARD.cred };
  return withWallet(paid, shopReduce(walletOf(paid), { type: 'grant', id: TUTORIAL_REWARD.item }).wallet);
}
