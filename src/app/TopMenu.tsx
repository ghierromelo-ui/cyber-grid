// ─── Top menu, side rail, sub-menu header and hint bar ───────────────────────
// The game's front door is a board of big color-coded tiles around your bot.
// Every section opens in its own color with a back arrow; a slim rail of icons
// stays on screen, and a hint bar at the bottom says what the focused tile does.
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { RIGS, type RigId } from '../engine';
import { audio } from './audio';
import { Bot } from './Bot';
import { rankLabel, newLadder, seasonAt } from './ladder';
import { looksFor, type Profile } from './profile';
import { rigScene } from './scenes';
import { LOGO_EMBLEM } from './brand';

export type Section = 'battle' | 'missions' | 'collection' | 'shop' | 'pvp' | 'profile';

const svg = (body: ReactNode, size = 44) => (
  <svg viewBox="0 0 32 32" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{body}</svg>
);
export const SECTION_ICON: Record<Section | 'top' | 'news' | 'settings' | 'help', ReactNode> = {
  battle: <><path d="M7 25 L21 11 M21 11 L19 6 L26 4 L24 11 Z" /><path d="M10 19 L13 22 M5 27 L8 24" /></>,
  missions: <><circle cx="16" cy="16" r="11" /><circle cx="16" cy="16" r="5.5" /><circle cx="16" cy="16" r="1" /></>,
  collection: <><rect x="5" y="8" width="14" height="19" rx="2" /><path d="M11 5 H25 A2 2 0 0 1 27 7 V24" /></>,
  shop: <><path d="M5 11 H27 L25 27 H7 Z" /><path d="M11 11 V8 A5 5 0 0 1 21 8 V11" /></>,
  pvp: <><path d="M6 6 L20 20 M20 20 L18 25 M20 20 L25 18" /><path d="M26 6 L12 20 M12 20 L14 25 M12 20 L7 18" /></>,
  profile: <><circle cx="16" cy="11" r="6" /><path d="M5 28 Q16 14 27 28" /></>,
  top: <><path d="M5 15 L16 6 L27 15" /><path d="M8 13 V26 H24 V13" /><path d="M13 26 V19 H19 V26" /></>,
  news: <><path d="M16 4 L19.5 12 L28 12.5 L21.5 18 L23.5 27 L16 22 L8.5 27 L10.5 18 L4 12.5 L12.5 12 Z" /></>,
  settings: <><circle cx="16" cy="16" r="4.5" /><path d="M16 4 V8 M16 24 V28 M4 16 H8 M24 16 H28 M7.5 7.5 L10.3 10.3 M21.7 21.7 L24.5 24.5 M7.5 24.5 L10.3 21.7 M21.7 10.3 L24.5 7.5" /></>,
  help: <><rect x="5" y="5" width="22" height="22" rx="3" /><path d="M12.5 12.5 A3.5 3.5 0 1 1 17 15.8 C16.2 16.2 16 16.8 16 18 M16 22 V22.5" /></>,
};
export const SECTION_NAME: Record<Section, string> = { battle: 'Battle', missions: 'Missions', collection: 'Collection', shop: 'Shop', pvp: 'Live PvP', profile: 'Profile' };

/** One line for the hint bar, per section. */
export const SECTION_HINT: Record<Section | 'top', string> = {
  top: 'Turn the wheel and pick a section. Battle is a great place to start!',
  battle: 'Pick a mode, choose your deck, then Jack in.',
  missions: 'Finish missions to earn Cred. Claim them here.',
  collection: 'Build decks and browse every Module.',
  shop: 'Earned in matches, never bought with money. Looks only.',
  pvp: 'Battle real players for PvP Rating.',
  profile: 'Your bot, your looks, your record and your settings.',
};

