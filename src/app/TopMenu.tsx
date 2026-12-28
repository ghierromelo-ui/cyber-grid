// ─── Top menu, side rail, sub-menu header and hint bar ───────────────────────
// The game's front door is a board of big color-coded tiles around your bot.
// Every section opens in its own color with a back arrow; a slim rail of icons
// stays on screen, and a hint bar at the bottom says what the focused tile does.
import type { ReactNode } from 'react';
import { RIGS, type RigId } from '../engine';
import { audio } from './audio';
import { Bot } from './Bot';
import { rankLabel, newLadder, seasonAt } from './ladder';
import { looksFor, type Profile } from './profile';
import { SCENE, rigScene } from './scenes';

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
  top: 'Pick a tile. Battle is a great place to start!',
  battle: 'Pick a mode, choose your deck, then Jack in.',
  missions: 'Finish missions to earn Cred. Claim them here.',
  collection: 'Build decks and browse every Module.',
  shop: 'Earned in matches, never bought with money. Looks only.',
  pvp: 'Battle real players for PvP Rating.',
  profile: 'Your bot, your looks, your record and your settings.',
};

interface TileDef { s: Section; id: string; art: string; sub: string; badge?: number }

export function TopMenu({ profile, missionsReady, shopReady, open, hint }: {
  profile: Profile; missionsReady: number; shopReady: number; open: (s: Section) => void; hint: (t: string | null) => void;
}) {
  const rig: RigId = profile.botRig;
  const looks = looksFor(profile, rig);
  const ladder = profile.ladder ?? newLadder(seasonAt(new Date()).id);
  const tiles: TileDef[] = [
    { s: 'battle', id: 'tab-home', art: SCENE.clash, sub: rankLabel(ladder) },
    { s: 'missions', id: 'tab-missions', art: SCENE.drill, sub: missionsReady ? `${missionsReady} ready to claim` : 'Dailies, weeklies, events', badge: missionsReady },
    { s: 'collection', id: 'tab-collection', art: SCENE.aegisCharge, sub: `${profile.loadouts.length} deck${profile.loadouts.length === 1 ? '' : 's'}` },
    { s: 'shop', id: 'tab-shop', art: SCENE.zenithCharge, sub: `◆ ${profile.cred.toLocaleString()} Cred`, badge: shopReady },
    { s: 'pvp', id: 'tab-pvp', art: rigScene('salvage'), sub: 'Real Rivals' },
  ];
  return (
    <div className="topmenu" onMouseLeave={() => hint(null)}>
      {tiles.map((t) => (
        <button key={t.s} type="button" id={t.id} className={`tm-tile t-${t.s}`} onClick={() => { audio.sfx('tap'); open(t.s); }}
          onMouseEnter={() => hint(SECTION_HINT[t.s])} onFocus={() => hint(SECTION_HINT[t.s])} onBlur={() => hint(null)}>
          <img className="tm-art" src={t.art} alt="" aria-hidden="true" />
          <span className="tm-icon">{svg(SECTION_ICON[t.s], 54)}</span>
          <b className="tm-name">{SECTION_NAME[t.s]}</b>
          <small className="tm-sub">{t.sub}</small>
          {!!t.badge && <em className="tm-badge" aria-label={`${t.badge} ready`}>{t.badge}</em>}
        </button>
      ))}
      <button type="button" className={`tm-hub r-${rig}`} id="tm-hub" aria-label={`${profile.botName}: open your profile`} onClick={() => { audio.sfx('tap'); open('profile'); }}
        onMouseEnter={() => hint(`${profile.botName} · ${RIGS[rig].name}. Tap to see your profile.`)} onFocus={() => hint(`${profile.botName} · ${RIGS[rig].name}. Tap to see your profile.`)} onBlur={() => hint(null)}>
        <img className="tm-hub-art" src={rigScene(rig)} alt="" aria-hidden="true" />
        <span className="tm-hub-bot"><Bot rig={rig} mood="happy" size={170} pose="stand" skin={looks.skin} palette={looks.palette} visor={looks.visor} aura={looks.aura} /></span>
        <span className="tm-hub-name">{profile.botName}</span>
      </button>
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
