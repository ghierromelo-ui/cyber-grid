// ─── Shop tab: free to play. Cred unlocks + cosmetics, Mastery passes, event exclusives. ─────
// No real money anywhere: every price is Cred earned by playing.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PRESETS, RIGS, type RigId } from '../engine';
import { audio } from './audio';
import { Bot } from './Bot';
import { CardBack } from './CardBack';
import { CardFace } from './CardView';
import { EVENTS, activeEvent, featuredEvent } from './missions';
import { RIG_BANNER } from './Events';
import { RIG_PORTRAIT } from './rigArt';
import { SCENE, rigScene } from './scenes';
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
import { MasteryTrack } from './MasteryTrack';
import { TRACKS, masteryOf, pendingLevels, progress, trackFor } from './mastery';
import { maxLoadouts, newLoadoutId, walletOf, withWallet, type Profile } from './profile';
import { CATALOG, DEAL_OFF, dailyDeals, entitlement, priceOf, shopReduce, type ShopCategory, type ShopItem } from './shop';

/** Items from the latest content drop, shown first on the Featured shelf. */
const NEW_ARRIVALS = ['banner-chrono-barrage', 'board-skyline', 'board-railyard', 'skin-zenith-gilded', 'skin-salvage-neon', 'foil-crimson', 'back-beam', 'back-railgun',
  'frame-visor', 'frame-rail', 'skin-striker-midnight', 'skin-aegis-cobalt', 'banner-skyline', 'emblem-z', 'emblem-target'];

export type ShopCat = ShopCategory | 'featured' | 'mastery' | 'event' | 'hub';
const CATS: { id: ShopCat; label: string }[] = [
  { id: 'featured', label: 'Featured' }, { id: 'mastery', label: 'Mastery' }, { id: 'rig', label: 'Frames' }, { id: 'skin', label: 'Rig skins' },
  { id: 'foil', label: 'Card foils' }, { id: 'cardback', label: 'Card backs' }, { id: 'board', label: 'Grids' }, { id: 'profile', label: 'Profile' }, { id: 'audio', label: 'Audio' },
  { id: 'convenience', label: 'Extras' }, { id: 'event', label: 'Event' },
];
export const SHOP_CAT_LABEL = Object.fromEntries([...CATS.map((c) => [c.id, c.label]), ['hub', 'Shop']]) as Record<ShopCat, string>;
const CAT_SUB: Partial<Record<ShopCat, string>> = {
  featured: 'Spotlight, new arrivals, daily deals', mastery: 'Free 30-level pass per frame', rig: 'New frames to play', skin: 'New looks for your bot',
  foil: 'Shiny card finishes', cardback: 'The back of your cards', board: 'Your side of the grid', profile: 'Banners, frames, emblems',
  audio: 'Sound packs', convenience: 'Deck slots and more', event: 'Event exclusives',
};
const RARITY_LABEL = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' } as const;

/** Mastery rewards waiting to be claimed, across every Rig with a track. */
export const masteryReady = (p: Profile) => TRACKS.reduce((a, t) => a + pendingLevels(p, t.rig).length, 0);

/** Full-screen unlock moment after a purchase: rays, burst, the item, and the choice to equip it (never automatic). */
function UnlockReveal({ item, onEquip, onClose }: { item: ShopItem; onEquip?: () => void; onClose: () => void }) {
  useEffect(() => {
    audio.sfx('reveal');
    const a = setTimeout(() => audio.sfx('fuse'), 650), b = setTimeout(() => audio.sfx('win'), 1250);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  const rig = item.category === 'rig' ? (item.rig as RigId) : undefined;
  const banner = rig ? RIG_BANNER[rig]?.still : undefined;
  return (
    <div className={`unlockfx ra-${item.rarity ?? 'common'} ${rig ? 'is-rig' : ''}`} role="dialog" aria-modal="true" aria-labelledby="uf-name">
      <div className="uf-rays" aria-hidden="true" />
      <div className="uf-flash" aria-hidden="true" />
      <div className="uf-confetti" aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => <i key={i} style={{ ['--x' as string]: `${(i * 37) % 100}%`, ['--d' as string]: `${(i % 7) * 0.12}s`, ['--r' as string]: `${(i * 53) % 360}deg`, ['--h' as string]: `${(i * 47) % 360}` }} />)}
      </div>
      <div className="uf-card">
        <small className="uf-kicker">{rig ? 'New Rig unlocked' : 'Unlocked'}</small>
        <div className="uf-art">
          {banner ? <img className="uf-banner" src={banner} alt="" /> : <Preview item={item} big />}
        </div>
        <b className="uf-name" id="uf-name">{item.name.split('').map((ch, i) => <span key={i} style={{ ['--i' as string]: i }}>{ch === ' ' ? '\u00a0' : ch}</span>)}</b>
        <span className="uf-rar">{RARITY_LABEL[item.rarity ?? 'common']}</span>
        <p>{rig ? `${RIGS[rig].name} joins your roster. Its starter deck is in Collection.` : item.slot ? 'Added to your collection. Equip it now or any time later.' : 'Added to your collection.'}</p>
        <div className="uf-btns">
          {onEquip && <button className="primary" id="uf-equip" onClick={onEquip} autoFocus>{rig ? `Play as ${RIGS[rig].name}` : 'Equip now'}</button>}
          <button className={onEquip ? 'ghostbtn' : 'primary'} id="uf-close" onClick={onClose} autoFocus={!onEquip}>{onEquip ? 'Later' : 'Awesome!'}</button>
        </div>
      </div>
    </div>
  );
}

