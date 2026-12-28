import { useState } from 'react';
import { rigScene } from './scenes';
import { COLLECTIBLE, FUSES, PRESETS, RIGS, deckList, moduleDef, neutralSlots, validateLoadout, type RigId } from '../engine';
import { Glyph } from './Art';
import { Bot } from './Bot';
import { CardFace } from './CardView';
import { CardDetail, FilterBar, NO_FILTER, filterModules, type CardFilter } from './Library';
import { maxLoadouts, newLoadoutId, rigsOf, type Profile, type SavedLoadout } from './profile';

/** Cost curve + fuse readiness for a deck. */
export function DeckStats({ l }: { l: SavedLoadout }) {
  const ids = deckList(l);
  const curve = [1, 2, 3, 4, 5].map((c) => ids.filter((i) => moduleDef(i).cost === c).length);
  const max = Math.max(...curve, 1);
  const avg = ids.reduce((a, i) => a + moduleDef(i).cost, 0) / ids.length;
  const pw = ids.reduce((a, i) => a + moduleDef(i).power, 0);
  return (
    <div className="deckstats">
      <div className="curve" aria-label="Cost curve">
        {curve.map((n, i) => (
          <div key={i} className="cbar"><span className="cn">{n}</span><i style={{ height: `${(n / max) * 100}%` }} /><span className="cc">{i + 1}</span></div>
        ))}
      </div>
      <div className="dnums">
        <span><b>{avg.toFixed(1)}</b> avg cost</span>
        <span><b>{pw}</b> total Power</span>
      </div>
      <ul className="ready">
        {FUSES.filter((f) => !f.rig || f.rig === l.rig).map((f) => {
          const ok = f.pieces.every((p) => ids.includes(p));
          return <li key={f.id} className={ok ? 'ok' : ''}><Glyph id={f.id} size={16} /> {f.name} {ok ? 'ready' : 'missing pieces'}</li>;
        })}
      </ul>
    </div>
  );
}

function Editor({ initial, owned, onSave, onCancel }: { initial: SavedLoadout; owned: RigId[]; onSave: (l: SavedLoadout) => void; onCancel: () => void }) {
  const [l, setL] = useState(initial);
  const [peek, setPeek] = useState<string | null>(null);
  const [f, setF] = useState<CardFilter>(NO_FILTER);
  const neutrals = COLLECTIBLE.filter((m) => m.rig === null);
  const shown = filterModules(f, neutrals);
  const slots = neutralSlots(l.rig);
  const err = validateLoadout(l) ?? (l.name.trim() ? null : 'Give the deck a name.');
  const copies = (id: string) => l.neutrals.filter((n) => n === id).length;
  // Tap adds a copy (up to the card's cap and the open slots); tapping at the cap removes every copy.
  const toggle = (id: string) => setL((x) => {
    const n = x.neutrals.filter((v) => v === id).length;
    const canAdd = n < moduleDef(id).copyCap && x.neutrals.length < neutralSlots(x.rig);
    return { ...x, neutrals: canAdd ? [...x.neutrals, id] : x.neutrals.filter((v) => v !== id) };
  });
  const setRig = (r: RigId) => setL((x) => ({ ...x, rig: r, neutrals: x.neutrals.slice(0, neutralSlots(r)) }));
  return (
    <div className="editor">
      <div className="ed-head">
        <label htmlFor="deck-name">Deck name</label>
        <input id="deck-name" value={l.name} maxLength={24} onChange={(e) => setL({ ...l, name: e.target.value })} />
      </div>
      <div className="ed-rigs">
        {(Object.keys(RIGS) as RigId[]).map((r) => {
          const locked = !owned.includes(r);
          return (
            <button key={r} className={`edrig ${l.rig === r ? 'on' : ''} ${locked ? 'locked' : ''}`} aria-pressed={l.rig === r} disabled={locked} onClick={() => setRig(r)}>
              <Bot rig={r} mood="idle" size={56} pose="stand" /><b>{RIGS[r].name}</b>{locked && <em className="lockline">Shop</em>}
            </button>
          );
        })}
      </div>
      <p className="ed-passive"><b>{RIGS[l.rig].passiveName}.</b> {RIGS[l.rig].passiveText}</p>
      <h3>Locked by Rig <span className="dim">({RIGS[l.rig].signature.length})</span></h3>
      <div className="deckrow">
        {RIGS[l.rig].signature.map((s) => <button key={s} className="card locked" onClick={() => setPeek(s)}><CardFace defId={s} /></button>)}
      </div>
      <div className="ed-pickhead">
        <h3>Your picks <span className={l.neutrals.length === slots ? 'okc' : 'badc'}>{l.neutrals.length}/{slots}</span> <span className="dim small">Up to 2 copies; high-impact cards 1.</span></h3>
        <div className="row">
          <button className="ghostbtn" onClick={() => setL({ ...l, neutrals: PRESETS[l.rig] })}>Recommended</button>
          <button className="ghostbtn" onClick={() => setL({ ...l, neutrals: [] })}>Clear</button>
        </div>
      </div>
      <FilterBar f={f} set={setF} owners={false} count={`${shown.length} of ${neutrals.length} neutral Modules · tap to add, tap i for details`} />
      <div className="pool">
        {shown.map((m) => (
          <div key={m.id} className="poolitem">
            <button className={`card ${copies(m.id) ? 'picked' : 'unpicked'}`} aria-pressed={copies(m.id) > 0} onClick={() => toggle(m.id)} aria-label={`Toggle ${m.name}, ${copies(m.id)} of ${m.copyCap}`}>
              <CardFace defId={m.id} />
              {copies(m.id) > 0 && <span className="copies">×{copies(m.id)}</span>}
              {m.copyCap === 1 && <span className="cap1" title="Max 1 copy">1</span>}
            </button>
            <button className="info" onClick={() => setPeek(m.id)} aria-label={`${m.name} details`}>i</button>
          </div>
        ))}
      </div>
      <DeckStats l={l} />
      <div className="ed-actions">
        <span className="dim">{err ?? 'Ready to save.'}</span>
        <button className="ghostbtn" onClick={onCancel}>Cancel</button>
        <button className="primary" id="deck-save" disabled={!!err} onClick={() => onSave({ ...l, name: l.name.trim() })}>Save deck</button>
      </div>
      {peek && <CardDetail id={peek} onClose={() => setPeek(null)} />}
    </div>
  );
}

