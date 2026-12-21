import { useEffect, useState, type ReactElement } from 'react';
import { RIGS, type RigId } from '../engine';
import { Bot, botLine } from './Bot';
import { audio } from './audio';
import { Backdrop, SoundToggles } from './Fx';
import { Decks, DeckStats } from './Decks';
import { Guide } from './Guide';
import { Library } from './Library';
import { BOT_COLORS, newProfile, type LinkMode, type Profile } from './profile';

export type Tab = 'home' | 'decks' | 'library' | 'guide' | 'profile';

const ICONS: Record<Tab, ReactElement> = {
  home: <path d="M4 14 L16 4 L28 14 V28 H20 V20 H12 V28 H4 Z" />,
  decks: <><rect x="5" y="8" width="14" height="19" rx="2" /><path d="M11 5 H25 A2 2 0 0 1 27 7 V24" /></>,
  library: <><rect x="4" y="5" width="7" height="22" rx="1" /><rect x="13" y="5" width="7" height="22" rx="1" /><path d="M22 7 L28 6 L30 26 L24 27 Z" /></>,
  guide: <><circle cx="16" cy="16" r="12" /><path d="M12 12 A4 4 0 1 1 17 16 Q16 17 16 19 M16 23 V24" /></>,
  profile: <><circle cx="16" cy="11" r="6" /><path d="M5 28 Q16 14 27 28" /></>,
};
const LABELS: Record<Tab, string> = { home: 'Home', decks: 'Decks', library: 'Library', guide: 'Guide', profile: 'Profile' };

export function SaveBadge({ mode, saving, status }: { mode: LinkMode; saving: boolean; status: string }) {
  if (status === 'error') return <span className="savebadge err">Save offline</span>;
  return <span className={`savebadge ${mode}`}>{mode === 'cloud' ? (saving ? 'Saving…' : 'Cloud save') : 'Guest · this device'}</span>;
}

