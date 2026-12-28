import { BadgeStack, DamageCounter } from './MasteryTrack';
import { LOGO_EMBLEM, LOGO_WORD } from './brand';
import { TRACKS, hasUnlock, levelOf, masteryOf, trackFor } from './mastery';
import { BOOT_FRAME, TITLES, bootLogId } from './cosmetics';
import { BattleHub } from './BattleHub';
import { CurrencySheet } from './Currency';
import { LadderRoad, type LadderJump } from './LadderRoad';
import { claimableRanks } from './rankRewards';
import type { PlayRequest } from './App';
import { kernelLevel } from './kernel';
import { daysLeft, newLadder, rankLabel, seasonAt } from './ladder';
import { RankBadge, ShardBar } from './Rewards';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { fuseDef, REPLAY_MIN_VERSION, RIGS, type RigId } from '../engine';
import { Bot, botLine } from './Bot';
import { audio, useAudioSettings } from './audio';
import { Backdrop, Seg, SoundToggles } from './Fx';
import { Decks } from './Decks';
import { Guide } from './Guide';
import { Library } from './Library';
import { CardFace } from './CardView';
import { activeMissions, claim, featuredDaysLeft, featuredWindow, freshState, tierLocked, type MissionDef } from './missions';
import { EventArt, FeaturedHead, FeaturedReveal } from './Events';
import { TAGLINE_MAX, TUTORIAL_REWARD, looksFor, newProfile, rigsOf, walletOf, withWallet, type HistoryEntry, type LinkMode, type Profile } from './profile';
import { ReplayViewer } from './Replay';
import { RIG_INFO, SIG_ACTION, SIG_SFX, rigFuse } from './rigInfo';
import { MODE_ART, rigScene } from './scenes';
import { Shop, masteryReady, type ShopCat } from './Shop';
import { PaintSheet } from './Customize';
import { EditProfileSheet, StyleView } from './ProfileStyle';
import { SPEEDS, SPEED_NAME, setBattlePrefs, useBattlePrefs } from './battlePrefs';
import { freeRigs, itemById, shopReduce } from './shop';
import { watchStatus } from './fuseWatch';

export type Tab = 'home' | 'missions' | 'collection' | 'shop' | 'profile';
/** Older saves stored other tab names. */
export const normTab = (t: string | undefined): Tab =>
  t === 'decks' || t === 'library' ? 'collection' : t === 'missions' || t === 'collection' || t === 'shop' || t === 'profile' ? t : 'home';

const ICONS: Record<Tab, ReactElement> = {
  home: <><path d="M6 26 L16 5 L26 26 Z" /><path d="M12 19 H20" /></>,
  missions: <><circle cx="16" cy="16" r="11" /><circle cx="16" cy="16" r="5.5" /><circle cx="16" cy="16" r="1" /></>,
  collection: <><rect x="5" y="8" width="14" height="19" rx="2" /><path d="M11 5 H25 A2 2 0 0 1 27 7 V24" /></>,
  shop: <><path d="M5 11 H27 L25 27 H7 Z" /><path d="M11 11 V8 A5 5 0 0 1 21 8 V11" /></>,
  profile: <><circle cx="16" cy="11" r="6" /><path d="M5 28 Q16 14 27 28" /></>,
};
const LABELS: Record<Tab, string> = { home: 'Play', missions: 'Missions', collection: 'Collection', shop: 'Shop', profile: 'Profile' };

export function SaveBadge({ mode, saving, status }: { mode: LinkMode; saving: boolean; status: string }) {
  if (status === 'error') return <span className="savebadge err">Save offline</span>;
  return <span className={`savebadge ${mode}`}>{mode === 'cloud' ? (saving ? 'Saving…' : 'Saved to your account') : 'Guest · saved on this device'}</span>;
}

/** One frame card: portrait, name and play style. Locked frames show their Cred price. */
function RigCard({ r, on, locked, onPick }: { r: RigId; on: boolean; locked: boolean; onPick: () => void }) {
  return (
    <button type="button" id={`rig-${r}`} role="radio" aria-checked={on} aria-disabled={locked}
      className={`rigcard r-${r} ${on ? 'on' : ''} ${locked ? 'locked' : ''}`} onClick={() => !locked && onPick()}>
      <span className="rc-art"><Bot rig={r} mood={on ? 'happy' : 'idle'} size={84} pose="stand" /></span>
      <b>{RIGS[r].name}</b>
      <span>{RIG_INFO[r].title}</span>
      <small>{locked ? `${itemById(`rig-${r}`)?.price?.cred ?? '?'} Cred · Shop` : RIGS[r].style}</small>
    </button>
  );
}

