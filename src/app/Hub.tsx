import { useEffect, useState, type ReactElement } from 'react';
import { RIGS, type RigId } from '../engine';
import { Bot, botLine } from './Bot';
import { audio } from './audio';
import { Backdrop, SoundToggles } from './Fx';
import { Decks, DeckStats } from './Decks';
import { Guide } from './Guide';
import { Library } from './Library';
import { CardFace } from './CardView';
import { activeMissions, claim, freshState } from './missions';
import { ABOUT_MAX, TAGLINE_MAX, newProfile, rigsOf, walletOf, withWallet, type HistoryEntry, type LinkMode, type Profile } from './profile';
import { REPLAY_VERSION } from '../engine';
import { ReplayViewer } from './Replay';
import { RIG_INFO, SIG_ACTION, SIG_SFX, rigFuse } from './rigInfo';
import { Shop } from './Shop';
import { itemById, looksOf, shopReduce } from './shop';

export type Tab = 'home' | 'decks' | 'library' | 'shop' | 'guide' | 'profile';

const ICONS: Record<Tab, ReactElement> = {
  home: <path d="M4 14 L16 4 L28 14 V28 H20 V20 H12 V28 H4 Z" />,
  decks: <><rect x="5" y="8" width="14" height="19" rx="2" /><path d="M11 5 H25 A2 2 0 0 1 27 7 V24" /></>,
  library: <><rect x="4" y="5" width="7" height="22" rx="1" /><rect x="13" y="5" width="7" height="22" rx="1" /><path d="M22 7 L28 6 L30 26 L24 27 Z" /></>,
  shop: <><path d="M5 11 H27 L25 27 H7 Z" /><path d="M11 11 V8 A5 5 0 0 1 21 8 V11" /></>,
  guide: <><circle cx="16" cy="16" r="12" /><path d="M12 12 A4 4 0 1 1 17 16 Q16 17 16 19 M16 23 V24" /></>,
  profile: <><circle cx="16" cy="11" r="6" /><path d="M5 28 Q16 14 27 28" /></>,
};
const LABELS: Record<Tab, string> = { home: 'Home', decks: 'Decks', library: 'Library', shop: 'Shop', guide: 'Guide', profile: 'Profile' };

export function SaveBadge({ mode, saving, status }: { mode: LinkMode; saving: boolean; status: string }) {
  if (status === 'error') return <span className="savebadge err">Save offline</span>;
  return <span className={`savebadge ${mode}`}>{mode === 'cloud' ? (saving ? 'Saving…' : 'Cloud save') : 'Guest · this device'}</span>;
}

/** Frame picker: portrait cards with the bot art, name and play style. Locked Rigs show their Cred price. */
function RigPicker({ rig, setRig, owned }: { rig: RigId; setRig: (r: RigId) => void; owned: RigId[] }) {
  return (
    <div className="rigpick" role="radiogroup" aria-label="Bot frame">
      {(Object.keys(RIGS) as RigId[]).map((r) => {
        const locked = !owned.includes(r);
        return (
          <button type="button" key={r} id={`rig-${r}`} role="radio" aria-checked={rig === r} aria-disabled={locked}
            className={`rigcard r-${r} ${rig === r ? 'on' : ''} ${locked ? 'locked' : ''}`} onClick={() => !locked && setRig(r)}>
            <span className="rc-art"><Bot rig={r} mood={rig === r ? 'happy' : 'idle'} size={84} pose="stand" /></span>
            <b>{RIGS[r].name}</b>
            <span>{RIG_INFO[r].title}</span>
            <small>{locked ? `Unlock: ${itemById(`rig-${r}`)?.price?.cred ?? '?'} Cred in the Shop` : RIGS[r].style}</small>
          </button>
        );
      })}
    </div>
  );
}

