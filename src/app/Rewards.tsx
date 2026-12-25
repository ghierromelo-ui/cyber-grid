// ─── Rank badge, Clock-Shard bar and the post-match rewards panel ────────────
import { RIGS, moduleDef } from '../engine';
import { MAX_RANK, SHARDS_PER_RANK, rankLabel, tierOf, type LadderState } from './ladder';
import { FINISHES, MAX_TIER, progressOf, type Collection } from './kernel';
import { modeDef } from './modes';
import type { Report } from './settle';

/** Tier crest: a hexagon in the tier colour with the rank number ("R" at Root). */
export function RankBadge({ l, size = 44 }: { l: Pick<LadderState, 'rank' | 'root'>; size?: number }) {
  const t = tierOf(l.rank);
  return (
    <span className={`rankbadge t-${t.id}`} style={{ ['--tc' as string]: t.color, width: size, height: size }} aria-label={rankLabel(l)}>
      <svg viewBox="0 0 40 44" aria-hidden="true"><path d="M20 2 L37 11.5 V32.5 L20 42 L3 32.5 V11.5 Z" /></svg>
      <b>{l.rank >= MAX_RANK ? 'R' : l.rank}</b>
    </span>
  );
}

/** Progress to the next rank: SHARDS_PER_RANK pips. */
export function ShardBar({ l, gained = 0 }: { l: Pick<LadderState, 'rank' | 'shards' | 'root'>; gained?: number }) {
  if (l.rank >= MAX_RANK) return <span className="shardbar root">{l.root} Root points</span>;
  return (
    <span className="shardbar" role="img" aria-label={`${l.shards} of ${SHARDS_PER_RANK} Clock-Shards to rank ${l.rank + 1}`}>
      {Array.from({ length: SHARDS_PER_RANK }, (_, i) => (
        <i key={i} className={i < l.shards ? (i >= l.shards - Math.max(0, gained) ? 'on new' : 'on') : ''} />
      ))}
    </span>
  );
}

export function RewardReport({ report: r, stakes, fuses }: { report: Report; stakes: number; fuses: number }) {
  const bits = Object.entries(r.kernel.bits);
  const s = r.shards;
  const rankUp = s && s.after.rank > s.before.rank, rankDown = s && s.after.rank < s.before.rank;
  return (
    <div className="rewards">
      <span className="rw-mode">{modeDef(r.mode).name}{r.mode === 'ladder' ? ` · stakes ${stakes}x` : ''}{fuses ? ` · ${fuses} Chain-Fuse${fuses > 1 ? 's' : ''}` : ''}</span>
      {s && (
        <div className={`rw-rank ${s.delta > 0 ? 'up' : s.delta < 0 ? 'down' : ''}`}>
          <RankBadge l={s.after} />
          <div>
            <b>{s.delta > 0 ? '+' : s.delta < 0 ? '−' : '±'}{Math.abs(s.delta)} Clock-Shard{Math.abs(s.delta) === 1 ? '' : 's'}</b>
            <span>{rankUp ? `Rank up! ${rankLabel(s.after)}` : rankDown ? `Down to ${rankLabel(s.after)}` : rankLabel(s.after)}</span>
            <ShardBar l={s.after} gained={s.delta > 0 && !rankUp ? s.delta : 0} />
          </div>
        </div>
      )}
      {r.breach && <p className={`rw-bounty ${r.breach.firstClear ? 'ok' : ''}`}>{r.breach.firstClear ? `Node cleared: ${r.breach.node.name}. Bounty paid!` : r.breach.won ? 'Node already cleared this week: no second bounty.' : `${r.breach.node.name} holds. Retry the node to claim its bounty.`}</p>}
      {r.season && <p className="rw-bounty ok">Season ended at {r.season.tier}: +{r.season.payout} Cred</p>}
      <div className="rw-grid">
        <span className="rw-cell cred"><small>Cred</small><b>+{r.credTotal}</b></span>
        <span className="rw-cell dust"><small>Flux-Dust</small><b>+{r.dust}</b></span>
        <span className="rw-cell bits"><small>Sync-Bits</small><b>+{bits.reduce((a, [, n]) => a + n, 0)}</b></span>
        <span className="rw-cell kl"><small>Kernel Level</small><b>{r.kl.after}</b></span>
      </div>
      {r.cred.length > 0 && <span className="cl-lines">{r.cred.map((l) => <span key={l.label}>{l.label} <b className="plus">+{l.amount}</b></span>)}</span>}
      {bits.length > 0 && <span className="rw-bits">{bits.map(([id, n]) => <span key={id}>{moduleDef(id).name} +{n}</span>)}</span>}
      {r.kernel.mastery.map((m) => <span key={`${m.id}${m.level}`} className="rw-mastery">{moduleDef(m.id).name} Mastery {m.level}!</span>)}
      {r.mastery && (
        <div className={`rw-rigm ${r.mastery.to > r.mastery.from ? 'up' : ''}`} id="rw-rigm">
          <span><b>+{r.mastery.xp} XP</b> · {RIGS[r.mastery.rig].name} Mastery {r.mastery.to > r.mastery.from ? <>Lv {r.mastery.from} → <b>Lv {r.mastery.to}</b></> : `Lv ${r.mastery.to}`}{r.mastery.weight !== 1 && ` (${r.mastery.weight}× in this mode)`}</span>
          <span className="cl-lines">{r.mastery.lines.map((l) => <span key={l.label}>{l.label} <b className="plus">+{l.xp}</b></span>)}</span>
          {r.mastery.auto.map((a) => <span key={a.id} className="rw-mastery">Unlocked: {a.name}</span>)}
          {r.mastery.pending > 0 && <span className="rw-pend">{r.mastery.pending} reward{r.mastery.pending > 1 ? 's' : ''} to claim on the Mastery track</span>}
        </div>
      )}
    </div>
  );
}

/** How many Modules could be upgraded right now. */
export function upgradeReady(c: Collection | undefined, dust: number): number {
  return Object.keys(c ?? {}).filter((id) => {
    const p = progressOf(c, id);
    if (p.tier >= MAX_TIER) return false;
    const n = FINISHES[p.tier + 1];
    return p.bits >= n.bits && dust >= n.dust;
  }).length;
}
