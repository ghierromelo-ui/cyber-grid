// ─── Shop tab: free to play. Cred unlocks + cosmetics, event exclusives. ─────
import { useEffect, useState } from 'react';
import { PRESETS, RIGS, type RigId } from '../engine';
import { audio } from './audio';
import { Bot } from './Bot';
import { CardFace } from './CardView';
import { EVENTS, activeEvent } from './missions';
import { maxLoadouts, newLoadoutId, walletOf, withWallet, type Profile } from './profile';
import { CATALOG, entitlement, shopReduce, type ShopCategory, type ShopItem } from './shop';

type Cat = ShopCategory | 'featured' | 'event';
const CATS: { id: Cat; label: string }[] = [
  { id: 'featured', label: 'Featured' }, { id: 'rig', label: 'Frames' }, { id: 'skin', label: 'Rig skins' }, { id: 'foil', label: 'Card foils' }, { id: 'board', label: 'Grids' },
  { id: 'profile', label: 'Profile' }, { id: 'audio', label: 'Audio' }, { id: 'convenience', label: 'Extras' }, { id: 'event', label: 'Event' },
];

function Preview({ item }: { item: ShopItem }) {
  switch (item.category) {
    case 'skin': return <span className="sp-bot"><Bot rig={item.rig!} mood="idle" size={74} pose="stand" skin={item.look} /></span>;
    case 'foil': return item.id.startsWith('fork-')
      ? <span className={`sp-card fork-prev fk-${item.id.slice(5)}`}><span className="card mini"><CardFace defId="pulse-3" /></span></span>
      : <span className={`sp-card ${item.look}`}><span className="card mini"><CardFace defId="pulse-3" /></span></span>;
    case 'board': return <span className={`sp-board board ${item.look}`} aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} className={i === 4 ? 'p1' : i === 2 ? 'p2' : ''} />)}</span>;
    case 'profile': return <span className={`sp-prof ${item.slot === 'banner' ? item.look : ''} ${item.slot === 'frame' ? `portrait ${item.look}` : ''}`}>{item.slot === 'emblem' ? <b className="emblem big">{item.look}</b> : <Bot rig="striker" mood="idle" size={54} pose="stand" />}</span>;
    case 'audio': return <span className="sp-icon" aria-hidden="true">{item.slot === 'sfx' ? '♫' : '〰'}</span>;
    default: return <span className="sp-icon" aria-hidden="true">{item.id === 'deck-slot' ? '+1' : '⇩'}</span>;
  }
}