export function Preview({ item, big }: { item: ShopItem; big?: boolean }) {
  const sz = big ? 150 : 74;
  switch (item.category) {
    case 'rig': return <span className="sp-bot"><Bot rig={item.rig!} mood="idle" size={sz} pose="hero" /></span>;
    case 'skin': return <span className="sp-bot"><Bot rig={item.rig!} mood="idle" size={sz} pose="stand" skin={item.look} /></span>;
    case 'foil': return item.id.startsWith('fork-')
      ? <span className={`sp-card fork-prev fk-${item.id.slice(5)}`}><span className="card mini"><CardFace defId="pulse-3" /></span></span>
      : <span className={`sp-card ${item.look}`}><span className="card mini"><CardFace defId="pulse-3" /></span></span>;
    case 'cardback': return <span className={`sp-cback ${big ? 'big' : ''}`}><CardBack id={item.look} /></span>;
    case 'board': return <span className={`sp-board board ${item.look}`} aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} className={i === 4 ? 'p1' : i === 2 ? 'p2' : ''} />)}</span>;
    case 'profile': return <span className={`sp-prof ${item.slot === 'banner' ? item.look : ''}`}>{item.slot === 'emblem' ? <b className="emblem big">{item.look}</b> : <span className={`portrait ${item.slot === 'frame' ? item.look : ''}`}><Bot rig="striker" mood="idle" size={big ? 110 : 54} pose="stand" /></span>}</span>;
    case 'audio': return <span className="sp-icon" aria-hidden="true">{item.slot === 'sfx' ? '♫' : '〰'}</span>;
    default: return <span className="sp-icon" aria-hidden="true">{item.id === 'deck-slot' ? '+1' : '⇩'}</span>;
  }
}

const CAT_LABEL: Record<string, string> = { rig: 'Frame', skin: 'Rig skin', foil: 'Card foil', cardback: 'Card back', board: 'Grid', profile: 'Profile', audio: 'Audio', convenience: 'Extra' };
const SLOT_LABEL: Record<string, string> = { banner: 'Profile banner', emblem: 'Emblem', frame: 'Portrait frame', sfx: 'Sound pack', haptics: 'Haptics' };

/** The item itself, as big as the screen allows. */
function ShowArt({ item, botRig }: { item: ShopItem; botRig: RigId }) {
  const rig = item.rig as RigId | undefined;
  switch (item.category) {
    case 'rig': {
      const b = RIG_BANNER[rig!];
      return b
        ? (b.loop && !reducedMotion() ? <video className="sc-wide" src={b.loop} poster={b.still} autoPlay muted loop playsInline aria-hidden="true" /> : <img className="sc-wide" src={b.still} alt="" />)
        : <img className="sc-tall" src={RIG_PORTRAIT[rig!].win} alt="" />;
    }
    case 'skin': return <span className="sc-bot"><Bot rig={rig!} mood="happy" size={340} pose="hero" skin={item.look} /></span>;
    case 'profile':
      if (item.slot === 'banner') return <span className={`sc-banner stagehero ${item.look}`}><Bot rig={botRig} mood="idle" size={240} pose="hero" /></span>;
      if (item.slot === 'frame') return <span className="sc-frame"><span className={`portrait ${item.look}`}><Bot rig={botRig} mood="idle" size={230} pose="stand" /></span></span>;
      return <span className="sc-zoom"><Preview item={item} big /></span>;
    default: return <span className="sc-zoom"><Preview item={item} big /></span>;
  }
}

