// ─── Shop tab: free to play. Cred unlocks + cosmetics, event exclusives. ─────
import { useEffect, useState } from 'react';
import { PRESETS, RIGS, type RigId } from '../engine';
import { audio } from './audio';
import { Bot } from './Bot';
import { CardFace } from './CardView';
import { EVENTS } from './missions';
import { maxLoadouts, newLoadoutId, walletOf, withWallet, type Profile } from './profile';
import { CATALOG, entitlement, shopReduce, type ShopCategory, type ShopItem } from './shop';

const CATS: { id: ShopCategory | 'all' | 'event'; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'skin', label: 'Rig skins' }, { id: 'foil', label: 'Card foils' }, { id: 'board', label: 'Grid themes' },
  { id: 'audio', label: 'Audio & haptics' }, { id: 'profile', label: 'Profile' }, { id: 'convenience', label: 'Convenience' }, { id: 'event', label: 'Event rewards' },
];

function Preview({ item }: { item: ShopItem }) {
  switch (item.category) {
    case 'skin': return <span className="sp-bot"><Bot rig={item.rig!} mood="idle" size={74} pose="stand" skin={item.look} /></span>;
    case 'foil': return <span className={`sp-card ${item.look}`}><span className="card mini"><CardFace defId="pulse-3" /></span></span>;
    case 'board': return <span className={`sp-board board ${item.look}`} aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} className={i === 4 ? 'p1' : i === 2 ? 'p2' : ''} />)}</span>;
    case 'profile': return <span className={`sp-prof ${item.slot === 'banner' ? item.look : ''} ${item.slot === 'frame' ? `portrait ${item.look}` : ''}`}>{item.slot === 'emblem' ? <b className="emblem big">{item.look}</b> : <Bot rig="striker" mood="idle" size={54} pose="stand" />}</span>;
    case 'audio': return <span className="sp-icon" aria-hidden="true">{item.slot === 'sfx' ? '♫' : '〰'}</span>;
    default: return <span className="sp-icon" aria-hidden="true">{item.id === 'deck-slot' ? '+1' : '⇩'}</span>;
  }
}

export function Shop({ profile, save }: { profile: Profile; save: (p: Profile) => void }) {
  const [cat, setCat] = useState<ShopCategory | 'all' | 'event'>('all');
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!msg) return; const id = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(id); }, [msg]);
  const w = walletOf(profile);
  const rigItem = CATALOG.find((i) => i.id === 'rig-chrono')!;
  const rigState = entitlement(w, rigItem);
  const rigCost = rigItem.price!.cred;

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
    setMsg(item.category === 'rig' ? `${item.name} unlocked! Its starter deck is in Decks.` : `${item.name} is yours.`);
    save(apply(withWallet(profile, t.wallet), item));
  };
  const equip = (item: ShopItem) => {
    const st = entitlement(w, item);
    const t = st === 'equipped' ? shopReduce(w, { type: 'unequip', slot: item.slot! }) : shopReduce(w, { type: 'equip', id: item.id });
    if (t.ok) { audio.sfx('tap'); save(withWallet(profile, t.wallet)); }
  };

  const list = CATALOG.filter((i) => i.category !== 'rig' && (cat === 'all' || (cat === 'event' ? i.source === 'event' : i.category === cat)));
  return (
    <div className="shop">
      <div className="lib-head">
        <h2>Shop</h2>
        <div className="wallet">
          <span className="credpill">{profile.cred} Cred</span>
        </div>
      </div>
      <p className="dim small">Free to play: everything is earned in matches, missions and events. Items are cosmetic or convenience only, never Power, Bandwidth, cards or rules, and nothing is random.</p>

      <section className={`rigoffer ${rigState}`}>
        <span className="ro-bot"><Bot rig="chrono" mood={rigState === "available" ? "idle" : "happy"} size={120} pose="hero" /></span>
        <div>
          <span className="p-kicker">New Rig · {RIGS.chrono.style}</span>
          <h3>{RIGS.chrono.name}</h3>
          <p>{rigItem.desc}</p>
          <p className="dim"><b>{RIGS.chrono.passiveName}:</b> {RIGS.chrono.passiveText}</p>
          {rigState === 'available' ? (
            <>
              <span className="m-bar big" aria-label={`${Math.min(profile.cred, rigCost)} of ${rigCost} Cred`}><i style={{ width: `${Math.min(100, (profile.cred / rigCost) * 100)}%` }} /></span>
              <div className="row">
                <button className="primary" id="buy-rig-chrono" disabled={profile.cred < rigCost} onClick={() => buy(rigItem)}>Unlock · {rigCost} Cred</button>
                <span className="dim">{profile.cred >= rigCost ? 'Ready to unlock.' : `${rigCost - profile.cred} Cred to go: win matches and clear missions.`}</span>
              </div>
            </>
          ) : <p className="owned-note">Unlocked. Pick it in Profile, or build a deck for it in Decks.</p>}
        </div>
      </section>

      <div className="filters" role="tablist">
        {CATS.map((c) => <button key={c.id} role="tab" aria-selected={cat === c.id} className={`chip ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(c.id)}>{c.label}</button>)}
      </div>
      <div className="shopgrid">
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
                {(st === 'owned' || st === 'equipped') && item.slot && (
                  <button className={st === 'equipped' ? 'primary' : 'ghostbtn'} aria-pressed={st === 'equipped'} onClick={() => equip(item)}>{st === 'equipped' ? 'Equipped' : 'Equip'}</button>
                )}
                {st === 'owned' && !item.slot && <span className="owned-note">Owned{item.maxOwned ? ` ${count}/${item.maxOwned}` : ''}</span>}
              </div>
            </article>
          );
        })}
      </div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}
