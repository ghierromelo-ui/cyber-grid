// ─── Rig Mastery track UI: progress, 30 reward nodes, Claim All, cosmetics ───
import { useEffect, useRef, useState } from 'react';
import { RIGS, moduleDef, type RigId } from '../engine';
import { audio } from './audio';
import { BADGES, EMOTES, TITLES, TOGGLES, TYPE_ICON, TYPE_LABEL } from './cosmetics';
import { claim, claimAll, masteryOf, needsChoice, pendingLevels, progress, rewardById, trackFor, type RewardDef } from './mastery';
import type { Profile } from './profile';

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
            <i aria-hidden="true">{TYPE_ICON[r.type]}</i><b>{r.name}</b>
          </span>
        ))}
        {rewards.length > 6 && <span className="dim small">and {rewards.length - 6} more</span>}
      </div>
    </div>
  );
}

/** Lobby hook: Mastery Frame level chip and the Live Damage Counter. */
export function DamageCounter({ profile, rig, onOpen }: { profile: Profile; rig: RigId; onOpen: () => void }) {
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
  const easy = pending.filter((l) => !needsChoice(rewardById(l.rewardId)));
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
                <i aria-hidden="true">{TYPE_ICON[l.rewardType]}</i>
                <small>{r.name}</small>
                {state === 'ready' && <em className="mn-dot" aria-hidden="true" />}
                {got && <span className="mn-check" aria-hidden="true">✓</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="dim small">Earn Telemetry XP by finishing matches (Pulse Ladder and Firewall Breach count double Sandbox Link), Chain-Fuses, {RIGS[rig].passiveName}, winning Overclocked turns with Blade or Pulse Modules, and upgrading or Forking Blade, Pulse or Overclock Modules in your {RIGS[rig].name} decks. All rewards are cosmetic or upgrade materials.</p>

      <Wardrobe profile={profile} save={save} />

      {sel && selR && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mr-title" onClick={() => setOpen(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <span className="p-kicker">Level {sel.level} · {TYPE_LABEL[sel.rewardType]}</span>
            <h2 id="mr-title"><span aria-hidden="true">{TYPE_ICON[sel.rewardType]}</span> {selR.name}</h2>
            <p>{selR.desc}</p>
            {m.claimed.includes(sel.level) ? <p className="mint">Claimed.</p>
              : pr.level < sel.level ? <p className="dim">Reach level {sel.level}: {(sel.xpRequired - m.xp).toLocaleString()} XP to go.</p>
              : !sel.isClaimable ? <p className="dim">Granted automatically.</p>
              : godFork && godFork.kind === 'godFork' ? (
                <div className="row">{godFork.cards.map((c) => <button key={c} className="primary" id={`gf-${c}`} onClick={() => doClaim(sel.level, c)}>Fork {moduleDef(c).name}</button>)}</div>
              ) : <div className="row"><button className="primary" id="mr-claim" onClick={() => doClaim(sel.level)}>Claim</button></div>}
            {err && <p className="err">{err}</p>}
            <div className="row"><button className="ghostbtn" onClick={() => setOpen(null)}>Close</button></div>
          </div>
        </div>
      )}
      {burst && <UnlockBurst rewards={burst} onDone={() => setBurst(null)} />}
    </section>
  );
}

/** Wear your Mastery cosmetics: title, badge and the battle toggles. Paints live in Colours. */
function Wardrobe({ profile, save }: { profile: Profile; save: (p: Profile) => void }) {
  const u = new Set(profile.unlocks ?? []);
  const w = profile.wear ?? {};
  const titles = Object.keys(TITLES).filter((k) => u.has(k));
  const badges = Object.keys(BADGES).filter((k) => u.has(k));
  const toggles = Object.keys(TOGGLES).filter((k) => u.has(k));
  const emotes = EMOTES.filter((e) => u.has(e.id));
  if (!titles.length && !badges.length && !toggles.length && !emotes.length) return null;
  const wear = (patch: Partial<NonNullable<Profile['wear']>>) => { audio.sfx('tap'); save({ ...profile, wear: { ...w, ...patch } }); };
  return (
    <div className="wardrobe">
      {titles.length > 0 && <>
        <span className="lbl">Title</span>
        <div className="filters scroller">
          <button className={`chip ${!w.title ? 'on' : ''}`} onClick={() => wear({ title: undefined })}>None</button>
          {titles.map((k) => <button key={k} id={`wear-${k}`} className={`chip ${w.title === k ? 'on' : ''}`} aria-pressed={w.title === k} onClick={() => wear({ title: k })}>{TITLES[k]}</button>)}
        </div>
      </>}
      {badges.length > 0 && <>
        <span className="lbl">Badge</span>
        <div className="filters scroller">
          <button className={`chip ${!w.badge ? 'on' : ''}`} onClick={() => wear({ badge: undefined })}>None</button>
          {badges.map((k) => <button key={k} className={`chip ${w.badge === k ? 'on' : ''}`} aria-pressed={w.badge === k} onClick={() => wear({ badge: k })}><span className={`mbadge ${BADGES[k].cls}`} aria-hidden="true">{BADGES[k].glyph}</span> {BADGES[k].name}</button>)}
        </div>
      </>}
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
        <span className="lbl">Battle emotes · use them from the emote button in a match</span>
        <div className="emote-list">{emotes.map((e) => <span key={e.id} className={`emote-chip ${e.animated ? 'anim' : ''}`}><i aria-hidden="true">{e.glyph}</i>{e.name}</span>)}</div>
      </>}
    </div>
  );
}