/** The big waist-up bot. Memoised: turning the wheel must not redraw it. */
const Avatar = memo(function Avatar({ profile, rig, rank, onOpen }: { profile: Profile; rig: RigId; rank: string; onOpen: () => void }) {
  const looks = looksFor(profile, rig);
  return (
    <button type="button" className="opl-avatar" id="tm-hub" aria-label={`${profile.botName}: open your profile`} onClick={onOpen}>
      <span className="opl-holo" aria-hidden="true">
        <small>Operator</small><b>{profile.botName}</b>
        <em>{RIGS[rig].name}</em><em>{rank}</em><em>◆ {profile.cred.toLocaleString()} Cred</em>
      </span>
      <span className="opl-bot"><Bot rig={rig} mood="happy" size={420} pose="stand" skin={looks.skin} palette={looks.palette} visor={looks.visor} aura={looks.aura} /></span>
    </button>
  );
}, (a, b) => a.profile === b.profile && a.rig === b.rig && a.rank === b.rank);

interface WheelItem { s: Section; id: string; sub: string; badge?: number }
const WHEEL_KEY = 'cybergrid.wheel';

/** The front door: an Operator Link device. Your bot stands big on the left like an avatar, and the
 *  sections turn on a scroll wheel on the right. Scroll, swipe or use the arrow keys to turn it;
 *  tap a button to bring it to the middle, tap the middle one (or Confirm) to open it. */
export function TopMenu({ profile, missionsReady, shopReady, open, hint }: {
  profile: Profile; missionsReady: number; shopReady: number; open: (s: Section) => void; hint: (t: string | null) => void;
}) {
  const rig: RigId = profile.botRig;
  const ladder = profile.ladder ?? newLadder(seasonAt(new Date()).id);
  const items: WheelItem[] = [
    { s: 'battle', id: 'tab-home', sub: rankLabel(ladder) },
    { s: 'pvp', id: 'tab-pvp', sub: 'Real Rivals' },
    { s: 'missions', id: 'tab-missions', sub: missionsReady ? `${missionsReady} ready to claim` : 'Dailies, weeklies, events', badge: missionsReady },
    { s: 'collection', id: 'tab-collection', sub: `${profile.loadouts.length} deck${profile.loadouts.length === 1 ? '' : 's'}` },
    { s: 'shop', id: 'tab-shop', sub: `◆ ${profile.cred.toLocaleString()} Cred`, badge: shopReady },
    { s: 'profile', id: 'tab-profile', sub: profile.botName },
  ];
  const n = items.length;
  const [sel, setSelRaw] = useState(() => { try { const v = Number(sessionStorage.getItem(WHEEL_KEY)); return v >= 0 && v < n ? v : 0; } catch { return 0; } });
  const setSel = (v: number) => { const x = ((v % n) + n) % n; if (x !== sel) audio.sfx('tap'); setSelRaw(x); try { sessionStorage.setItem(WHEEL_KEY, String(x)); } catch { /* */ } };
  const cur = items[sel];
  useEffect(() => { hint(null); }, [hint]);
  const lastWheel = useRef(0);
  const touchY = useRef<number | null>(null);
  const confirm = () => { audio.sfx('tap'); open(cur.s); };
  const off = (i: number) => { let d = (i - sel) % n; if (d < -n / 2) d += n; if (d >= n / 2) d -= n; return d; };
  return (
    <div className={`opl r-${rig}`} style={{ ['--scene' as string]: `url("${rigScene(rig)}")` }}>
      <div className="opl-bg" aria-hidden="true"><i /><i /><i /></div>
      <header className="opl-head" aria-hidden="true">
        <b className="opl-dev">OP-LINK</b>
        <span className="opl-title">Main menu</span>
        <span className="opl-hex"><i /><i /><i /><i /></span>
        <span className="opl-em"><img src={LOGO_EMBLEM} alt="" /></span>
      </header>
      <Avatar profile={profile} rig={rig} rank={rankLabel(ladder)} onOpen={() => { audio.sfx('tap'); open('profile'); }} />
      <div className="opl-right">
        <div className="opl-wheel" role="listbox" tabIndex={0} aria-label="Main menu" aria-activedescendant={cur.id}
          onWheel={(e) => { const t = Date.now(); if (t - lastWheel.current < 180 || Math.abs(e.deltaY) < 4) return; lastWheel.current = t; setSel(sel + (e.deltaY > 0 ? 1 : -1)); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(sel + 1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(sel - 1); }
            else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); confirm(); }
          }}
          onTouchStart={(e) => { touchY.current = e.touches[0].clientY; }}
          onTouchMove={(e) => {
            if (touchY.current === null) return;
            const dy = e.touches[0].clientY - touchY.current;
            if (Math.abs(dy) > 46) { setSel(sel + (dy < 0 ? 1 : -1)); touchY.current = e.touches[0].clientY; }
          }}
          onTouchEnd={() => { touchY.current = null; }}>
          {items.map((it, i) => {
            const d = off(i), a = Math.abs(d);
            return (
              <button key={it.s} type="button" role="option" id={it.id} aria-selected={d === 0} tabIndex={-1}
                className={`opl-item t-${it.s} ${d === 0 ? 'on' : ''}`} data-d={d}
                style={{ ['--d' as string]: d, ['--a' as string]: a, visibility: a > 2 ? 'hidden' : undefined }}
                onClick={() => (d === 0 ? confirm() : setSel(i))}>
                <span className="opl-ic">{svg(SECTION_ICON[it.s], 34)}</span>
                <b>{SECTION_NAME[it.s]}</b>
                {d === 0 && <small>{it.sub}</small>}
                <span className="opl-ticks" aria-hidden="true"><i /><i /><i /><i /></span>
                {!!it.badge && <em className="opl-badge" aria-label={`${it.badge} ready`}>{it.badge}</em>}
              </button>
            );
          })}
          <span className="opl-cursor" aria-hidden="true" />
        </div>
        <p className="opl-say" key={cur.s}>{SECTION_HINT[cur.s]}</p>
        <div className="opl-keys">
          <span className="opl-k"><i aria-hidden="true">↕</i>Scroll</span>
          <button type="button" className="opl-k opl-go" id="opl-confirm" onClick={confirm}><i aria-hidden="true">A</i>Open {SECTION_NAME[cur.s]}</button>
        </div>
      </div>
    </div>
  );
}

