// ─── Paint shop-free customiser: free paints + owned skins, live preview ─────
import { RIGS, type RigId } from '../engine';
import { audio } from './audio';
import { Bot } from './Bot';
import { PAINTS } from './paints';
import { looksFor, walletOf, withWallet, type Profile } from './profile';
import { WEARABLES, entitlement, shopReduce } from './shop';

export function PaintPicker({ profile, save, rig, onShop }: { profile: Profile; save: (p: Profile) => void; rig: RigId; onShop?: () => void }) {
  const w = walletOf(profile);
  const skins = WEARABLES.filter((i) => i.category === 'skin' && i.rig === rig);
  const cur = profile.paint?.[rig];
  const mastery = PAINTS.filter((p) => p.unlock && (!p.rigs || p.rigs.includes(rig)));
  const equippedSkin = skins.find((i) => entitlement(w, i) === 'equipped');
  const setPaint = (id: string) => { audio.sfx('tap'); save({ ...profile, paint: { ...(profile.paint ?? {}), [rig]: id } }); };
  const wearSkin = (id: string) => {
    const t = shopReduce(w, { type: 'equip', id });
    if (!t.ok) return;
    audio.sfx('buff');
    const paint = { ...(profile.paint ?? {}) };
    delete paint[rig];
    save({ ...withWallet(profile, t.wallet), paint });
  };
  const active = (id: string) => (cur ? cur === id : id === 'stock' && !equippedSkin);
  return (
    <div className="paints">
      <span className="lbl">Free paints · {RIGS[rig].name}</span>
      <div className="swatches" role="radiogroup" aria-label="Paint">
        {PAINTS.filter((p) => !p.unlock).map((p) => (
          <button key={p.id} id={`paint-${p.id}`} role="radio" aria-checked={active(p.id)} className={`sw2 ${active(p.id) ? 'on' : ''}`} onClick={() => setPaint(p.id)} title={p.name}>
            <span className="sw-bot" style={{ filter: p.filter || undefined }}><Bot rig={rig} mood="idle" size={54} pose="stand" /></span>
            <i style={{ background: p.swatch }} /><small>{p.name}</small>
          </button>
        ))}
      </div>
      {mastery.length > 0 && <>
      <span className="lbl">Rig Mastery looks</span>
      <div className="swatches" role="radiogroup" aria-label="Mastery paint">
        {mastery.map((p) => {
          const have = !!profile.unlocks?.includes(p.unlock!);
          return (
            <button key={p.id} id={`paint-${p.id}`} role="radio" aria-checked={active(p.id)} disabled={!have} className={`sw2 ${active(p.id) ? 'on' : ''} ${have ? '' : 'locked'}`} onClick={() => setPaint(p.id)} title={p.name}>
              <span className="sw-bot" style={{ filter: p.filter || undefined }}><Bot rig={rig} mood="idle" size={54} pose="stand" palette={p.palette} /></span>
              <i style={{ background: p.swatch }} /><small>{p.name}</small>{!have && <em>Mastery Lv {p.level}</em>}
            </button>
          );
        })}
      </div>
      </>}
      <span className="lbl">Skins</span>
      <div className="swatches">
        {skins.map((s) => {
          const st = entitlement(w, s);
          const on = !cur && st === 'equipped';
          const owned = st === 'owned' || st === 'equipped';
          return (
            <button key={s.id} className={`sw2 ${on ? 'on' : ''} ${owned ? '' : 'locked'}`} aria-pressed={on} onClick={() => (owned ? wearSkin(s.id) : onShop?.())} title={s.name}>
              <span className="sw-bot" style={{ filter: s.look }}><Bot rig={rig} mood="idle" size={54} pose="stand" /></span>
              <small>{s.name}</small>{!owned && <em>{s.price ? `${s.price.cred} Cred` : s.source === 'mastery' ? `Mastery Lv ${s.masteryLevel}` : 'Event'}</em>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PaintSheet({ profile, save, rig, onClose, onShop }: { profile: Profile; save: (p: Profile) => void; rig: RigId; onClose: () => void; onShop: () => void }) {
  const looks = looksFor(profile, rig);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pt-title" onClick={onClose}>
      <div className="sheet wide paintsheet" onClick={(e) => e.stopPropagation()}>
        <h2 id="pt-title">Paint your bot</h2>
        <div className="pt-preview"><Bot rig={rig} mood="happy" size={170} pose="stand" skin={looks.skin} palette={looks.palette} visor={looks.visor} aura={looks.aura} /></div>
        <PaintPicker profile={profile} save={save} rig={rig} onShop={onShop} />
        <div className="row"><button className="primary" id="paint-done" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}