function BotPicker({ color, rig, setColor, setRig }: { color: string; rig: RigId; setColor: (c: string) => void; setRig: (r: RigId) => void }) {
  return (
    <div className="botpick">
      <div className="swatches" role="radiogroup" aria-label="Bot color">
        {BOT_COLORS.map((c) => (
          <button type="button" key={c} role="radio" aria-checked={c === color} aria-label={`Color ${c}`} className={`sw ${c === color ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />
        ))}
      </div>
      <div className="row">
        {(Object.keys(RIGS) as RigId[]).map((r) => (
          <button type="button" key={r} className={`chip ${rig === r ? 'on' : ''}`} aria-pressed={rig === r} onClick={() => setRig(r)}>{RIGS[r].name} frame</button>
        ))}
      </div>
    </div>
  );
}

export function Onboard({ mode, onCreate }: { mode: LinkMode; onCreate: (p: Profile) => void }) {
  const [handle, setHandle] = useState('');
  const [bot, setBot] = useState('');
  const [color, setColor] = useState(BOT_COLORS[0]);
  const [rig, setRig] = useState<RigId>('striker');
  const ok = handle.trim().length >= 2 && bot.trim().length >= 2;
  // Each new frame pick (and Boot up) replays the rig's signature move.
  const [shot, setShot] = useState(0);
  const [booting, setBooting] = useState(false);
  const pickRig = (r: RigId) => { setRig(r); setShot((n) => n + 1); audio.sfx(r === 'striker' ? 'fire' : 'slash'); };
  const boot = () => {
    if (!ok || booting) return;
    setBooting(true);
    setShot((n) => n + 1);
    audio.sfx('turn'); window.setTimeout(() => audio.sfx(rig === 'striker' ? 'fire' : 'slash'), 450);
    window.setTimeout(() => onCreate(newProfile(handle.trim(), bot.trim(), color, rig)), 2000);
  };
  return (
    <main className="onboard">
      <Backdrop />
      <div className="ob-card">
        <button type="button" className="ob-bot" aria-label="Show signature move" onClick={() => { setShot((n) => n + 1); audio.sfx(rig === 'striker' ? 'fire' : 'slash'); }}>
          <Bot key={`${rig}-${shot}`} rig={rig} color={color} mood={booting ? 'hype' : ok ? 'happy' : 'idle'} size={150} action={rig === 'striker' ? 'fire' : 'draw'} />
          {booting && <span className="boot-msg">{rig === 'striker' ? 'Cannon online!' : 'Blade online!'}</span>}
        </button>
        <form onSubmit={(e) => { e.preventDefault(); boot(); }}>
          <h1>Register your Rig-Link</h1>
          <p className="dim">{mode === 'cloud' ? 'You are signed in with Claude. Your profile is saved to your account, privately.' : 'Playing as a guest. Your profile is saved on this device only.'}</p>
          <label htmlFor="ob-handle">Operator handle</label>
          <input id="ob-handle" value={handle} maxLength={16} autoComplete="nickname" placeholder="e.g. NeonFox" onChange={(e) => setHandle(e.target.value)} />
          <label htmlFor="ob-bot">Name your bot</label>
          <input id="ob-bot" value={bot} maxLength={12} placeholder="e.g. Volt" onChange={(e) => setBot(e.target.value)} />
          <span className="lbl">Bot style</span>
          <BotPicker color={color} rig={rig} setColor={setColor} setRig={pickRig} />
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
  return (
    <div className="home">
      <section className="h-hero">
        <button type="button" className="h-bot" aria-label={`${profile.botName}: show signature move`} onClick={() => { setShot((n) => n + 1); audio.sfx(profile.botRig === 'striker' ? 'fire' : 'slash'); }}>
          <Bot key={shot} rig={profile.botRig} color={profile.botColor} mood={mood} size={170} action={profile.botRig === 'striker' ? 'fire' : 'draw'} />
        </button>
        <div className="h-text">
          <span className="dim">Operator</span>
          <h2>{profile.handle}</h2>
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
        {profile.history.length ? <History list={profile.history.slice(0, 5)} /> : <p className="dim">No matches yet. Your results will show up here.</p>}
      </section>
    </div>
  );
}

function History({ list }: { list: Profile['history'] }) {
  return (
    <ul className="hist">
      {list.map((h, i) => (
        <li key={i} className={h.outcome}>
          <b>{h.outcome === 'win' ? 'Win' : h.outcome === 'loss' ? 'Loss' : 'Draw'}</b>
          <span>{h.reason === 'disconnect' ? 'Disconnect' : `${h.you}–${h.them}`}</span>
          <span className="dim">{RIGS[h.rig].name} vs {RIGS[h.rival].name}</span>
          <span className={h.cred >= 0 ? 'plus' : 'minus'}>{h.cred >= 0 ? '+' : '−'}{Math.abs(h.cred)}</span>
          <span className="dim when">{new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
        </li>
      ))}
    </ul>
  );
}

function ProfileTab({ profile, save, mode }: { profile: Profile; save: (p: Profile | null) => void; mode: LinkMode }) {
  const [handle, setHandle] = useState(profile.handle);
  const [bot, setBot] = useState(profile.botName);
  const [confirm, setConfirm] = useState(false);
  const st = profile.stats;
  const rate = st.matches ? Math.round((st.wins / st.matches) * 100) : 0;
  return (
    <div className="ptab">
      <section className="p-edit">
        <Bot rig={profile.botRig} color={profile.botColor} mood="happy" size={120} />
        <div className="p-fields">
          <label htmlFor="pf-handle">Operator handle</label>
          <input id="pf-handle" value={handle} maxLength={16} onChange={(e) => setHandle(e.target.value)} onBlur={() => handle.trim().length >= 2 && save({ ...profile, handle: handle.trim() })} />
          <label htmlFor="pf-bot">Bot name</label>
          <input id="pf-bot" value={bot} maxLength={12} onChange={(e) => setBot(e.target.value)} onBlur={() => bot.trim().length >= 2 && save({ ...profile, botName: bot.trim() })} />
          <span className="lbl">Bot style</span>
          <BotPicker color={profile.botColor} rig={profile.botRig} setColor={(c) => save({ ...profile, botColor: c })} setRig={(r) => save({ ...profile, botRig: r })} />
        </div>
      </section>
      <section className="statgrid">
        {[['Matches', st.matches], ['Win rate', `${rate}%`], ['Best streak', st.bestStreak], ['Fuses made', st.fuses], ['Cred', profile.cred], ['Since', new Date(profile.createdAt).toLocaleDateString()]].map(([k, v]) => (
          <span key={k}><b>{v}</b>{k}</span>
        ))}
      </section>
      <section>
        <h3>Match history</h3>
        {profile.history.length ? <History list={profile.history} /> : <p className="dim">No matches yet.</p>}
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

export function Hub(props: {
  profile: Profile; save: (p: Profile | null) => void; mode: LinkMode; saving: boolean; status: string;
  tab: Tab; setTab: (t: Tab) => void; onPlay: () => void; onTutorial: () => void;
}) {
  const { profile, tab, setTab } = props;
  useEffect(() => { audio.setSection('menu'); }, []);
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