export function Rail({ at, onTop, onProfile, onNews, onSettings, onHelp, missionsReady }: {
  at: 'top' | 'profile' | 'other'; onTop: () => void; onProfile: () => void; onNews: () => void; onSettings: () => void; onHelp: () => void; missionsReady: number;
}) {
  const item = (id: string, label: string, icon: ReactNode, on: boolean, f: () => void, dot?: number) => (
    <button type="button" id={`rail-${id}`} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} aria-label={label} title={label} onClick={() => { audio.sfx('tap'); f(); }}>
      {svg(icon, 26)}<span>{label}</span>{!!dot && <em className="dot">{dot}</em>}
    </button>
  );
  return (
    <nav className="rail" aria-label="Main">
      {item('top', 'Top menu', SECTION_ICON.top, at === 'top', onTop)}
      {item('profile', 'Profile', SECTION_ICON.profile, at === 'profile', onProfile)}
      {item('news', 'Events', SECTION_ICON.news, false, onNews, missionsReady)}
      {item('settings', 'Settings', SECTION_ICON.settings, false, onSettings)}
      {item('help', 'How to play', SECTION_ICON.help, false, onHelp)}
    </nav>
  );
}

/** The colored strip at the top of every section: back arrow, icon and where you are. */
export function SubHead({ s, trail, onBack }: { s: Section; trail?: string; onBack: () => void }) {
  return (
    <div className={`subhead t-${s}`}>
      <button type="button" className="sh-back" id="back" aria-label="Back" onClick={() => { audio.sfx('tap'); onBack(); }}>
        <svg viewBox="0 0 32 32" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 8 L5 15 L12 22" /><path d="M5 15 H20 A7 7 0 0 1 20 29 H16" /></svg>
      </button>
      <span className="sh-crumb">{svg(SECTION_ICON[s], 20)}<b>{SECTION_NAME[s]}</b>{trail && <><i aria-hidden="true">›</i><b>{trail}</b></>}</span>
    </div>
  );
}

export function HintBar({ text }: { text: string }) {
  return <footer className="hintbar" aria-live="polite"><span key={text}>{text}</span></footer>;
}