/** Full-screen showcase for one shop item: huge art, its story, buy or equip, and arrows to the next one. */
function Showcase({ item, ids, botRig, onGo, onClose, action }: { item: ShopItem; ids: string[]; botRig: RigId; onGo: (id: string) => void; onClose: () => void; action: ReactNode }) {
  const i = ids.indexOf(item.id);
  const step = (d: number) => { if (ids.length < 2) return; audio.sfx('tap'); onGo(ids[(i + d + ids.length) % ids.length]); };
  const stepRef = useRef(step); stepRef.current = step;
  useEffect(() => {
    audio.sfx('reveal');
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); else if (e.key === 'ArrowRight') stepRef.current(1); else if (e.key === 'ArrowLeft') stepRef.current(-1); };
    addEventListener('keydown', k); document.body.classList.add('noscroll');
    return () => { removeEventListener('keydown', k); document.body.classList.remove('noscroll'); };
  }, [onClose]);
  const x0 = useRef<number | null>(null);
  const rig = item.rig as RigId | undefined;
  const bg = rig ? rigScene(rig) : item.category === 'board' ? SCENE.drill : item.category === 'cardback' || item.category === 'foil' ? SCENE.clash : SCENE.breach;
  const kind = (item.slot && SLOT_LABEL[item.slot]) ?? CAT_LABEL[item.category] ?? 'Item';
  return (
    <div className={`showcase ra-${item.rarity ?? 'common'} c-${item.category} ${rig ? `r-${rig}` : ''}`} role="dialog" aria-modal="true" aria-labelledby="sc-name"
      onPointerDown={(e) => { x0.current = e.clientX; }}
      onPointerUp={(e) => { if (x0.current == null) return; const dx = e.clientX - x0.current; x0.current = null; if (Math.abs(dx) > 60) step(dx < 0 ? 1 : -1); }}>
      <img className="sc-bg" src={bg} alt="" aria-hidden="true" />
      <span className="sc-slash" aria-hidden="true" /><span className="sc-slash s2" aria-hidden="true" />
      <button type="button" className="sc-close" id="sc-close" aria-label="Close" onClick={onClose}>✕</button>
      <div className="sc-art" key={item.id}><ShowArt item={item} botRig={botRig} /></div>
      <div className="sc-info" key={`i${item.id}`}>
        <span className="sc-kind">{kind}{rig ? ` · ${RIGS[rig].name}` : ''}</span>
        <h2 id="sc-name">{item.name}</h2>
        <span className="sc-rar">{RARITY_LABEL[item.rarity ?? 'common']}</span>
        <p>{item.desc}</p>
        <div className="sc-act">{action}</div>
        {ids.length > 1 && <span className="sc-count">{i + 1} / {ids.length}</span>}
      </div>
      {ids.length > 1 && <>
        <button type="button" className="sc-nav prev" id="sc-prev" aria-label="Previous item" onClick={() => step(-1)}>‹</button>
        <button type="button" className="sc-nav next" id="sc-next" aria-label="Next item" onClick={() => step(1)}>›</button>
      </>}
    </div>
  );
}

function hoursToMidnight(now: Date) {
  const m = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(1, Math.ceil((m.getTime() - now.getTime()) / 36e5));
}