export function Decks({ profile, save }: { profile: Profile; save: (p: Profile) => void }) {
  const [editing, setEditing] = useState<SavedLoadout | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const owned = rigsOf(profile);
  const MAX_LOADOUTS = maxLoadouts(profile);
  if (editing) {
    return <Editor initial={editing} owned={owned} onCancel={() => setEditing(null)} onSave={(l) => {
      const exists = profile.loadouts.some((x) => x.id === l.id);
      save({ ...profile, loadouts: exists ? profile.loadouts.map((x) => (x.id === l.id ? l : x)) : [...profile.loadouts, l], active: exists ? profile.active : l.id });
      setEditing(null);
    }} />;
  }
  const full = profile.loadouts.length >= MAX_LOADOUTS;
  return (
    <div className="decks">
      <div className="lib-head">
        <span className="dim">{profile.loadouts.length} of {MAX_LOADOUTS} deck slots used</span>
        <button className="primary" id="deck-new" disabled={full} onClick={() => setEditing({ id: newLoadoutId(), name: `Deck ${profile.loadouts.length + 1}`, rig: owned.includes(profile.botRig) ? profile.botRig : 'striker', neutrals: PRESETS[owned.includes(profile.botRig) ? profile.botRig : 'striker'] })}>New deck</button>
      </div>
      <div className="decklist">
        {profile.loadouts.map((l) => {
          const active = l.id === profile.active;
          return (
            <article key={l.id} className={`deck r-${l.rig} ${active ? 'active' : ''}`}>
              <img className="deck-art" src={rigScene(l.rig)} alt="" aria-hidden="true" loading="lazy" />
              <header>
                <Bot rig={l.rig} mood={active ? 'happy' : 'idle'} size={72} pose="stand" />
                <div><h3>{l.name}</h3><span className="dim">{RIGS[l.rig].name} · {RIGS[l.rig].style}</span></div>
                {active ? <span className="pill">Active</span> : <button className="ghostbtn" onClick={() => save({ ...profile, active: l.id, botRig: l.rig })}>Use</button>}
              </header>
              <div className="deckcards">
                {deckList(l).sort((a, b) => moduleDef(a).cost - moduleDef(b).cost).map((id, i) => (
                  <span key={i} className="pip" title={moduleDef(id).name}><Glyph id={id} size={18} /><b>{moduleDef(id).cost}</b></span>
                ))}
              </div>
              <details className="more"><summary>Cost curve and Chain-Fuses</summary><DeckStats l={l} /></details>
              <footer className="row">
                <button className="ghostbtn" onClick={() => setEditing(l)}>Edit</button>
                <button className="ghostbtn" disabled={full} onClick={() => save({ ...profile, loadouts: [...profile.loadouts, { ...l, id: newLoadoutId(), name: `${l.name} copy`.slice(0, 24) }] })}>Duplicate</button>
                <button className="ghostbtn" disabled={profile.loadouts.length <= 1} onClick={() => setConfirmDel(l.id)}>Delete</button>
              </footer>
            </article>
          );
        })}
      </div>
      {confirmDel && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="del-title">
          <div className="sheet">
            <h2 id="del-title">Delete deck?</h2>
            <p>"{profile.loadouts.find((x) => x.id === confirmDel)?.name}" will be removed.</p>
            <div className="row">
              <button className="ghostbtn" onClick={() => setConfirmDel(null)}>Keep</button>
              <button className="primary" onClick={() => {
                const rest = profile.loadouts.filter((x) => x.id !== confirmDel);
                save({ ...profile, loadouts: rest, active: profile.active === confirmDel ? rest[0].id : profile.active });
                setConfirmDel(null);
              }}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
