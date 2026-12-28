// ─── Matchmaking: "Searching for a Rival…" before the VS intro ───────────────
// Rivals are bots today, so this is a beat of about 7 s (tap to skip) that
// shows off the player's profile: banner, framed bot, emblem, title and card
// back, then reveals the Rival. Online play can keep the same screen and wait
// on a real match instead of the timer.
import { Emblem } from './Emblem';
import { useEffect, useState } from 'react';
import { RIGS, type RigId } from '../engine';
import { audio } from './audio';
import { Bot } from './Bot';
import { CardBack } from './CardBack';
import { TITLES } from './cosmetics';
import { RIVAL_COLOR } from './rigInfo';
import { RIG_PORTRAIT } from './rigArt';
import { RIG_BANNER } from './Events';
import type { Looks } from './shop';

const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// Long enough to read: about 4.5 s searching, then 2.5 s on the Rival you found.
const SEARCH_MS = reduced ? 900 : 4500;
const FOUND_MS = reduced ? 900 : 2500;

export function Matchmaking({ name, rig, looks, modeLabel, rivalRig, rivalBack, onDone }: {
  name: string; rig: RigId; looks?: Looks; modeLabel: string; rivalRig: RigId; rivalBack: string; onDone: () => void;
}) {
  const [found, setFound] = useState(false);
  const [scan, setScan] = useState(0);
  const rigs = Object.keys(RIGS) as RigId[];
  useEffect(() => {
    const tick = setInterval(() => setScan((n) => n + 1), 260);
    const a = setTimeout(() => { setFound(true); clearInterval(tick); audio.sfx('reveal'); }, SEARCH_MS);
    const b = setTimeout(onDone, SEARCH_MS + FOUND_MS);
    return () => { clearInterval(tick); clearTimeout(a); clearTimeout(b); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const l = looks ?? {};
  return (
    <div className={`mmk ${found ? 'found' : ''}`} role="dialog" aria-label={found ? 'Rival found' : 'Searching for a Rival'} onClick={onDone}>
      <div className="mmk-sky" aria-hidden="true"><i /><i /><i /></div>
      <header className="mmk-head"><span>{modeLabel}</span><b>{found ? 'Rival found!' : 'Matchmaking'}</b></header>

      <div className={`mmk-plate p1 ${l.banner ?? ''}`}>
        <span className={`portrait ${l.frame ?? ''}`}><Bot rig={rig} skin={l.skin} palette={l.palette} visor={l.visor} aura={l.aura} mood="happy" size={84} pose="stand" /></span>
        <span className="mmk-id">
          <b><Emblem look={l.emblem} />{name}</b>
          <small>{RIGS[rig].name}</small>
          {l.title && TITLES[l.title] && <span className="ptitle">{TITLES[l.title]}</span>}
        </span>
        <span className="mmk-back" title="Your card back"><CardBack id={l.cardback} /></span>
      </div>

      <div className="mmk-vs" aria-hidden="true"><span>VS</span></div>

      <div className={`mmk-plate p2 ${found ? 'in' : 'scan'}`}>
        {found ? (
          <>
            <span className="mmk-back"><CardBack id={rivalBack} /></span>
            <span className="mmk-id"><b>Rival</b><small>{RIGS[rivalRig].name}</small></span>
            <span className="portrait"><Bot rig={rivalRig} color={RIVAL_COLOR} mood="idle" size={84} flip pose="stand" /></span>
          </>
        ) : (
          <>
            <span className="mmk-id"><b>???</b><small>Scanning the grid</small></span>
            <span className="portrait ghost" aria-hidden="true"><Bot rig={rigs[scan % rigs.length]} mood="idle" size={84} flip pose="stand" /></span>
          </>
        )}
      </div>

      <p className="mmk-status" aria-live="polite">{found ? 'Jacking in…' : <>Searching for a Rival<span className="dots"><i>.</i><i>.</i><i>.</i></span></>}</p>
      <span className="mmk-skip">Tap to skip</span>
    </div>
  );
}

const VS_MS = reduced ? 1200 : 4200;

/** Full-art split screen right before turn 1. Both halves slam together, the screen shakes, VS stamps down.
 *  Side by side in landscape, stacked in portrait; each frame's art stays centered in its half. Tap to skip. */
export function VsSplash({ name, rig, looks, rivalName, rivalRig, modeLabel, onDone }: {
  name: string; rig: RigId; looks?: Looks; rivalName: string; rivalRig: RigId; modeLabel: string; onDone: () => void;
}) {
  useEffect(() => {
    const a = setTimeout(() => audio.sfx('collide'), reduced ? 0 : 380);
    const b = setTimeout(() => audio.sfx('fuse'), reduced ? 0 : 520);
    const c = setTimeout(onDone, VS_MS);
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const l = looks ?? {};
  return (
    <div className="vsx" role="dialog" aria-label={`${name} versus ${rivalName}`} onClick={onDone}>
      <div className="vsx-stage">
        <div className={`vsx-half p1 r-${rig}`}>
          {RIG_BANNER[rig]?.strip && <img className="vsx-strip" src={RIG_BANNER[rig]!.strip} alt="" aria-hidden="true" />}
          <span className="vsx-embers" aria-hidden="true" />
          <img className="vsx-art" src={RIG_PORTRAIT[rig].win} alt="" aria-hidden="true" style={l.skin ? { filter: `${l.skin} drop-shadow(0 14px 24px rgba(0,0,0,.55))` } : undefined} />
          <div className="vsx-id"><span className="vsx-tag">You</span><b className="vsx-name">{name}</b><small className="vsx-rig">{RIGS[rig].name}</small></div>
        </div>
        <div className={`vsx-half p2 r-${rivalRig}`}>
          {RIG_BANNER[rivalRig]?.strip && <img className="vsx-strip" src={RIG_BANNER[rivalRig]!.strip} alt="" aria-hidden="true" />}
          <span className="vsx-embers" aria-hidden="true" />
          <img className="vsx-art" src={RIG_PORTRAIT[rivalRig].win} alt="" aria-hidden="true" />
          <div className="vsx-id"><span className="vsx-tag">Rival</span><b className="vsx-name">{rivalName}</b><small className="vsx-rig">{RIGS[rivalRig].name}</small></div>
        </div>
      </div>
      <span className="vsx-flash" aria-hidden="true" />
      <span className="vsx-vs" aria-hidden="true">VS</span>
      <span className="vsx-mode">{modeLabel}</span>
      <span className="vsx-skip">Tap to skip</span>
    </div>
  );
}
