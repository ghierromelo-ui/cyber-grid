import { describe, expect, it } from 'vitest';
import { applyShards, newLadder, rollSeason } from './ladder';
import { claimAllRanks, claimRank, claimableRanks, rankRewards, tierTitleId } from './rankRewards';
import { newProfile, type Profile } from './profile';

const fresh = (): Profile & { ladder: ReturnType<typeof newLadder> } => ({ ...newProfile('Tester', 'Volt', 'striker'), ladder: newLadder(1) });

describe('Pulse Ladder rank rewards', () => {
  it('every rank from 2 to 100 pays something; tier starts unlock a title', () => {
    for (let r = 2; r <= 100; r++) expect(rankRewards(r).length).toBeGreaterThan(0);
    expect(rankRewards(1)).toEqual([]);
    expect(rankRewards(10)[0]).toEqual({ kind: 'title', id: tierTitleId('packet'), name: 'Packet Sniffer' });
    for (let r = 2; r <= 100; r++) for (const x of rankRewards(r)) expect(['cred', 'fluxDust', 'syncBitsUniversal', 'forkRerollCoins', 'title']).toContain(x.kind);
  });
  it('ranks are claimed by the player, once each per season', () => {
    let p = fresh();
    p = { ...p, ladder: applyShards(p.ladder, 35) }; // rank 4
    expect(claimableRanks(p.ladder)).toEqual([2, 3, 4]);
    const cred = p.cred;
    const a = claimRank(p, 4);
    expect(a.ok).toBe(true);
    expect(a.profile.cred).toBe(cred + 20);
    expect(claimRank(a.profile, 4).ok).toBe(false);
    expect(claimRank(a.profile, 5).ok).toBe(false);
    const all = claimAllRanks(a.profile);
    expect(all.ranks).toEqual([2, 3]);
    expect(claimableRanks(all.profile.ladder!)).toEqual([]);
  });
  it('dropping and climbing back does not pay twice; a new season does not pay the ranks you start on', () => {
    let p = fresh();
    p = { ...p, ladder: applyShards(p.ladder, 60) }; // rank 7
    p = { ...p, ladder: claimAllRanks(p).profile.ladder! };
    p = { ...p, ladder: applyShards(applyShards(p.ladder!, -20), 20) };
    expect(claimableRanks(p.ladder!)).toEqual([]);
    const next = rollSeason({ ...p.ladder!, played: 3 }, new Date(2027, 5, 1)).ladder;
    expect(next.rank).toBe(1);
    const p2 = { ...p, ladder: applyShards({ ...p.ladder!, rank: 20, peak: 20, played: 3 }, 0) };
    const rolled = rollSeason(p2.ladder, new Date(2027, 5, 1)).ladder;
    expect(rolled.rank).toBe(12);
    expect(claimableRanks(rolled)).toEqual([]);
    expect(claimableRanks(applyShards(rolled, 10))).toEqual([13]);
  });
  it('a tier title is equipped if no title is worn', () => {
    let p = { ...fresh() };
    p = { ...p, ladder: applyShards(p.ladder, 40) }; // rank 5, Relay
    const r = claimRank(p, 5).profile;
    expect(r.unlocks).toContain(tierTitleId('relay'));
    expect(r.wear?.title).toBe(tierTitleId('relay'));
  });
});
