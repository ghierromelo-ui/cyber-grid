// ─── Characters: the roster and one page per frame ───
import { useEffect, useState } from 'react';
import { FUSES, RIGS, type RigId } from '../engine';
import { RIG_COLOR, RIG_INFO } from '../app/rigInfo';
import { RIG_PORTRAIT } from '../app/rigArt';
import { FREE_RIGS } from '../app/shop';
import { PLAN } from './Rules';
import { FuseCard, ModuleCard } from './CardList';
import { href } from './router';
import { fmtDate, updatesFor } from './updates';
import { PLAY, RIG_GALLERY, bannerFor, bg } from './media';
import { portrait, banner, smallBanner } from './pics';

export const ROSTER = Object.keys(RIGS) as RigId[];
const num = (r: RigId) => String(ROSTER.indexOf(r) + 1).padStart(2, '0');
const unlock = (r: RigId) => (FREE_RIGS.includes(r) ? 'Free from the start' : 'Unlock with 1,500 Cred');
const NEWEST: RigId = ROSTER[ROSTER.length - 1];

/** Tall roster cards: the frame standing on its colour, name underneath. */
export function RosterGrid({ compact = false }: { compact?: boolean }) {
  return (
    <ul className={`x-roster ${compact ? 'compact' : ''}`}>
      {ROSTER.map((r) => (
        <li key={r} className="rv" style={{ ['--rc' as string]: RIG_COLOR[r] }}>
          <a href={href.character(r)} id={`roster-${r}`} aria-label={`${RIGS[r].name}: ${RIG_INFO[r].title}`}>
            <span className="x-rc-bg" style={{ ['--scene' as string]: bg(smallBanner(bannerFor(r))) }} aria-hidden="true" />
            <span className="x-rc-no" aria-hidden="true">{num(r)}</span>
            {r === NEWEST && <span className="x-rc-new">New</span>}
            <img {...portrait(RIG_PORTRAIT[r].stand)} alt="" loading="lazy" />
            <span className="x-rc-name"><b>{RIGS[r].name}</b><small>{RIG_INFO[r].title}</small></span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function Banner({ rig }: { rig: RigId }) {
  const g = RIG_GALLERY[rig];
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (!g || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % g.length), 6000);
    return () => clearInterval(t);
  }, [rig, g]);
  const list = g ?? [bannerFor(rig)];
  return <span className={`x-ch-bg ${g ? '' : 'wide'}`} aria-hidden="true">{list.map((s, n) => <img key={s} {...banner(s)} alt="" className={n === i % list.length ? 'on' : ''} />)}</span>;
}

export function CharacterPage({ rig }: { rig: RigId }) {
  const r = RIGS[rig], info = RIG_INFO[rig], plan = PLAN[rig];
  const fuse = FUSES.find((f) => f.rig === rig);
  const i = ROSTER.indexOf(rig);
  const prev = ROSTER[(i - 1 + ROSTER.length) % ROSTER.length], next = ROSTER[(i + 1) % ROSTER.length];
  const notes = updatesFor(rig);
  useEffect(() => { document.title = `${r.name} · Characters · Cyber-Grid`; }, [r.name]);
  const profile: [string, string][] = [
    ['Style', r.style], ['Class', info.title], ['Signature move', info.move], ['Chain-Fuse', fuse ? `${fuse.name} (${fuse.power} Power)` : '—'],
    ['Starting hand', `${r.openingHand} cards`], ['Bandwidth floor', `${r.baseBandwidth} per turn`], ['Availability', unlock(rig)],
  ];
  return (
    <article className="x-ch" style={{ ['--rc' as string]: RIG_COLOR[rig] }}>
      <header className="x-ch-hero">
        <Banner rig={rig} />
        <span className="x-ch-shade" aria-hidden="true" />
        <span className="x-ch-giant" aria-hidden="true">{r.name}</span>
        <div className="x-wrap x-ch-hero-in">
          <div className="x-ch-id">
            <a className="x-crumb" href={href.characters}>← All characters</a>
            <span className="x-ch-no">No. {num(rig)} · {r.style}</span>
            <h1>{r.name}</h1>
            <p className="x-ch-title">{info.title}</p>
            <p className="x-ch-plan">{plan?.plan ?? info.bio}</p>
            <div className="x-cta"><a className="s-btn primary" href={PLAY}>Play {r.name}</a><a className="s-btn ghost" href="#ch-cards">See its cards</a></div>
          </div>
          <img className="x-ch-art" src={RIG_PORTRAIT[rig].win} alt={`${r.name} in its victory pose`} />
        </div>
      </header>

      <section className="x-band"><div className="x-wrap x-ch-grid">
        <div className="x-panel rv">
          <h2 className="x-h">Profile</h2>
          <p>{info.bio}</p>
          <dl className="x-prof">{profile.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </div>
        <div className="x-panel rv">
          <h2 className="x-h">Passive · {r.passiveName}</h2>
          <p className="x-big">{plan?.passive ?? r.passiveText}</p>
          <p className="s-dim small">Full rules: {r.passiveText}</p>
          <h2 className="x-h">Signature move · {info.move}</h2>
          <p>{info.moveText}</p>
          <h2 className="x-h">Ratings</h2>
          <div className="x-stats">{info.ratings.map(([k, v]) => (
            <div key={k}><span>{k}</span><i>{[1, 2, 3, 4, 5].map((n) => <b key={n} className={n <= v ? 'on' : ''} />)}</i></div>
          ))}</div>
        </div>
      </div></section>

      <section className="x-band alt" id="ch-cards"><div className="x-wrap">
        <h2 className="x-title rv">Signature cards</h2>
        <p className="s-dim rv">Only {r.name} can run these. Fill the rest of the 12-card deck with neutral Modules.</p>
        <div className="s-cl-grid rv">
          {r.signature.map((id) => <ModuleCard key={id} id={id} />)}
          {fuse && <FuseCard id={fuse.id} />}
        </div>
      </div></section>

      <section className="x-band"><div className="x-wrap x-ch-grid">
        <div className="x-panel rv">
          <h2 className="x-h">How to play it</h2>
          <ul className="x-list">{info.tips.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div className="x-panel rv">
          <h2 className="x-h">How to beat it</h2>
          <p>{r.counterPlay}</p>
          {notes.length > 0 && <>
            <h2 className="x-h">Update history</h2>
            <ul className="x-notes">{notes.map((u) => (
              <li key={u.id}><a href={href.update(u.id)}><time>{fmtDate(u.date)}</time><b>v{u.version} · {u.title}</b></a></li>
            ))}</ul>
          </>}
        </div>
      </div></section>

      <nav className="x-ch-nav x-wrap" aria-label="Other characters">
        <a href={href.character(prev)} id="ch-prev" style={{ ['--rc' as string]: RIG_COLOR[prev] }}><img {...portrait(RIG_PORTRAIT[prev].stand, '60px')} alt="" /><span><small>← Previous</small><b>{RIGS[prev].name}</b></span></a>
        <a href={href.characters} className="x-ch-all">All characters</a>
        <a href={href.character(next)} id="ch-next" className="nx" style={{ ['--rc' as string]: RIG_COLOR[next] }}><span><small>Next →</small><b>{RIGS[next].name}</b></span><img {...portrait(RIG_PORTRAIT[next].stand, '60px')} alt="" /></a>
      </nav>
      <div className="x-wrap x-ch-strip">
        {ROSTER.map((o) => (
          <a key={o} href={href.character(o)} className={o === rig ? 'on' : ''} aria-label={RIGS[o].name} aria-current={o === rig ? 'page' : undefined} style={{ ['--rc' as string]: RIG_COLOR[o] }}>
            <img {...portrait(RIG_PORTRAIT[o].stand, '60px')} alt="" />
          </a>
        ))}
      </div>
    </article>
  );
}
