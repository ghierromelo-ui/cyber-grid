// ─── Full-screen Module view in battle ───────────────────────────────────────
// The grid shows no card text. Tapping a card in your hand (or a Module on the
// grid) brings it up here, big: art, cost, Power, what it does and, for one on
// the grid, where its Power comes from. From your hand, "Place it" picks the
// card so the next tap on a glowing tile plays it.
import { useEffect, useRef } from 'react';
import { RIGS, isFuseId, moduleDef } from '../engine';
import { audio } from './audio';
import { describeDef } from './CardView';
import { Portal } from './Fx';
import { BigCard } from './Library';

export interface CardViewAction { label: string; disabled?: boolean; note?: string; onClick: () => void }

export function BattleCardView({ defId, owner, power, lines, action, onClose, alt }: {
  defId: string; owner?: string | null; power?: number; lines?: { label: string; amount: number }[] | null;
  action?: CardViewAction; onClose: () => void;
  /** Secondary action (FLUSH from the hand). */
  alt?: CardViewAction;
}) {
  const d = describeDef(defId);
  const m = isFuseId(defId) ? null : moduleDef(defId);
  const rig = m ? m.rig : null;
  const kind = !m ? 'Chain-Fuse' : m.onReveal ? 'On-Reveal' : m.ongoing ? 'Ongoing' : 'No effect';
  useEffect(() => { audio.sfx('deal'); }, [defId]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  // The view opens as a finger lifts off a hand card; the browser's follow-up
  // click must not land on the backdrop and close it. Close only on a tap that
  // also started on the backdrop.
  const downOnBg = useRef(false);
  return (
    <Portal>
      <div className={`bcv ${rig ? `r-${rig}` : 'neutral'} ${alt ? 'has-alt' : ''}`} role="dialog" aria-modal="true" aria-labelledby="bcv-name"
        onPointerDown={(e) => { downOnBg.current = !(e.target as HTMLElement).closest('.bcv-card,.bcv-info,.bcv-bar'); }}
        onClick={() => { if (downOnBg.current) onClose(); downOnBg.current = false; }}>
        <div className="bcv-glow" aria-hidden="true" />
        <header className="bcv-top"><span>{owner ? `${owner} · ` : ''}{rig ? RIGS[rig].name : m ? 'Neutral' : 'Chain-Fuse'}</span></header>
        <div className="bcv-card" onClick={stop}><BigCard id={defId} /></div>
        <div className="bcv-info" onClick={stop}>
          <h2 id="bcv-name">{d.name}</h2>
          <p className="bcv-stats">
            {d.cost !== null && <span className="c">◆ {d.cost} Bandwidth</span>}
            <span className="p">⚡ {power ?? d.power} Power{power !== undefined && power !== d.power ? ` (printed ${d.power})` : ''}</span>
          </p>
          <p className="bcv-text">{kind === 'No effect' ? <><b>No effect.</b> Just its Power.</> : d.text}{d.extra && <em> {d.extra}.</em>}</p>
          {lines && lines.length > 1 && (
            <div className="bcv-lines" aria-label="Where its Power comes from">
              {lines.map((l, i) => <span key={i} className={l.amount < 0 ? 'neg' : ''}>{i === 0 ? '' : l.amount >= 0 ? '+' : ''}{l.amount} {l.label}</span>)}
            </div>
          )}
          {action?.note && <p className="bcv-note">{action.note}</p>}
          {alt?.note && <p className="bcv-note alt">{alt.note}</p>}
        </div>
        <div className="bcv-bar" onClick={stop}>
          <button type="button" className="bcv-x" id="bcv-close" aria-label="Close" onClick={onClose}>✕</button>
          {alt && <button type="button" className="ghostbtn bcv-alt" id="bcv-flush" disabled={alt.disabled} onClick={alt.onClick}>{alt.label}</button>}
          {action && <button type="button" className="primary" id="bcv-place" disabled={action.disabled} onClick={action.onClick}>{action.label}</button>}
        </div>
      </div>
    </Portal>
  );
}
