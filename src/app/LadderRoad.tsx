// ─── Pulse Ladder road: climb animation after a rank-up, and rank rewards to claim ───
import { Fragment, useEffect, useRef, useState } from 'react';
import { audio } from './audio';
import { Bot } from './Bot';
import { Portal } from './Fx';
import { LadderInfo } from './BattleHub';
import { MAX_RANK, SHARDS_PER_RANK, TIERS, daysLeft, newLadder, rankLabel, seasonAt, tierOf } from './ladder';
import { looksFor, type Profile } from './profile';
import { CUR_ICON, claimAllRanks, claimRank, claimableRanks, isTierStart, rankRewards, rankState, rewardLabel, sumRewards, type RankReward } from './rankRewards';
import { RankBadge, ShardBar } from './Rewards';

export interface LadderJump { from: number; to: number }

function RewardChip({ r }: { r: RankReward }) {
  return r.kind === 'title'
    ? <span className="rr-chip title"><i aria-hidden="true">❝</i>{r.name}</span>
    : <span className={`rr-chip c-${r.kind}`}><i aria-hidden="true">{CUR_ICON[r.kind]}</i>{r.amount}</span>;
}

/** Claim celebration: rewards fly in one by one. Tap to dismiss. */
function RankBurst({ rewards, ranks, onDone }: { rewards: RankReward[]; ranks: number[]; onDone: () => void }) {
  useEffect(() => { audio.sfx('fuse'); const t = setTimeout(onDone, 3600); return () => clearTimeout(t); }, [onDone]);
  const list = sumRewards(rewards);
  return (
    <div className="unlockburst rankburst" role="status" aria-live="polite" onClick={onDone}>
      <div className="ub-rays" aria-hidden="true" />
      <div className="ub-card">
        <span className="ub-kick">{ranks.length > 1 ? `${ranks.length} ranks claimed` : `Rank ${ranks[0]} claimed`}</span>
        {list.map((r, i) => <span key={i} className="ub-item" style={{ animationDelay: `${0.15 + i * 0.14}s` }}><RewardChip r={r} /><b>{rewardLabel(r)}</b></span>)}
        <span className="rb-coins" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ['--i' as string]: i }} />)}</span>
      </div>
    </div>
  );
}

