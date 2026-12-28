import { useState, type ReactNode } from 'react';
import { FUSES, RIGS, moduleDef, type TileId } from '../engine';
import { Glyph } from './Art';
import { Bot } from './Bot';

type Cell = 'p1' | 'p2' | 'hl' | 'x' | 'f' | '';
function Mini({ cells, labels = {} }: { cells: Partial<Record<TileId, Cell>>; labels?: Partial<Record<TileId, string>> }) {
  return (
    <div className="mini-grid" aria-hidden="true">
      {([1, 2, 3, 4, 5, 6, 7, 8, 9] as TileId[]).map((t) => <span key={t} className={`mc ${cells[t] ?? ''}`}>{labels[t] ?? ''}</span>)}
    </div>
  );
}

/** The rules, one short chapter at a time. */
const CHAPTERS: { id: string; title: string; body: (onTutorial?: () => void) => ReactNode }[] = [
  { id: 'basics', title: 'Basics', body: (onTutorial) => (
    <>
      <section className="g-hero">
        <div>
          <h3>The goal</h3>
          <p>Two players share one 3×3 grid for <b>6 turns</b>. After Turn 6, whoever has the most total <b>Power</b> on the grid wins. A match takes about 3 minutes.</p>
          {onTutorial && <button className="primary" id="guide-tutorial" onClick={onTutorial}>Play the tutorial</button>}
        </div>
        <Mini cells={{ 1: 'p2', 2: 'p1', 3: 'p1', 5: 'f', 6: 'p2', 7: 'p1', 9: 'p2' }} labels={{ 1: '4', 2: '3', 3: '8', 5: '14', 6: '5', 7: '5', 9: '6' }} />
      </section>
      <section>
        <h3>Tips</h3>
        <ul className="tips">
          <li>The grid shows no card text. Tap a card in your hand, or a Module on the grid, to bring it up full screen: its art, cost, Power, what it does and how its Power adds up.</li>
          <li>The bottom bar has Abort on the left, your Bandwidth orb in the middle and Lock in on the right. The ☰ menu has Your cards (hand, what's left in your deck, and your discards), the battle speed, the Live feed and turn recaps on or off.</li>
          <li>Each turn plays out step by step, then a recap shows what changed (turn recaps off in the ☰ menu or Profile › Settings). Use Pause or the speed button if it moves too fast.</li>
          <li>Contest the centre: tile 5 touches the most neighbours.</li>
          <li>Save Giga-Core for Turn 6, on a tile with few empty neighbours.</li>
        </ul>
      </section>
    </>
  ) },
  { id: 'turn', title: 'A turn', body: () => (
    <>
      <section>
        <h3>Each turn</h3>
        <ol className="steps">
          <li><b>Get Bandwidth.</b> You get Bandwidth equal to the turn number: 1 up to 6 (CHRONO-07 always has at least 2, SALVAGE-04 at least 3). Unspent Bandwidth is lost.</li>
          <li><b>Hands.</b> You start with 4 cards (STRIKER-01 starts with 5) and draw 1 more each turn. You can hold 8 (SALVAGE-04: 6).</li>
          <li><b>FLUSH or UNINSTALL (optional).</b> Tap a card in hand and press <b>FLUSH</b> to put it at the bottom of your deck and draw the top card: your first FLUSH each match is free, then it costs 1 Bandwidth, one per turn. Tap one of your Modules on the grid and press <b>UNINSTALL</b> (1 Bandwidth) to scrap it for good: its tile is free for a card that same turn. A Module in enemy Stasis can't be uninstalled.</li>
          <li><b>Place Modules.</b> Drag cards from your hand onto empty tiles, or tap a card, press Place it, then tap a tile. The cyan number on a card is its cost, the gold number its Power.</li>
          <li><b>Lock in.</b> Both players choose in secret. You have 60 seconds.</li>
          <li><b>Reveal.</b> Everything resolves at once, in this order:</li>
        </ol>
        <div className="order">
          {['UNINSTALL, placement & collisions', 'On-Reveal (Quick first)', 'Chain-Fuses', 'Timers', 'Ongoing effects'].map((s, i) => <span key={s}><b>{i + 1}</b>{s}</span>)}
        </div>
      </section>
    </>
  ) },
  { id: 'board', title: 'The board', body: () => (
    <>
      <section className="g-two">
        <div>
          <h3>Adjacency</h3>
          <p>Modules affect only the tiles directly above, below, left and right of them. Diagonals don't count. Tile 5 touches four tiles; corners touch two.</p>
        </div>
        <Mini cells={{ 5: 'p1', 2: 'hl', 4: 'hl', 6: 'hl', 8: 'hl' }} labels={{ 5: '★' }} />
      </section>
      <section className="g-two">
        <div>
          <h3>Collisions</h3>
          <p>If both players pick the same empty tile, the card with the <b>higher cost</b> wins it. The other card goes back to its owner's hand, and its cost is added to their Bandwidth next turn. If the costs are equal, both cards bounce.</p>
        </div>
        <div className="collide" aria-hidden="true"><span className="cc p1">3</span><span className="vs">vs</span><span className="cc p2">1</span></div>
      </section>
      <section>
        <h3>Destroyed and protected</h3>
        <p>A Module whose Power drops to 0 or below from an On-Reveal or On-Fuse effect is destroyed. Ongoing effects like Glitch-Mine can lower a Module to 0 but never destroy it. Barrier-Bit, Firewall-Wall and AEGIS-09's Barrier and Node Modules protect against this. A shield icon marks protected units.</p>
      </section>
    </>
  ) },
  { id: 'fuses', title: 'Chain-Fuses', body: () => (
    <>
      <section className="g-two">
        <div>
          <h3>Chain-Fuses</h3>
          <p>Get the 3 pieces of a fuse into one chain, in any order, and they merge into one powerful unit on the middle tile. A chain is a straight line (row, column or diagonal) or a bent L of three tiles touching side by side; in an L the fuse lands on the corner. That also frees the other two tiles. Pieces have a chain icon.</p>
          <p><b>Chain-Link:</b> once one or two pieces of a fuse are down with room for the rest, your draw each turn is a missing piece from your deck. Block a rival's chain by playing into its open tile.</p>
          <ul className="fuse-list">
            {FUSES.map((f) => (
              <li key={f.id}><Glyph id={f.id} size={20} /> <b>{f.name}</b> {f.power}: {f.pieces.map((x) => moduleDef(x).name).join(' + ')}</li>
            ))}
          </ul>
        </div>
        <Mini cells={{ 1: 'p1', 5: 'f', 9: 'p1' }} labels={{ 1: '1', 5: '2', 9: '3' }} />
      </section>
    </>
  ) },
  { id: 'time', title: 'Time', body: () => (
    <>
      <section className="timeguide">
        <h3>Time mechanics</h3>
        <ul className="tips">
          <li><Glyph id="i-stasis" size={16} /> <b>Stasis.</b> A Module in Stasis has -1 Power, its Ongoing effect is off, its On-Reveal is skipped and it cannot be part of a Chain-Fuse. It lasts until the end of the next turn.</li>
          <li><Glyph id="i-quick" size={16} /> <b>Quick.</b> Quick On-Reveals resolve before all others. Tick-Lock is always Quick; Haste-Bus makes its neighbours Quick.</li>
          <li><b>Slow.</b> Hourglass-Mine Slows the Modules it hits: next turn, that player's On-Reveals resolve last.</li>
          <li><b>⧗ Timers.</b> Delayed effects show a timer that ticks down by 1 at the end of each turn and fires at 0. Hourglass-Mine's timer sits on the mine. PARADOX-EDGE's afterimage is a ghost 👻 drawn on its tile: it is not a card and takes no space, so you can still play on that tile. It strikes once, then fades.</li>
          <li><Glyph id="i-echo" size={16} /> <b>Echo.</b> Phase-Echo repeats last turn's cheapest Module. Cards returned by Epoch-Rewind are Echoed and cannot Chain-Fuse again.</li>
        </ul>
      </section>
    </>
  ) },
  { id: 'decks', title: 'Decks & Rigs', body: () => (
    <>
      <section>
        <h3>Deckbuilding</h3>
        <p>A deck is 12 cards: your Rig's signature Modules plus neutral picks (8 for STRIKER and AEGIS, 7 for CHRONO). You may run up to 2 copies of a neutral Module, or 1 of a high-impact card (marked 1 in the deck editor).</p>
      </section>
      <section>
        <h3>Rigs</h3>
        <div className="rig-rows">
          {Object.values(RIGS).map((r) => (
            <article key={r.id} className={`rigrow r-${r.id}`}>
              <Bot rig={r.id} mood="idle" size={64} pose="stand" />
              <div><b>{r.name}</b> <span className="dim">· {r.style}</span><p><em>{r.passiveName}.</em> {r.passiveText}</p></div>
            </article>
          ))}
        </div>
      </section>
    </>
  ) },
  { id: 'cred', title: 'Stakes & modes', body: () => (
    <>
      <section>
        <h3>Stakes, Overclock and Abort</h3>
        <p>Every match starts at <b>1x</b>. When Turn 6 begins the stakes <b>double automatically</b>. Before that, either player can hit <b>Overclock</b> to double them again (up to 8x). The other player must accept or <b>Abort</b>. After someone raises, only the other player can raise next.</p>
        <p><b>Abort</b> retreats: you lose the match, but only at the stakes before the final-turn double, so retreating from a lost Turn 6 costs half as much as losing it.</p>
      </section>
      <section>
        <h3>Battle Hub modes</h3>
        <p><b>Pulse Ladder</b> is ranked. Win to gain Clock-Shards equal to the stakes, lose to drop them. Every 10 Shards is a rank, from Node (1) through Relay, Packet, Bus, Cache, Proxy, Daemon, Kernel, Overlord, Singularity and Apex to <b>Root</b> (100), where Shards become Root points on the leaderboard. From Packet up you cannot fall below a tier you reached. Seasons last 4 or 5 weeks and pay Cred for your best tier; you then restart 8 ranks lower.</p>
        <p><b>Sandbox Link</b> is unranked: pick any Rival and test decks with no Shards at stake. <b>Firewall Breach</b> is six weekly event nodes with rule twists and a boss, each paying a Cred, Sync-Bits and Flux-Dust bounty once. <b>Port Direct</b> is a custom lobby: toggle rules, pick a Rival and strength, and share the port code. Port Direct is always against a bot.</p>
        <p><b>Live PvP</b> is player vs player. Sign in, then Quick Match a real Rival for <b>PvP Rating</b> (it starts at 1000 and goes on the PvP leaderboard), or Challenge a friend with a 6-letter code (friend matches are unrated). You both plan in secret and the board flips when both of you lock in. The rating only moves when both games agree on the result; if a Rival goes quiet for 90 seconds you can claim the win.</p>
      </section>
      <section>
        <h3>Cred, Kernel Level and Forks</h3>
        <p><b>Cred</b> is earned by playing and never lost: +10 for finishing, more for wins (by stakes on the Ladder), streak bonuses, missions, events and season payouts. Every Rig, CHRONO-07 included, unlocks with Cred.</p>
        <p>Modules you play earn <b>Sync-Bits</b>, and matches pay <b>Flux-Dust</b>. Spend both in the card inspector to upgrade a Module's finish from Stock to Prime; every upgrade raises your <b>Kernel Level</b>. A Prime Module can <b>Fork</b>: it rolls a finish and flare you don't own yet from your Fork pool, and a <b>Fork Reroll Coin</b> swaps the newest roll for another. Playing a Module fills its own <b>Mastery</b> track. All of this is looks only: no upgrade changes Power, cost or effects. Matchmaking uses your hidden rating, blended a little with your Kernel bracket.</p>
        <p><b>Rig Mastery</b>: each match earns Telemetry XP for the Rig you played (full in Pulse Ladder and Firewall Breach, half in Sandbox Link, none in Port Direct), with bonuses for wins, streaks, Chain-Fuses, your Rig's passive, Overclocked turns won with Blade or Pulse Modules, and upgrading or Forking those Modules. The 30-level track (STRIKER-01 first) pays Sync-Bits, Flux-Dust, Reroll Coins, deck slots, titles, emotes, badges, VFX and chassis looks. Claim rewards on the Rig screen.</p>
        <p>The Shop is cosmetic and convenience only. Everything is bought with Cred you earn by playing: there are no real-money prices. Three items a day are on deal. Nothing sold changes stats, Energy or what you can unlock.</p>
      </section>
    </>
  ) },
];

export function Guide({ onTutorial }: { onTutorial?: () => void }) {
  const [at, setAt] = useState(0);
  const c = CHAPTERS[at];
  return (
    <div className="guide">
      <nav className="g-chapters scroller" aria-label="Guide chapters">
        {CHAPTERS.map((x, i) => (
          <button key={x.id} id={`g-${x.id}`} className={`chip ${i === at ? 'on' : ''}`} aria-current={i === at ? 'page' : undefined} onClick={() => setAt(i)}>
            <b>{i + 1}</b> {x.title}
          </button>
        ))}
      </nav>
      <div className="g-body" key={c.id}>{c.body(onTutorial)}</div>
      <div className="g-nav">
        <button className="ghostbtn" disabled={at === 0} onClick={() => setAt(at - 1)}>‹ {at > 0 ? CHAPTERS[at - 1].title : 'Back'}</button>
        <span className="dim small">{at + 1} / {CHAPTERS.length}</span>
        <button className="ghostbtn" id="g-next" disabled={at === CHAPTERS.length - 1} onClick={() => setAt(at + 1)}>{at < CHAPTERS.length - 1 ? CHAPTERS[at + 1].title : 'Done'} ›</button>
      </div>
    </div>
  );
}
