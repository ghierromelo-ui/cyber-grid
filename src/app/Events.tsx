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
import torchStill from './assets/banners/torch-banner.webp';
import zenithLoop from './assets/banners/zenith-banner-loop.mp4';
import salvageLoop from './assets/banners/salvage-banner-loop.mp4';

/** Banner art per spotlit Rig: a still, and a short loop where there is one. */
export const RIG_BANNER: Partial<Record<RigId, { still: string; loop?: string }>> = {
  zenith: { still: zenithStill, loop: zenithLoop },
  salvage: { still: salvageStill, loop: salvageLoop },
  striker: { still: strikerStill },
  chrono: { still: chronoStill },
  torch: { still: torchStill },
};

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The event's art: the Rig's banner loop (or still), or its victory portrait on its colours. */
export function EventArt({ rig, className = '' }: { rig?: RigId; className?: string }) {
  const b = rig ? RIG_BANNER[rig] : undefined;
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
