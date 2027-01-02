// ─── Profile: customise everything in one place, and edit who you are ────────
// Every cosmetic slot is here: owned items equip with one tap, the rest show as
// locked with their price (or event) and a way to the Shop. A live profile card
// at the top shows the result as you go.
import { Emblem } from './Emblem';
import { useState, type ReactNode } from 'react';
import { RIGS, type RigId } from '../engine';
import { audio } from './audio';
import { Bot } from './Bot';
import { CardBack } from './CardBack';
import { CardFace } from './CardView';
import { TITLES } from './cosmetics';
import { PaintPicker } from './Customize';
import { BadgeStack, Wardrobe } from './MasteryTrack';
import { ABOUT_MAX, TAGLINE_MAX, looksFor, walletOf, withWallet, type Profile } from './profile';
import { Preview, type ShopCat } from './Shop';
import { WEARABLES, entitlement, shopReduce, type EquipSlot, type ShopItem } from './shop';

/** The player's profile card: banner, framed portrait, emblem, name, title, badges and tagline. */
export function ProfileCard({ profile, compact }: { profile: Profile; compact?: boolean }) {
  const rig = profile.botRig;
  const looks = looksFor(profile, rig);
  return (
    <section className={`pcard r-${rig} ${looks.banner ?? ''} ${compact ? 'compact' : ''}`} aria-label="Your profile card">
      <span className={`portrait ${looks.frame ?? ''}`}>
        <Bot rig={rig} mood="happy" size={compact ? 96 : 120} pose="stand" skin={looks.skin} palette={looks.palette} visor={looks.visor} aura={looks.aura} />
      </span>
      <div className="pc-id">
        <span className="pc-rig">{RIGS[rig].name}</span>
        <b className="pc-name"><Emblem look={looks.emblem} />{profile.botName}<BadgeStack badge={looks.badge} crest={looks.crest} /></b>
        <span className="pc-handle">@{profile.handle}</span>
        {looks.title && TITLES[looks.title] && <span className="ptitle">{TITLES[looks.title]}</span>}
        {profile.tagline && <q className="pc-tag">{profile.tagline}</q>}
      </div>
    </section>
  );
}

const DEFAULT_PREVIEW: Partial<Record<EquipSlot, (rig: RigId) => ReactNode>> = {
  banner: (rig) => <span className="sp-prof lk-plain"><span className="portrait"><Bot rig={rig} mood="idle" size={54} pose="stand" /></span></span>,
  frame: (rig) => <span className="sp-prof"><span className="portrait"><Bot rig={rig} mood="idle" size={54} pose="stand" /></span></span>,
  emblem: () => <span className="sp-icon lk-none" aria-hidden="true">–</span>,
  cardback: () => <span className="sp-cback"><CardBack /></span>,
  foil: () => <span className="sp-card"><span className="card mini"><CardFace defId="pulse-3" /></span></span>,
  board: () => <span className="sp-board board" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} className={i === 4 ? 'p1' : i === 2 ? 'p2' : ''} />)}</span>,
  sfx: () => <span className="sp-icon" aria-hidden="true">♪</span>,
  haptics: () => <span className="sp-icon lk-none" aria-hidden="true">–</span>,
};
const DEFAULT_NAME: Partial<Record<EquipSlot, string>> = { banner: 'Standard', frame: 'No frame', emblem: 'No emblem', cardback: 'Standard Grid', foil: 'Standard', board: 'Classic grid', sfx: 'Standard sounds', haptics: 'Off' };

