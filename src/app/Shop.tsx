// ─── Shop tab: free to play. Cred unlocks + cosmetics, Mastery passes, event exclusives. ─────
// No real money anywhere: every price is Cred earned by playing.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PRESETS, RIGS, type RigId } from '../engine';
import { audio } from './audio';
import { Bot } from './Bot';
import { CardBack } from './CardBack';
import { CardFace } from './CardView';
import { Emblem } from './Emblem';
import { EVENTS, activeEvent, featuredEvent } from './missions';
import { BannerShow, RIG_BANNER } from './Events';
import { RIG_PORTRAIT } from './rigArt';
import { SCENE, rigScene } from './scenes';
import { LUTO } from './luto';
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
import { MasteryTrack } from './MasteryTrack';
import { TRACKS, masteryOf, pendingLevels, progress, trackFor } from './mastery';
import { maxLoadouts, newLoadoutId, walletOf, withWallet, type Profile } from './profile';
import { CATALOG, DEAL_OFF, dailyDeals, entitlement, priceOf, shopReduce, type ShopCategory, type ShopItem } from './shop';

/** Items from the latest content drop, shown first on the Featured shelf. */
const NEW_ARRIVALS = ['rig-crux', 'skin-crux-cobalt', 'back-crux', 'rig-lobo', 'skin-lobo-crimson', 'back-lobo', 'rig-torch', 'skin-torch-bluefire', 'back-torch', 'banner-chrono-barrage', 'board-skyline', 'board-railyard', 'skin-zenith-gilded', 'skin-salvage-neon', 'foil-crimson', 'back-beam', 'back-railgun',
  'frame-visor', 'frame-rail', 'skin-striker-midnight', 'skin-aegis-cobalt', 'banner-skyline', 'emblem-z', 'emblem-target'];

export type ShopCat = ShopCategory | 'featured' | 'mastery' | 'event' | 'hub';
const CATS: { id: ShopCat; label: string }[] = [
  { id: 'featured', label: 'Featured' }, { id: 'mastery', label: 'Mastery' }, { id: 'rig', label: 'Frames' }, { id: 'skin', label: 'Rig skins' },
  { id: 'foil', label: 'Card foils' }, { id: 'cardback', label: 'Card backs' }, { id: 'board', label: 'Grids' }, { id: 'profile', label: 'Profile' }, { id: 'audio', label: 'Audio' },
  { id: 'convenience', label: 'Extras' }, { id: 'event', label: 'Event' },
];
export const SHOP_CAT_LABEL = Object.fromEntries([...CATS.map((c) => [c.id, c.label]), ['hub', 'Shop']]) as Record<ShopCat, string>;
const RARITY_LABEL = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', prestige: 'Prestige' } as const;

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
    case 'cardback': return <span className={`bare-back ${big ? 'big' : ''}`}><CardBack id={item.look} /></span>;
    case 'board': return <span className={`sp-board board ${item.look}`} aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} className={i === 4 ? 'p1' : i === 2 ? 'p2' : ''} />)}</span>;
    // Profile items show only the thing itself: the banner, the empty frame, the emblem.
    case 'profile': return item.slot === 'banner' ? <span className={`bare-banner ${item.look}`} />
      : item.slot === 'frame' ? <span className="bare-frame"><span className={`portrait ${item.look}`} /></span>
      : <span className="sp-prof bare"><Emblem look={item.look} big /></span>;
    case 'audio': return <span className="sp-icon" aria-hidden="true">{item.slot === 'sfx' ? '♫' : '〰'}</span>;
    default: return <span className="sp-icon" aria-hidden="true">{item.id === 'deck-slot' ? '+1' : '⇩'}</span>;
  }
}