export function Shop({ profile, save }: { profile: Profile; save: (p: Profile) => void }) {
  const [cat, setCat] = useState<Cat>('featured');
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!msg) return; const id = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(id); }, [msg]);
  const w = walletOf(profile);

  const apply = (p: Profile, item: ShopItem) => {
    // Unlocking a Rig also hands you its starter deck (if you have a free deck slot).
    if (item.category === 'rig' && item.rig && p.loadouts.length < maxLoadouts(p) && !p.loadouts.some((l) => l.rig === item.rig)) {
      return { ...p, loadouts: [...p.loadouts, { id: newLoadoutId(), name: `${RIGS[item.rig].name} starter`, rig: item.rig, neutrals: PRESETS[item.rig] }] };
    }
    return p;
  };
  const buy = (item: ShopItem) => {
    const t = shopReduce(w, { type: 'buy', id: item.id });
    if (!t.ok) { setMsg(t.error ?? 'Could not buy that.'); audio.sfx('blocked'); return; }
    audio.sfx('buff');
    setMsg(item.category === 'rig' ? `${item.name} unlocked! Its starter deck is in Collection.` : `${item.name} is yours.`);
    save(apply(withWallet(profile, t.wallet), item));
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

  // Featured: this week's event exclusive, then the cheapest things you can buy now.
  const evId = activeEvent(new Date()).id;
  const shelf = CATALOG.filter((i) => i.category !== 'rig');
  const showShelf = cat !== 'rig';
  const list = cat === 'featured'
    ? [...shelf.filter((i) => i.event === evId), ...shelf.filter((i) => i.price && entitlement(w, i) === 'available').sort((a, b) => a.price!.cred - b.price!.cred).slice(0, 5)]
    : shelf.filter((i) => (cat === 'event' ? i.source === 'event' : i.category === cat));
  return (
    <div className="shop">
      <header className="pg-head">
        <h2>Shop</h2>
        <p className="dim">Spend the Cred you earn. Everything here is cosmetic or convenience: never Power, Energy, cards or Rigs, and nothing random. Every Rig unlocks free with Cred.</p>
      </header>

      <div className="filters scroller" role="tablist">
        {CATS.map((c) => <button key={c.id} role="tab" aria-selected={cat === c.id} className={`chip ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(c.id)}>{c.label}</button>)}
      </div>
      {(cat === 'featured' || cat === 'rig') && (() => {
        const offers = CATALOG.filter((i) => i.category === 'rig' && i.rig && (cat === 'rig' || entitlement(w, i) === 'available'));
        if (!offers.length) return cat === 'rig' ? <p className="dim">Every frame is unlocked.</p> : null;
        return (
          <div className={`rigoffers ${offers.length > 1 ? 'scroller' : ''}`}>
            {offers.map((it) => {
              const r = it.rig as RigId; const st = entitlement(w, it); const cost = it.price?.cred ?? 0;
              return (
                <section key={it.id} className={`rigoffer ${st}`}>
                  <span className="ro-bot"><Bot rig={r} mood={st === 'available' ? 'idle' : 'happy'} size={120} pose="hero" /></span>
                  <div>
                    <span className="p-kicker">{st === 'available' ? 'New frame' : 'Frame'} · {RIGS[r].style}</span>
                    <h3>{RIGS[r].name}</h3>
                    <p>{it.desc}</p>
                    {st === 'available' ? (
                      <>
                        <span className="m-bar big" aria-label={`${Math.min(profile.cred, cost)} of ${cost} Cred`}><i style={{ width: `${Math.min(100, (profile.cred / cost) * 100)}%` }} /></span>
                        <div className="row">
                          <button className="primary" id={`buy-${it.id}`} disabled={profile.cred < cost} onClick={() => buy(it)}>Unlock · {cost} Cred</button>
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
      })()}


      {showShelf && <div className="shopgrid">
        {list.map((item) => {
          const st = entitlement(w, item);
          const count = w.owned[item.id] ?? 0;
          return (
            <article key={item.id} className={`sitem ${st} ${item.source === 'event' ? 'ev' : ''}`} id={`item-${item.id}`}>
              <Preview item={item} />
              <div className="si-text">
                <b>{item.name}</b>
                {item.rig && <span className="dim"> · {RIGS[item.rig as RigId].name}</span>}
                <p>{item.desc}</p>
              </div>
              <div className="si-act">
                {st === 'locked' && !item.price && <span className="lockline">Event reward · {EVENTS.find((e) => e.id === item.event)?.name ?? 'weekly event'}</span>}
                {st === 'locked' && item.price && <span className="lockline">Needs {(item.requires ?? []).map((r) => CATALOG.find((x) => x.id === r)?.name ?? r).join(', ')}</span>}
                {st === 'available' && item.price && (
                  <button className="primary" disabled={profile.cred < item.price.cred} onClick={() => buy(item)}>{item.price.cred} Cred{item.maxOwned && count ? ` (${count}/${item.maxOwned})` : ''}</button>
                )}
                {st === 'available' && item.price?.store && (
                  // Optional store purchase for cosmetics. No payment provider is connected in the web build.
                  <button className="ghostbtn storebtn" disabled title="Store purchases arrive with the mobile apps" data-sku={item.price.store.sku}>
                    ${item.price.store.usd.toFixed(2)} · in the app
                  </button>
                )}
                {(st === 'owned' || st === 'equipped') && item.slot && (
                  <button className={st === 'equipped' ? 'primary' : 'ghostbtn'} aria-pressed={st === 'equipped'} onClick={() => equip(item)}>{st === 'equipped' ? 'Equipped' : 'Equip'}</button>
                )}
                {st === 'owned' && !item.slot && <span className="owned-note">Owned{item.maxOwned ? ` ${count}/${item.maxOwned}` : ''}</span>}
              </div>
            </article>
          );
        })}
      </div>}
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}
