import { useState } from 'react';
import { FUSES, MODULES, RIGS, deckList, moduleDef, type Loadout } from '../engine';
import { CardPic, Glyph } from './Art';
import { CardFace } from './CardView';
import { TIPS } from './tips';

const FILTERS = [
  { id: 'all', label: 'All' }, { id: 'striker', label: 'STRIKER' }, { id: 'aegis', label: 'AEGIS' }, { id: 'chrono', label: 'CHRONO' },
  { id: 'neutral', label: 'Neutral' }, { id: 'fuse', label: 'Fuse pieces' }, { id: 'fuses', label: 'Chain-Fuses' },
] as const;
type F = (typeof FILTERS)[number]['id'];

export function CardDetail({ id, active, onClose }: { id: string; active?: Loadout; onClose: () => void }) {
  const fuse = FUSES.find((f) => f.id === id);
  const m = fuse ? null : moduleDef(id);
  const inFuse = m ? FUSES.find((f) => f.pieces.includes(m.id)) : null;
  const inDeck = active && m ? deckList(active).includes(m.id) : false;
  const kind = m?.onReveal ? 'On-Reveal' : m?.ongoing ? 'Ongoing' : m ? 'Vanilla' : 'Chain-Fuse';
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="cd-title" onClick={onClose}>
      <div className="sheet detail" onClick={(e) => e.stopPropagation()}>
        <div className="detail-top">
          {m ? <div className="card big"><CardFace defId={m.id} /></div> : <div className="fusebig"><CardPic id={id} size={64} /><b>{fuse!.power}</b></div>}
          <div>
            <h2 id="cd-title">{m?.name ?? fuse!.name}</h2>
            <p className="chips">
              <span>{m ? (m.rig ? RIGS[m.rig].name : 'Neutral') : fuse!.rig ? RIGS[fuse!.rig].name : 'Neutral'}</span>
              <span>{kind}</span>
              {m && <span>Cost {m.cost}</span>}
              <span>Power {m?.power ?? fuse!.power}</span>
              {m && m.timing !== 'standard' && <span className={`timing ${m.timing}`}>{m.timing === 'quick' ? 'Quick' : 'Delayed'}</span>}
              {m && !m.rig && <span>Max {m.copyCap} {m.copyCap === 1 ? 'copy' : 'copies'}</span>}
            </p>
            {m && m.tags.length > 0 && <p className="chips tags">{m.tags.map((t) => <span key={t}>#{t}</span>)}</p>}
          </div>
        </div>
        <p className="dtext">{m?.text ?? fuse!.text}</p>
        {fuse && <p>Pieces: {fuse.pieces.map((p) => moduleDef(p).name).join(' + ')}, in any line.</p>}
        {inFuse && <p className="fuse-note"><Glyph id={inFuse.id} size={18} /><span>Piece of <b>{inFuse.name}</b> ({inFuse.pieces.map((p) => moduleDef(p).name).join(' + ')})</span></p>}
        <p className="tip"><b>Tip.</b> {TIPS[id]}</p>
        {m?.counterTag && <p className="dim"><b>Countered by:</b> {m.counterTag}</p>}
        {m && active && <p className="dim">{inDeck ? 'In your active deck.' : m.rig && m.rig !== active.rig ? `Only for ${RIGS[m.rig].name} decks.` : 'Not in your active deck.'}</p>}
        <div className="row"><button className="primary" onClick={onClose} autoFocus>Close</button></div>
      </div>
    </div>
  );
}

export function Library({ active }: { active: Loadout }) {
  const [f, setF] = useState<F>('all');
  const [open, setOpen] = useState<string | null>(null);
  const mods = MODULES.filter((m) =>
    f === 'all' ? true : f === 'neutral' ? m.rig === null : f === 'fuse' ? m.fusePiece : f === 'fuses' ? false : m.rig === f,
  ).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  const inDeck = new Set(deckList(active));
  return (
    <div className="library">
      <div className="lib-head">
        <span className="dim">{MODULES.length} Modules · {FUSES.length} Chain-Fuses · tap a card for details</span>
        <div className="filters scroller" role="tablist">
          {FILTERS.map((x) => <button key={x.id} role="tab" aria-selected={f === x.id} className={`chip ${f === x.id ? 'on' : ''}`} onClick={() => setF(x.id)}>{x.label}</button>)}
        </div>
      </div>
      {f !== 'fuses' && (
        <div className="lib-grid">
          {mods.map((m) => (
            <button key={m.id} className={`card ${inDeck.has(m.id) ? 'indeck' : ''}`} onClick={() => setOpen(m.id)} aria-label={`${m.name} details`}>
              <CardFace defId={m.id} />
            </button>
          ))}
        </div>
      )}
      {(f === 'all' || f === 'fuses') && (
        <div className="fuse-cards">
          {FUSES.map((fu) => (
            <button key={fu.id} className="fusecard" onClick={() => setOpen(fu.id)}>
              <CardPic id={fu.id} size={40} />
              <span><b>{fu.name}</b> <em>{fu.power} Power</em><br />{fu.pieces.map((p) => moduleDef(p).name).join(' + ')}</span>
            </button>
          ))}
        </div>
      )}
      <p className="dim small">Cards outlined in mint are in your active deck.</p>
      {open && <CardDetail id={open} active={active} onClose={() => setOpen(null)} />}
    </div>
  );
}