/** A frame's or skin's full forward-facing portrait; skins tint it with their colors. */
const Portrait = ({ item, cls }: { item: ShopItem; cls: string }) => {
  const rig = item.rig as RigId;
  return <img className={cls} src={item.category === 'skin' ? RIG_PORTRAIT[rig].stand : RIG_PORTRAIT[rig].win} alt="" style={item.category === 'skin' ? { filter: item.look } : undefined} />;
};
/** A full-size card showing a foil, as it looks on your Modules. */
const FoilCard = ({ item }: { item: ShopItem }) => (
  <span className={`foilcard ${item.id.startsWith('fork-') ? `sp-card fk-${item.id.slice(5)}` : item.look}`}><span className="card"><CardFace defId="pulse-3" /></span></span>
);
/** The art inside a shop card: each kind fills the card its own way. */
function CardArt({ item }: { item: ShopItem }) {
  if (item.category === 'rig' || item.category === 'skin') return <Portrait item={item} cls="scd-img" />;
  if (item.category === 'foil') return <FoilCard item={item} />;
  if (item.category === 'cardback') return <span className="bare-back"><CardBack id={item.look} /></span>;
  if (item.category === 'profile') return <Preview item={item} />;
  return <span className="scd-prev"><Preview item={item} /></span>;
}

const CAT_LABEL: Record<string, string> = { rig: 'Frame', skin: 'Rig skin', foil: 'Card foil', cardback: 'Card back', board: 'Grid', profile: 'Profile', audio: 'Audio', convenience: 'Extra' };
const SLOT_LABEL: Record<string, string> = { banner: 'Profile banner', emblem: 'Emblem', frame: 'Portrait frame', sfx: 'Sound pack', haptics: 'Haptics' };

/** The backdrop scene for an item's big views. */
const sceneOf = (item: ShopItem) => item.rig ? rigScene(item.rig as RigId) : item.category === 'board' ? SCENE.drill : item.category === 'cardback' || item.category === 'foil' ? SCENE.clash : SCENE.breach;
const kindOf = (item: ShopItem) => (item.slot && SLOT_LABEL[item.slot]) ?? CAT_LABEL[item.category] ?? 'Item';
function useWideShop(q = '(min-width: 900px)') {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => { const mq = matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, [q]);
  return m;
}
type SortBy = 'shelf' | 'rarity' | 'price' | 'new';
const SORT_LABEL: Record<SortBy, string> = { shelf: 'Shelf order', rarity: 'By rarity', price: 'By price', new: 'Newest first' };
const RANK = { prestige: -1, legendary: 0, epic: 1, rare: 2, common: 3 } as const;

/** The item itself, as big as the screen allows. */
function ShowArt({ item }: { item: ShopItem }) {
  const rig = item.rig as RigId | undefined;
  switch (item.category) {
    case 'rig': {
      const b = RIG_BANNER[rig!];
      return b?.gallery ? <BannerShow srcs={b.gallery} className="sc-wide sc-show" /> : b
        ? (b.loop && !reducedMotion() ? <video className="sc-wide" src={b.loop} poster={b.still} autoPlay muted loop playsInline aria-hidden="true" /> : <img className="sc-wide" src={b.still} alt="" />)
        : <img className="sc-tall" src={RIG_PORTRAIT[rig!].win} alt="" />;
    }
    case 'skin': return <Portrait item={item} cls="sc-tall" />;
    case 'foil': return <span className="sc-foil"><FoilCard item={item} /></span>;
    case 'cardback': return <span className="sc-back"><CardBack id={item.look} /></span>;
    case 'profile':
      if (item.slot === 'banner') return <span className={`sc-banner bare-banner ${item.look}`} />;
      if (item.slot === 'frame') return <span className="sc-frame bare-frame"><span className={`portrait ${item.look}`} /></span>;
      return <span className="sc-emblem"><Emblem look={item.look} size={260} /></span>;
    default: return <span className="sc-zoom"><Preview item={item} big /></span>;
  }
}

/** Full-screen showcase for one shop item: huge art, its story, buy or equip, and arrows to the next one.
 *  Rendered on <body> so nothing on the page can trap it, and closable four ways: ✕, Back, Escape, or a tap on the backdrop. */