export function LadderRoad({ profile, save, jump, onClose }: { profile: Profile; save: (p: Profile) => void; jump?: LadderJump | null; onClose: () => void }) {
  const ladder = profile.ladder ?? newLadder(seasonAt(new Date()).id);
  const season = seasonAt(new Date());
  const climbing = !!jump && jump.to > jump.from;
  const [at, setAt] = useState(climbing ? jump!.from : ladder.rank);
  const [banner, setBanner] = useState(false);
  const [burst, setBurst] = useState<{ rewards: RankReward[]; ranks: number[] } | null>(null);
  const [info, setInfo] = useState(false);
  const road = useRef<HTMLOListElement>(null);
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ready = claimableRanks(ladder);
  const looks = looksFor(profile, profile.botRig);

  const focus = (rank: number, smooth: boolean) => {
    road.current?.querySelector<HTMLElement>(`#rr-${rank}`)?.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
  };
  useEffect(() => { focus(at, false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The climb: one rank at a time, then the rank-up banner.
  useEffect(() => {
    if (!climbing) return;
    if (reduced) { setAt(jump!.to); setBanner(true); return; }
    const timers: number[] = [];
    const steps = jump!.to - jump!.from;
    const gap = Math.max(260, Math.min(520, 2400 / steps));
    for (let k = 1; k <= steps; k++) {
      timers.push(window.setTimeout(() => { setAt(jump!.from + k); focus(jump!.from + k, true); audio.sfx(k === steps ? 'win' : 'tick'); }, 700 + k * gap));
    }
    timers.push(window.setTimeout(() => { setBanner(true); audio.sfx('fuse'); }, 700 + steps * gap + 300));
    return () => timers.forEach(clearTimeout);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(false), 2600); return () => clearTimeout(t); }, [banner]);

  const claimOne = (rank: number) => {
    const r = claimRank(profile, rank);
    if (!r.ok) return;
    save(r.profile); setBurst({ rewards: r.rewards, ranks: [rank] });
  };
  const claimAll = () => {
    const r = claimAllRanks(profile);
    if (!r.ranks.length) return;
    save(r.profile); setBurst({ rewards: r.rewards, ranks: r.ranks });
  };

  // Show the road up to the next tier start past your peak (at least rank 20), top to bottom.
  const nextTier = TIERS.find((t) => t.from > Math.max(ladder.peak, at)) ?? TIERS[TIERS.length - 1];
  const top = Math.min(MAX_RANK, Math.max(20, nextTier.from + 4));
  const ranks = Array.from({ length: top }, (_, i) => top - i);
  const tAt = tierOf(at);
  return (
    <Portal><div className="ladderroad" role="dialog" aria-modal="true" aria-labelledby="lr-title" style={{ ['--tc' as string]: tAt.color }}>
      <header className="lr-head">
        <RankBadge l={{ rank: at, root: ladder.root }} size={46} />
        <div>
          <span className="p-kicker">Pulse Ladder · Season {season.id} · {daysLeft(season, new Date())}d left</span>
          <h2 id="lr-title">{rankLabel({ rank: at, root: ladder.root })}</h2>
          <ShardBar l={at === ladder.rank ? ladder : { rank: at, shards: 0, root: 0 }} />
        </div>
        <button className="ghostbtn" id="lr-info" onClick={() => setInfo(true)}>Tiers</button>
        <button className="iconbtn" id="lr-close" aria-label="Close" onClick={onClose}>✕</button>
      </header>

      <ol className="lr-road" ref={road} aria-label="Ranks and rewards">
        {ranks.map((r) => {
          const t = tierOf(r);
          const st = rankState(ladder, r);
          const here = r === at;
          const climbed = climbing && r > jump!.from && r <= at;
          const rw = rankRewards(r);
          return (
            <Fragment key={r}>
              {(r === t.to || r === top) && <li className="lr-tier" style={{ ['--tc' as string]: t.color }}><i />{t.name}<small>{t.from === t.to ? `Rank ${t.from}` : `Ranks ${t.from}–${t.to}`} · season +{t.payout} Cred</small></li>}
              <li id={`rr-${r}`} className={`lr-row ${st} ${here ? 'here' : ''} ${climbed ? 'lit' : ''} ${isTierStart(r) ? 'tier' : ''}`} style={{ ['--tc' as string]: t.color }}>
                <span className="lr-act">
                  {st === 'claimed' && <span className="lr-done" aria-label="Claimed">✓</span>}
                  {st === 'ready' && <button className="primary lr-claim" id={`rr-claim-${r}`} onClick={() => claimOne(r)} disabled={climbing && r > at}>Claim</button>}
                  {st === 'past' && r > 1 && <small className="dim">Last season</small>}
                </span>
                <span className="lr-node">
                  {here ? <span className="lr-me" key={`me${at}`}><Bot rig={profile.botRig} mood={banner ? 'hype' : 'happy'} size={60} pose="stand" skin={looks.skin} palette={looks.palette} visor={looks.visor} /></span> : <b>{r}</b>}
                  {here && <em className="lr-num">{r}</em>}
                </span>
                <span className="lr-rw">{rw.map((x, i) => <RewardChip key={i} r={x} />)}</span>
              </li>
            </Fragment>
          );
        })}
      </ol>

      <footer className="lr-foot">
        <span className="dim small">{ladder.rank >= MAX_RANK ? `${ladder.root} Root points` : `${SHARDS_PER_RANK - ladder.shards} Clock-Shards to rank ${ladder.rank + 1}`}</span>
        {ready.length > 0
          ? <button className="primary" id="lr-claim-all" onClick={claimAll}>Claim {ready.length} rank reward{ready.length > 1 ? 's' : ''}</button>
          : <button className="primary" onClick={onClose}>Back to the hub</button>}
      </footer>

      {banner && (
        <div className="lr-banner" role="status" aria-live="polite" onClick={() => setBanner(false)}>
          <span className="lrb-rays" aria-hidden="true" />
          <RankBadge l={{ rank: at, root: ladder.root }} size={110} />
          <b>Rank up!</b>
          <span>{rankLabel({ rank: at, root: ladder.root })}</span>
          {ready.length > 0 && <small>{ready.length} reward{ready.length > 1 ? 's' : ''} to claim</small>}
        </div>
      )}
      {burst && <RankBurst rewards={burst.rewards} ranks={burst.ranks} onDone={() => setBurst(null)} />}
      {info && <LadderInfo ladder={ladder} onClose={() => setInfo(false)} />}
    </div></Portal>
  );
}