/** Daily + weekly missions and this week's event, with claim buttons. */
function Missions({ profile, save }: { profile: Profile; save: (p: Profile) => void }) {
  const now = new Date();
  const rigs = rigsOf(profile);
  const st = freshState(profile.missions, now);
  const { daily, weekly, event } = activeMissions(now, rigs);
  const days = 7 - ((now.getDay() + 6) % 7);
  const row = (m: (typeof daily)[number]) => {
    const prog = Math.min(m.goal, st.progress[m.id] ?? 0);
    const claimed = st.claimed.includes(m.id);
    const ready = prog >= m.goal && !claimed;
    return (
      <li key={m.id} className={`mission ${claimed ? 'claimed' : ready ? 'ready' : ''}`}>
        <span className="m-text">{m.text}{m.item && <em className="m-item"> + {itemById(m.item)?.name}</em>}</span>
        <span className="m-bar" aria-hidden="true"><i style={{ width: `${(prog / m.goal) * 100}%` }} /></span>
        <span className="m-prog">{prog}/{m.goal}</span>
        {claimed ? <span className="m-done">Claimed</span> : (
          <button className={ready ? 'primary m-claim' : 'ghostbtn m-claim'} disabled={!ready} id={`claim-${m.id}`}
            onClick={() => {
              const c = claim(profile.missions, m.id, new Date(), rigs);
              if (!c.cred) return;
              audio.sfx('buff');
              let p: Profile = { ...profile, missions: c.state, cred: profile.cred + c.cred };
              if (c.item) p = withWallet(p, shopReduce(walletOf(p), { type: 'grant', id: c.item }).wallet);
              save(p);
            }}>
            +{m.reward}
          </button>
        )}
      </li>
    );
  };
  return (
    <section className="missions">
      <div className="lib-head"><h3>Missions</h3><span className="dim">Earn Cred. Dailies reset at midnight; weeklies and events on Monday.</span></div>
      <h4>Daily</h4><ul>{daily.map(row)}</ul>
      <h4>Weekly</h4><ul>{weekly.map(row)}</ul>
      <div className="event" id="event">
        <h4>Event · {event.name} <span className="ev-left">{days === 1 ? 'last day' : `${days} days left`}</span></h4>
        <p className="dim small">{event.blurb} The final reward is event-only.</p>
        <ul>{event.tiers.map(row)}</ul>
      </div>
    </section>
  );
}

export function Onboard({ mode, onCreate }: { mode: LinkMode; onCreate: (p: Profile) => void }) {
  const [handle, setHandle] = useState('');
  const [bot, setBot] = useState('');
  const [tagline, setTagline] = useState('');
  const [rig, setRig] = useState<RigId>('striker');
  const ok = handle.trim().length >= 2 && bot.trim().length >= 2;
  // Each new frame pick (and Boot up) replays the rig's signature move.
  const [shot, setShot] = useState(0);
  const [booting, setBooting] = useState(false);
  const pickRig = (r: RigId) => { setRig(r); setShot((n) => n + 1); audio.sfx(SIG_SFX[r]); };
  const boot = () => {
    if (!ok || booting) return;
    setBooting(true);
    setShot((n) => n + 1);
    audio.sfx('turn'); window.setTimeout(() => audio.sfx(SIG_SFX[rig]), 450);
    window.setTimeout(() => onCreate(newProfile(handle.trim(), bot.trim(), rig, tagline.trim())), 2000);
  };
  return (
    <main className="onboard">
      <Backdrop />
      <div className="ob-card">
        <button type="button" className="ob-bot" aria-label="Show signature move" onClick={() => { setShot((n) => n + 1); audio.sfx(SIG_SFX[rig]); }}>
          <Bot key={`${rig}-${shot}`} rig={rig} mood={booting ? 'hype' : ok ? 'happy' : 'idle'} size={150} action={SIG_ACTION[rig]} />
          {booting && <span className="boot-msg">{rig === 'striker' ? 'Cannon online!' : rig === 'aegis' ? 'Blade online!' : 'Clock online!'}</span>}
        </button>
        <form onSubmit={(e) => { e.preventDefault(); boot(); }}>
          <h1>Register your Rig-Link</h1>
          <p className="dim">{mode === 'cloud' ? 'You are signed in with Claude. Your profile is saved to your account, privately.' : 'Playing as a guest. Your profile is saved on this device only.'}</p>
          <label htmlFor="ob-handle">Operator handle</label>
          <input id="ob-handle" value={handle} maxLength={16} autoComplete="nickname" placeholder="e.g. NeonFox" onChange={(e) => setHandle(e.target.value)} />
          <label htmlFor="ob-bot">Name your bot</label>
          <input id="ob-bot" value={bot} maxLength={12} placeholder="e.g. Volt" onChange={(e) => setBot(e.target.value)} />
          <span className="lbl">Choose your frame</span>
          <RigPicker rig={rig} setRig={pickRig} owned={['striker', 'aegis']} />
          <span className="dim small">CHRONO-07 unlocks for free with Cred you earn by playing.</span>
          <label htmlFor="ob-tag">Your tagline <span className="dim">(optional)</span></label>
          <input id="ob-tag" value={tagline} maxLength={TAGLINE_MAX} placeholder="e.g. Fortune favours the overclocked." onChange={(e) => setTagline(e.target.value)} />
          <button className="primary" id="ob-create" disabled={!ok || booting} type="submit">{booting ? 'Booting…' : 'Boot up'}</button>
        </form>
      </div>
    </main>
  );
}

