import { RIGS, type TileId } from '../engine';
import { Glyph } from './Art';

type Cell = 'p1' | 'p2' | 'hl' | 'x' | 'f' | '';
function Mini({ cells, labels = {} }: { cells: Partial<Record<TileId, Cell>>; labels?: Partial<Record<TileId, string>> }) {
  return (
    <div className="mini-grid" aria-hidden="true">
      {([1, 2, 3, 4, 5, 6, 7, 8, 9] as TileId[]).map((t) => <span key={t} className={`mc ${cells[t] ?? ''}`}>{labels[t] ?? ''}</span>)}
    </div>
  );
}

export function Guide({ onTutorial }: { onTutorial?: () => void }) {
  return (
    <div className="guide">
      <section className="g-hero">
        <div>
          <h2>How to play</h2>
          <p>Two players share one 3×3 grid for <b>5 turns</b>. After Turn 5, whoever has the most total <b>Power</b> on the grid wins. A match takes about 3 minutes.</p>
          {onTutorial && <button className="primary" id="guide-tutorial" onClick={onTutorial}>Play the tutorial</button>}
        </div>
        <Mini cells={{ 1: 'p2', 2: 'p1', 3: 'p1', 5: 'f', 6: 'p2', 7: 'p1', 9: 'p2' }} labels={{ 1: '4', 2: '3', 3: '8', 5: '14', 6: '5', 7: '5', 9: '6' }} />
      </section>

      <section>
        <h3>Each turn</h3>
        <ol className="steps">
          <li><b>Get Bandwidth.</b> You get Bandwidth equal to the turn number: 1, 2, 3, 4, then 5. Unspent Bandwidth is lost.</li>
          <li><b>Place Modules.</b> Drag cards from your hand onto empty tiles, or tap a card and then a tile. The hex on a card is its cost, the yellow number its Power.</li>
          <li><b>Lock in.</b> Both players choose in secret. You have 30 seconds.</li>
          <li><b>Reveal.</b> Everything resolves at once, in this order:</li>
        </ol>
        <div className="order">
          {['Placement & collisions', 'On-Reveal effects', 'Chain-Fuses', 'Ongoing effects'].map((s, i) => <span key={s}><b>{i + 1}</b>{s}</span>)}
        </div>
      </section>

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

      <section className="g-two">
        <div>
          <h3>Chain-Fuses</h3>
          <p>Get the 3 pieces of a fuse in one straight line (a row, column or diagonal, in any order) and they merge into one powerful unit on the middle tile. That also frees the other two tiles. Pieces have a chain icon.</p>
          <ul className="fuse-list">
            <li><Glyph id="omni-blade" size={20} /> <b>OMNI-BLADE</b> 14: Edge + Arc + Lance-Blade</li>
            <li><Glyph id="zero-kelvin" size={20} /> <b>ZERO-KELVIN</b> 10: Cryo-Spike + Barrier-Bit + Glitch-Mine</li>
            <li><Glyph id="rail-beam" size={20} /> <b>RAIL-BEAM</b> 15: Pulse-1 + Pulse-2 + Pulse-3</li>
          </ul>
        </div>
        <Mini cells={{ 1: 'p1', 5: 'f', 9: 'p1' }} labels={{ 1: '1', 5: '2', 9: '3' }} />
      </section>

      <section>
        <h3>Destroyed and protected</h3>
        <p>A Module whose Power drops to 0 or below from an On-Reveal or On-Fuse effect is destroyed. Ongoing effects like Glitch-Mine can lower a Module to 0 but never destroy it. Barrier-Bit, Firewall-Wall, RAIL-BEAM and AEGIS's middle row protect against this. A shield icon marks protected units.</p>
      </section>

      <section>
        <h3>Rigs</h3>
        <div className="rig-rows">
          {Object.values(RIGS).map((r) => <p key={r.id}><b>{r.name}</b> · {r.passiveName}: {r.passiveText}</p>)}
        </div>
      </section>

      <section>
        <h3>Overclock and Cred</h3>
        <p>Any time before Turn 5 resolves, either player can hit <b>Overclock</b> to double the stakes (1x → 2x → 4x). The other player must accept or <b>Disconnect</b>. Disconnecting loses the match at the old stakes. After someone raises, only the other player can raise next. Each stake level is worth 10 Cred.</p>
      </section>

      <section>
        <h3>Tips</h3>
        <ul className="tips">
          <li>Tap or hover over any card or tile to see its full text and how its Power adds up.</li>
          <li>The Deck button during a match shows your hand, what's left in your deck, and your discards.</li>
          <li>Contest the centre: tile 5 touches the most neighbours.</li>
          <li>Save Giga-Core for Turn 5, on a tile with few empty neighbours.</li>
        </ul>
      </section>
    </div>
  );
}