/** Frame picker: a scrolling row of frames, plus a searchable browser for large rosters. */
function RigPicker({ rig, setRig, owned }: { rig: RigId; setRig: (r: RigId) => void; owned: RigId[] }) {
  const all = Object.keys(RIGS) as RigId[];
  const [browse, setBrowse] = useState(false);
  const [q, setQ] = useState('');
  const [style, setStyle] = useState('all');
  const [mineOnly, setMineOnly] = useState(false);
  // Selected and owned frames first, so the row starts with what you can use.
  const row = [...all].sort((a, b) => Number(b === rig) - Number(a === rig) || Number(owned.includes(b)) - Number(owned.includes(a)));
  const styles = [...new Set(all.map((r) => RIGS[r].style.split(' / ')[0]))];
  const hits = all.filter((r) => (style === 'all' || RIGS[r].style.startsWith(style)) && (!mineOnly || owned.includes(r))
    && `${RIGS[r].name} ${RIG_INFO[r].title} ${RIGS[r].style} ${RIGS[r].passiveName}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <div className={`rigpick ${all.length > 3 ? 'scroller many' : ''}`} role="radiogroup" aria-label="Bot frame">
        {row.map((r) => <RigCard key={r} r={r} on={rig === r} locked={!owned.includes(r)} onPick={() => setRig(r)} />)}
      </div>
      <button type="button" className="linkbtn browse" id="browse-frames" onClick={() => setBrowse(true)}>Browse all {all.length} frames ({owned.length} unlocked)</button>
      {browse && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="fb-title" onClick={() => setBrowse(false)}>
          <div className="sheet wide framebrowser" onClick={(e) => e.stopPropagation()}>
            <div className="gs-head"><h2 id="fb-title">Frames</h2><button className="iconbtn" aria-label="Close" onClick={() => setBrowse(false)}>✕</button></div>
            <input id="frame-search" type="search" placeholder="Search name, style or passive" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="filters scroller">
              {['all', ...styles].map((s) => <button key={s} className={`chip ${style === s ? 'on' : ''}`} onClick={() => setStyle(s)}>{s === 'all' ? 'All styles' : s}</button>)}
              <button className={`chip ${mineOnly ? 'on' : ''}`} aria-pressed={mineOnly} onClick={() => setMineOnly(!mineOnly)}>Unlocked only</button>
            </div>
            <div className="fb-grid" role="radiogroup">
              {hits.map((r) => <RigCard key={r} r={r} on={rig === r} locked={!owned.includes(r)} onPick={() => { setRig(r); setBrowse(false); }} />)}
              {!hits.length && <p className="dim">No frames match.</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ── Missions ──
const missionState = (profile: Profile, now = new Date()) => {
  const rigs = rigsOf(profile);
  const st = freshState(profile.missions, now);
  const act = activeMissions(now, rigs);
  const ready = (m: MissionDef) => (st.progress[m.id] ?? 0) >= m.goal && !st.claimed.includes(m.id);
  return { st, rigs, ...act, ready, count: (l: MissionDef[]) => l.filter(ready).length };
};
export const readyMissions = (p: Profile) => { const m = missionState(p); return m.count(m.daily) + m.count(m.weekly) + m.count(m.event.tiers) + m.count(m.featured.tiers); };

/** Claim one mission: Cred, plus its exclusive item if it has one. */
function claimInto(profile: Profile, id: string): { p: Profile; cred: number } {
  const c = claim(profile.missions, id, new Date(), rigsOf(profile));
  if (!c.cred) return { p: profile, cred: 0 };
  let p: Profile = { ...profile, missions: c.state, cred: profile.cred + c.cred };
  if (c.item) p = withWallet(p, shopReduce(walletOf(p), { type: 'grant', id: c.item }).wallet);
  return { p, cred: c.cred };
}

const MODE_CHIP: Record<string, string> = { ladder: 'Pulse Ladder', sandbox: 'Sandbox Link', breach: 'Firewall Breach', port: 'Port Direct', pvp: 'PvP' };
function MissionCard({ m, profile, save, onShop, onMode }: { m: MissionDef; profile: Profile; save: (p: Profile) => void; onShop?: () => void; onMode?: (mode: NonNullable<MissionDef['mode']>) => void }) {
  const { st, rigs } = missionState(profile);
  const locked = tierLocked(m, rigs);
  const prog = Math.min(m.goal, st.progress[m.id] ?? 0);
  const claimed = st.claimed.includes(m.id);
  const ready = prog >= m.goal && !claimed;
  const item = m.item ? itemById(m.item) : null;
  return (
    <li className={`mcard ${claimed ? 'claimed' : ready ? 'ready' : locked ? 'locked' : ''} ${m.mode ? `has-art mm-${m.mode}` : ''}`}>
      {m.mode && <img className="mc-art" src={MODE_ART[m.mode]} alt="" aria-hidden="true" loading="lazy" />}
      <div className="mc-main">
        {m.mode && <span className={`m-mode mm-${m.mode}`}>{MODE_CHIP[m.mode]}</span>}
        <span className="m-text">{m.text}</span>
        {locked && <span className="m-lock">🔒 Needs {RIGS[m.needsRig!].name}</span>}
        {item && <span className="m-item">Exclusive: {item.name}</span>}
        <span className="m-bar" aria-hidden="true"><i style={{ width: `${(prog / m.goal) * 100}%` }} /></span>
      </div>
      <div className="mc-side">
        <span className="m-prog">{prog}/{m.goal}</span>
        {claimed ? <span className="m-done">✓ Claimed</span> : !ready && m.mode && onMode ? (
          <button className="m-unlock m-go" id={`go-${m.id}`} onClick={() => onMode(m.mode!)}>Play ›<small>+{m.reward}</small></button>
        ) : locked && onShop ? (
          <button className="m-unlock" id={`unlock-${m.id}`} onClick={onShop}>Unlock<small>+{m.reward}</small></button>
        ) : (
          <button className={ready ? 'primary m-claim' : 'm-reward'} disabled={!ready} id={`claim-${m.id}`}
            onClick={() => {
              const c = claimInto(profile, m.id);
              if (!c.cred) return;
              audio.sfx('buff');
              save(c.p);
            }}>
            {ready ? `Claim +${m.reward}` : `+${m.reward}`}
          </button>
        )}
      </div>
    </li>
  );
}

type MSub = 'daily' | 'weekly' | 'event';
function MissionsTab({ profile, save, sub, setSub, onShop, onTutorial, onMode }: { profile: Profile; save: (p: Profile) => void; sub: MSub; setSub: (s: MSub) => void; onShop: () => void; onTutorial?: () => void; onMode: (mode: NonNullable<MissionDef['mode']>) => void }) {
  const ms = missionState(profile);
  const now = new Date();
  const days = 7 - ((now.getDay() + 6) % 7);
  const hours = 24 - now.getHours();
  const list = sub === 'daily' ? ms.daily : ms.weekly;
  const readyNow = list.filter(ms.ready);
  const claimedN = list.filter((m) => ms.st.claimed.includes(m.id)).length;
  const claimAll = () => {
    let p = profile, total = 0;
    for (const m of readyNow) { const c = claimInto(p, m.id); p = c.p; total += c.cred; }
    if (!total) return;
    audio.sfx('buff');
    save(p);
  };
  const evCount = ms.count(ms.event.tiers) + ms.count(ms.featured.tiers);
  return (
    <div className="pg">
      <header className="pg-head">
        <h2>Missions</h2>
        <p className="dim">Ten new dailies every day plus one for every mode, eight weeklies plus one per mode, and two events. Cred buys new Rigs and cosmetics.</p>
      </header>
      {!profile.tutorialReward && onTutorial && (
        <button type="button" className="tut-mission" id="tut-mission" onClick={onTutorial}>
          <span className="tr-badge" aria-hidden="true">{itemById(TUTORIAL_REWARD.item)?.look}</span>
          <span className="tm-body">
            <span className="p-kicker">Starter mission</span>
            <b>Finish the tutorial</b>
            <span className="dim">+{TUTORIAL_REWARD.cred} Cred and the {itemById(TUTORIAL_REWARD.item)?.name}, once. About 3 minutes.</span>
          </span>
          <span className="tm-go">Play ›</span>
        </button>
      )}
      <Seg id="ms" value={sub} set={setSub} items={[
        { id: 'daily', label: 'Daily', badge: ms.count(ms.daily) },
        { id: 'weekly', label: 'Weekly', badge: ms.count(ms.weekly) },
        { id: 'event', label: 'Events', badge: evCount },
      ]} />
      {sub === 'event' ? (
        <>
          <FeaturedHead ev={ms.featured} days={featuredDaysLeft(featuredWindow(now), now)} owned={!ms.featured.rig || ms.rigs.includes(ms.featured.rig)} cred={profile.cred} onShop={onShop} />
          <ul className="mlist">{ms.featured.tiers.map((m) => <MissionCard key={m.id} m={m} profile={profile} save={save} onShop={onShop} />)}</ul>
          <section className={`evhead ${ms.event.art ? 'has-art' : ''}`} id="event">
            {ms.event.art && <EventArt rig={ms.event.art} />}
            <span className="p-kicker">Weekly event · {days === 1 ? 'last day' : `${days} days left`}</span>
            <h3>{ms.event.name}</h3>
            <p>{ms.event.blurb} Some rewards are cosmetics you can only earn here.</p>
          </section>
          <ul className="mlist">{ms.event.tiers.map((m) => <MissionCard key={m.id} m={m} profile={profile} save={save} />)}</ul>
        </>
      ) : (
        <>
          <div className="m-summary">
            <span className="dim small">{claimedN}/{list.length} claimed · {sub === 'daily' ? `new dailies in ${hours} h` : `new weeklies in ${days} ${days === 1 ? 'day' : 'days'}`}</span>
            {readyNow.length > 1 && <button className="primary sm" id="claim-all" onClick={claimAll}>Claim all (+{readyNow.reduce((a, m) => a + m.reward, 0)})</button>}
          </div>
          <h3 className="m-sec">One for every mode</h3>
          <ul className="mlist">{list.filter((m) => m.mode).map((m) => <MissionCard key={m.id} m={m} profile={profile} save={save} onMode={onMode} />)}</ul>
          <h3 className="m-sec">{sub === 'daily' ? 'Dailies' : 'Weeklies'}</h3>
          <ul className="mlist">{list.filter((m) => !m.mode).map((m) => <MissionCard key={m.id} m={m} profile={profile} save={save} />)}</ul>
        </>
      )}
    </div>
  );
}

// ── Sign-up: two short steps ──
export function Onboard({ mode, onCreate, onBack }: { mode: LinkMode; onCreate: (p: Profile) => void; onBack?: () => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [handle, setHandle] = useState('');
  const [bot, setBot] = useState('');
  const [tagline, setTagline] = useState('');
  const [rig, setRig] = useState<RigId>('striker');
  const ok = handle.trim().length >= 2 && bot.trim().length >= 2;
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
        <div className="ob-steps" aria-label={`Step ${step} of 2`}><i className="on" /><i className={step === 2 ? 'on' : ''} /></div>
        <button type="button" className={`ob-bot r-${rig}`} aria-label="Show signature move" onClick={() => { setShot((n) => n + 1); audio.sfx(SIG_SFX[rig]); }}>
          <img className="scene-bg" src={rigScene(rig)} alt="" aria-hidden="true" key={rig} />
          <Bot key={`${rig}-${shot}`} rig={rig} mood={booting ? 'hype' : ok ? 'happy' : 'idle'} size={170} action={SIG_ACTION[rig]} />
          {bot.trim() && <span className="ob-name">{bot.trim()}</span>}
          {booting && <span className="boot-msg">{RIGS[rig].name} online!</span>}
        </button>
        {step === 1 ? (
          <form onSubmit={(e) => { e.preventDefault(); if (ok) setStep(2); }}>
            <span className="p-kicker">Step 1 of 2</span>
            <h1>Who's jacking in?</h1>
            <p className="dim">{mode === 'cloud' ? 'Saved privately to your account.' : 'Guest profile, saved on this device.'}</p>
            <label htmlFor="ob-handle">Your handle</label>
            <input id="ob-handle" value={handle} maxLength={16} autoComplete="nickname" placeholder="e.g. NeonFox" onChange={(e) => setHandle(e.target.value)} />
            <label htmlFor="ob-bot">Name your bot</label>
            <input id="ob-bot" value={bot} maxLength={12} placeholder="e.g. Volt" onChange={(e) => setBot(e.target.value)} />
            <label htmlFor="ob-tag">Tagline <span className="dim">(optional)</span></label>
            <input id="ob-tag" value={tagline} maxLength={TAGLINE_MAX} placeholder="e.g. Fortune favours the overclocked." onChange={(e) => setTagline(e.target.value)} />
            <button className="primary big" id="ob-next" disabled={!ok} type="submit">Next: choose a frame</button>
            {onBack && <button type="button" className="linkbtn" onClick={onBack}>Back to start</button>}
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); boot(); }}>
            <span className="p-kicker">Step 2 of 2</span>
            <h1>Choose a frame</h1>
            <RigPicker rig={rig} setRig={pickRig} owned={freeRigs()} />
            <p className="ob-passive"><b>{RIGS[rig].passiveName}.</b> {RIGS[rig].passiveText}</p>
            <span className="dim small">You can switch frames any time. More frames unlock with Cred you earn by playing.</span>
            <button className="primary big" id="ob-create" disabled={!ok || booting} type="submit">{booting ? 'Booting…' : 'Boot up'}</button>
            <button type="button" className="linkbtn" onClick={() => setStep(1)} disabled={booting}>Back</button>
          </form>
        )}
      </div>
    </main>
  );
}

// ── Guest → account ──
export interface GuestLink { provider: 'claude' | 'site' | null; cloudAvailable: boolean; accountName: string; goCloud: () => void; account: string | null }
/** Whether this copy of the game can bind a guest profile to an account at all. */
export const canBind = (mode: LinkMode, l?: GuestLink) => mode === 'guest' && !!l && (l.provider === 'site' || l.cloudAvailable);
export function BindSheet({ link, onClose }: { link: GuestLink; onClose: () => void }) {
  const site = link.provider === 'site';
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="bind-title" onClick={onClose}>
      <div className="sheet bindsheet" onClick={(e) => e.stopPropagation()}>
        <h2 id="bind-title">Save your progress to an account</h2>
        <p>Right now you are a <b>guest</b>: your bot, decks, Cred and rank live only in this browser. Clearing it or switching devices loses them.</p>
        <ul className="bind-list">
          <li><b>New account:</b> everything you have now moves onto it the first time you sign in.</li>
          <li><b>Account that already has a profile:</b> that profile loads instead, and this guest profile stays on this device.</li>
          <li>Free, and your profile stays private.</li>
        </ul>
        <div className="row">
          <button className="ghostbtn" onClick={onClose}>Not now</button>
          <button className="primary" id="bind-go" onClick={() => { onClose(); link.goCloud(); }}>{site ? 'Sign in or create an account' : `Use my ${link.accountName}`}</button>
        </div>
      </div>
    </div>
  );
}

// ── Play (home) ──
function DeckSheet({ profile, save, onClose, manage }: { profile: Profile; save: (p: Profile) => void; onClose: () => void; manage: () => void }) {
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="dk-title" onClick={onClose}>
      <div className="sheet decksheet" onClick={(e) => e.stopPropagation()}>
        <h2 id="dk-title">Choose a deck</h2>
        <div className="dk-list" role="radiogroup">
          {profile.loadouts.map((l) => (
            <button key={l.id} role="radio" aria-checked={l.id === profile.active} className={`dk-item ${l.id === profile.active ? 'on' : ''}`}
              onClick={() => { audio.sfx(SIG_SFX[l.rig]); save({ ...profile, active: l.id, botRig: l.rig }); onClose(); }}>
              <Bot rig={l.rig} mood="idle" size={48} pose="stand" />
              <span><b>{l.name}</b><small>{RIGS[l.rig].name} · {RIGS[l.rig].style}</small></span>
              {l.id === profile.active && <em>Active</em>}
            </button>
          ))}
        </div>
        <div className="row"><button className="ghostbtn" onClick={manage}>Manage decks</button><button className="primary" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}

function Home({ profile, save, onPlay, onTutorial, go, jump, clearJump, mode, link }: { profile: Profile; save: (p: Profile) => void; onPlay: (r: PlayRequest) => void; onTutorial: () => void; go: (t: Tab, sub?: string) => void; jump?: LadderJump | null; clearJump?: () => void; mode: LinkMode; link?: GuestLink }) {
  // Guests who have played at least once get a small, dismissible nudge to bind an account.
  const [nudgeOff, setNudgeOff] = useState(() => { try { return !!localStorage.getItem('cybergrid.bindNudge'); } catch { return true; } });
  const [bind, setBind] = useState(false);
  const active = profile.loadouts.find((l) => l.id === profile.active) ?? profile.loadouts[0];
  const st = profile.stats;
  const mood = st.streak >= 2 ? 'hype' : st.streak <= -2 ? 'worried' : 'idle';
  const [shot, setShot] = useState(0);
  const [pick, setPick] = useState(false);
  const [paint, setPaint] = useState(false);
  const [tip, setTip] = useState(0);
  // The bot on Play is the frame of the selected deck.
  const rig = active.rig;
  const info = RIG_INFO[rig];
  const greet = profile.tutorialDone ? botLine(mood, st.matches) : `Hi ${profile.handle}! I'm ${profile.botName}. Want a quick tutorial first? Finish it for ${TUTORIAL_REWARD.cred} Cred and a Cadet Emblem.`;
  const looks = looksFor(profile, rig);
  // Rig Mastery Lv 1 (Boot-Log): Mastery Frame and Live Damage Counter in the lobby.
  const bootLog = !!trackFor(rig) && hasUnlock(profile, bootLogId(rig));
  const ms = missionState(profile);
  const ready = ms.count(ms.daily) + ms.count(ms.weekly) + ms.count(ms.event.tiers) + ms.count(ms.featured.tiers);
  const next = [...ms.daily, ...ms.weekly].find((m) => !ms.st.claimed.includes(m.id) && !ms.ready(m));
  const evDone = ms.featured.tiers.filter((m) => ms.st.claimed.includes(m.id)).length;
  const tips = info.tips;
  const line = !profile.tutorialDone ? greet : tip === 0 ? greet : tips[(tip - 1) % tips.length];
  // After a rank-up, the ladder opens by itself and plays the climb.
  const [road, setRoad] = useState(!!jump);
  const ladder = profile.ladder ?? newLadder(seasonAt(new Date()).id);
  const rankReady = claimableRanks(ladder).length;
  return (
    <div className="home fit">
      {bind && link && <BindSheet link={link} onClose={() => setBind(false)} />}
      {canBind(mode, link) && !nudgeOff && profile.stats.matches >= 1 && (
        <div className="bindnudge" role="note">
          <span><b>Guest profile</b> · saved on this device only</span>
          <button className="primary sm" id="nudge-signin" onClick={() => setBind(true)}>Save to an account</button>
          <button className="iconbtn" aria-label="Dismiss" onClick={() => { setNudgeOff(true); try { localStorage.setItem('cybergrid.bindNudge', '1'); } catch { /* */ } }}>✕</button>
        </div>
      )}
      {profile.tutorialDone && <FeaturedReveal ev={ms.featured} week={featuredWindow(new Date()).key} onOpen={() => go('missions', 'event')} />}
      <div className="h-strip">
        <button className={`hs-rank ${rankReady ? 'ready' : ''}`} id="rank-chip" onClick={() => setRoad(true)} aria-label={`Pulse Ladder: ${rankLabel(ladder)}.${rankReady ? ` ${rankReady} rank rewards to claim.` : ''} Open the ladder`}>
          <RankBadge l={ladder} size={34} />
          <span><small>Season {seasonAt(new Date()).id} · {daysLeft(seasonAt(new Date()), new Date())}d left</small><b>{rankLabel(ladder)}</b><ShardBar l={ladder} /></span>
          {rankReady > 0 && <em className="badge">{rankReady}</em>}
        </button>
        <button className="hs-chip" id="q-missions" onClick={() => go('missions', 'daily')} aria-label={ready ? `Missions: ${ready} ready to claim` : 'Missions'}>
          <svg viewBox="0 0 32 32" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="16" cy="16" r="11" /><circle cx="16" cy="16" r="6" /><circle cx="16" cy="16" r="1.5" /></svg>
          <small>Missions</small>{ready > 0 && <em className="badge">{ready}</em>}
          {!ready && next && <span className="m-bar" aria-hidden="true"><i style={{ width: `${(Math.min(next.goal, ms.st.progress[next.id] ?? 0) / next.goal) * 100}%` }} /></span>}
        </button>
        <button className={`hs-chip ev fe r-${ms.featured.rig ?? 'striker'}`} id="q-event" onClick={() => go('missions', 'event')} aria-label={`Featured event ${ms.featured.name}: ${evDone} of ${ms.featured.tiers.length} rewards claimed`}>
          <svg viewBox="0 0 32 32" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><path d="M16 4 L19.5 12 L28 12.5 L21.5 18 L23.5 27 L16 22 L8.5 27 L10.5 18 L4 12.5 L12.5 12 Z" /></svg>
          <small>{ms.featured.rig ? RIGS[ms.featured.rig].name : 'Event'}</small><span className="tiers" aria-hidden="true">{ms.featured.tiers.map((m, k) => <i key={m.id} className={k < evDone ? 'on' : ''} />)}</span>
        </button>
      </div>

      <section className={`stagehero r-${rig} ${looks.banner ?? ''}`}>
        <img className="scene-bg" src={rigScene(rig)} alt="" aria-hidden="true" />
        <div className="bubble big" id="home-bubble">
          <span>{line}</span>
          {!profile.tutorialDone
            ? <button className="linkbtn" id="tutorial" onClick={onTutorial}>Play tutorial</button>
            : <button className="linkbtn" id="tip-next" onClick={() => setTip((n) => n + 1)}>{tip === 0 ? 'Tip' : `Tip ${((tip - 1) % tips.length) + 1}/${tips.length}`} ›</button>}
        </div>
        <button type="button" className="sh-bot" aria-label={`${profile.botName}: show signature move`} onClick={() => { setShot((n) => n + 1); audio.sfx(SIG_SFX[rig]); }}>
          <span className="st-ring" /><span className="st-floor" />
          <span className={`portrait ${looks.frame ?? ''} ${bootLog ? 'mframe' : ''}`}><Bot key={`${rig}${shot}`} rig={rig} mood={mood} size={230} pose="hero" action={SIG_ACTION[rig]} skin={looks.skin} palette={looks.palette} visor={looks.visor} aura={looks.aura} />{bootLog && <img className="mframe-svg" src={BOOT_FRAME} alt="" aria-hidden="true" />}</span>
        </button>
        <button type="button" className="iconbtn paintbtn" id="open-paint" aria-label="Paint your bot" title="Paint your bot" onClick={() => setPaint(true)}>
          <svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 4 L28 12 L15 25 L7 17 Z" /><path d="M7 17 Q3 21 5 27 Q11 29 15 25" /></svg>
        </button>
        {bootLog && !profile.wear?.rig?.[rig]?.hideCounter && <DamageCounter profile={profile} rig={rig} onOpen={() => go('shop', 'mastery')} onHide={() => save({ ...profile, wear: { ...(profile.wear ?? {}), rig: { ...(profile.wear?.rig ?? {}), [rig]: { ...(profile.wear?.rig?.[rig] ?? {}), hideCounter: true } } } })} />}
        <div className="sh-id">
          <span className="sh-rig">{RIGS[rig].name}</span>
          <h2>{looks.emblem && <span className="emblem" aria-hidden="true">{looks.emblem}</span>}{profile.botName}<BadgeStack badge={looks.badge} crest={looks.crest} /></h2>
          {looks.title && TITLES[looks.title] && <button type="button" className="ptitle" id="home-title" title="Change title" onClick={() => go('profile', 'style')}>{TITLES[looks.title]}</button>}
        </div>
      </section>

      <BattleHub profile={profile} save={save} onPlay={onPlay} deckChip={
        <button className="deckchip" id="deck-pick" onClick={() => setPick(true)} aria-label={`Active deck: ${active.name}. Change deck`}>
          <Bot rig={active.rig} mood="idle" size={34} pose="stand" />
          <span><small>Deck</small><b>{active.name}</b></span><i aria-hidden="true">▾</i>
        </button>} />

      {road && <LadderRoad profile={profile} save={save} jump={jump} onClose={() => { setRoad(false); clearJump?.(); }} />}
      {paint && <PaintSheet profile={profile} save={save} rig={rig} onClose={() => setPaint(false)} onShop={() => { setPaint(false); go('shop'); }} />}
      {pick && <DeckSheet profile={profile} save={save} onClose={() => setPick(false)} manage={() => { setPick(false); go('collection', 'decks'); }} />}
    </div>
  );
}

// ── Collection ──
type CSub = 'decks' | 'cards';
function Collection({ profile, save, sub, setSub }: { profile: Profile; save: (p: Profile) => void; sub: CSub; setSub: (s: CSub) => void }) {
  return (
    <div className="pg">
      <header className="pg-head"><h2>Collection</h2><p className="dim">Build decks and browse every card.</p></header>
      <Seg id="col" value={sub} set={setSub} items={[{ id: 'decks', label: 'Decks' }, { id: 'cards', label: 'Cards' }]} />
      {sub === 'decks' ? <Decks profile={profile} save={save} /> : <Library active={profile.loadouts.find((l) => l.id === profile.active) ?? profile.loadouts[0]} kit={{ profile, save }} />}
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
            {h.replay && h.replay.v >= REPLAY_MIN_VERSION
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

// ── Profile ──
type PSub = 'bot' | 'style' | 'record' | 'settings';
function BotView({ profile, save, onEdit, onStyle }: { profile: Profile; save: (p: Profile | null) => void; onEdit: () => void; onStyle: () => void }) {
  const [shot, setShot] = useState(0);
  const [acting, setActing] = useState(false);
  // The move plays once, then the portrait settles back into its at-rest pose.
  useEffect(() => { if (!acting) return; const id = setTimeout(() => setActing(false), 2300); return () => clearTimeout(id); }, [acting, shot]);
  const rig = profile.botRig;
  const info = RIG_INFO[rig];
  const fuse = rigFuse(rig);
  const looks = looksFor(profile, rig);
  const owned = rigsOf(profile);
  const move = () => { setShot((n) => n + 1); setActing(true); audio.sfx(SIG_SFX[rig]); };
  const ladder = profile.ladder ?? newLadder(seasonAt(new Date()).id);
  const st = profile.stats;
  return (
    <>
      <section className={`dossier r-${rig} ${looks.banner ?? ''}`}>
        <img className="scene-bg" src={rigScene(rig)} alt="" aria-hidden="true" />
        <button type="button" className="stage" aria-label={`${profile.botName}: play signature move`} onClick={move}>
          <span className="st-ring" /><span className="st-ring r2" /><span className="st-floor" />
          <span className={`portrait ${looks.frame ?? ''}`}><Bot key={`${rig}${shot}`} rig={rig} mood="idle" size={260} pose="stand" action={acting ? SIG_ACTION[rig] : null} skin={looks.skin} palette={looks.palette} visor={looks.visor} aura={looks.aura} /></span>
        </button>
        <div className="d-id">
          <span className="d-rig">{RIGS[rig].name} · {info.title}</span>
          <h2 className="d-name">{looks.emblem && <span className="emblem" aria-hidden="true">{looks.emblem}</span>}{profile.botName}<BadgeStack badge={looks.badge} crest={looks.crest} /></h2>
          {looks.title && TITLES[looks.title] && <button type="button" className="ptitle" onClick={onStyle} title="Change title">{TITLES[looks.title]}</button>}
          <span className="dim">Operated by <b>{profile.handle}</b> · since {new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>
          {profile.tagline && <q className="d-tag">{profile.tagline}</q>}
          {profile.about && <p className="d-about">{profile.about}</p>}
          {!profile.tagline && !profile.about && <button type="button" className="linkbtn d-addbio" onClick={onEdit}>Add a tagline and bio</button>}
          <div className="d-actions">
            <button type="button" className="ghostbtn" id="pf-edit" onClick={onEdit}>Edit profile</button>
            <button type="button" className="primary" id="pf-customize" onClick={onStyle}>Customize</button>
          </div>
        </div>
      </section>

      <section className="d-stats" aria-label="Your numbers">
        <span><small>Pulse Ladder</small><b>{rankLabel(ladder)}</b></span>
        <span><small>Kernel Level</small><b>{kernelLevel(profile.collection)}</b></span>
        <span><small>Win rate</small><b>{st.matches ? `${Math.round((st.wins / st.matches) * 100)}%` : '–'}</b></span>
        <span><small>Matches</small><b>{st.matches}</b></span>
        <span><small>Best streak</small><b>{st.bestStreak}</b></span>
        <span><small>Chain-Fuses</small><b>{st.fuses}</b></span>
      </section>

      <section className="d-panels">
        <article className="panel wide">
          <span className="p-kicker">Passive</span>
          <h3>{RIGS[rig].passiveName}</h3>
          <div className="p-row"><MiniGrid hi={info.passiveTiles} /><p>{RIGS[rig].passiveText}</p></div>
        </article>
        <article className="panel">
          <span className="p-kicker">Frame ratings · {RIGS[rig].style}</span>
          <div className="ratings">{info.ratings.map(([k, v]) => (
            <span key={k}><em>{k}</em><i><b style={{ width: `${v * 20}%` }} /></i><small>{v}/5</small></span>
          ))}</div>
          <p className="dim small">Opening hand {RIGS[rig].openingHand} · Bandwidth {RIGS[rig].baseBandwidth > 1 ? `at least ${RIGS[rig].baseBandwidth}` : 'equal to the turn'}. Ratings measured from 9,000 bot-vs-bot matches.</p>
        </article>
        <article className="panel">
          <span className="p-kicker">Signature move</span>
          <h3>{info.move}</h3>
          <p>{info.moveText}</p>
          <button type="button" className="ghostbtn" id="play-move" onClick={move}>Play move</button>
        </article>
      </section>

      <details className="more">
        <summary>Signature cards and Chain-Fuse</summary>
        <div className="sigcards">{RIGS[rig].signature.map((id) => <span key={id} className="card mini"><CardFace defId={id} /></span>)}</div>
        <p className="dim"><b>{fuse.name}</b> ({fuse.power} Power). {fuse.text}</p>
      </details>
      <details className="more">
        <summary>Field notes</summary>
        <ul className="tips">{info.tips.map((t) => <li key={t}>{t}</li>)}</ul>
        <p className="dim small">{info.bio}</p>
      </details>

      <section className="panel">
        <span className="p-kicker">Change frame</span>
        <RigPicker rig={rig} owned={owned} setRig={(r) => {
          // Keep Play in sync: switch to a deck built for this frame, if there is one.
          const cur = profile.loadouts.find((l) => l.id === profile.active);
          const deck = cur?.rig === r ? cur : profile.loadouts.find((l) => l.rig === r);
          save({ ...profile, botRig: r, active: deck?.id ?? profile.active }); setShot((n) => n + 1); setActing(true); audio.sfx(SIG_SFX[r]);
        }} />
      </section>
    </>
  );
}

/** Fuse watch: how often each fused card's side won, across this player's matches (both seats). */
function FuseWatch({ profile }: { profile: Profile }) {
  const st = profile.fuseStats ?? {};
  const rows = Object.entries(st).sort((a, b) => b[1].n - a[1].n);
  if (!rows.length) return null;
  const watch = watchStatus(st);
  return (
    <section className="panel" id="fuse-watch">
      <span className="p-kicker">Fuse watch</span>
      <p className="dim small">Win rate of the side that landed each fused card, in your matches (yours and the Rival's).</p>
      <table className="fwtable"><tbody>
        {rows.map(([k, v]) => {
          const [rig, f] = k.split(':') as [RigId, string];
          const w = watch.find((x) => x.rig === rig && x.fuse === f);
          return (
            <tr key={k} className={w?.flag ? 'flag' : w ? 'watched' : ''}>
              <td>{RIGS[rig].name}</td><td>{fuseDef(f).name}</td><td>{v.n} matches</td><td><b>{Math.round((100 * v.won) / v.n)}%</b>{w && <small> {w.flag ? 'over limit' : `limit ${Math.round(w.limit * 100)}%`}</small>}</td>
            </tr>
          );
        })}
      </tbody></table>
    </section>
  );
}

function RecordView({ profile }: { profile: Profile }) {
  const st = profile.stats;
  const rate = st.matches ? Math.round((st.wins / st.matches) * 100) : 0;
  return (
    <>
      <section className="bigstats">
        <span className="hero"><b>{rate}%</b>Win rate</span>
        {[['Matches', st.matches], ['W-L-D', `${st.wins}-${st.losses}-${st.draws}`], ['Best streak', st.bestStreak], ['Chain-Fuses', st.fuses]].map(([k, v]) => (
          <span key={k}><b>{v}</b>{k}</span>
        ))}
      </section>
      <section className="panel">
        <span className="p-kicker">Match history</span>
        {profile.history.length ? <History list={profile.history} profile={profile} /> : <p className="dim">No matches yet. Your results and replays show up here.</p>}
      </section>
      <RigTelemetry profile={profile} />
      <FuseWatch profile={profile} />
    </>
  );
}

function SettingsView({ save, mode, saving, status, onLogout, onEdit, link }: { profile: Profile; save: (p: Profile | null) => void; mode: LinkMode; saving: boolean; status: string; onLogout: () => void; onEdit: () => void; link?: GuestLink }) {
  const [confirm, setConfirm] = useState(false);
  const [bind, setBind] = useState(false);
  const snd = useAudioSettings();
  const bp = useBattlePrefs();
  return (
    <>
      <section className="panel">
        <span className="p-kicker">Profile</span>
        <p className="dim">Your handle, bot name, tagline and bio.</p>
        <div className="row"><button type="button" className="ghostbtn" id="set-edit" onClick={onEdit}>Edit profile</button></div>
      </section>
      <section className="panel">
        <span className="p-kicker">Sound</span>
        <label className="toggle"><span>Music</span><input type="checkbox" id="set-music" checked={snd.music} onChange={() => { audio.unlock(); audio.setMusic(!snd.music); }} /></label>
        <label className="toggle"><span>Sound effects</span><input type="checkbox" id="set-sfx" checked={snd.sfx} onChange={() => { audio.unlock(); audio.setSfx(!snd.sfx); audio.sfx('tap'); }} /></label>
      </section>
      <section className="panel">
        <span className="p-kicker">Battle</span>
        <label className="toggle"><span>Turn recaps<small className="dim"> · a summary after each turn</small></span><input type="checkbox" id="set-recaps" checked={bp.recaps} onChange={() => setBattlePrefs({ recaps: !bp.recaps })} /></label>
        <div className="row set-speed" role="radiogroup" aria-label="Battle speed"><span>Battle speed</span>
          {SPEEDS.map((v) => <button key={v} type="button" role="radio" aria-checked={bp.speed === v} id={`set-speed-${v}`} className={`chip ${bp.speed === v ? 'on' : ''}`} onClick={() => setBattlePrefs({ speed: v })}>{SPEED_NAME[v]}</button>)}
        </div>
      </section>
      <section className="panel">
        <span className="p-kicker">Account</span>
        <SaveBadge mode={mode} saving={saving} status={status} />
        <p className="dim">{mode === 'cloud'
          ? 'Signed in to your account. Your profile is private: other players have their own and cannot see yours.'
          : 'Guest mode: this profile lives in this browser only. Sign in to save it to your account.'}</p>
        {canBind(mode, link) && <button className="primary" id="set-signin" onClick={() => setBind(true)}>Save my progress to an account</button>}
        <div className="row">
          <button className="ghostbtn" id="logout" onClick={onLogout}>{mode === 'guest' ? 'Back to start' : 'Log out'}</button>
          <button className="ghostbtn danger" onClick={() => setConfirm(true)}>Reset profile</button>
        </div>
      </section>
      {bind && link && <BindSheet link={link} onClose={() => setBind(false)} />}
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
    </>
  );
}

function ProfileTab(props: { profile: Profile; save: (p: Profile | null) => void; mode: LinkMode; saving: boolean; status: string; onLogout: () => void; sub: PSub; setSub: (s: PSub) => void; onShop: (cat: ShopCat) => void; link?: GuestLink }) {
  const { profile, sub, setSub } = props;
  const [edit, setEdit] = useState(false);
  const onEdit = () => setEdit(true);
  return (
    <div className="pg ptab">
      <Seg id="pf" value={sub} set={setSub} items={[{ id: 'bot', label: 'Profile' }, { id: 'style', label: 'Customize' }, { id: 'record', label: 'Record' }, { id: 'settings', label: 'Settings' }]} />
      {sub === 'bot' && <BotView profile={profile} save={props.save} onEdit={onEdit} onStyle={() => setSub('style')} />}
      {sub === 'style' && <StyleView profile={profile} save={props.save} onShop={props.onShop} onEdit={onEdit} />}
      {sub === 'record' && <RecordView profile={profile} />}
      {sub === 'settings' && <SettingsView {...props} onEdit={onEdit} />}
      {edit && <EditProfileSheet profile={profile} save={props.save} onClose={() => setEdit(false)} />}
    </div>
  );
}

export function Hub(props: {
  profile: Profile; save: (p: Profile | null) => void; mode: LinkMode; saving: boolean; status: string;
  tab: Tab; setTab: (t: Tab) => void; onPlay: (r: PlayRequest) => void; onTutorial: () => void; onLogout: () => void;
  note?: string | null; clearNote?: () => void;
  jump?: LadderJump | null; clearJump?: () => void;
  link?: GuestLink;
}) {
  const { profile, tab, setTab } = props;
  const [subs, setSubs] = useState<{ missions: MSub; collection: CSub; profile: PSub; shop: ShopCat }>({ missions: 'daily', collection: 'decks', profile: 'bot', shop: 'featured' });
  const [guide, setGuide] = useState(false);
  const [cur, setCur] = useState<string | null>(null);
  // In-game notifications: a Mastery level reached opens a banner that leads to the Shop.
  const [notice, setNotice] = useState<{ rig: RigId; level: number; n: number } | null>(null);
  const saveRef = useRef(props.save); saveRef.current = props.save;
  useEffect(() => {
    const seen = { ...(profile.seenMastery ?? {}) };
    let hit: { rig: RigId; level: number; n: number } | null = null;
    for (const t of TRACKS) {
      const lv = levelOf(t, masteryOf(profile, t.rig).xp);
      if (lv > (seen[t.rig] ?? 0)) { hit = { rig: t.rig, level: lv, n: lv - (seen[t.rig] ?? 0) }; seen[t.rig] = lv; }
    }
    if (hit) { setNotice(hit); audio.sfx('win'); saveRef.current({ ...profile, seenMastery: seen }); }
  }, [profile]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 6000); return () => clearTimeout(t); }, [notice]);
  const shopReady = masteryReady(profile);
  useEffect(() => { audio.setSection('menu'); }, []);
  // Each tab opens at the top (and so does the hub right after onboarding).
  useEffect(() => { window.scrollTo(0, 0); }, [tab, subs]);
  const go = (t: Tab, sub?: string) => { if (sub) setSubs((s) => ({ ...s, [t]: sub })); setTab(t); };
  const set = <K extends keyof typeof subs>(k: K) => (v: (typeof subs)[K]) => setSubs((s) => ({ ...s, [k]: v }));
  const ready = readyMissions(profile);
  return (
    <div className="device">
      <Backdrop />
      <header className="dev-top">
        <span className="brand" role="img" aria-label="Cyber-Grid"><img className="br-em" src={LOGO_EMBLEM} alt="" /><img className="br-word" src={LOGO_WORD} alt="" /></span>
        <button type="button" className="klpill" id="kl" title="Kernel Level: what is it?" aria-label={`Kernel Level ${kernelLevel(profile.collection)}. What is it?`} onClick={() => setCur('kl')}><small>KL</small>{kernelLevel(profile.collection)}</button>
        <button type="button" className="credpill dust" id="dust" title="Flux-Dust: what is it?" aria-label={`${profile.fluxDust ?? 0} Flux-Dust. What is it?`} onClick={() => setCur('dust')}><i aria-hidden="true">✦</i>{profile.fluxDust ?? 0}</button>
        <button type="button" className="credpill" id="cred" title="Cred: what is it?" aria-label={`${profile.cred} Cred. What is it?`} onClick={() => setCur('cred')}><i aria-hidden="true">◆</i>{profile.cred}</button>
        <button type="button" className="iconbtn" id="open-guide" aria-label="How to play" title="How to play" onClick={() => setGuide(true)}>?</button>
        <SoundToggles compact />
      </header>
      <div className="frame">
        <nav className="tabs" aria-label="Main">
          {(Object.keys(LABELS) as Tab[]).map((t) => (
            <button key={t} id={`tab-${t}`} className={tab === t ? 'on' : ''} aria-current={tab === t ? 'page' : undefined} onClick={() => { audio.sfx('tap'); setTab(t); }}>
              <svg viewBox="0 0 32 32" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{ICONS[t]}</svg>
              <span>{LABELS[t]}</span>
              {t === 'missions' && ready > 0 && <em className="dot" aria-label={`${ready} ready`}>{ready}</em>}
              {t === 'shop' && shopReady > 0 && <em className="dot" aria-label={`${shopReady} Mastery rewards ready`}>{shopReady}</em>}
            </button>
          ))}
        </nav>
        <div className="screen" key={tab}>
          {tab === 'home' && <Home profile={profile} save={props.save} onPlay={props.onPlay} onTutorial={props.onTutorial} go={go} jump={props.jump} clearJump={props.clearJump} mode={props.mode} link={props.link} />}
          {tab === 'missions' && <MissionsTab profile={profile} save={props.save} sub={subs.missions} setSub={set('missions')} onShop={() => go('shop', 'rig')} onTutorial={props.onTutorial}
            onMode={(m) => { props.save({ ...profile, mode: m as Profile['mode'] }); go('home'); }} />}
          {tab === 'collection' && <Collection profile={profile} save={props.save} sub={subs.collection} setSub={set('collection')} />}
          {tab === 'shop' && <Shop profile={profile} save={props.save} cat={subs.shop} setCat={set('shop')} onCurrency={setCur} />}
          {tab === 'profile' && <ProfileTab profile={profile} save={props.save} mode={props.mode} saving={props.saving} status={props.status} onLogout={props.onLogout} sub={subs.profile} setSub={set('profile')} onShop={(c) => go('shop', c)} link={props.link} />}
        </div>
      </div>
      {notice && (
        <button type="button" className="notice" id="notice" role="status" onClick={() => { setNotice(null); go('shop', 'mastery'); }}>
          <span className="nt-bot" aria-hidden="true"><Bot rig={notice.rig} mood="hype" size={44} pose="stand" /></span>
          <span><small>{RIGS[notice.rig].name} Mastery</small><b>Level {notice.level} reached!</b><em>{notice.n > 1 ? `${notice.n} rewards` : 'A reward'} unlocked · claim in the Shop ›</em></span>
        </button>
      )}
      {cur && <CurrencySheet profile={profile} focus={cur} onClose={() => setCur(null)} />}
      {props.note && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="sn-title" onClick={props.clearNote}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2 id="sn-title">New season</h2><p>{props.note}</p>
            <div className="row"><button className="primary" id="season-ok" onClick={props.clearNote}>Jack in</button></div>
          </div>
        </div>
      )}
      {guide && (
        <div className="modal guidesheet" role="dialog" aria-modal="true" aria-labelledby="gd-title" onClick={() => setGuide(false)}>
          <div className="sheet wide" onClick={(e) => e.stopPropagation()}>
            <div className="gs-head"><h2 id="gd-title">How to play</h2><button className="iconbtn" id="close-guide" aria-label="Close" onClick={() => setGuide(false)}>✕</button></div>
            <Guide onTutorial={() => { setGuide(false); props.onTutorial(); }} />
          </div>
        </div>
      )}
    </div>
  );
}