export function Shop({ profile, save, cat, setCat, onCurrency }: { profile: Profile; save: (p: Profile) => void; cat: ShopCat; setCat: (c: ShopCat) => void; onCurrency?: (id: string) => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState<{ item: ShopItem; after: Profile } | null>(null);
  // Full-screen showcase: the item tapped, and the items on screen to page through (in page order).
  const [show, setShow] = useState<{ id: string; ids: string[] } | null>(null);
  const openShow = (id: string) => {
    const ids = [...new Set(Array.from(document.querySelectorAll<HTMLElement>('[data-show]')).map((e) => e.dataset.show!))];
    audio.sfx('tap'); setShow({ id, ids: ids.includes(id) ? ids : [id] });
  };
  const tapOpen = (id: string) => (e: React.MouseEvent) => { if ((e.target as HTMLElement).closest('button,a,input,select,summary')) return; openShow(id); };
  useEffect(() => { if (!msg) return; const id = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(id); }, [msg]);
  useEffect(() => { if (!flash) return; const id = setTimeout(() => setFlash(null), 1400); return () => clearTimeout(id); }, [flash]);
  const w = walletOf(profile);
  const now = new Date();
  const deals = dailyDeals(now);
  const [mrig, setMrig] = useState<RigId>(trackFor(profile.botRig) ? profile.botRig : TRACKS[0]?.rig ?? 'striker');

  const apply = (p: Profile, item: ShopItem) => {
    // Unlocking a Rig also hands you its starter deck (if you have a free deck slot).
    if (item.category === 'rig' && item.rig && p.loadouts.length < maxLoadouts(p) && !p.loadouts.some((l) => l.rig === item.rig)) {
      return { ...p, loadouts: [...p.loadouts, { id: newLoadoutId(), name: `${RIGS[item.rig].name} starter`, rig: item.rig, neutrals: PRESETS[item.rig] }] };
    }
    return p;
  };
  const buy = (item: ShopItem) => {
    const t = shopReduce(w, { type: 'buy', id: item.id, now });
    if (!t.ok) { setMsg(t.error ?? 'Could not buy that.'); audio.sfx('blocked'); return; }
    setFlash(item.id);
    const after = apply(withWallet(profile, t.wallet), item);
    save(after);
    setUnlocked({ item, after }); setShow(null);
  };
  const equip = (item: ShopItem) => {
    const st = entitlement(w, item);
    const t = st === 'equipped' ? shopReduce(w, { type: 'unequip', slot: item.slot! }) : shopReduce(w, { type: 'equip', id: item.id });
    if (t.ok) {
      audio.sfx('tap');
      // Equipping a skin replaces any free paint on that frame.
      const paint = { ...(profile.paint ?? {}) };
      if (item.rig) delete paint[item.rig as RigId];
      save({ ...withWallet(profile, t.wallet), paint });
    }
  };

  const Action = ({ item }: { item: ShopItem }) => {
    const st = entitlement(w, item);
    const count = w.owned[item.id] ?? 0;
    const cost = priceOf(item, now);
    const deal = item.price && cost < item.price.cred;
    return (
      <div className="si-act">
        {st === 'locked' && !item.price && <span className="lockline">{item.event === 'tutorial' ? 'Finish the tutorial to earn it' : `Event reward · ${EVENTS.find((e) => e.id === item.event)?.name ?? 'weekly event'}`}</span>}
        {st === 'locked' && item.price && <span className="lockline">Needs {(item.requires ?? []).map((r) => CATALOG.find((x) => x.id === r)?.name ?? r).join(', ')}</span>}
        {st === 'available' && item.price && (
          <button className="primary buybtn" id={`buy-${item.id}`} disabled={profile.cred < cost} onClick={() => buy(item)}>
            {deal && <s>{item.price.cred}</s>}<i aria-hidden="true">◆</i>{cost}{item.maxOwned && count ? ` (${count}/${item.maxOwned})` : ''}
          </button>
        )}
        {(st === 'owned' || st === 'equipped') && item.slot && (
          <button className={st === 'equipped' ? 'primary' : 'ghostbtn'} aria-pressed={st === 'equipped'} onClick={() => equip(item)}>{st === 'equipped' ? 'Equipped' : 'Equip'}</button>
        )}
        {st === 'owned' && !item.slot && <span className="owned-note">Owned{item.maxOwned ? ` ${count}/${item.maxOwned}` : ''}</span>}
      </div>
    );
  };
  const Item = ({ item, tag }: { item: ShopItem; tag?: string }) => {
    const st = entitlement(w, item);
    return (
      <article className={`sitem ra-${item.rarity ?? 'common'} ${st} ${item.source === 'event' ? 'ev' : ''} ${flash === item.id ? 'bought' : ''}`} id={`item-${item.id}`} data-show={item.id} onClick={tapOpen(item.id)}>
        <button type="button" className="si-view" aria-label={`View ${item.name} full screen`} onClick={() => openShow(item.id)}><Preview item={item} /><span className="si-zoom" aria-hidden="true">⤢</span></button>
        {tag && <span className="si-tag">{tag}</span>}
        <span className="si-rar">{RARITY_LABEL[item.rarity ?? 'common']}</span>
        <div className="si-text">
          <b>{item.name}</b>
          {item.rig && <span className="dim small"> {RIGS[item.rig as RigId].name}</span>}
          <p>{item.desc}</p>
        </div>
        <Action item={item} />
        {flash === item.id && <span className="si-burst" aria-hidden="true" />}
      </article>
    );
  };

  // Featured spotlight: this week's event exclusive, else the rarest thing you can buy now.
  const ev = activeEvent(now), fe = featuredEvent(now);
  const shelf = CATALOG.filter((i) => i.category !== 'rig');
  const order = { legendary: 0, epic: 1, rare: 2, common: 3 } as const;
  const spot = [...shelf].filter((i) => i.event === fe.id && entitlement(w, i) === 'locked').sort((a, b) => order[a.rarity ?? 'common'] - order[b.rarity ?? 'common'])[0]
    ?? shelf.find((i) => i.event === ev.id && entitlement(w, i) === 'locked')
    ?? [...shelf].filter((i) => entitlement(w, i) === 'available').sort((a, b) => order[a.rarity ?? 'common'] - order[b.rarity ?? 'common'])[0];
  const fresh = NEW_ARRIVALS.map((id) => shelf.find((i) => i.id === id)).filter((i): i is ShopItem => !!i && i !== spot && !deals.includes(i));
  const picks = shelf.filter((i) => i.price && entitlement(w, i) === 'available' && !deals.includes(i) && i !== spot && !fresh.includes(i)).sort((a, b) => a.price!.cred - b.price!.cred).slice(0, 6);
  const list = cat === 'event' ? shelf.filter((i) => i.source === 'event') : shelf.filter((i) => i.category === cat);
  const mReady = masteryReady(profile);

  const rigOffers = (all: boolean) => {
    const offers = CATALOG.filter((i) => i.category === 'rig' && i.rig && (all || entitlement(w, i) === 'available'));
    if (!offers.length) return all ? <p className="dim">Every frame is unlocked.</p> : null;
    return (
      <div className="rigoffers big">
        {offers.map((it) => {
          const r = it.rig as RigId; const st = entitlement(w, it); const cost = it.price?.cred ?? 0;
          return (
            <section key={it.id} className={`rigoffer full ${st} r-${r}`} data-show={it.id} onClick={tapOpen(it.id)}>
              {/* The frame's full art, uncropped: its banner, or its full-body portrait when it has none. */}
              <div className={`ro-full ${RIG_BANNER[r] ? 'ro-wide' : 'ro-tall'}`}>
                {RIG_BANNER[r]
                  ? (RIG_BANNER[r]!.loop && !reducedMotion()
                    ? <video className="ro-img" src={RIG_BANNER[r]!.loop} poster={RIG_BANNER[r]!.still} autoPlay muted loop playsInline aria-hidden="true" />
                    : <img className="ro-img" src={RIG_BANNER[r]!.still} alt={`${RIGS[r].name} art`} />)
                  : <img className="ro-img" src={RIG_PORTRAIT[r].win} alt={`${RIGS[r].name} art`} />}
                {st !== 'available' && <span className="ro-owned">✓ Unlocked</span>}
              </div>
              <div className="ro-body">
                <span className="p-kicker">{fe.rig === r ? '★ Featured event now · ' : ''}{st === 'available' ? 'New frame' : 'Frame'} · {RIGS[r].style}</span>
                <h3>{RIGS[r].name}</h3>
                <p>{it.desc}</p>
                {st === 'available' ? (
                  <>
                    <span className="m-bar big" aria-label={`${Math.min(profile.cred, cost)} of ${cost} Cred`}><i style={{ width: `${Math.min(100, (profile.cred / cost) * 100)}%` }} /></span>
                    <div className="row">
                      <button className="primary" id={`buy-${it.id}`} disabled={profile.cred < cost} onClick={() => buy(it)}>Unlock · ◆ {cost}</button>
                      <span className="dim">{profile.cred >= cost ? 'Ready to unlock.' : `${cost - profile.cred} Cred to go.`}</span>
                    </div>
                  </>
                ) : <p className="owned-note">Unlocked. Pick it in Profile, or build a deck for it in Collection.</p>}
              </div>
            </section>
          );
        })}
      </div>
    );
  };

  const MasteryPromo = () => {
    const t = trackFor(mrig); if (!t) return null;
    const pr = progress(t, masteryOf(profile, mrig).xp);
    return (
      <button type="button" className={`mpromo r-${mrig} ${mReady ? 'ready' : ''}`} id="mastery-promo" onClick={() => setCat('mastery')}>
        <span className="mp-bot"><Bot rig={mrig} mood={mReady ? 'happy' : 'idle'} size={120} pose="hero" /></span>
        <span className="mp-text">
          <span className="p-kicker">Mastery pass · free</span>
          <b>{RIGS[mrig].name} Mastery</b>
          <span className="mp-lv">Level <em>{pr.level}</em> / {pr.max}</span>
          <span className="m-bar big"><i style={{ width: `${pr.next ? (pr.into / pr.need) * 100 : 100}%` }} /></span>
          <span className="mp-cta">{mReady ? `${mReady} reward${mReady > 1 ? 's' : ''} ready to claim ›` : 'See all 30 rewards ›'}</span>
        </span>
        {mReady > 0 && <em className="badge big">{mReady}</em>}
      </button>
    );
  };

  return (
    <div className="shop">
      {cat === 'hub' && (<>
        <header className="shop-hero">
          <div>
            <h2>Shop</h2>
            <p>Earned in matches, never bought with money. Looks only: nothing here changes Power.</p>
          </div>
          <button type="button" className="sh-cred" id="shop-cred" onClick={() => onCurrency?.('cred')} aria-label={`${profile.cred} Cred. What is Cred?`}>
            <small>Your Cred</small><b><i aria-hidden="true">◆</i>{profile.cred.toLocaleString()}</b>
          </button>
        </header>
        <div className="vault" role="list">
          {CATS.map((c) => {
            const first = c.id === 'event' ? shelf.find((i) => i.source === 'event') : CATALOG.find((i) => i.category === c.id);
            const art = c.id === 'featured' ? <img className="vt-img" src={RIG_BANNER.chrono!.still} alt="" />
              : c.id === 'rig' ? <img className="vt-img" src={RIG_BANNER.salvage!.still} alt="" />
              : c.id === 'mastery' ? <span className="vt-bot"><Bot rig={mrig} mood="happy" size={150} pose="hero" /></span>
              : c.id === 'skin' && first ? <span className="vt-bot"><Bot rig={first.rig as RigId} mood="idle" size={120} pose="stand" skin={first.look} /></span>
              : first ? <span className="vt-prev"><Preview item={first} big /></span> : null;
            return (
              <button key={c.id} type="button" role="listitem" id={`shop-${c.id}`} className={`vt v-${c.id}`} onClick={() => { audio.sfx('tap'); setCat(c.id); }}>
                <span className="vt-art" aria-hidden="true">{art}</span>
                <b>{c.label}</b><small>{CAT_SUB[c.id]}</small>
                {c.id === 'mastery' && mReady > 0 && <em className="tm-badge">{mReady}</em>}
              </button>
            );
          })}
        </div>
      </>)}
      {cat !== 'hub' && (
        <div className="filters scroller shop-cats" role="tablist">
          {CATS.map((c) => (
            <button key={c.id} role="tab" id={`shop-${c.id}`} aria-selected={cat === c.id} className={`chip ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(c.id)}>
              {c.label}{c.id === 'mastery' && mReady > 0 && <em className="dot">{mReady}</em>}
            </button>
          ))}
        </div>
      )}

      {cat === 'featured' && (
        <>
          {spot && (
            <section className={`spotlight ra-${spot.rarity ?? 'common'}`} id="spotlight" data-show={spot.id} onClick={tapOpen(spot.id)}>
              <span className="spot-shine" aria-hidden="true" />
              <span className="spot-prev"><Preview item={spot} big /></span>
              <div className="spot-text">
                <span className="p-kicker">{spot.source === 'event' ? `Event exclusive · ${EVENTS.find((e) => e.id === spot.event)?.name ?? ev.name}` : 'Spotlight'}</span>
                <h3>{spot.name}</h3>
                <span className="si-rar">{RARITY_LABEL[spot.rarity ?? 'common']}</span>
                <p>{spot.desc}</p>
                <Action item={spot} />
              </div>
            </section>
          )}
          {rigOffers(false)}
          {fresh.length > 0 && (
            <section aria-labelledby="new-title">
              <div className="sec-head"><h3 id="new-title">New arrivals</h3><span className="dim small">New looks for CHRONO-07, ZENITH-05 and SALVAGE-04</span></div>
              <div className="shopgrid">{fresh.map((i) => <Item key={i.id} item={i} tag="New" />)}</div>
            </section>
          )}
          <MasteryPromo />
          <section className="deals" aria-labelledby="deals-title">
            <div className="sec-head"><h3 id="deals-title">Daily deals</h3><span className="deal-clock">{Math.round(DEAL_OFF * 100)}% off · new deals in {hoursToMidnight(now)}h</span></div>
            <div className="shopgrid">{deals.map((d) => <Item key={d.id} item={d} tag={`−${Math.round(DEAL_OFF * 100)}%`} />)}</div>
          </section>
          {picks.length > 0 && (
            <section aria-labelledby="picks-title">
              <div className="sec-head"><h3 id="picks-title">Within reach</h3><span className="dim small">Cheapest things you can buy next</span></div>
              <div className="shopgrid">{picks.map((i) => <Item key={i.id} item={i} />)}</div>
            </section>
          )}
        </>
      )}

      {cat === 'mastery' && (
        <section className="mpass">
          <p className="dim">Each frame has a free 30-level Mastery pass. Earn Telemetry XP by playing that frame, then claim each reward here when you're ready.</p>
          <div className="filters" role="tablist" aria-label="Frame">
            {(Object.keys(RIGS) as RigId[]).map((r) => (
              <button key={r} role="tab" aria-selected={mrig === r} className={`chip ${mrig === r ? 'on' : ''}`} disabled={!trackFor(r)} onClick={() => setMrig(r)}>
                {RIGS[r].name}{!trackFor(r) && ' · soon'}{trackFor(r) && pendingLevels(profile, r).length > 0 && <em className="dot">{pendingLevels(profile, r).length}</em>}
              </button>
            ))}
          </div>
          {trackFor(mrig) && (() => {
            const n = pendingLevels(profile, mrig).length;
            return (
              <div className={`mp-banner r-${mrig}`}>
                <span className="mp-bot"><Bot rig={mrig} mood={n ? 'happy' : 'idle'} size={130} pose="hero" /></span>
                <span><span className="p-kicker">Free pass · 30 levels</span><b>{RIGS[mrig].name} Mastery</b><small>{n ? `${n} reward${n > 1 ? 's' : ''} waiting. Tap a glowing level or Claim All.` : 'Play this frame to earn Telemetry XP.'}</small></span>
              </div>
            );
          })()}
          <MasteryTrack profile={profile} save={save} rig={mrig} />
          <p className="dim small">Equip what you unlock in Profile › My bot › Look and titles.</p>
        </section>
      )}

      {cat === 'rig' && rigOffers(true)}
      {cat !== 'featured' && cat !== 'mastery' && cat !== 'rig' && cat !== 'hub' && <div className="shopgrid">{list.map((item) => <Item key={item.id} item={item} />)}</div>}
      {show && (() => { const it = CATALOG.find((x) => x.id === show.id); return it ? <Showcase item={it} ids={show.ids} botRig={profile.botRig} onGo={(id) => setShow({ ...show, id })} onClose={() => setShow(null)} action={<Action item={it} />} /> : null; })()}
      {msg && <div className="toast" role="status">{msg}</div>}
      {unlocked && (() => {
        const { item, after } = unlocked;
        const rig = item.category === 'rig' ? (item.rig as RigId) : undefined;
        const deck = rig ? after.loadouts.find((l) => l.rig === rig) : undefined;
        const onEquip = item.slot
          ? () => { const t = shopReduce(walletOf(after), { type: 'equip', id: item.id }); if (t.ok) { const paint = { ...(after.paint ?? {}) }; if (item.rig) delete paint[item.rig as RigId]; save({ ...withWallet(after, t.wallet), paint }); audio.sfx('buff'); setMsg(`${item.name} equipped.`); } setUnlocked(null); }
          : rig && deck ? () => { save({ ...after, botRig: rig, active: deck.id }); audio.sfx('buff'); setMsg(`Now playing as ${RIGS[rig].name}.`); setUnlocked(null); }
          : undefined;
        return <UnlockReveal item={item} onEquip={onEquip} onClose={() => setUnlocked(null)} />;
      })()}
    </div>
  );
}
