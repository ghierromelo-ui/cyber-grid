// ─── Website card list: every Module and Chain-Fuse, grouped by archetype ───
import { useState } from 'react';
import { COLLECTIBLE, FUSES, RIGS, type RigId } from '../engine';
import { CardPic } from '../app/Art';
import { RIG_COLOR } from '../app/rigInfo';
import { RIG_PORTRAIT } from '../app/rigArt';
import { PLAN } from './Rules';
import { portrait } from './pics';

type Pick = 'all' | RigId | 'neutral' | 'fuses';
const NEUTRAL_COLOR = '#9aa3d6';
const rigs = Object.keys(RIGS) as RigId[];
const byCost = <T extends { cost?: number; power: number; name: string }>(a: T, b: T) => (a.cost ?? 99) - (b.cost ?? 99) || a.power - b.power || a.name.localeCompare(b.name);

export function ModuleCard({ id }: { id: string }) {
  const m = COLLECTIBLE.find((x) => x.id === id)!;
  const c = m.rig ? RIG_COLOR[m.rig] : NEUTRAL_COLOR;
  return (
    <article className="s-cl-card" style={{ ['--rc' as string]: c }}>
      <span className="s-cl-art"><CardPic id={m.id} size={56} /><i className="s-cl-cost" title="Cost">{m.cost}</i><i className="s-cl-pow" title="Power">{m.power}</i></span>
      <div>
        <h4>{m.name}</h4>
        <small>{m.rig ? RIGS[m.rig].name : 'Neutral'}{m.fusePiece ? ' · Fuse piece' : ''}</small>
        <p>{m.text}</p>
      </div>
    </article>
  );
}

export function FuseCard({ id }: { id: string }) {
  const f = FUSES.find((x) => x.id === id)!;
  const c = f.rig ? RIG_COLOR[f.rig] : NEUTRAL_COLOR;
  const names = f.pieces.map((p) => COLLECTIBLE.find((m) => m.id === p)?.name ?? p);
  return (
    <article className="s-cl-card fuse" style={{ ['--rc' as string]: c }}>
      <span className="s-cl-art"><CardPic id={f.id} size={56} /><i className="s-cl-pow" title="Power">{f.power}</i></span>
      <div>
        <h4>{f.name}</h4>
        <small>Chain-Fuse · {f.rig ? RIGS[f.rig].name : 'Neutral'}</small>
        <p><b>Pieces:</b> {names.join(' + ')}</p>
        <p>{f.text}</p>
      </div>
    </article>
  );
}

/** One archetype: who it is, how it plays, then its cards. */
function Group({ rig }: { rig: RigId | 'neutral' }) {
  const mods = COLLECTIBLE.filter((m) => (rig === 'neutral' ? m.rig === null : m.rig === rig)).sort(byCost);
  const fuses = FUSES.filter((f) => (rig === 'neutral' ? f.rig === null : f.rig === rig));
  const r = rig === 'neutral' ? null : RIGS[rig], p = rig === 'neutral' ? undefined : PLAN[rig];
  return (
    <section className="s-cl-group" style={{ ['--rc' as string]: rig === 'neutral' ? NEUTRAL_COLOR : RIG_COLOR[rig] }}>
      <header className="s-cl-head">
        {r && <img {...portrait(RIG_PORTRAIT[rig as RigId]?.stand ?? '', '60px')} alt="" loading="lazy" />}
        <div>
          <h3>{r ? r.name : 'Neutral'} <small>{r ? r.style : 'Works in any deck'}</small></h3>
          <p>{r ? (p?.plan ?? r.style) : 'Usable by every frame. Mix them with your frame\'s own Modules to build a 12-card deck.'}</p>
          {r && <p><em>Passive · {r.passiveName}:</em> {p?.passive ?? r.passiveText}</p>}
        </div>
        <span className="s-cl-count">{mods.length} Modules{fuses.length ? ` · ${fuses.length} fuse` : ''}</span>
      </header>
      <div className="s-cl-grid">
        {mods.map((m) => <ModuleCard key={m.id} id={m.id} />)}
        {fuses.map((f) => <FuseCard key={f.id} id={f.id} />)}
      </div>
    </section>
  );
}

export function CardList() {
  const [pick, setPick] = useState<Pick>('all');
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const chips: [Pick, string, string][] = [
    ['all', 'All', '#ffd84d'],
    ...rigs.map((r) => [r, RIGS[r].name, RIG_COLOR[r]] as [Pick, string, string]),
    ['neutral', 'Neutral', NEUTRAL_COLOR], ['fuses', 'Chain-Fuses', '#ffd84d'],
  ];
  const hit = (name: string, text: string) => !query || name.toLowerCase().includes(query) || text.toLowerCase().includes(query);
  const groups: (RigId | 'neutral')[] = pick === 'all' ? [...rigs, 'neutral'] : pick === 'fuses' ? [] : [pick];
  return (
    <div className="s-cl rv">
      <div className="s-cl-bar">
        <div className="s-cl-chips" role="tablist" aria-label="Archetype">
          {chips.map(([id, label, c]) => (
            <button key={id} role="tab" id={`cl-${id}`} aria-selected={pick === id} className={pick === id ? 'on' : ''} style={{ ['--rc' as string]: c }} onClick={() => setPick(id)}>{label}</button>
          ))}
        </div>
        <input className="s-cl-search" id="cl-search" type="search" placeholder="Search cards…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search cards" />
      </div>
      <p className="s-dim small s-cl-key"><i className="s-cl-cost">1</i> Cost in Bandwidth · <i className="s-cl-pow">2</i> Power</p>
      {query ? (
        <div className="s-cl-grid">
          {COLLECTIBLE.filter((m) => hit(m.name, m.text)).sort(byCost).map((m) => <ModuleCard key={m.id} id={m.id} />)}
          {FUSES.filter((f) => hit(f.name, f.text)).map((f) => <FuseCard key={f.id} id={f.id} />)}
        </div>
      ) : pick === 'fuses' ? (
        <div className="s-cl-grid">{FUSES.map((f) => <FuseCard key={f.id} id={f.id} />)}</div>
      ) : groups.map((g) => <Group key={g} rig={g} />)}
    </div>
  );
}
