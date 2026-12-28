// ─── Rig Mastery track UI: progress, 30 reward nodes, Claim All, cosmetics ───
import { useEffect, useRef, useState } from 'react';
import { RIGS, moduleDef, type RigId } from '../engine';
import { audio, type Sfx } from './audio';
import { Bot } from './Bot';
import { CardFace } from './CardView';
import { SparkBurst } from './Particles';
import { Portal } from './Fx';
import { BADGES, bootLogId, CRESTS, EMOTES, HIT_FX, MASTERS, TITLES, TOGGLES, TYPE_LABEL, VISORS, assetJson, assetUrl } from './cosmetics';
import { claim, claimAll, godForkOptions, masteryOf, needsChoice, pendingLevels, progress, rewardById, trackFor, type RewardDef } from './mastery';
import { moduleSlotsOf, type Profile, type Wear } from './profile';

const CAT_ICON: Record<string, string> = {
  CURRENCY: '◆', TITLE: '❝', EMOTE: '☺', BADGE: '⬢', CREST: '✸', CUSTOM_SLOT: '+', RIG_VISOR: '◐', RIG_PALETTE: '◑', RIG_MASTER_SKIN: '♛',
  HIT_VFX: '✶', AUDIO_STINGER: '♫', FORK_FINISH: '⑂', BOARD_TRIM: '▦', GUARANTEED_FORK: '★',
};
/** A reward's picture: its SVG asset (or its emote pack's first sticker), else a category glyph. */
export function RewardIcon({ r }: { r: RewardDef }) {
  let src = r.assetRef.endsWith('.svg') ? assetUrl(r.assetRef) : undefined;
  if (!src && r.category === 'EMOTE') {
    const pk = assetJson<{ stickers: { sprite: string }[] }>(r.assetRef);
    if (pk) src = assetUrl(`asset:cosmetics/emotes/${pk.stickers[0].sprite}`);
  }
  return src ? <img className="r-ico" src={src} alt="" draggable={false} /> : <i className="r-ico g" aria-hidden="true">{CAT_ICON[r.category] ?? '◆'}</i>;
}
const unlockOf = (r: RewardDef) => r.grants?.find((g) => g.kind === 'unlock')?.id;
/** Rewards with a look you can see (on the bot, on a card, or a sound): previewed live, not as a glyph. */
export const hasPreview = (r: RewardDef) => ['RIG_VISOR', 'RIG_PALETTE', 'RIG_MASTER_SKIN', 'HIT_VFX', 'FORK_FINISH', 'AUDIO_STINGER'].includes(r.category);
export function RewardPreview({ r, rig, size = 120 }: { r: RewardDef; rig: RigId; size?: number }) {
  const id = unlockOf(r) ?? '';
  const [n, setN] = useState(0);
  const loop = r.category === 'HIT_VFX';
  useEffect(() => { if (!loop) return; const t = setInterval(() => setN((x) => x + 1), 1700); return () => clearInterval(t); }, [loop]);
  switch (r.category) {
    case 'RIG_VISOR': return <span className="r-prev bot"><Bot rig={rig} mood="happy" size={size} pose="stand" visor={id} /></span>;
    case 'RIG_PALETTE': return <span className="r-prev bot"><Bot rig={rig} mood="happy" size={size} pose="stand" palette={id.replace(/^palette\./, '')} /></span>;
    case 'RIG_MASTER_SKIN': {
      const m = MASTERS[id];
      return <span className="r-prev bot"><Bot rig={rig} mood="hype" size={size} pose="stand" palette={m?.palette} aura={m?.aura} /></span>;
    }
    case 'HIT_VFX': {
      const fx = HIT_FX[id];
      return (
        <span className="r-prev card" style={{ ['--pw' as string]: `${size * 0.62}px` }}>
          <span className="card mini"><CardFace defId={fx?.cards[0] ?? 'edge-blade'} /></span>
          {fx && <SparkBurst key={n} cfg={fx.emitter} seed={n + 7} />}
        </span>
      );
    }
    case 'FORK_FINISH':
      return <span className={`r-prev card sp-card fk-${id.replace(/^fork\./, '')}`} style={{ ['--pw' as string]: `${size * 0.62}px` }}><span className="card mini"><CardFace defId="edge-blade" /></span></span>;
    case 'AUDIO_STINGER':
      return (
        <span className="r-prev sound" role="button" tabIndex={0} aria-label={`Play ${r.name}`}
          onClick={(e) => { e.stopPropagation(); audio.sfx(r.assetRef.replace(/^sfx:/, '') as Sfx); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); audio.sfx(r.assetRef.replace(/^sfx:/, '') as Sfx); } }}>
          <b aria-hidden="true">▶</b><small>Play</small>
        </span>
      );
    default: return <RewardIcon r={r} />;
  }
}
/** Avatar badge (front) layered over an animated crest (back). */
export function BadgeStack({ badge, crest, big }: { badge?: string; crest?: string; big?: boolean }) {
  const b = badge ? BADGES[badge] : undefined, c = crest ? CRESTS[crest] : undefined;
  if (!b && !c) return null;
  return (
    <span className={`bstack ${big ? 'big' : ''}`} title={[c?.name, b?.name].filter(Boolean).join(' + ')} id="badge-stack">
      {c && <img className={`crest ${c.cls}`} src={c.src} alt="" />}
      {b && <img className={`badge ${b.cls}`} src={b.src} alt="" />}
    </span>
  );
}