function Home({ profile, save, onPlay, onTutorial, go }: { profile: Profile; save: (p: Profile) => void; onPlay: () => void; onTutorial: () => void; go: (t: Tab) => void }) {
  const active = profile.loadouts.find((l) => l.id === profile.active) ?? profile.loadouts[0];
  const st = profile.stats;
  const mood = st.streak >= 2 ? 'hype' : st.streak <= -2 ? 'worried' : 'idle';
  const [shot, setShot] = useState(0);
  const greet = profile.tutorialDone ? botLine(mood, st.matches) : `Hi ${profile.handle}! I'm ${profile.botName}. Try the tutorial first?`;
  const looks = looksOf(walletOf(profile), profile.botRig);
  return (
    <div className="home">
      <section className={`h-hero ${looks.banner ?? ''}`}>
        <button type="button" className="h-bot" aria-label={`${profile.botName}: show signature move`} onClick={() => { setShot((n) => n + 1); audio.sfx(SIG_SFX[profile.botRig]); }}>
          <span className={`portrait ${looks.frame ?? ''}`}><Bot key={shot} rig={profile.botRig} mood={mood} size={170} pose="hero" action={SIG_ACTION[profile.botRig]} skin={looks.skin} /></span>
        </button>
        <div className="h-text">
          <span className="dim">Operator</span>
          <h2>{looks.emblem && <span className="emblem" aria-hidden="true">{looks.emblem}</span>}{profile.handle}</h2>
          {profile.tagline && <q className="h-tag">{profile.tagline}</q>}
          <div className="bubble big">{greet}</div>
          <div className="h-cta">
            <button className="primary" id="play" onClick={onPlay}>Jack in</button>
            <button className={profile.tutorialDone ? 'ghostbtn' : 'oc'} id="tutorial" onClick={onTutorial}>{profile.tutorialDone ? 'Replay tutorial' : 'Tutorial'}</button>
          </div>
        </div>
      </section>
      <section className="statrow">
        <span><b>{profile.cred}</b>Cred</span>
        <span><b>{st.wins}-{st.losses}-{st.draws}</b>W-L-D</span>
        <span><b>{st.streak > 0 ? `+${st.streak}` : st.streak}</b>Streak</span>
        <span><b>{st.fuses}</b>Fuses</span>
      </section>
      <Missions profile={profile} save={save} />
      <section className="h-deck">
        <div className="lib-head">
          <h3>Active deck</h3>
          <select id="active-deck" value={active.id} onChange={(e) => save({ ...profile, active: e.target.value })} aria-label="Active deck">
            {profile.loadouts.map((l) => <option key={l.id} value={l.id}>{l.name} · {RIGS[l.rig].name}</option>)}
          </select>
        </div>
        <DeckStats l={active} />
        <button className="ghostbtn" onClick={() => go('decks')}>Manage decks</button>
      </section>
      <section className="h-hist">
        <h3>Recent matches</h3>
        {profile.history.length ? <History list={profile.history.slice(0, 5)} profile={profile} /> : <p className="dim">No matches yet. Your results will show up here.</p>}
      </section>
    </div>
  );
}

