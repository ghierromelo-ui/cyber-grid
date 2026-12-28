import { useState, type ReactNode } from 'react';
import { FUSES, type TileId } from '../engine';
import { Glyph } from './Art';

type Cell = 'p1' | 'p2' | 'hl' | 'x' | 'f' | '';
function Mini({ cells, labels = {} }: { cells: Partial<Record<TileId, Cell>>; labels?: Partial<Record<TileId, string>> }) {
  return (
    <div className="mini-grid" aria-hidden="true">
      {([1, 2, 3, 4, 5, 6, 7, 8, 9] as TileId[]).map((t) => <span key={t} className={`mc ${cells[t] ?? ''}`}>{labels[t] ?? ''}</span>)}
    </div>
  );
}

/** The rules in five short cards: one picture and a few one-liners each. Details live in the tutorial and the card inspector. */
const CHAPTERS: { id: string; title: string; body: (onTutorial?: () => void) => ReactNode }[] = [
  { id: 'basics', title: 'Goal', body: (onTutorial) => (
    <section className="g-card">
      <Mini cells={{ 1: 'p2', 2: 'p1', 3: 'p1', 5: 'f', 6: 'p2', 7: 'p1', 9: 'p2' }} labels={{ 1: '4', 2: '3', 3: '8', 5: '14', 6: '5', 7: '5', 9: '6' }} />
      <div>
        <h3>Most Power after 6 turns wins</h3>
        <ul className="g-pts">
          <li>You and your Rival share one 3×3 grid.</li>
          <li>Tap any card to see what it does.</li>
        </ul>
        {onTutorial && <button className="primary" id="guide-tutorial" onClick={onTutorial}>Play the tutorial</button>}
      </div>
    </section>
  ) },
  { id: 'turn', title: 'A turn', body: () => (
    <section className="g-card">
      <div className="g-steps" aria-hidden="true"><span>1<small>Bandwidth</small></span><span>2<small>Place</small></span><span>3<small>Lock in</small></span><span>4<small>Reveal</small></span></div>
      <div>
        <h3>Place, lock in, reveal</h3>
        <ul className="g-pts">
          <li>Turn N gives you N Bandwidth to spend on cards.</li>
          <li>Drag cards onto empty tiles, then Lock in.</li>
          <li>Both sides reveal at once.</li>
        </ul>
      </div>
    </section>
  ) },
  { id: 'board', title: 'The grid', body: () => (
    <section className="g-card">
      <Mini cells={{ 5: 'p1', 2: 'hl', 4: 'hl', 6: 'hl', 8: 'hl' }} labels={{ 5: '★' }} />
      <div>
        <h3>Neighbors matter</h3>
        <ul className="g-pts">
          <li>Effects reach up, down, left and right, never diagonally.</li>
          <li>Same tile? The pricier card wins it.</li>
          <li>The center touches the most tiles.</li>
        </ul>
      </div>
    </section>
  ) },
  { id: 'fuses', title: 'Chain-Fuse', body: () => (
    <section className="g-card">
      <Mini cells={{ 1: 'p1', 5: 'f', 9: 'p1' }} labels={{ 1: '1', 5: '2', 9: '3' }} />
      <div>
        <h3>3 pieces in a line merge</h3>
        <ul className="g-pts">
          <li>Line up the 3 pieces of a fuse to make one big Module.</li>
          <li>Block your Rival's line by taking the open tile.</li>
        </ul>
        <ul className="fuse-list">
          {FUSES.map((f) => <li key={f.id}><Glyph id={f.id} size={18} /> <b>{f.name}</b> {f.power}</li>)}
        </ul>
      </div>
    </section>
  ) },
  { id: 'stakes', title: 'Stakes', body: () => (
    <section className="g-card">
      <div className="g-stakes" aria-hidden="true"><b>1x</b><i>›</i><b>2x</b><i>›</i><b>8x</b></div>
      <div>
        <h3>Raise it or run</h3>
        <ul className="g-pts">
          <li>Stakes double on Turn 6.</li>
          <li>Overclock to double them again (up to 8x).</li>
          <li>Losing badly? Abort to lose less.</li>
        </ul>
      </div>
    </section>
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
