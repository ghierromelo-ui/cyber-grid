// ─── Pulse Ladder rank rewards: something to claim at every rank you reach ───
// Each rank from 2 to 100 pays once per season, the first time you reach it.
// Tier starts pay the most and unlock that tier's title. Rewards are Cred,
// upgrade fuel and cosmetics only. Ranks you start a season on (after the
// season drop) were already paid last season, so they are not paid again.
import { MAX_RANK, TIERS, newLadder, seasonAt, tierOf, type LadderState } from './ladder';
import type { Profile, Wear } from './profile';

export type RankCurrency = 'cred' | 'fluxDust' | 'syncBitsUniversal' | 'forkRerollCoins';
export type RankReward = { kind: RankCurrency; amount: number } | { kind: 'title'; id: string; name: string };

/** Title unlocked at the first rank of each tier (Relay and up). */
export const TIER_TITLES: Record<string, string> = {
  relay: 'Relay Runner', packet: 'Packet Sniffer', bus: 'Bus Rider', cache: 'Cache Keeper', proxy: 'Proxy Phantom', daemon: 'Daemon Hunter',
  kernel: 'Kernel Breaker', overlord: 'Grid Overlord', singularity: 'Singularity Seeker', apex: 'Apex Operator', root: 'Root Access',
};
export const tierTitleId = (tier: string) => `title.ladder-${tier}`;
export const LADDER_TITLES: Record<string, string> = Object.fromEntries(Object.entries(TIER_TITLES).map(([t, n]) => [tierTitleId(t), n]));

export function rankRewards(rank: number): RankReward[] {
  if (rank < 2 || rank > MAX_RANK) return [];
  const t = tierOf(rank);
  if (t.from === rank && TIER_TITLES[t.id]) {
    return [{ kind: 'title', id: tierTitleId(t.id), name: TIER_TITLES[t.id] }, { kind: 'cred', amount: 40 + Math.round(t.payout / 4) }, { kind: 'fluxDust', amount: 100 }];
  }
  if (rank % 10 === 7) return [{ kind: 'forkRerollCoins', amount: 1 }];
  if (rank % 5 === 0) return [{ kind: 'fluxDust', amount: 60 }];
  switch (rank % 3) {
    case 0: return [{ kind: 'syncBitsUniversal', amount: 10 }];
    case 1: return [{ kind: 'cred', amount: 20 }];
    default: return [{ kind: 'fluxDust', amount: 30 }];
  }
}
export const isTierStart = (rank: number) => TIERS.some((t) => t.from === rank && rank > 1);

const ladderOf = (p: Profile) => p.ladder ?? newLadder(seasonAt(new Date()).id);
/** Ranks reached this season whose reward has not been claimed yet. */
export function claimableRanks(l: LadderState): number[] {
  const out: number[] = [];
  for (let r = Math.max(2, (l.claimFrom ?? 1) + 1); r <= l.peak; r++) if (!l.claimed?.includes(r)) out.push(r);
  return out;
}
export const rankState = (l: LadderState, rank: number): 'claimed' | 'ready' | 'locked' | 'past' =>
  l.claimed?.includes(rank) ? 'claimed' : rank <= (l.claimFrom ?? 1) ? 'past' : rank <= l.peak ? 'ready' : 'locked';

function pay(p: Profile, r: RankReward): Profile {
  if (r.kind === 'title') {
    if (p.unlocks?.includes(r.id)) return p;
    const wear: Wear = { ...(p.wear ?? {}) };
    if (!wear.title) wear.title = r.id;
    return { ...p, unlocks: [...(p.unlocks ?? []), r.id], wear };
  }
  if (r.kind === 'cred') return { ...p, cred: p.cred + r.amount };
  return { ...p, [r.kind]: ((p[r.kind] as number | undefined) ?? 0) + r.amount };
}
/** Claim one reached rank's reward, once per season. */
export function claimRank(p: Profile, rank: number): { profile: Profile; ok: boolean; rewards: RankReward[] } {
  const l = ladderOf(p);
  if (!claimableRanks(l).includes(rank)) return { profile: p, ok: false, rewards: [] };
  const rewards = rankRewards(rank);
  const next = rewards.reduce(pay, p);
  return { profile: { ...next, ladder: { ...l, claimed: [...(l.claimed ?? []), rank].sort((a, b) => a - b) } }, ok: true, rewards };
}
export function claimAllRanks(p: Profile): { profile: Profile; rewards: RankReward[]; ranks: number[] } {
  const ranks = claimableRanks(ladderOf(p));
  const rewards: RankReward[] = [];
  for (const r of ranks) { const c = claimRank(p, r); p = c.profile; rewards.push(...c.rewards); }
  return { profile: p, rewards, ranks };
}
/** Merge rewards of the same currency for a summary line. */
export function sumRewards(list: RankReward[]): RankReward[] {
  const out: RankReward[] = [];
  for (const r of list) {
    if (r.kind === 'title') { out.push(r); continue; }
    const f = out.find((x) => x.kind === r.kind);
    if (f && f.kind !== 'title') f.amount += r.amount; else out.push({ ...r });
  }
  return out;
}
export const CUR_LABEL: Record<RankCurrency, string> = { cred: 'Cred', fluxDust: 'Flux-Dust', syncBitsUniversal: 'Universal Sync-Bits', forkRerollCoins: 'Reroll Coin' };
export const CUR_ICON: Record<RankCurrency, string> = { cred: '◆', fluxDust: '✦', syncBitsUniversal: '⬡', forkRerollCoins: '⟳' };
export const rewardLabel = (r: RankReward) => r.kind === 'title' ? `Title: ${r.name}` : `${r.amount} ${CUR_LABEL[r.kind]}${r.kind === 'forkRerollCoins' && r.amount > 1 ? 's' : ''}`;
