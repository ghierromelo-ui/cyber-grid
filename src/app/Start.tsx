// ─── Start screen: title, account sign-in and guest play ─────────────────────
import { useEffect } from 'react';
import { RIGS } from '../engine';
import { Bot } from './Bot';
import { LOGO_EMBLEM, LOGO_WORD } from './brand';
import { audio } from './audio';
import { Backdrop, SoundToggles } from './Fx';
import { SCENE } from './scenes';
import type { LinkMode, LinkStatus, Profile } from './profile';

export interface StartLink {
  mode: LinkMode; status: LinkStatus; profile: Profile | null; cloudAvailable: boolean;
  goGuest: () => void; goCloud: () => void;
  provider?: 'claude' | 'site' | null; account?: string | null; accountName?: string; moved?: boolean; logOut?: () => void;
}

function Logo() {
  return (
    <h1 className="logo" aria-label="Cyber-Grid">
      <img className="lg-em" src={LOGO_EMBLEM} alt="" />
      <img className="lg-word" src={LOGO_WORD} alt="" />
    </h1>
  );
}

export function Start({ link, onEnter }: { link: StartLink; onEnter: () => void }) {
  useEffect(() => { audio.setSection('menu'); }, []);
  const p = link.profile;
  const go = () => { audio.unlock(); audio.sfx('turn'); onEnter(); };
  const site = link.provider === 'site';
  const name = link.accountName ?? 'Claude account';
  const switcher = link.mode === 'cloud'
    ? site
      ? <button className="linkbtn" id="start-signout" onClick={link.logOut}>Sign out</button>
      : <button className="linkbtn" id="start-guest" onClick={link.goGuest}>Play as a guest instead</button>
    : site ? <button className="linkbtn" id="start-cloud" onClick={link.goCloud}>Sign in or create an account to save across devices</button>
    : link.cloudAvailable ? <button className="linkbtn" id="start-cloud" onClick={link.goCloud}>Use my Claude account</button> : null;

  let panel;
  if (link.status === 'linking') {
    panel = <div className="sp-wait"><span className="spinner" aria-hidden="true" /><p>Connecting to your account…</p></div>;
  } else if (link.status === 'error' && !p) {
    panel = (
      <>
        <h2>Couldn't reach your save</h2>
        <p className="dim">Nothing was changed. Try again, or play as a guest on this device.</p>
        <button className="primary big" onClick={() => location.reload()}>Try again</button>
        <button className="linkbtn" id="start-guest" onClick={link.goGuest}>Play as a guest</button>
      </>
    );
  } else if (p) {
    const st = p.stats;
    panel = (
      <>
        <div className="acct">
          <span className="acct-bot"><Bot rig={p.botRig} mood="happy" size={72} pose="stand" /></span>
          <div>
            <span className={`acct-mode ${link.mode}`}>{link.mode === 'cloud' ? (site && link.account ? link.account : name) : 'Guest · this device'}</span>
            <b>{p.handle}</b>
            <span className="dim">{p.botName} · {RIGS[p.botRig].name}</span>
            <span className="acct-nums"><em>{p.cred} Cred</em><em>{st.wins}W {st.losses}L</em></span>
          </div>
        </div>
        {link.moved && <p className="moved" role="status">Your guest progress is now saved to your account.</p>}
        <button className="primary big" id="start-continue" onClick={go}>Continue</button>
        {switcher}
      </>
    );
  } else {
    panel = (
      <>
        <h2>Welcome, Operator</h2>
        <p className="dim">{link.mode === 'cloud'
          ? `You are signed in with your ${name}. Create your Rig-Link and your progress is saved to it, privately.`
          : site
            ? 'You are playing as a guest: progress is saved on this device. Sign in to keep it on your account and play on any device.'
            : 'You are playing as a guest: progress is saved on this device. Open the game while signed in to Claude to keep it on your account.'}</p>
        <button className="primary big" id="start-new" onClick={go}>Create my Rig-Link</button>
        {switcher}
      </>
    );
  }

  return (
    <main className="start">
      <Backdrop />
      <img className="st-scene" src={SCENE.clash} alt="" aria-hidden="true" />
      <div className="st-top"><SoundToggles compact /></div>
      <div className="st-show">
        <div className="st-bots" aria-hidden="true">
          <span className="sb l"><Bot rig="aegis" mood="idle" size={150} pose="stand" /></span>
          <span className="sb c"><Bot rig="striker" mood="idle" size={210} pose="stand" /></span>
          <span className="sb r"><Bot rig="chrono" mood="idle" size={150} pose="stand" /></span>
          <span className="st-floorglow" />
        </div>
        <Logo />
        <p className="st-sub">Three-minute bot battles on a 3×3 grid</p>
      </div>
      <section className="st-panel" aria-live="polite">{panel}</section>
      <footer className="st-foot">Free to play · Everything is earned in matches</footer>
    </main>
  );
}