/** Unlock animation: a burst plus the list of what was granted. Tap to dismiss. */
export function UnlockBurst({ rewards, onDone }: { rewards: RewardDef[]; onDone: () => void }) {
  useEffect(() => { audio.sfx('fuse'); const t = setTimeout(onDone, 4200); return () => clearTimeout(t); }, [onDone]);
  return (
    <div className="unlockburst" role="status" aria-live="polite" onClick={onDone}>
      <div className="ub-rays" aria-hidden="true" />
      <div className="ub-card">
        <span className="ub-kick">Unlocked</span>
        {rewards.slice(0, 6).map((r, i) => (
          <span key={r.id} className="ub-item" style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
            <RewardIcon r={r} /><b>{r.name}</b>
          </span>
        ))}
        {rewards.length > 6 && <span className="dim small">and {rewards.length - 6} more</span>}
      </div>
    </div>
  );
}

/** Lobby hook: Mastery Frame level chip and the Live Damage Counter. */
export function DamageCounter({ profile, rig, onOpen, onHide }: { profile: Profile; rig: RigId; onOpen: () => void; onHide?: () => void }) {
  const t = trackFor(rig)!;
  const m = masteryOf(profile, rig);
  const pr = progress(t, m.xp);
  const total = m.damage?.total ?? 0;
  const [shown, setShown] = useState(0);
  const raf = useRef(0);
  // Count up to the lifetime total.
  useEffect(() => {
    const start = performance.now(), from = Math.max(0, total - Math.max(40, Math.round(total * 0.15)));
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 1200);
      setShown(Math.round(from + (total - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [total]);
  const pending = pendingLevels(profile, rig).length;
  return (
    <button type="button" className="dmgcounter" id="dmg-counter" onClick={onOpen} aria-label={`${RIGS[rig].name} Mastery level ${pr.level}. Live Damage ${total}. Open Mastery track`}>
      <span className="dc-lv"><small>Mastery</small><b>{pr.level}</b></span>
      <span className="dc-main">
        <small>Live Damage · {RIGS[rig].name}</small>
        <b className="dc-num">{shown.toLocaleString()}</b>
        <span className="dim">Best {m.damage?.best ?? 0} · {m.damage?.matches ?? 0} matches</span>
      </span>
      {pending > 0 && <em className="badge big" aria-label={`${pending} rewards to claim`}>{pending}</em>}
      {onHide && <span role="button" tabIndex={0} className="dc-hide" id="dc-hide" title="Hide (turn it back on in Profile › Look and titles)" aria-label="Hide the Live Damage Counter"
        onClick={(e) => { e.stopPropagation(); audio.sfx('tap'); onHide(); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onHide(); } }}>✕</span>}
    </button>
  );
}

export function MasteryTrack({ profile, save, rig }: { profile: Profile; save: (p: Profile) => void; rig: RigId }) {
  const t = trackFor(rig);
  const [burst, setBurst] = useState<RewardDef[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const scroller = useRef<HTMLOListElement>(null);
  const m = masteryOf(profile, rig);
  const pr = t ? progress(t, m.xp) : null;
  // Start the scroller at the next level to earn.
  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>('.mt-node.next, .mt-node.ready');
    el?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [rig]);
  if (!t || !pr) {
    return <section className="panel mtrack none"><span className="p-kicker">Rig Mastery</span><p className="dim">The {RIGS[rig].name} Mastery track is coming soon. STRIKER-01's track is live.</p></section>;
  }
  const pending = pendingLevels(profile, rig);
  const easy = pending.filter((l) => !needsChoice(rewardById(l.rewardId), profile));
  const doClaim = (level: number, choice?: string) => {
    const r = claim(profile, rig, level, choice);
    if (!r.ok) { setErr(r.error ?? ''); audio.sfx('debuff'); return; }
    save(r.profile); setErr(''); setOpen(null); setBurst([r.reward!]);
  };
  const doAll = () => {
    const r = claimAll(profile, rig);
    if (!r.rewards.length) return;
    save(r.profile); setBurst(r.rewards);
  };
  const sel = open !== null ? t.levels[open - 1] : null;
  const selR = sel ? rewardById(sel.rewardId) : undefined;
  const godFork = selR?.grants.find((g) => g.kind === 'godFork');
  const gfCards = godFork ? godForkOptions(profile, selR) : [];
  return (
    <section className="panel mtrack" id="mastery-track">
      <div className="mt-head">
        <span className="mt-lv"><small>Level</small><b id="mt-level">{pr.level}</b><small>/ {pr.max}</small></span>
        <div className="mt-xp">
          <span className="p-kicker">{RIGS[rig].name} Mastery · Telemetry XP</span>
          <span className="m-bar big" aria-label={pr.next ? `${pr.into} of ${pr.need} XP to level ${pr.level + 1}` : 'Max level'}><i style={{ width: `${pr.next ? (pr.into / pr.need) * 100 : 100}%` }} /></span>
          <span className="dim small">{pr.next ? `${pr.into} / ${pr.need} XP to level ${pr.level + 1} · ${m.xp.toLocaleString()} total` : `Mastered · ${m.xp.toLocaleString()} XP`}</span>
        </div>
        <button className="primary" id="claim-all" disabled={!easy.length} onClick={doAll}>Claim All{easy.length ? ` (${easy.length})` : ''}</button>
      </div>
      <ol className="mt-nodes scroller" ref={scroller} aria-label="Mastery rewards">
        {t.levels.map((l) => {
          const r = rewardById(l.rewardId)!;
          const got = m.claimed.includes(l.level), reached = pr.level >= l.level;
          const state = got ? 'got' : reached ? 'ready' : l.level === pr.level + 1 ? 'next' : 'locked';
          return (
            <li key={l.level}>
              <button className={`mt-node ${state} t-${l.rewardType.toLowerCase()} ${l.level % 10 === 0 ? 'big' : ''}`} id={`mt-${l.level}`} onClick={() => { setOpen(l.level); setErr(''); }}
                aria-label={`Level ${l.level}: ${r.name}. ${got ? 'Claimed' : reached ? 'Ready to claim' : 'Locked'}`}>
                <span className="mn-lv">{l.level}</span>
                {r.category.startsWith('RIG_') && hasPreview(r) ? <RewardPreview r={r} rig={rig} size={56} /> : <RewardIcon r={r} />}
                <small>{r.name}</small>
                {state === 'ready' && <em className="mn-dot" aria-hidden="true" />}
                {got && <span className="mn-check" aria-hidden="true">✓</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="dim small">Earn Telemetry XP by finishing matches (Pulse Ladder and Firewall Breach count double Sandbox Link), Chain-Fuses, {RIGS[rig].passiveName}, winning Overclocked turns with Blade or Pulse Modules, and upgrading or Forking Blade, Pulse or Overclock Modules in your {RIGS[rig].name} decks. All rewards are cosmetic or upgrade materials.</p>

      {sel && selR && (<Portal>
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mr-title" onClick={() => setOpen(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <span className="p-kicker">Level {sel.level} · {TYPE_LABEL[sel.rewardType]}</span>
            <h2 id="mr-title">{!hasPreview(selR) && <RewardIcon r={selR} />} {selR.name}</h2>
            {hasPreview(selR) && <div className="mr-preview"><RewardPreview r={selR} rig={rig} size={150} /></div>}
            <p>{selR.desc}</p>
            <p className="dim small mr-meta"><span className={`rar ${selR.rarity}`}>{selR.rarity}</span> · {selR.rigRestriction ?? 'Any Rig'}{selR.isAnimated ? ' · Animated' : ''}</p>
            {m.claimed.includes(sel.level) ? <p className="mint">Claimed.</p>
              : pr.level < sel.level ? <p className="dim">Reach level {sel.level}: {(sel.xpRequired - m.xp).toLocaleString()} XP to go.</p>
              : godFork && godFork.kind === 'godFork' ? (
                gfCards.length ? (
                  <div className="row">{gfCards.map((c) => <button key={c} className="primary" id={`gf-${c}`} onClick={() => doClaim(sel.level, c)}>Fork {moduleDef(c).name}</button>)}</div>
                ) : (
                  <>
                    <p className="dim">Both Modules already own this look, so the pack pays {godFork.fallback.map((g) => `${g.amount} ${g.currency === 'fluxDust' ? 'Flux-Dust' : g.currency === 'forkRerollCoins' ? 'Reroll Coins' : 'Sync-Bits'}`).join(' + ')} instead.</p>
                    <div className="row"><button className="primary" id="mr-claim" onClick={() => doClaim(sel.level)}>Claim</button></div>
                  </>
                )
              ) : <div className="row"><button className="primary" id="mr-claim" onClick={() => doClaim(sel.level)}>Claim</button></div>}
            {err && <p className="err">{err}</p>}
            <div className="row"><button className="ghostbtn" onClick={() => setOpen(null)}>Close</button></div>
          </div>
        </div>
      </Portal>)}
      {burst && <Portal><UnlockBurst rewards={burst} onDone={() => setBurst(null)} /></Portal>}
    </section>
  );
}

/** Wallet: the currencies Mastery rewards pay into. */
export function Wallet({ profile }: { profile: Profile }) {
  const cells: [string, number, string][] = [
    ['Universal Sync-Bits', profile.syncBitsUniversal ?? 0, 'w-bits'], ['Flux-Dust', profile.fluxDust ?? 0, 'w-dust'],
    ['Fork Reroll Coins', profile.forkRerollCoins ?? 0, 'w-coins'], ['Look slots', moduleSlotsOf(profile), 'w-slots'],
  ];
  return <div className="wallet" id="wallet">{cells.map(([l, v, id]) => <span key={id} className="wcell" id={id}><small>{l}</small><b>{v.toLocaleString()}</b></span>)}</div>;
}

/** Equip Mastery cosmetics: profile (title, badge, crest), Rig layers (visor, master chassis), battle slots and emotes. Palettes live in Colours. */
export function Wardrobe({ profile, save, rig }: { profile: Profile; save: (p: Profile) => void; rig: RigId }) {
  const u = new Set(profile.unlocks ?? []);
  const w: Wear = profile.wear ?? {};
  const rw = w.rig?.[rig] ?? {};
  const titles = Object.keys(TITLES).filter((k) => u.has(k));
  const badges = Object.keys(BADGES).filter((k) => u.has(k));
  const crests = Object.keys(CRESTS).filter((k) => u.has(k));
  const visors = Object.keys(VISORS).filter((k) => u.has(k) && VISORS[k].rig === rig);
  const masters = Object.keys(MASTERS).filter((k) => u.has(k) && MASTERS[k].rig === rig);
  const toggles = Object.keys(TOGGLES).filter((k) => u.has(k));
  const emotes = EMOTES.filter((e) => u.has(e.id));
  const wear = (patch: Partial<Wear>) => { audio.sfx('tap'); save({ ...profile, wear: { ...w, ...patch } }); };
  const wearRig = (patch: { visor?: string; master?: string; hideCounter?: boolean }) => wear({ rig: { ...(w.rig ?? {}), [rig]: { ...rw, ...patch } } });
  const chips = (label: string, list: string[], cur: string | undefined, name: (k: string) => string, set: (k?: string) => void, pic?: (k: string) => string) => list.length > 0 && (
    <>
      <span className="lbl">{label}</span>
      <div className="filters scroller">
        <button className={`chip ${!cur ? 'on' : ''}`} aria-pressed={!cur} onClick={() => set(undefined)}>None</button>
        {list.map((k) => (
          <button key={k} id={`wear-${k}`} className={`chip ${cur === k ? 'on' : ''}`} aria-pressed={cur === k} onClick={() => set(k)}>
            {pic && <img className="chip-ico" src={pic(k)} alt="" />}{name(k)}
          </button>
        ))}
      </div>
    </>
  );
  return (
    <div className="wardrobe" id="wardrobe">
      <Wallet profile={profile} />
      {chips('Title', titles, w.title, (k) => TITLES[k], (k) => wear({ title: k }))}
      {chips('Avatar badge', badges, w.badge, (k) => BADGES[k].name, (k) => wear({ badge: k }), (k) => BADGES[k].src)}
      {chips('Crest', crests, w.crest, (k) => CRESTS[k].name, (k) => wear({ crest: k }), (k) => CRESTS[k].src)}
      {chips(`Visor shader · ${RIGS[rig].name}`, visors, rw.visor, (k) => VISORS[k].def.name, (k) => wearRig({ visor: k }))}
      {chips(`Master chassis · ${RIGS[rig].name}`, masters, rw.master, (k) => MASTERS[k].def.name, (k) => wearRig({ master: k }))}
      {u.has(bootLogId(rig)) && (
        <label className="toggle" htmlFor="tg-counter">
          <span>Live Damage Counter <small className="dim">on the Play screen for {RIGS[rig].name}</small></span>
          <input id="tg-counter" type="checkbox" checked={!rw.hideCounter} onChange={(e) => wearRig({ hideCounter: !e.target.checked })} />
        </label>
      )}
      {toggles.map((k) => {
        const tg = TOGGLES[k];
        return (
          <label key={k} className="toggle" htmlFor={`tg-${k}`}>
            <span>{tg.name} <small className="dim">{tg.note}</small></span>
            <input id={`tg-${k}`} type="checkbox" checked={w[tg.slot] === k} onChange={(e) => wear({ [tg.slot]: e.target.checked ? k : undefined })} />
          </label>
        );
      })}
      {emotes.length > 0 && <>
        <span className="lbl">Grid stickers · in a match, tap the emote button, pick one, then tap a tile to pin it</span>
        <div className="emote-list">{emotes.map((e) => <span key={e.id} className={`emote-chip ${e.animated ? 'anim' : ''}`}><img src={e.src} alt="" />{e.name}</span>)}</div>
      </>}
    </div>
  );
}
