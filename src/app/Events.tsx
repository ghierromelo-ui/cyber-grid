// ─── Featured Rig events: banner art, progress toward the Rig, and the one-time reveal pop-up ───
import { useEffect, useState } from 'react';
import { RIGS, type RigId } from '../engine';
import type { EventDef } from './missions';
import { RIG_PORTRAIT } from './rigArt';
import { itemById } from './shop';
import zenithStill from './assets/banners/zenith-banner.webp';
import salvageStill from './assets/banners/salvage-banner.webp';
import strikerStill from './assets/banners/striker-banner.webp';
import chronoStill from './assets/banners/chrono-banner.webp';
import torchHero from './assets/banners/torch-hero.webp';
import torchPunch from './assets/banners/torch-punch.webp';
import torchEyes from './assets/banners/torch-eyes.webp';
import aegisStill from './assets/banners/aegis-banner.webp';
import aegisStrip from './assets/banners/aegis-strip.webp';
import strikerStrip from './assets/banners/striker-strip.webp';
import loboStill from './assets/banners/lobo-banner.webp';
import cruxStill from './assets/banners/crux-banner.webp';

/** Banner art per spotlit Rig: a still, and a short loop where there is one. A Rig with several banners
 *  lists them in `gallery` (shown as a slow crossfade), plus an eye-line `strip` for the VS screen and
 *  the fusion cinematic, and an `action` shot behind its passive cut-in. */
export interface RigBanner { still: string; loop?: string; gallery?: string[]; strip?: string; action?: string }
export const RIG_BANNER: Partial<Record<RigId, RigBanner>> = {
  striker: { still: strikerStill, strip: strikerStrip, action: strikerStill },
  aegis: { still: aegisStill, strip: aegisStrip, action: aegisStill },
  chrono: { still: chronoStill, strip: chronoStill, action: chronoStill },
  salvage: { still: salvageStill, strip: salvageStill, action: salvageStill },
  zenith: { still: zenithStill, strip: zenithStill, action: zenithStill },
  torch: { still: torchHero, gallery: [torchHero, torchPunch, torchEyes], strip: torchEyes, action: torchPunch },
  lobo: { still: loboStill, strip: loboStill, action: loboStill },
  crux: { still: cruxStill, strip: cruxStill, action: cruxStill },
};

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Several banners in one frame: each holds for a few seconds with a slow push-in, then crossfades to the next. */
export function BannerShow({ srcs, className = '', every = 5200 }: { srcs: string[]; className?: string; every?: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (srcs.length < 2 || reduced()) return;
    const t = setInterval(() => setI((n) => (n + 1) % srcs.length), every);
    return () => clearInterval(t);
  }, [srcs.length, every]);
  return (
    <span className={`bshow ${className}`} aria-hidden="true">
      {srcs.map((src, n) => <img key={src} src={src} alt="" className={n === i ? 'on' : ''} loading={n ? 'lazy' : undefined} />)}
      {srcs.length > 1 && <span className="bshow-dots">{srcs.map((src, n) => <i key={src} className={n === i ? 'on' : ''} />)}</span>}
    </span>
  );
}

/** The event's art: the Rig's banner loop (or still), or its victory portrait on its colours. */
export function EventArt({ rig, className = '' }: { rig?: RigId; className?: string }) {
  const b = rig ? RIG_BANNER[rig] : undefined;
  if (b?.gallery) return <BannerShow srcs={b.gallery} className={`ev-art ${className}`} />;
  if (b) {
    return b.loop && !reduced()
      ? <video className={`ev-art ${className}`} src={b.loop} poster={b.still} autoPlay muted loop playsInline aria-hidden="true" />
      : <img className={`ev-art r-art-${rig} ${className}`} src={b.still} alt="" aria-hidden="true" />;
  }
  return (
    <span className={`ev-art ev-portrait r-${rig ?? 'striker'} ${className}`} aria-hidden="true">
      {rig && <img src={RIG_PORTRAIT[rig].win} alt="" />}
    </span>
  );
}

/** Header of the featured event: art, name, time left, and how close the free tiers bring you to the Rig. */
export function FeaturedHead({ ev, days, owned, cred, onShop }: { ev: EventDef; days: number; owned: boolean; cred: number; onShop: () => void }) {
  const rig = ev.rig;
  const price = rig ? itemById(`rig-${rig}`)?.price?.cred ?? 0 : 0;
  const free = ev.tiers.filter((t) => !t.needsRig).reduce((a, t) => a + t.reward, 0);
  return (
    <section className={`fehead r-${rig ?? 'striker'}`} id="featured-event">
      <EventArt rig={rig} />
      <div className="fe-copy">
        <span className="p-kicker">★ Featured event · {days === 1 ? 'last day' : `${days} days left`}</span>
        <h3>{ev.name}</h3>
        <p>{ev.blurb}</p>
        {rig && price > 0 && !owned && (
          <div className="fe-goal">
            <span>The first tiers pay <b>{free} Cred</b> toward {RIGS[rig].name} ({price} Cred). You have <b>{cred}</b>.</span>
            <span className="m-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (cred / price) * 100)}%` }} /></span>
            <button className="primary sm" id="fe-unlock" disabled={cred < price} onClick={onShop}>{cred >= price ? `Unlock ${RIGS[rig].name}` : 'See it in the Shop'}</button>
          </div>
        )}
        {ev.masteryBoost && <span className="fe-boost">⚡ {ev.masteryBoost}x {rig ? RIGS[rig].name : ''} Mastery XP while it runs</span>}
      </div>
    </section>
  );
}

const SEEN_KEY = 'cybergrid.featuredSeen';
/** Once per featured event (per week): a full-screen reveal with the banner art. */
export function FeaturedReveal({ ev, week, onOpen }: { ev: EventDef; week: string; onOpen: () => void }) {
  const key = `${ev.id}@${week}`;
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { if (localStorage.getItem(SEEN_KEY) !== key) setShow(true); } catch { /* storage off: skip the pop-up */ }
  }, [key]);
  if (!show) return null;
  const close = (open: boolean) => {
    try { localStorage.setItem(SEEN_KEY, key); } catch { /* */ }
    setShow(false);
    if (open) onOpen();
  };
  const top = ev.tiers[ev.tiers.length - 1];
  const prize = top?.item ? itemById(top.item)?.name : undefined;
  return (
    <div className={`modal fereveal r-${ev.rig ?? 'striker'}`} role="dialog" aria-modal="true" aria-labelledby="fer-title" onClick={() => close(false)}>
      <div className="fer-card" onClick={(e) => e.stopPropagation()}>
        <EventArt rig={ev.rig} className="big" />
        <div className="fer-copy">
          <span className="p-kicker">New featured event</span>
          <h2 id="fer-title">{ev.name}</h2>
          <p>{ev.blurb}</p>
          {prize && <p className="fer-prize">Top prize: <b>{prize}</b>, only from this event.</p>}
          <div className="row">
            <button className="ghostbtn" id="fer-later" onClick={() => close(false)}>Later</button>
            <button className="primary" id="fer-open" autoFocus onClick={() => close(true)}>See the event</button>
          </div>
        </div>
      </div>
    </div>
  );
}