function History({ list, profile }: { list: Profile['history']; profile: Profile }) {
  const [view, setView] = useState<HistoryEntry | null>(null);
  return (
    <>
      <ul className="hist">
        {list.map((h, i) => (
          <li key={i} className={h.outcome}>
            <b>{h.outcome === 'win' ? 'Win' : h.outcome === 'loss' ? 'Loss' : 'Draw'}</b>
            <span>{h.reason === 'disconnect' ? 'Disconnect' : `${h.you}–${h.them}`}</span>
            <span className="dim">{RIGS[h.rig].name} vs {RIGS[h.rival].name}</span>
            <span className={h.cred >= 0 ? 'plus' : 'minus'}>{h.cred >= 0 ? '+' : '−'}{Math.abs(h.cred)}</span>
            <span className="dim when">{new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
            {h.replay && h.replay.v === REPLAY_VERSION
              ? <button className="replaybtn" onClick={() => setView(h)} aria-label={`Replay ${h.outcome} ${h.you} to ${h.them}`}>▶ Replay</button>
              : <span className="replaybtn none" title={h.replay ? 'Recorded under older rules, so it cannot be replayed' : 'Replays are kept for your 10 most recent matches'}>—</span>}
          </li>
        ))}
      </ul>
      {view?.replay && <ReplayViewer log={view.replay} myName={profile.botName} myRig={view.replay.p1.rig} canExport={!!profile.owned?.['replay-export']} onClose={() => setView(null)} />}
    </>
  );
}

/** Tiny 3x3 diagram for a rig passive. */
function MiniGrid({ hi }: { hi: number[] }) {
  return <span className="minigrid" aria-hidden="true">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => <i key={t} className={hi.includes(t) ? 'on' : ''} />)}</span>;
}

