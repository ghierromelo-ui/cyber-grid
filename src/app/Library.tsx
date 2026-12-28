import { useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import { COLLECTIBLE, FUSES, RIGS, deckList, fuseDef, isFuseId, moduleDef, type Loadout, type RigId } from '../engine';
import { CardPic, FullPic, Glyph, hasFullArt } from './Art';
import { audio } from './audio';
import { Portal } from './Fx';
import { TIPS } from './tips';
import { applyPreset, deletePreset, savePreset } from './presets';
import { moduleSlotsOf } from './profile';
import {
  FINISHES, FORK_COST, MASTERY_XP, MAX_TIER, finishClass, fork, forkName, forkPool, masteryLevel, masteryReward, progressOf, reroll, upgrade,
  type ModuleProgress, type Purse,
} from './kernel';
import { withCollectionXp } from './mastery';
import type { Profile } from './profile';

/** Profile access for the Kernel controls (upgrade, Fork, Mastery). */
export interface Kit { profile: Profile; save: (p: Profile) => void }

// ── Shared card filters (Library and deck editor) ──
export interface CardFilter { q: string; owner: 'all' | 'neutral' | RigId; cost: number; kind: 'all' | 'reveal' | 'ongoing' | 'vanilla' | 'piece'; sort: 'cost' | 'power' | 'name' }
export const NO_FILTER: CardFilter = { q: '', owner: 'all', cost: 0, kind: 'all', sort: 'cost' };

export function filterModules(f: CardFilter, pool = COLLECTIBLE) {
  const q = f.q.trim().toLowerCase();
  return pool.filter((m) =>
    (f.owner === 'all' || (f.owner === 'neutral' ? m.rig === null : m.rig === f.owner)) &&
    (!f.cost || (f.cost >= 5 ? m.cost >= 5 : m.cost === f.cost)) &&
    (f.kind === 'all' || (f.kind === 'reveal' ? !!m.onReveal : f.kind === 'ongoing' ? !!m.ongoing : f.kind === 'piece' ? m.fusePiece : !m.onReveal && !m.ongoing)) &&
    (!q || `${m.name} ${m.text} ${m.tags.join(' ')}`.toLowerCase().includes(q)),
  ).sort((a, b) => (f.sort === 'power' ? b.power - a.power : f.sort === 'name' ? 0 : a.cost - b.cost) || a.name.localeCompare(b.name));
}

export function FilterBar({ f, set, owners = true, count }: { f: CardFilter; set: (f: CardFilter) => void; owners?: boolean; count: string }) {
  const rigs = Object.keys(RIGS) as RigId[];
  return (
    <div className="filterbar">
      <div className="fb-row">
        <input type="search" id="card-search" placeholder="Search cards, effects, tags" value={f.q} onChange={(e) => set({ ...f, q: e.target.value })} aria-label="Search cards" />
        <select id="card-sort" value={f.sort} onChange={(e) => set({ ...f, sort: e.target.value as CardFilter['sort'] })} aria-label="Sort">
          <option value="cost">Cost</option><option value="power">Power</option><option value="name">A–Z</option>
        </select>
      </div>
      {owners && (
        <div className="filters scroller" role="tablist" aria-label="Frame">
          {(['all', 'neutral', ...rigs] as CardFilter['owner'][]).map((o) => (
            <button key={o} role="tab" aria-selected={f.owner === o} className={`chip ${f.owner === o ? 'on' : ''}`} onClick={() => set({ ...f, owner: o })}>
              {o === 'all' ? 'All' : o === 'neutral' ? 'Neutral' : RIGS[o].name}
            </button>
          ))}
        </div>
      )}
      <div className="filters scroller">
        {[0, 1, 2, 3, 4, 5].map((c) => <button key={c} className={`chip cost ${f.cost === c ? 'on' : ''}`} onClick={() => set({ ...f, cost: c })} aria-label={c ? `Cost ${c}${c === 5 ? ' or more' : ''}` : 'Any cost'}>{c ? (c === 5 ? '5+' : c) : 'Any cost'}</button>)}
        {([['all', 'All types'], ['reveal', 'On-Reveal'], ['ongoing', 'Ongoing'], ['vanilla', 'Vanilla'], ['piece', 'Fuse pieces']] as const).map(([k, l]) => (
          <button key={k} className={`chip ${f.kind === k ? 'on' : ''}`} onClick={() => set({ ...f, kind: k })}>{l}</button>
        ))}
      </div>
      <span className="dim small">{count}</span>
    </div>
  );
}

// ── Big art card ──
export function BigCard({ id, pr }: { id: string; pr?: ModuleProgress }) {
  const fuse = isFuseId(id) ? fuseDef(id) : null;
  const m = fuse ? null : moduleDef(id);
  const rig = (fuse ?? m)!.rig;
  // Holographic shine only for Chain-Fuses and legendary or special-edition Modules.
  const holo = !!fuse || !!m?.edition;
  const full = hasFullArt(id);
  return (
    <div className={`bigcard ${rig ? `r-${rig}` : 'neutral'} ${fuse ? 'fz' : ''} ${holo ? 'holo' : ''} ${full ? 'fullart' : ''} ${m?.edition ? `ed-${m.edition}` : ''} ${m ? finishClass(pr) : ''}`}>
      <div className="bc-art">{full ? <FullPic id={id} sizes="(max-width: 600px) 80vw, 360px" /> : <CardPic id={id} size={120} />}</div>
      {m && <span className="bc-cost">{m.cost}</span>}
      <span className="bc-pow">{(fuse ?? m)!.power}</span>
      {m?.fusePiece && <span className="bc-chain" title="Chain-Fuse piece"><Glyph id="i-chain" size={16} /></span>}
      <div className={`bc-name ${full ? 'sr-only' : ''}`}><b>{(fuse ?? m)!.name}</b><small>{fuse ? 'Chain-Fuse' : rig ? RIGS[rig].name : 'Neutral'}</small></div>
      {holo && <><div className="bc-holo" /><div className="bc-glare" /></>}
      {m?.edition && <span className="bc-ed">{m.edition === 'legendary' ? 'Legendary' : 'Special edition'}</span>}
      {m && pr && pr.tier > 0 && <span className="bc-tier" aria-label={`${FINISHES[pr.tier].name} finish`}>{'◆'.repeat(pr.tier)}</span>}
      {m && pr?.show && <span className="bc-flare" aria-hidden="true">{Array.from({ length: 6 }, (_, k) => <i key={k} />)}</span>}
    </div>
  );
}

/** Full-screen card viewer: tilt it, flip it, swipe through the list. */
export function CardInspect({ ids, start, active, onClose, kit }: { ids: string[]; start: number; active?: Loadout; onClose: () => void; kit?: Kit }) {
  const [i, setI] = useState(start);
  const [flip, setFlip] = useState(false);
  // Upgrade celebration over the card: tier name, rings and sparks.
  const [fx, setFx] = useState<{ n: number; label: string; sub: string; tier: number } | null>(null);
  useEffect(() => { if (!fx) return; const t = setTimeout(() => setFx(null), 2600); return () => clearTimeout(t); }, [fx]);
  const card = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const id = ids[i];
  const fuse = isFuseId(id) ? fuseDef(id) : null;
  const m = fuse ? null : moduleDef(id);
  const inFuse = m ? FUSES.find((f) => f.pieces.includes(m.id)) : null;
  const copies = active && m ? deckList(active).filter((x) => x === m.id).length : 0;
  const kind = m?.onReveal ? 'On-Reveal' : m?.ongoing ? 'Ongoing' : m ? 'Vanilla' : 'Chain-Fuse';
  const go = (d: number) => { const n = (i + d + ids.length) % ids.length; setI(n); setFlip(false); audio.sfx('deal'); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  useEffect(() => { audio.sfx('deal'); }, []);
  // Tilt toward the pointer, with a moving glare.
  const tilt = (e: RPE) => {
    const el = card.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--rx', `${(0.5 - y) * 22}deg`); el.style.setProperty('--ry', `${(x - 0.5) * 26}deg`);
    el.style.setProperty('--gx', `${x * 100}%`); el.style.setProperty('--gy', `${y * 100}%`);
  };
  const untilt = () => { const el = card.current; if (!el) return; el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); };
  const down = (e: RPE) => { swipe.current = { x: e.clientX, y: e.clientY, t: Date.now() }; };
  const up = (e: RPE) => {
    const s = swipe.current; swipe.current = null; if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && (e.target as HTMLElement).closest('.ci-card')) { setFlip((f) => !f); audio.sfx('tap'); }
  };
  const rig = (fuse ?? m)!.rig;
  return (
    <Portal><div className={`inspector ${rig ? `r-${rig}` : 'neutral'}`} role="dialog" aria-modal="true" aria-labelledby="ci-name" onPointerDown={down} onPointerUp={up}>
      <div className="in-glow" aria-hidden="true" />
      <div className="in-top">
        <span className="dim small">{i + 1} / {ids.length}</span>
        <button className="iconbtn" id="ci-close" aria-label="Close" onClick={onClose}>✕</button>
      </div>
      <div className="in-stage">
        <button className="iconbtn in-nav" aria-label="Previous card" onClick={() => go(-1)}>‹</button>
        <div className={`ci-card ${flip ? 'flipped' : ''} ${fx ? `upgrading t${fx.tier}` : ''}`} key={id} ref={card} onPointerMove={tilt} onPointerLeave={untilt}>
          {!flip ? <div className="ci-front" key="f"><BigCard id={id} pr={kit && m ? progressOf(kit.profile.collection, m.id) : undefined} /></div> : <div className="ci-back" key="b">
            <b>{(fuse ?? m)!.name}</b>
            {fuse && <p>Pieces: {fuse.pieces.map((p) => moduleDef(p).name).join(' + ')}, in a line or an L-shape (Chain-Link draws the missing pieces).</p>}
            {inFuse && <p className="fuse-note"><Glyph id={inFuse.id} size={18} /><span>Piece of <b>{inFuse.name}</b>: {inFuse.pieces.map((p) => moduleDef(p).name).join(' + ')}</span></p>}
            {TIPS[id] && <p><b className="mint">Tip.</b> {TIPS[id]}</p>}
            {m?.counterTag && <p><b className="pink">Countered by.</b> {m.counterTag}</p>}
            {m && m.tags.length > 0 && <p className="chips tags">{m.tags.map((t) => <span key={t}>#{t}</span>)}</p>}
            <small className="dim">Tap to flip back</small>
          </div>}
        </div>
        <button className="iconbtn in-nav" id="ci-next" aria-label="Next card" onClick={() => go(1)}>›</button>
        {fx && (
          <div className={`upfx t${fx.tier}`} key={fx.n} aria-hidden="true">
            <i className="uf-ring" /><i className="uf-ring r2" /><i className="uf-ring r3" /><i className="uf-flash" />
            <span className="uf-rays" />
            <span className="uf-sparks">{Array.from({ length: 18 }, (_, k) => <i key={k} style={{ ['--k' as string]: k }} />)}</span>
            <span className="uf-text"><small>{fx.sub}</small><b>{fx.label}</b><em>{'◆'.repeat(Math.max(0, fx.tier))}</em></span>
          </div>
        )}
      </div>
      <div className="in-info" key={`t${id}`}>
        <h2 id="ci-name">{(fuse ?? m)!.name}</h2>
        <p className="chips">
          <span>{rig ? RIGS[rig].name : 'Neutral'}</span><span>{kind}</span>
          {m && <span>Cost {m.cost}</span>}<span>Power {(fuse ?? m)!.power}</span>
          {m && m.timing !== 'standard' && <span className={`timing ${m.timing}`}>{m.timing === 'quick' ? 'Quick' : 'Delayed'}</span>}
          {m && !m.rig && <span>Max {m.copyCap}</span>}
        </p>
        <p className="in-text">{(fuse ?? m)!.text}</p>
        {active && m && <p className="dim small">{copies ? `In your active deck${copies > 1 ? ` ×${copies}` : ''}.` : m.rig && m.rig !== active.rig ? `Only for ${RIGS[m.rig].name} decks.` : 'Not in your active deck.'}</p>}
        {kit && m && <KernelPanel kit={kit} id={m.id} onFx={(label, sub, tier) => { setFlip(false); document.querySelector('.inspector')?.scrollTo({ top: 0, behavior: 'smooth' }); setFx((f) => ({ n: (f?.n ?? 0) + 1, label, sub, tier })); }} />}
        <p className="dim small in-hint">Tilt the card, tap it to flip, swipe for the next one.</p>
      </div>
    </div></Portal>
  );
}

/** Upgrade, Fork and Mastery: purely cosmetic, paid with Sync-Bits and Flux-Dust. */
function KernelPanel({ kit, id, onFx }: { kit: Kit; id: string; onFx?: (label: string, sub: string, tier: number) => void }) {
  const { profile, save } = kit;
  const pr = progressOf(profile.collection, id);
  const dust = profile.fluxDust ?? 0, ubits = profile.syncBitsUniversal ?? 0, rerolls = profile.forkRerollCoins ?? 0;
  const purse: Purse = { dust, ubits, rerolls, collection: profile.collection ?? {} };
  const ctx = { owned: profile.owned, unlocks: profile.unlocks, seed: profile.createdAt };
  const [msg, setMsg] = useState('');
  const next = FINISHES[pr.tier + 1];
  const mlv = masteryLevel(pr.mxp);
  const mNext = MASTERY_XP[mlv];
  const pool = forkPool(ctx);
  const left = pool.filter((k) => !pr.forks?.includes(k)).length;
  // A Reroll Coin works on the Fork on display, else the newest one.
  const target = pr.show && pr.forks?.includes(pr.show) ? pr.show : pr.last && pr.forks?.includes(pr.last) ? pr.last : undefined;
  const commit = (r: { purse: Purse; ok: boolean; error?: string }, ok: string, opts: { cred?: number; surge?: 'upgrade' | 'fork'; fx?: [string, string, number] } = {}) => {
    if (!r.ok) { setMsg(r.error ?? 'Not yet.'); audio.sfx('debuff'); return; }
    let p: Profile = { ...profile, fluxDust: r.purse.dust, syncBitsUniversal: r.purse.ubits, forkRerollCoins: r.purse.rerolls, collection: r.purse.collection, cred: profile.cred + (opts.cred ?? 0) };
    let note = ok;
    if (opts.surge) {
      // Collection surge: upgrading a tagged Module from a Rig's deck feeds that Rig's Mastery track.
      const c = withCollectionXp(p, id, opts.surge);
      p = c.profile;
      for (const g of c.gains) note += ` +${g.xp} ${RIGS[g.rig].name} Mastery XP${g.to > g.from ? ` (Lv ${g.to}!)` : ''}.`;
    }
    save(p); setMsg(note);
    if (opts.fx) { onFx?.(...opts.fx); audio.sfx('fuse'); setTimeout(() => audio.sfx('win'), 450); } else audio.sfx('buff');
  };
  const show = (key: string) => save({ ...profile, collection: { ...purse.collection, [id]: { ...pr, show: key } } });
  return (
    <div className="kpanel" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <div className="kp-row">
        <span className="kp-tier"><small>Finish</small><b>{FINISHES[pr.tier].name}</b><i aria-hidden="true">{'◆'.repeat(pr.tier)}{'◇'.repeat(MAX_TIER - pr.tier)}</i></span>
        <span className="kp-res"><small>Sync-Bits</small><b id="kp-bits">{pr.bits}{ubits > 0 && <em title="Universal Sync-Bits"> +{ubits}</em>}</b></span>
        <span className="kp-res"><small>Flux-Dust</small><b>{dust}</b></span>
        <span className="kp-res"><small>Mastery</small><b id="kp-mastery">{mlv}</b></span>
      </div>
      {mNext !== undefined && <span className="m-bar" title={`Mastery XP ${pr.mxp ?? 0} / ${mNext}`} aria-hidden="true"><i style={{ width: `${((pr.mxp ?? 0) / mNext) * 100}%` }} /></span>}
      {next ? (
        <div className="kp-up">
          <span><b>Next: {next.name}</b> <small className="dim">{next.blurb}</small></span>
          <button className="primary" id="kp-upgrade" disabled={pr.bits + ubits < next.bits || dust < next.dust}
            onClick={() => commit(upgrade(purse, id), `Upgraded to ${next.name}! Kernel Level +${next.kl}.`, { surge: 'upgrade', fx: [next.name, 'Upgraded', pr.tier + 1] })}>
            Upgrade · {next.bits} Bits · {next.dust} Dust
          </button>
        </div>
      ) : (
        <div className="kp-fork">
          <span><b>Fork</b> <small className="dim">Roll a new look you don't own from your Fork pool ({left} of {pool.length} left): +{FORK_COST.kl} Kernel Level and +{FORK_COST.mxp} Mastery XP.</small></span>
          <div className="row">
            <button className="primary" id="kp-fork" disabled={!left} onClick={() => {
              const r = fork(purse, id, ctx);
              const cred = (r.levels ?? []).reduce((a, l) => a + masteryReward(l).cred, 0);
              commit(r, r.key ? `Forked: ${forkName(r.key)}!` : '', { cred, surge: 'fork', fx: r.key ? [forkName(r.key), 'Forked', MAX_TIER] : undefined });
            }}>Fork · {FORK_COST.bits} Bits · {FORK_COST.dust} Dust</button>
          </div>
          {target && (
            <div className="kp-reroll" id="kp-reroll">
              <span className="dim small">Reroll <b>{forkName(target)}</b> · {rerolls} Reroll Coin{rerolls === 1 ? '' : 's'}</span>
              <div className="row">
                {(['finish', 'flare'] as const).map((part) => (
                  <button key={part} className="ghostbtn" id={`kp-reroll-${part}`} disabled={!rerolls}
                    onClick={() => { const r = reroll(purse, id, ctx, part, target); commit(r, r.key ? `New ${part}: ${forkName(r.key)}!` : ''); }}>
                    {part === 'finish' ? 'Reroll finish' : 'Reroll flare'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {(pr.forks?.length ?? 0) > 0 && (
        <div className="filters scroller" aria-label="Look on display">
          <button className={`chip ${!pr.show ? 'on' : ''}`} onClick={() => show('')}>{FINISHES[pr.tier].name}</button>
          {pr.forks!.map((k) => <button key={k} className={`chip ${pr.show === k ? 'on' : ''}`} onClick={() => show(k)}>{forkName(k)}</button>)}
        </div>
      )}
      {msg && <span className="kp-msg" role="status">{msg}</span>}
      <span className="dim small">Looks only: upgrades never change Power, cost or effects. Earn Sync-Bits by playing this Module.</span>
    </div>
  );
}

/** Kept for other screens: one card, no list. */
export function CardDetail({ id, active, onClose }: { id: string; active?: Loadout; onClose: () => void }) {
  return <CardInspect ids={[id]} start={0} active={active} onClose={onClose} />;
}

/** Module look presets: save the card frame + every Module's finish/flare, swap them in one tap. */
function LookPresets({ kit }: { kit: Kit }) {
  const { profile, save } = kit;
  const list = profile.lookPresets ?? [];
  const cap = moduleSlotsOf(profile);
  const [msg, setMsg] = useState('');
  const forked = Object.values(profile.collection ?? {}).some((m) => m.forks?.length);
  const doSave = (replaceId?: string) => {
    const r = savePreset(profile, replaceId ? list.find((x) => x.id === replaceId)!.name : `Look ${list.length + 1}`, replaceId);
    if (!r.ok) { setMsg(r.error); audio.sfx('debuff'); return; }
    save(r.profile); setMsg(`Saved “${r.preset.name}”.`); audio.sfx('buff');
  };
  const doApply = (id: string) => {
    const r = applyPreset(profile, id);
    save(r.profile); audio.sfx('tap');
    setMsg(r.skipped ? `Applied, skipping ${r.skipped} look${r.skipped === 1 ? '' : 's'} you no longer own.` : 'Applied.');
  };
  return (
    <section className="presets" id="look-presets" aria-label="Module look presets">
      <div className="pr-head">
        <span className="p-kicker">Look presets · {list.length}/{cap} slots</span>
        <button className="ghostbtn" id="preset-save" disabled={!forked && !profile.equipped?.foil} onClick={() => doSave()}>Save current looks</button>
      </div>
      <div className="filters scroller">
        {list.map((p) => (
          <span key={p.id} className="preset-chip">
            <button className="chip" id={`preset-${p.id}`} onClick={() => doApply(p.id)} title="Wear this preset">{p.name} <small className="dim">{Object.keys(p.looks).length} looks</small></button>
            <button className="linkbtn" aria-label={`Overwrite ${p.name}`} title="Overwrite with current looks" onClick={() => doSave(p.id)}>⟳</button>
            <button className="linkbtn" aria-label={`Delete ${p.name}`} title="Delete" onClick={() => { save(deletePreset(profile, p.id)); setMsg(''); }}>✕</button>
          </span>
        ))}
        {!list.length && <span className="dim small">{forked ? 'Save your Fork looks and card frame here, then swap sets in one tap.' : 'Fork a Prime Module to start a look preset. Rig Mastery adds more slots.'}</span>}
      </div>
      {msg && <span className="kp-msg" role="status">{msg}</span>}
    </section>
  );
}

export function Library({ active, kit }: { active: Loadout; kit?: Kit }) {
  const [f, setF] = useState<CardFilter>(NO_FILTER);
  const [open, setOpen] = useState<number | null>(null);
  const mods = useMemo(() => filterModules(f), [f]);
  const fuses = FUSES.filter((x) => (f.owner === 'all' || (f.owner === 'neutral' ? !x.rig : x.rig === f.owner)) && !f.cost && (f.kind === 'all') && (!f.q || x.name.toLowerCase().includes(f.q.toLowerCase())));
  const ids = [...mods.map((m) => m.id), ...fuses.map((x) => x.id)];
  const inDeck = new Set(deckList(active));
  return (
    <div className="library">
      {kit && <LookPresets kit={kit} />}
      <FilterBar f={f} set={setF} count={`${mods.length} of ${COLLECTIBLE.length} Modules · tap a card to inspect it`} />
      <div className="lib-grid big">
        {mods.map((m, k) => (
          <button key={m.id} className={`libcard ${inDeck.has(m.id) ? 'indeck' : ''}`} onClick={() => setOpen(k)} aria-label={`${m.name} details`}>
            <BigCard id={m.id} pr={kit ? progressOf(kit.profile.collection, m.id) : undefined} />
            {inDeck.has(m.id) && <span className="in-deck">In deck</span>}
          </button>
        ))}
        {!mods.length && <p className="dim">No Modules match these filters.</p>}
      </div>
      {fuses.length > 0 && (
        <>
          <h3 className="lib-sub">Chain-Fuses</h3>
          <div className="lib-grid big">
            {fuses.map((fu, k) => (
              <button key={fu.id} className="libcard" onClick={() => setOpen(mods.length + k)} aria-label={`${fu.name} details`}><BigCard id={fu.id} /></button>
            ))}
          </div>
        </>
      )}
      {open !== null && <CardInspect ids={ids} start={open} active={active} kit={kit} onClose={() => setOpen(null)} />}
    </div>
  );
}