function Showcase({ item, ids, locked, onGo, onClose, action }: { item: ShopItem; ids: string[]; locked: boolean; onGo: (id: string) => void; onClose: () => void; action: ReactNode }) {
  const i = ids.indexOf(item.id);
  const step = (d: number) => { if (ids.length < 2) return; audio.sfx('tap'); onGo(ids[(i + d + ids.length) % ids.length]); };
  const stepRef = useRef(step); stepRef.current = step;
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    audio.sfx('reveal');
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); else if (e.key === 'ArrowRight') stepRef.current(1); else if (e.key === 'ArrowLeft') stepRef.current(-1); };
    addEventListener('keydown', k); document.body.classList.add('noscroll');
    return () => { removeEventListener('keydown', k); document.body.classList.remove('noscroll'); };
  }, []);
  const x0 = useRef<number | null>(null);
  const swiped = useRef(false);
  const rig = item.rig as RigId | undefined;
  const bg = sceneOf(item);
  const kind = kindOf(item);
  const close = () => { audio.sfx('tap'); closeRef.current(); };
  return createPortal(
    <div className={`showcase ra-${item.rarity ?? 'common'} c-${item.category} ${rig ? `r-${rig}` : ''} ${locked ? 'is-locked' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sc-name"
      onPointerDown={(e) => { x0.current = e.clientX; swiped.current = false; }}
      onPointerUp={(e) => { if (x0.current == null) return; const dx = e.clientX - x0.current; x0.current = null; if (Math.abs(dx) > 60) { swiped.current = true; step(dx < 0 ? 1 : -1); } }}
      onClick={(e) => { const t = e.target as HTMLElement; if (!swiped.current && (t === e.currentTarget || t.classList.contains('sc-bg') || t.classList.contains('sc-art'))) close(); }}>
      <img className="sc-bg" src={bg} alt="" aria-hidden="true" />
      <span className="sc-slash" aria-hidden="true" /><span className="sc-slash s2" aria-hidden="true" />
      <div className="sc-art" key={item.id}>
        <ShowArt item={item} />
        {locked && <span className="sc-lock" aria-hidden="true">🔒</span>}
      </div>
      <div className="sc-info" key={`i${item.id}`}>
        <span className="sc-kind">{kind}{rig ? ` · ${RIGS[rig].name}` : ''}</span>
        <h2 id="sc-name">{item.name}</h2>
        <span className="sc-rar">{locked ? 'Locked' : RARITY_LABEL[item.rarity ?? 'common']}</span>
        <p>{locked ? 'Unlock it to see it.' : item.desc}</p>
        <div className="sc-act">{action}<button type="button" className="ghostbtn sc-back-btn" id="sc-back" onClick={close}>‹ Back</button></div>
      </div>
      <button type="button" className="sc-close" id="sc-close" aria-label="Close" onClick={close}>✕</button>
      {ids.length > 1 && <span className="sc-count">{i + 1} / {ids.length}</span>}
      {ids.length > 1 && <>
        <button type="button" className="sc-nav prev" id="sc-prev" aria-label="Previous item" onClick={() => step(-1)}>‹</button>
        <button type="button" className="sc-nav next" id="sc-next" aria-label="Next item" onClick={() => step(1)}>›</button>
      </>}
    </div>,
    document.body,
  );
}

/** The Shop's entrance: LUTO-10 holds out his energy cubes; touch them to step into the vault. */
function ShopDoor({ onEnter }: { onEnter: () => void }) {
  const [going, setGoing] = useState(false);
  const enterRef = useRef(onEnter); enterRef.current = onEnter;
  useEffect(() => { if (!going) return; const t = setTimeout(() => enterRef.current(), reducedMotion() ? 0 : 750); return () => clearTimeout(t); }, [going]);
  const enter = () => { if (going) return; audio.sfx('fuse'); setGoing(true); };
  return (
    <section className={`shopdoor ${going ? 'going' : ''}`} aria-label="Shop entrance">
      <img className="sd-bg" src={SCENE.breach} alt="" aria-hidden="true" />
      <span className="sd-grid" aria-hidden="true" />
      <div className="sd-say">
        <span className="sd-name">LUTO-10 · Keeper of the Data Vault</span>
        <p>Welcome, Operator. Everything in my vault is earned, never bought. Touch the energy cubes and I'll open it for you.</p>
      </div>
      <div className="sd-luto">
        <img src={going ? LUTO.bow : LUTO.offer} alt="LUTO-10, the shopkeeper" />
        <button type="button" className="sd-cubes" id="shop-enter" aria-label="Touch the energy cubes to enter the Shop" onClick={enter}>
          <i /><i /><i />
          <span className="sd-tap">Tap</span>
        </button>
        {going && <span className="sd-burst" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ['--a' as string]: `${i * 26}deg`, ['--d' as string]: `${(i % 4) * 40}ms` }} />)}</span>}
      </div>
    </section>
  );
}

function hoursToMidnight(now: Date) {
  const m = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(1, Math.ceil((m.getTime() - now.getTime()) / 36e5));
}

export function Shop({ profile, save, cat, setCat }: { profile: Profile; save: (p: Profile) => void; cat: ShopCat; setCat: (c: ShopCat) => void; onCurrency?: (id: string) => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState<{ item: ShopItem; after: Profile } | null>(null);
  // Full-screen showcase: the item tapped, and the items on screen to page through (in page order).
  const [show, setShow] = useState<{ id: string; ids: string[] } | null>(null);
  const openShow = (id: string) => {
    const ids = [...new Set(Array.from(document.querySelectorAll<HTMLElement>('[data-show]')).map((e) => e.dataset.show!))];
    audio.sfx('tap'); setShow({ id, ids: ids.includes(id) ? ids : [id] });
  };
  // Wide screens: tap a card to show it in the side panel (tap again for full screen). Phones: straight to full screen.
  const wide = useWideShop();
  const [sel, setSel] = useState<string | null>(null);
  const [sort, setSort] = useState<SortBy>('shelf');
  useEffect(() => { setSel(null); }, [cat]);
  const pick = (id: string) => { if (!wide || sel === id) { openShow(id); return; } audio.sfx('tap'); setSel(id); };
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


  /** A portrait shop card: type strip, the art, and a price bar. */
  const Card = ({ item, tag }: { item: ShopItem; tag?: string }) => {
    const st = entitlement(w, item);
    const cost = priceOf(item, now);
    const deal = !!item.price && cost < item.price.cred;
    const owned = st === 'owned' || st === 'equipped';
    const isNew = NEW_ARRIVALS.includes(item.id);
    const art = <CardArt item={item} />;
    const on = wide && sel === item.id;
    return (
      <button type="button" className={`scard ra-${item.rarity ?? 'common'} ${st} ${on ? 'sel' : ''} ${flash === item.id ? 'bought' : ''}`} id={`item-${item.id}`} data-show={item.id}
        aria-label={`${item.name}, ${RARITY_LABEL[item.rarity ?? 'common']} ${kindOf(item)}${owned ? ', owned' : st === 'locked' ? ', locked' : `, ${cost} Cred`}`} onClick={() => pick(item.id)}>
        <span className="scd-strip">{kindOf(item)}</span>
        <span className="scd-pic">{art}{st === 'locked' && <span className="scd-lock" aria-hidden="true">🔒</span>}</span>
        {(tag || isNew) && <span className={`scd-tag ${tag && tag.startsWith('−') ? 'deal' : ''}`}>{tag ?? 'New'}</span>}
        {owned && <span className="scd-check" aria-hidden="true">✓</span>}
        <span className="scd-price">
          {st === 'locked' ? (item.price ? 'Locked' : 'Event reward')
            : owned ? (st === 'equipped' ? 'Equipped' : item.maxOwned ? `Owned ${w.owned[item.id] ?? 0}/${item.maxOwned}` : 'Owned')
            : <>{deal && <s>{item.price!.cred}</s>}<i aria-hidden="true">◆</i><b>{cost}</b></>}
        </span>
        {on && <span className="scd-tip">{item.name}</span>}
      </button>
    );
  };
  const CardGrid = ({ items, tag }: { items: ShopItem[]; tag?: (i: ShopItem) => string | undefined }) => (
    <div className="cardgrid">{items.map((i) => <Card key={i.id} item={i} tag={tag?.(i)} />)}</div>
  );
  /** Side panel: the selected item, big, with its story and the buy or equip button. */
  const Detail = ({ item }: { item: ShopItem }) => {
    const rig = item.rig as RigId | undefined;
    return (
      <aside className={`sx-detail ra-${item.rarity ?? 'common'} ${entitlement(w, item) === 'locked' ? 'is-locked' : ''}`} aria-label={`${item.name} details`}>
        <img className="sx-bg" src={sceneOf(item)} alt="" aria-hidden="true" />
        <button type="button" className="sx-art" id="sx-full" aria-label={`View ${item.name} full screen`} onClick={() => openShow(item.id)} key={item.id}><ShowArt item={item} />{entitlement(w, item) === 'locked' && <span className="sc-lock" aria-hidden="true">🔒</span>}</button>
        <div className="sx-info">
          <span className="sx-kind">{kindOf(item)}{rig ? ` · ${RIGS[rig].name}` : ''}</span>
          <h3>{item.name}</h3>
          <span className="sc-rar">{entitlement(w, item) === 'locked' ? 'Locked' : RARITY_LABEL[item.rarity ?? 'common']}</span>
          <p>{entitlement(w, item) === 'locked' ? 'Unlock it to see it.' : item.desc}</p>
          <div className="sx-act"><Action item={item} /></div>
          <button type="button" className="linkbtn sx-fs" onClick={() => openShow(item.id)}>⤢ Full screen</button>
        </div>
      </aside>
    );
  };

  // Featured spotlight: this week's event exclusive, else the rarest thing you can buy now.
  const ev = activeEvent(now), fe = featuredEvent(now);
  const shelf = CATALOG.filter((i) => i.category !== 'rig');
  const order = { prestige: -1, legendary: 0, epic: 1, rare: 2, common: 3 } as const;
  const spot = [...shelf].filter((i) => i.event === fe.id && entitlement(w, i) === 'locked').sort((a, b) => order[a.rarity ?? 'common'] - order[b.rarity ?? 'common'])[0]
    ?? shelf.find((i) => i.event === ev.id && entitlement(w, i) === 'locked')
    ?? [...shelf].filter((i) => entitlement(w, i) === 'available').sort((a, b) => order[a.rarity ?? 'common'] - order[b.rarity ?? 'common'])[0];
  const fresh = NEW_ARRIVALS.map((id) => shelf.find((i) => i.id === id)).filter((i): i is ShopItem => !!i && i !== spot && !deals.includes(i));
  const list = cat === 'event' ? shelf.filter((i) => i.source === 'event') : shelf.filter((i) => i.category === cat);
  const mReady = masteryReady(profile);
  const rigItems = CATALOG.filter((i) => i.category === 'rig' && i.rig);
  const base = cat === 'rig' ? rigItems : list;
  const sorted = sort === 'shelf' ? base : [...base].sort((a, b) => sort === 'rarity' ? RANK[a.rarity ?? 'common'] - RANK[b.rarity ?? 'common']
    : sort === 'price' ? (a.price?.cred ?? 1e9) - (b.price?.cred ?? 1e9) : Number(NEW_ARRIVALS.includes(b.id)) - Number(NEW_ARRIVALS.includes(a.id)));
  const ownedN = base.filter((i) => { const e = entitlement(w, i); return e === 'owned' || e === 'equipped'; }).length;
  const selItem = CATALOG.find((i) => i.id === sel) ?? (cat === 'featured' ? deals[0] : sorted[0]);
  const pct = Math.round(DEAL_OFF * 100);
  const sold = (d: ShopItem) => { const e = entitlement(w, d); return (e === 'owned' || e === 'equipped') && !d.maxOwned; };
  const selDeal = deals.find((d) => d.id === sel);
  const keeperLine = selDeal ? (sold(selDeal) ? 'That one\'s yours already. New stock arrives at midnight.' : `${selDeal.name}? Excellent choice. ${pct}% off, today only.`)
    : deals.every(sold) ? 'All sold out. The vault restocks at midnight.' : 'Today\'s data, decrypted and discounted. See anything you like?';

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
      {cat === 'hub' && <ShopDoor onEnter={() => setCat('featured')} />}
      {cat !== 'hub' && (
        <div className="filters scroller shop-cats" role="tablist">
          {CATS.map((c) => (
            <button key={c.id} role="tab" id={`shop-${c.id}`} aria-selected={cat === c.id} className={`chip ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(c.id)}>
              {c.label}{c.id === 'mastery' && mReady > 0 && <em className="dot">{mReady}</em>}
            </button>
          ))}
        </div>
      )}

      {cat !== 'hub' && cat !== 'mastery' && (
        <div className="shopx">
          {wide && selItem && <Detail item={selItem} />}
          <div className="sx-main">
            {cat === 'featured' && (
              <>
                <MasteryPromo />
                <section className="stall" aria-labelledby="deals-title">
                  <div className="st-bar"><b id="deals-title">LUTO-10's Data Vault</b><span className="deal-clock">{pct}% off · new stock in {hoursToMidnight(now)}h</span><span className="st-owned">Owned: <b>{deals.filter(sold).length}</b></span></div>
                  <div className="st-row">
                    {deals.map((d) => sold(d)
                      ? <div key={d.id} className="scard soldout" aria-label={`${d.name}: sold out`}><span className="scd-strip">{kindOf(d)}</span><span className="scd-pic"><CardArt item={d} /></span><span className="so-tag">Sold out</span></div>
                      : <Card key={d.id} item={d} tag={`−${pct}%`} />)}
                  </div>
                  <div className="st-keeper">
                    <span className="st-luto" aria-hidden="true"><span className="stl-glow" /><img src={selDeal ? LUTO.offer : deals.every(sold) ? LUTO.bow : LUTO.idle} alt="" key={selDeal ? 'o' : 'i'} /><span className="stl-shadow" /><i /><i /><i /><i /></span>
                    <div className="st-say" aria-live="polite"><span className="st-name">LUTO-10 · Shopkeeper</span><p>{keeperLine}</p></div>
                  </div>
                </section>
                {fresh.length > 0 && (
                  <section aria-labelledby="new-title">
                    <div className="sec-head"><h3 id="new-title">New arrivals</h3><span className="dim small">The latest looks in the vault</span></div>
                    <CardGrid items={fresh} tag={() => 'New'} />
                  </section>
                )}
              </>
            )}
            {cat !== 'featured' && (
              <>
                <div className="sx-head">
                  <button type="button" className="sx-sort" id="shop-sort" onClick={() => { audio.sfx('tap'); setSort((x) => (x === 'shelf' ? 'rarity' : x === 'rarity' ? 'price' : x === 'price' ? 'new' : 'shelf')); }}>⇅ {SORT_LABEL[sort]}</button>
                  <span className="sx-owned">Owned: <b>{ownedN}</b> / {base.length}</span>
                  <span className="sx-cred"><i aria-hidden="true">◆</i>{profile.cred.toLocaleString()}</span>
                </div>
                <CardGrid items={sorted} tag={(i) => (deals.includes(i) ? `−${pct}%` : undefined)} />
              </>
            )}
          </div>
        </div>
      )}

      {cat === 'mastery' && (
        <section className="mpass">
          <p className="dim">Every frame has a free, permanent 30-level Mastery pass. Earn XP by playing that frame, then claim each reward here when you're ready. Mastery rewards are never sold and never expire.</p>
          <div className="filters" role="tablist" aria-label="Frame">
            {(Object.keys(RIGS) as RigId[]).map((r) => (
              <button key={r} role="tab" id={`mf-${r}`} aria-selected={mrig === r} className={`chip ${mrig === r ? 'on' : ''}`} disabled={!trackFor(r)} onClick={() => setMrig(r)}>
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

      {show && (() => { const it = CATALOG.find((x) => x.id === show.id); return it ? <Showcase item={it} ids={show.ids} locked={entitlement(w, it) === 'locked'} onGo={(id) => setShow({ ...show, id })} onClose={() => setShow(null)} action={<Action item={it} />} /> : null; })()}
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
