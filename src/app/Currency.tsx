// ─── What each currency is, how to earn it and what it buys ─────────────────
import { useEffect } from 'react';
import { kernelLevel } from './kernel';
import { moduleSlotsOf, type Profile } from './profile';

export interface CurrencyDef { id: string; icon: string; name: string; what: string; earn: string[]; spend: string; amount: (p: Profile) => string }
export const CURRENCIES: CurrencyDef[] = [
  { id: 'cred', icon: '◆', name: 'Cred', amount: (p) => p.cred.toLocaleString(),
    what: 'The main currency. It is never lost, even when you lose a match.',
    earn: ['Finish matches: +10, and more for wins (Pulse Ladder pays by the stakes)', 'Win streaks on the Pulse Ladder', 'Daily and weekly missions, and weekly event tiers', 'Pulse Ladder rank rewards and the end-of-season payout', 'Firewall Breach node bounties'],
    spend: 'Shop items: new frames like CHRONO-07, skins, card foils, grid themes, emblems and extras. There are no real-money prices.' },
  { id: 'dust', icon: '✦', name: 'Flux-Dust', amount: (p) => (p.fluxDust ?? 0).toLocaleString(),
    what: 'Shared upgrade material for the look of your Module cards.',
    earn: ['Every finished match: +10, and more for wins', 'Firewall Breach bounties', 'Pulse Ladder rank rewards', 'Mastery pass levels'],
    spend: 'Card upgrades (Stock → Plated → Neon → Holo → Prime) and Forks, together with Sync-Bits. Looks only: never Power.' },
  { id: 'bits', icon: '⬡', name: 'Sync-Bits', amount: () => 'per card',
    what: 'Per-card progress. Each Module card has its own Sync-Bits.',
    earn: ['Play a Module in a match: +1 Sync-Bit for that card', 'Firewall Breach bounties add extra'],
    spend: 'That card’s next upgrade or Fork, in Collection › Cards. Universal Sync-Bits (below) fill any gap.' },
  { id: 'ubits', icon: '⬢', name: 'Universal Sync-Bits', amount: (p) => (p.syncBitsUniversal ?? 0).toLocaleString(),
    what: 'Sync-Bits that work on any card.',
    earn: ['Mastery pass levels', 'Pulse Ladder rank rewards'],
    spend: 'Automatically top up any card’s Sync-Bits when you upgrade or Fork it.' },
  { id: 'coins', icon: '⟳', name: 'Fork Reroll Coins', amount: (p) => (p.forkRerollCoins ?? 0).toLocaleString(),
    what: 'Re-roll part of a Forked card’s look.',
    earn: ['Mastery pass levels', 'Pulse Ladder rank rewards (ranks ending in 7)'],
    spend: 'Reroll the finish or the flare of a Forked Prime card, in the card viewer.' },
  { id: 'shards', icon: '⬣', name: 'Clock-Shards', amount: (p) => `${p.ladder?.shards ?? 0} / 10`,
    what: 'Pulse Ladder progress. 10 Clock-Shards make a rank.',
    earn: ['Win Pulse Ladder matches. A match stakes 1 Shard; the final turn and every accepted Overclock double it, up to 8'],
    spend: 'Nothing: they climb the ladder. Losing drops the stakes, and Abort costs less than losing.' },
  { id: 'kl', icon: 'KL', name: 'Kernel Level', amount: (p) => String(kernelLevel(p.collection)),
    what: 'Your collection score: the total of every card upgrade and Fork you own.',
    earn: ['Upgrade and Fork Module cards'],
    spend: 'Nothing: it shows your collection progress and helps matchmaking find fair Rivals.' },
  { id: 'xp', icon: '★', name: 'Telemetry XP', amount: () => 'per frame',
    what: 'Mastery pass progress for the frame you play.',
    earn: ['Finish and win matches with that frame', 'Chain-Fuses, its passive, Overclocked turns won', 'Upgrading or Forking Blade, Pulse or Overclock cards in its decks'],
    spend: 'Levels on its free 30-level Mastery pass in the Shop. You claim each reward yourself.' },
  { id: 'slots', icon: '+', name: 'Look slots', amount: (p) => String(moduleSlotsOf(p)),
    what: 'How many Look presets you can save.',
    earn: ['Mastery pass levels'],
    spend: 'Save more Look presets (outfit sets) in Collection.' },
];

export function CurrencySheet({ profile, focus, onClose }: { profile: Profile; focus?: string; onClose: () => void }) {
  useEffect(() => { if (focus) document.getElementById(`cur-${focus}`)?.scrollIntoView({ block: 'start' }); }, [focus]);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="cur-title" onClick={onClose}>
      <div className="sheet wide scrolly cursheet" onClick={(e) => e.stopPropagation()}>
        <div className="gs-head"><h2 id="cur-title">Currencies</h2><button className="iconbtn" id="cur-close" aria-label="Close" onClick={onClose}>✕</button></div>
        <p className="dim">Everything is earned by playing. Nothing here can be bought with money, and none of it changes a card's Power.</p>
        {CURRENCIES.map((c) => (
          <section key={c.id} id={`cur-${c.id}`} className={`cur ${focus === c.id ? 'on' : ''}`}>
            <span className={`cur-ico ci-${c.id}`} aria-hidden="true">{c.icon}</span>
            <div>
              <h3>{c.name} <small>{c.amount(profile)}</small></h3>
              <p>{c.what}</p>
              <span className="cur-k">How to earn</span>
              <ul>{c.earn.map((e) => <li key={e}>{e}</li>)}</ul>
              <span className="cur-k">What it’s for</span>
              <p>{c.spend}</p>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