const lockNote = (it: ShopItem) => `${RIGS[it.rig!].name.split('-')[0]} Mastery Lv ${it.masteryLevel}`;
/** One cosmetic slot: Default, then every item for it. */
function Locker({ profile, save, slot, title, note, onShop }: {
  profile: Profile; save: (p: Profile) => void; slot: EquipSlot; title: string; note?: string; onShop: (cat: ShopCat) => void;
}) {
  const w = walletOf(profile);
  const items = WEARABLES.filter((i) => i.slot === slot);
  const cur = w.equipped[slot];
  const ownedN = items.filter((i) => entitlement(w, i) !== 'available' && entitlement(w, i) !== 'locked').length;
  const pick = (it?: ShopItem) => {
    const t = it ? shopReduce(w, { type: 'equip', id: it.id }) : shopReduce(w, { type: 'unequip', slot });
    if (!t.ok) return;
    audio.sfx(it ? 'buff' : 'tap');
    save(withWallet(profile, t.wallet));
  };
  return (
    <section className="panel locker" id={`lk-${slot}`}>
      <div className="lk-head"><span className="p-kicker">{title}</span><small className="dim">{ownedN} of {items.length} owned</small></div>
      {note && <p className="dim small">{note}</p>}
      <div className="lk-grid" role="radiogroup" aria-label={title}>
        <button type="button" role="radio" id={`lk-${slot}-none`} aria-checked={!cur} className={`lk-item ${!cur ? 'on' : ''}`} onClick={() => pick()}>
          <span className="lk-prev">{DEFAULT_PREVIEW[slot]?.(profile.botRig)}</span>
          <small>{DEFAULT_NAME[slot] ?? 'Default'}</small>
          {!cur && <i className="lk-on">Equipped</i>}
        </button>
        {items.map((it) => {
          const st = entitlement(w, it);
          const own = st === 'owned' || st === 'equipped';
          const on = cur === it.id;
          return (
            <button type="button" role="radio" key={it.id} id={`lk-${it.id}`} aria-checked={on} title={it.desc}
              className={`lk-item ra-${it.rarity ?? 'common'} ${on ? 'on' : ''} ${own ? '' : 'locked'}`}
              aria-label={own ? `${it.name}${on ? ', equipped' : ''}` : `${it.name}, locked: ${it.price ? `${it.price.cred} Cred in the Shop` : it.source === 'mastery' ? `${lockNote(it)}` : 'event reward'}`}
              onClick={() => (own ? pick(it) : onShop(it.source === 'event' ? 'event' : it.source === 'mastery' ? 'mastery' : it.category))}>
              <span className="lk-prev"><Preview item={it} /></span>
              <small>{it.name}</small>
              {on && <i className="lk-on">Equipped</i>}
              {!own && <em>{it.price ? `◆ ${it.price.cred}` : it.source === 'mastery' ? lockNote(it) : 'Event'}</em>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Profile › Customize: the look of your profile, your bot, your cards, the grid and the sound. */
export function StyleView({ profile, save, onShop, onEdit }: { profile: Profile; save: (p: Profile) => void; onShop: (cat: ShopCat) => void; onEdit: () => void }) {
  const rig = profile.botRig;
  const L = (slot: EquipSlot, title: string, note?: string) => <Locker profile={profile} save={save} slot={slot} title={title} note={note} onShop={onShop} />;
  return (
    <>
      <div className="style-top">
        <ProfileCard profile={profile} />
        <div className="style-actions">
          <button type="button" className="ghostbtn" id="style-edit" onClick={onEdit}>Edit name and bio</button>
          <button type="button" className="ghostbtn" id="style-shop" onClick={() => onShop('profile')}>Get more in the Shop</button>
        </div>
      </div>
      <h3 className="style-h">Profile</h3>
      {L('banner', 'Profile banner', 'Behind your bot on your profile and the Play screen.')}
      {L('frame', 'Portrait frame', 'The ring around your bot\'s portrait.')}
      {L('emblem', 'Emblem', 'Next to your bot\'s name and on the VS screen.')}
      <section className="panel" id="look-titles">
        <span className="p-kicker">Titles, badges and crests</span>
        <p className="dim small">Rewards you have claimed from the Mastery pass and the Pulse Ladder. Earn more in Shop › Mastery and on the ladder.</p>
        <Wardrobe profile={profile} save={save} rig={rig} />
      </section>
      <h3 className="style-h">Your bot · {RIGS[rig].name}</h3>
      <section className="panel" id="paint-panel">
        <span className="p-kicker">Colours and skins</span>
        <PaintPicker profile={profile} save={save} rig={rig} onShop={() => onShop('skin')} />
      </section>
      <h3 className="style-h">Matches</h3>
      {L('foil', 'Card finish', 'The border on every Module you play.')}
      {L('cardback', 'Card back', 'The face-down side of your cards: shown when they land on the grid, before the reveal.')}
      {L('board', 'Battle grid', 'The 3x3 board your matches are played on.')}
      {L('sfx', 'Sound effects')}
      {L('haptics', 'Vibration', 'Phones that support it buzz on lock-in, Chain-Fuse and destroy.')}
    </>
  );
}

/** Edit your handle, bot name, tagline and bio. */
export function EditProfileSheet({ profile, save, onClose }: { profile: Profile; save: (p: Profile) => void; onClose: () => void }) {
  const [handle, setHandle] = useState(profile.handle);
  const [bot, setBot] = useState(profile.botName);
  const [tagline, setTagline] = useState(profile.tagline ?? '');
  const [about, setAbout] = useState(profile.about ?? '');
  const dirty = handle.trim() !== profile.handle || bot.trim() !== profile.botName || tagline.trim() !== (profile.tagline ?? '') || about.trim() !== (profile.about ?? '');
  const valid = handle.trim().length >= 2 && bot.trim().length >= 2;
  const preview: Profile = { ...profile, handle: handle.trim() || profile.handle, botName: bot.trim() || profile.botName, tagline: tagline.trim() };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ep-title" onClick={onClose}>
      <form className="sheet wide scrolly editsheet" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (!dirty || !valid) return; audio.sfx('buff'); save({ ...profile, handle: handle.trim(), botName: bot.trim(), tagline: tagline.trim(), about: about.trim() }); onClose(); }}>
        <h2 id="ep-title">Edit profile</h2>
        <ProfileCard profile={preview} compact />
        <label htmlFor="pf-handle">Your handle</label>
        <input id="pf-handle" value={handle} maxLength={16} onChange={(e) => setHandle(e.target.value)} autoComplete="nickname" />
        <label htmlFor="pf-botname">Bot name</label>
        <input id="pf-botname" value={bot} maxLength={12} onChange={(e) => setBot(e.target.value)} />
        <label htmlFor="pf-tag">Tagline <span className="count">{tagline.length}/{TAGLINE_MAX}</span></label>
        <input id="pf-tag" value={tagline} maxLength={TAGLINE_MAX} placeholder="Shows on Play and the VS screen" onChange={(e) => setTagline(e.target.value)} />
        <label htmlFor="pf-about">About me <span className="count">{about.length}/{ABOUT_MAX}</span></label>
        <textarea id="pf-about" value={about} maxLength={ABOUT_MAX} rows={3} placeholder="Favourite combo, play style, rivals, anything." onChange={(e) => setAbout(e.target.value)} />
        {!valid && <p className="dim small">Handle and bot name need at least 2 characters.</p>}
        <div className="row stick">
          <button type="button" className="ghostbtn" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" id="about-save" disabled={!dirty || !valid}>Save changes</button>
        </div>
      </form>
    </div>
  );
}
