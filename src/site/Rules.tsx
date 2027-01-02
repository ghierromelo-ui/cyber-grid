// ─── Website rulebook: the whole game on one screen, in short plain lines ───
import { useState } from 'react';
import { FUSES, RIGS, type RigId } from '../engine';
import { RIG_COLOR } from '../app/rigInfo';
import { RIG_PORTRAIT } from '../app/rigArt';
import { portrait } from './pics';

const BASICS: [string, string, string][] = [
  ['🏆', 'Goal', 'Most total Power on the grid after 6 turns wins.'],
  ['◆', 'Bandwidth', 'Your energy. Turn 3 gives 3, Turn 4 gives 4… Cards cost Bandwidth.'],
  ['▣', 'Place', 'Put cards on empty tiles in secret, then Lock in.'],
  ['◐', 'Reveal', 'Both players flip at the same time. Then effects happen.'],
  ['⚔', 'Clash', 'Both picked the same tile? The pricier card takes it. Same price: both go back to hand.'],
  ['✚', 'Neighbours', 'Effects reach up, down, left and right. Never diagonal.'],
];

const WORDS: [string, string][] = [
  ['Module', 'A card. The big number is its Power.'],
  ['Power', 'Points. Yours on the grid add up to your score.'],
  ['On-Reveal', 'Happens once, the turn the card flips.'],
  ['Ongoing', 'Works every turn while the card stays.'],
  ['Quick', 'Its On-Reveal goes before the others.'],
  ['Destroyed', 'A Module at 0 Power leaves the grid.'],
  ['Shield', 'Blocks the next hit on that Module.'],
  ['Stasis', 'Frozen: −1 Power, its effects switch off, it can\'t fuse.'],
  ['Slow', 'Your next On-Reveals go last.'],
  ['Timer / Mine', 'Counts down, then goes off.'],
  ['Chain-Fuse', '3 matching pieces in a line (or an L) merge into one huge Module.'],
  ['FLUSH', 'Send a card from hand to the bottom of your deck and draw a new one. Once a turn. First one free, then 1 Bandwidth.'],
  ['UNINSTALL', 'Scrap one of your own Modules to free its tile. Costs 1 Bandwidth.'],
  ['Passive', 'Your frame\'s built-in bonus. Always on.'],
  ['Scorched tile', 'Next Module placed there gets −1.'],
  ['Overcharged tile', 'Next Module placed there gets +1.'],
  ['IGNITED tile', 'On fire for 2 turns: −1 to the enemy on it each turn. Max 4 fires.'],
  ['FRACTURED', 'A Module that survived a hit and is below its printed Power (crimson cracks). Back to full Power clears it.'],
  ['GLITCH', 'Its Ongoing effect is off. "1T": until the end of next turn. Without a timer: until it leaves the grid.'],
  ['Overclock', 'Double the stakes. Rival accepts or Aborts. Stakes also double on Turn 6.'],
];

/** One plain line for how each frame plays and what its passive does. A new frame without one shows its own text. */
export const PLAN: Partial<Record<RigId, { plan: string; passive: string }>> = {
  striker: { plan: 'Fast and aggressive. Fill rows with Blades and fuse early.', passive: 'Fill a line or fuse early: +1 Bandwidth next turn. Final turn: Blades next to Blades get +1.' },
  aegis: { plan: 'Control. Shields, Stasis and traps. Hold the centre.', passive: 'Blocks the first enemy hit on you each match. Final turn: untouched Modules on the centre cross get +1.' },
  chrono: { plan: 'Plays the long game with timers and mines that go off later.', passive: 'From Turn 3, Time cards next to a friend get +1. Once a match, a loss by 3 or less becomes a tie (most tiles wins).' },
  salvage: { plan: 'Recycles. FLUSH and UNINSTALL to dig for the right cards.', passive: 'First UNINSTALL free. Each FLUSH or UNINSTALL banks a Scrap Charge. 3 Charges on Turn 4 or 5: +2 on a Purge or Cycle card.' },
  zenith: { plan: 'Saves energy, then fires huge Beams at the end.', passive: 'End a turn with Bandwidth left: +1 Charge (max 3). Final turn: your biggest Beam gets +1 per Charge.' },
  torch: { plan: 'Sets tiles on fire, burns enemies standing on them, then cashes the fires in.', passive: 'Your Modules never burn. First Module you play onto a fire each turn gets +1.' },
  crux: { plan: 'Wants to be hit: every hit it survives is stored as Kinetic, then paid back with GLITCH and a big punch.', passive: 'Each time one of your Modules loses Power and survives: +1 Kinetic (max 4). Glitch-Fist, Rebound-Pulse and FRACTURE-BREAKER spend it.' },
  lobo: { plan: 'Hunts one target: MARKS the strongest Rival, then hits it from anywhere on the grid.', passive: 'From Turn 2 the strongest enemy is MARKED. Moving, or landing with no friend beside you, adds up to +2 damage to your next hit on it that turn.' },
};

const TABS = [['basics', 'The basics'], ['words', 'Card words'], ['frames', 'The frames']] as const;

export function Rules() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('basics');
  const rigs = Object.keys(RIGS) as RigId[];
  return (
    <div className="s-rules rv">
      <div className="s-rules-tabs" role="tablist" aria-label="How to play">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" id={`rules-${id}`} aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'basics' && (
        <ol className="s-basics" role="tabpanel" aria-labelledby="rules-basics">
          {BASICS.map(([icon, t, d], i) => (
            <li key={t}><span className="s-b-icon" aria-hidden="true">{icon}</span><b><small>{i + 1}</small> {t}</b><p>{d}</p></li>
          ))}
        </ol>
      )}

      {tab === 'words' && (
        <dl className="s-words" role="tabpanel" aria-labelledby="rules-words">
          {WORDS.map(([w, d]) => <div key={w}><dt>{w}</dt><dd>{d}</dd></div>)}
        </dl>
      )}

      {tab === 'frames' && (
        <div className="s-archs" role="tabpanel" aria-labelledby="rules-frames">
          {rigs.map((id) => {
            const r = RIGS[id], p = PLAN[id], f = FUSES.find((x) => x.rig === id);
            return (
              <article key={id} className="s-arch" style={{ ['--rc' as string]: RIG_COLOR[id] }}>
                <img {...portrait(RIG_PORTRAIT[id]?.stand ?? '', '80px')} alt="" loading="lazy" />
                <div>
                  <h3>{r.name} <small>{r.style}</small></h3>
                  <p>{p?.plan ?? r.style}</p>
                  <p><em>Passive · {r.passiveName}:</em> {p?.passive ?? r.passiveText}</p>
                  {f && <p><em>Fuse:</em> {f.name} ({f.power} Power){f.shape === 'line' ? ', straight lines only' : ''}</p>}
                </div>
              </article>
            );
          })}
          <p className="s-dim small s-arch-note">Neutral Modules work in any deck. Tap any card in the game to read exactly what it does.</p>
        </div>
      )}
    </div>
  );
}