function ProfileTab({ profile, save, mode }: { profile: Profile; save: (p: Profile | null) => void; mode: LinkMode }) {
  const [handle, setHandle] = useState(profile.handle);
  const [bot, setBot] = useState(profile.botName);
  const [tagline, setTagline] = useState(profile.tagline ?? '');
  const [about, setAbout] = useState(profile.about ?? '');
  const [confirm, setConfirm] = useState(false);
  const [shot, setShot] = useState(0);
  const [acting, setActing] = useState(false);
  // The move plays once, then the portrait settles back into its at-rest pose.
  useEffect(() => { if (!acting) return; const id = setTimeout(() => setActing(false), 2300); return () => clearTimeout(id); }, [acting, shot]);
  const rig = profile.botRig;
  const info = RIG_INFO[rig];
  const fuse = rigFuse(rig);
  const st = profile.stats;
  const rate = st.matches ? Math.round((st.wins / st.matches) * 100) : 0;
  const mine = profile.history.filter((h) => h.rig === rig);
  const rw = mine.filter((h) => h.outcome === 'win').length;
  const aboutDirty = tagline.trim() !== (profile.tagline ?? '') || about.trim() !== (profile.about ?? '');
  const looks = looksOf(walletOf(profile), rig);
  const owned = rigsOf(profile);
  const move = () => { setShot((n) => n + 1); setActing(true); audio.sfx(SIG_SFX[rig]); };
  return (
    <div className="ptab">
      <section className={`dossier r-${rig} ${looks.banner ?? ''}`}>
        <button type="button" className="stage" aria-label={`${profile.botName}: play signature move`} onClick={move}>
          <span className="st-ring" /><span className="st-ring r2" /><span className="st-floor" />
          <span className={`portrait ${looks.frame ?? ''}`}><Bot key={`${rig}${shot}`} rig={rig} mood="idle" size={260} pose="stand" action={acting ? SIG_ACTION[rig] : null} skin={looks.skin} /></span>
        </button>
        <div className="d-id">
          <span className="d-rig">{RIGS[rig].name} · {info.title}</span>
          <h2 className="d-name">{looks.emblem && <span className="emblem" aria-hidden="true">{looks.emblem}</span>}{profile.botName}</h2>
          <span className="dim">Operated by <b>{profile.handle}</b> · since {new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>
          {profile.tagline && <q className="d-tag">{profile.tagline}</q>}
          {profile.about && <p className="d-about">{profile.about}</p>}
          <p className="dim d-bio">{info.bio}</p>
          <div className="d-quick">
            <span><b>{st.matches}</b>Matches</span><span><b>{rate}%</b>Win rate</span><span><b>{st.bestStreak}</b>Best streak</span><span><b>{profile.cred}</b>Cred</span>
          </div>
        </div>
      </section>

      <section className="d-panels">
        <article className="panel">
          <span className="p-kicker">Passive</span>
          <h3>{RIGS[rig].passiveName}</h3>
          <div className="p-row"><MiniGrid hi={info.passiveTiles} /><p>{RIGS[rig].passiveText}</p></div>
        </article>
        <article className="panel">
          <span className="p-kicker">Signature move</span>
          <h3>{info.move}</h3>
          <p>{info.moveText}</p>
          <button type="button" className="ghostbtn" id="play-move" onClick={move}>Play move</button>
        </article>
        <article className="panel">
          <span className="p-kicker">Frame ratings · {RIGS[rig].style}</span>
          <div className="ratings">{info.ratings.map(([k, v]) => (
            <span key={k}><em>{k}</em><i><b style={{ width: `${v * 20}%` }} /></i><small>{v}/5</small></span>
          ))}</div>
          <p className="dim small">Measured from 9,000 bot-vs-bot matches.</p>
        </article>
        <article className="panel">
          <span className="p-kicker">Signature Modules</span>
          <div className="sigcards">{RIGS[rig].signature.map((id) => <span key={id} className="card mini"><CardFace defId={id} /></span>)}</div>
          <p className="dim">Chain-Fuse: <b>{fuse.name}</b> ({fuse.power} Power). {fuse.text}</p>
        </article>
        <article className="panel">
          <span className="p-kicker">Counter-play</span>
          <p>{RIGS[rig].counterPlay}</p>
          <p className="dim">Opening hand {RIGS[rig].openingHand} · Bandwidth {RIGS[rig].baseBandwidth > 1 ? `at least ${RIGS[rig].baseBandwidth} every turn` : 'equal to the turn number'}.</p>
        </article>
        <article className="panel">
          <span className="p-kicker">Field notes</span>
          <ul className="tips">{info.tips.map((t) => <li key={t}>{t}</li>)}</ul>
        </article>
        <article className="panel">
          <span className="p-kicker">Record with {RIGS[rig].name}</span>
          <div className="d-quick small">
            <span><b>{mine.length}</b>Recent</span><span><b>{rw}</b>Wins</span>
            <span><b>{mine.length ? Math.round((rw / mine.length) * 100) : 0}%</b>Win rate</span>
            <span><b>{mine.reduce((n, h) => n + h.fuses, 0)}</b>Fuses</span>
          </div>
          <p className="dim">From your last {profile.history.length} matches.</p>
        </article>
      </section>

      <section className="about">
        <h3>About me</h3>
        <p className="dim">Your tagline shows on your Home screen and under your bot on the VS screen.</p>
        <label htmlFor="pf-tag">Tagline</label>
        <input id="pf-tag" value={tagline} maxLength={TAGLINE_MAX} placeholder="e.g. Fortune favours the overclocked." onChange={(e) => setTagline(e.target.value)} />
        <span className="count">{tagline.length}/{TAGLINE_MAX}</span>
        <label htmlFor="pf-about">About me</label>
        <textarea id="pf-about" value={about} maxLength={ABOUT_MAX} rows={4} placeholder="Favourite combo, play style, rivals, anything." onChange={(e) => setAbout(e.target.value)} />
        <span className="count">{about.length}/{ABOUT_MAX}</span>
        <div className="row">
          <button type="button" className="primary" id="about-save" disabled={!aboutDirty} onClick={() => save({ ...profile, tagline: tagline.trim(), about: about.trim() })}>{aboutDirty ? 'Save' : 'Saved'}</button>
        </div>
      </section>

      <section className="p-edit">
        <h3>Identity</h3>
        <div className="p-fields">
          <label htmlFor="pf-handle">Operator handle</label>
          <input id="pf-handle" value={handle} maxLength={16} onChange={(e) => setHandle(e.target.value)} onBlur={() => handle.trim().length >= 2 && save({ ...profile, handle: handle.trim() })} />
          <label htmlFor="pf-bot">Bot name</label>
          <input id="pf-bot" value={bot} maxLength={12} onChange={(e) => setBot(e.target.value)} onBlur={() => bot.trim().length >= 2 && save({ ...profile, botName: bot.trim() })} />
          <span className="lbl">Frame</span>
          <RigPicker rig={rig} owned={owned} setRig={(r) => { save({ ...profile, botRig: r }); setShot((n) => n + 1); setActing(true); audio.sfx(SIG_SFX[r]); }} />
        </div>
      </section>

      <section className="statgrid">
        {[['Matches', st.matches], ['Wins', st.wins], ['Losses', st.losses], ['Draws', st.draws], ['Fuses made', st.fuses], ['Best streak', st.bestStreak]].map(([k, v]) => (
          <span key={k}><b>{v}</b>{k}</span>
        ))}
      </section>
      <RigTelemetry profile={profile} />
      <section>
        <h3>Match history</h3>
        {profile.history.length ? <History list={profile.history} profile={profile} /> : <p className="dim">No matches yet.</p>}
      </section>
      <section className="p-save">
        <h3>Saving</h3>
        <p className="dim">{mode === 'cloud'
          ? 'Signed in with your Claude account. Your profile is stored privately for you: other viewers have their own and cannot see yours.'
          : 'Guest mode: this profile is stored in this browser only. Open the game while signed in to Claude to save it to your account.'}</p>
        <button className="ghostbtn danger" onClick={() => setConfirm(true)}>Reset profile</button>
      </section>
      {confirm && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="rs-title">
          <div className="sheet">
            <h2 id="rs-title">Reset profile?</h2>
            <p>This erases your handle, bot, decks, Cred and history. It cannot be undone.</p>
            <div className="row">
              <button className="ghostbtn" onClick={() => setConfirm(false)}>Keep</button>
              <button className="primary" id="rs-yes" onClick={() => { setConfirm(false); save(null); }}>Erase</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Per-Rig match telemetry kept on this profile. */
function RigTelemetry({ profile }: { profile: Profile }) {
  const rows = (Object.keys(RIGS) as RigId[]).map((r) => [r, profile.rigStats?.[r]] as const).filter(([, v]) => v && v.matches);
  return (
    <section className="telemetry">
      <h3>Rig telemetry</h3>
      {rows.length ? (
        <table>
          <thead><tr><th>Rig</th><th>Matches</th><th>Win rate</th><th>Fuse rate</th><th>Stasis</th><th>Mines</th><th>Rewinds</th></tr></thead>
          <tbody>{rows.map(([r, v]) => (
            <tr key={r}><td>{RIGS[r].name}</td><td>{v!.matches}</td><td>{Math.round((v!.wins / v!.matches) * 100)}%</td>
              <td>{Math.round((v!.fuseMatches / v!.matches) * 100)}%</td><td>{v!.stasis}</td><td>{v!.detonations}</td><td>{v!.rewinds}</td></tr>
          ))}</tbody>
        </table>
      ) : <p className="dim">Play a match to start tracking win rate, Chain-Fuse rate and time effects for each Rig.</p>}
    </section>
  );
}

export function Hub(props: {
  profile: Profile; save: (p: Profile | null) => void; mode: LinkMode; saving: boolean; status: string;
  tab: Tab; setTab: (t: Tab) => void; onPlay: () => void; onTutorial: () => void;
}) {
  const { profile, tab, setTab } = props;
  useEffect(() => { audio.setSection('menu'); }, []);
  // Each tab opens at the top (and so does the hub right after onboarding).
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);
  return (
    <div className="device">
      <Backdrop />
      <header className="dev-top">
        <span className="brand">Rig-Link</span>
        <span className="who">{profile.handle} · {profile.botName}</span>
        <span className="credpill">{profile.cred} Cred</span>
        <SaveBadge mode={props.mode} saving={props.saving} status={props.status} />
        <SoundToggles />
      </header>
      <div className="screen">
        {tab === 'home' && <Home profile={profile} save={props.save} onPlay={props.onPlay} onTutorial={props.onTutorial} go={setTab} />}
        {tab === 'decks' && <Decks profile={profile} save={props.save} />}
        {tab === 'library' && <Library active={profile.loadouts.find((l) => l.id === profile.active) ?? profile.loadouts[0]} />}
        {tab === 'shop' && <Shop profile={profile} save={props.save} />}
        {tab === 'guide' && <Guide onTutorial={props.onTutorial} />}
        {tab === 'profile' && <ProfileTab profile={profile} save={props.save} mode={props.mode} />}
      </div>
      <nav className="tabs" aria-label="Rig-Link">
        {(Object.keys(LABELS) as Tab[]).map((t) => (
          <button key={t} id={`tab-${t}`} className={tab === t ? 'on' : ''} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>
            <svg viewBox="0 0 32 32" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{ICONS[t]}</svg>
            <span>{LABELS[t]}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
