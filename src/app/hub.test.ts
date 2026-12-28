import { describe, expect, it } from 'vitest';
import {
  MAX_TURNS, PRESETS, abortStakes, answerOverclock, canOverclock, createMatch, disconnect, isOverclocked, overclock, replayFinal,
  newReplayLog, resolveTurn, type MatchState,
} from '../engine';
import { TIERS, applyShards, botFor, floorFor, matchRating, newLadder, rollSeason, rootPosition, seasonAt, tierOf, updateMmr } from './ladder';
import { FINISHES, FORK_COST, MAX_TIER, applyKernelMatch, fork, forkPool, kernelLevel, masteryLevel, reroll, upgrade, type Purse } from './kernel';
import { breachNodes, nodeOpen, parsePort, portCode } from './modes';
import { newProfile } from './profile';
import { settleMatch } from './settle';

const L = { rig: 'striker' as const, neutrals: PRESETS.striker };
const A = { rig: 'aegis' as const, neutrals: PRESETS.aegis };
const pass = (s: MatchState) => resolveTurn(s, { p1: [], p2: [] }).state;

describe('stakes: final-turn double, Overclock up to 8x, Abort at reduced stakes', () => {
  it('the final turn doubles the stakes once, and it is not an Overclock', () => {
    let s = createMatch(7, L, A);
    while (s.turn < MAX_TURNS) s = pass(s);
    expect(s.stakes).toBe(2);
    expect(s.finalDoubled).toBe(true);
    expect(isOverclocked(s)).toBe(false);
    expect(abortStakes(s)).toBe(1);
  });
  it('two Overclocks and the final double reach 8x, and no further', () => {
    let s = createMatch(7, L, A);
    s = answerOverclock(overclock(s, 'p1'), true);
    s = answerOverclock(overclock(s, 'p2'), true);
    expect(s.stakes).toBe(4);
    while (s.turn < MAX_TURNS) s = pass(s);
    expect(s.stakes).toBe(8);
    expect(canOverclock(s, 'p1')).toBe(false);
    expect(disconnect(s, 'p1').result).toMatchObject({ winner: 'p2', reason: 'disconnect', stakes: 4 });
  });
  it('custom rules: no Overclock, no final double, bonus hand and Bandwidth', () => {
    let s = createMatch(7, L, A, undefined, { overclock: false, finalDouble: false, handBonus: 2, bandwidthBonus: 1 });
    expect(canOverclock(s, 'p1')).toBe(false);
    expect(s.players.p1.hand.length).toBe(7);
    expect(s.players.p1.bandwidth).toBe(2);
    while (s.turn < MAX_TURNS) s = pass(s);
    expect(s.stakes).toBe(1);
    expect(s.players.p2.bandwidth).toBe(MAX_TURNS + 1);
  });
  it('replays rebuild matches played under custom rules', () => {
    const rules = { handBonus: 1, bandwidthBonus: 2 };
    const log = newReplayLog(99, L, A, rules);
    log.actions.push({ t: 'turn', p1: [], p2: [] });
    expect(replayFinal(log).players.p1.bandwidth).toBe(createMatch(99, L, A, undefined, rules).players.p1.bandwidth + 1);
  });
});

describe('Pulse Ladder', () => {
  it('12 tiers cover ranks 1-100 without gaps', () => {
    expect(TIERS).toHaveLength(12);
    for (let r = 1; r <= 100; r++) expect(tierOf(r).from).toBeLessThanOrEqual(r);
    expect(tierOf(1).name).toBe('Node'); expect(tierOf(9).name).toBe('Relay'); expect(tierOf(55).name).toBe('Daemon'); expect(tierOf(100).name).toBe('Root');
  });
  it('10 Clock-Shards per rank; tier floors from Packet up', () => {
    let l = applyShards(newLadder(1), 25);
    expect([l.rank, l.shards]).toEqual([3, 5]);
    l = applyShards(l, -8);
    expect([l.rank, l.shards]).toEqual([2, 7]);
    l = applyShards({ ...newLadder(1), rank: 21, shards: 2 }, -40);
    expect([l.rank, l.shards]).toEqual([20, 0]);
    expect(floorFor(7)).toBe(1);
  });
  it('Root: points above rank 100, never drops out; lower position is better', () => {
    let l = applyShards({ ...newLadder(1), rank: 99, shards: 8 }, 6);
    expect([l.rank, l.root]).toEqual([100, 4]);
    l = applyShards(l, -16);
    expect([l.rank, l.root]).toEqual([100, 0]);
    expect(rootPosition(80)).toBeLessThan(rootPosition(8));
  });
  it('seasons alternate 5 and 4 weeks; rollover pays the peak tier and drops 8 ranks', () => {
    const s1 = seasonAt(new Date(2026, 11, 27)), s2 = seasonAt(new Date(2027, 1, 10));
    expect([s1.id, s1.weeks, s2.id, s2.weeks]).toEqual([1, 5, 2, 4]);
    expect(s1.start.getDate()).toBe(27); // Season 1 starts on launch day, 27 December 2026
    const { ladder, payout } = rollSeason({ ...newLadder(1), rank: 34, peak: 41, played: 12 }, new Date(2027, 1, 10));
    expect(payout).toBe(TIERS.find((t) => t.id === 'proxy')!.payout);
    expect([ladder.season, ladder.rank, ladder.played]).toEqual([2, 26, 0]);
    expect(rollSeason(ladder, new Date(2027, 1, 12)).payout).toBe(0);
  });
  it('a ladder saved under the old calendar (season 2) becomes season 1, keeping its rank, with no payout', () => {
    const old = { ...newLadder(2), rank: 19, peak: 22, played: 9, history: [{ season: 1, peak: 30, tier: 'Proxy', cred: 100 }] };
    const r = rollSeason(old, new Date(2026, 11, 27));
    expect(r.payout).toBe(0);
    expect([r.ladder.season, r.ladder.rank, r.ladder.peak, r.ladder.played, r.ladder.history]).toEqual([1, 19, 22, 9, []]);
  });
  it('MMR moves toward results; matchmaking blends MMR with the KL bracket', () => {
    expect(updateMmr(1000, 1000, 1)).toBe(1012);
    expect(updateMmr(1000, 1000, 0)).toBe(988);
    expect(matchRating(1000, 400)).toBeGreaterThan(matchRating(1000, 0));
    expect(botFor(1350).samples).toBeGreaterThan(botFor(900).samples);
    expect(botFor(1300).noise).toBe(0);
  });
});

describe('Kernel Level, Fork and Mastery (cosmetic only)', () => {
  const purse = (dust: number, bits: number, tier = 0): Purse => ({ dust, collection: { 'edge-blade': { tier, bits } } });
  it('upgrades spend Sync-Bits and Flux-Dust and raise KL', () => {
    const r = upgrade(purse(25, 5), 'edge-blade');
    expect(r.ok).toBe(true);
    expect(r.purse.collection['edge-blade']).toMatchObject({ tier: 1, bits: 0 });
    expect(kernelLevel(r.purse.collection)).toBe(FINISHES[1].kl);
    expect(upgrade(purse(0, 5), 'edge-blade').ok).toBe(false);
  });
  it('Forks roll an unowned look from the pool, deterministically; Fork frames and unlocks widen the pool', () => {
    const ctx = { seed: 7 };
    expect(fork(purse(999, 99, MAX_TIER - 1), 'edge-blade', ctx).ok).toBe(false);
    const r = fork(purse(999, 99, MAX_TIER), 'edge-blade', ctx);
    expect(r.ok).toBe(true);
    expect(r.key).toBe(fork(purse(999, 99, MAX_TIER), 'edge-blade', ctx).key);
    expect(forkPool(ctx)).toContain(r.key);
    expect(r.purse.collection['edge-blade'].forks).toEqual([r.key]);
    expect(kernelLevel(r.purse.collection) - kernelLevel(purse(0, 0, MAX_TIER).collection)).toBe(FORK_COST.kl);
    const r2 = fork({ ...r.purse, dust: 999, collection: { 'edge-blade': { ...r.purse.collection['edge-blade'], bits: 99 } } }, 'edge-blade', ctx);
    expect(r2.key).not.toBe(r.key);
    expect(forkPool(ctx).some((k) => k.startsWith('chrome:'))).toBe(false);
    expect(forkPool({ seed: 7, owned: { 'fork-chrome': 1 } }).some((k) => k.startsWith('chrome:'))).toBe(true);
    expect(forkPool({ seed: 7, unlocks: ['fork.halftone-crimson'] }).some((k) => k.startsWith('halftone-crimson:'))).toBe(true);
    expect(forkPool({ seed: 7, owned: { 'fork-chrome': 1, 'fork-obsidian': 1 }, unlocks: ['fork.halftone-crimson'] }).some((k) => k.includes('prism-foil') || k.includes('gold-lightning'))).toBe(false);
  });
  it('Reroll Coins swap the newest roll; universal Sync-Bits top up a Module', () => {
    const ctx = { seed: 3 };
    const f = fork(purse(999, 99, MAX_TIER), 'edge-blade', ctx);
    expect(reroll(f.purse, 'edge-blade', ctx).ok).toBe(false);
    const r = reroll({ ...f.purse, rerolls: 2 }, 'edge-blade', ctx);
    expect(r.ok).toBe(true);
    expect(r.purse.rerolls).toBe(1);
    expect(r.purse.collection['edge-blade'].forks).toEqual([r.key]);
    expect(r.key).not.toBe(f.key);
    const u = upgrade({ dust: 25, ubits: 4, collection: { 'edge-blade': { tier: 0, bits: 1 } } }, 'edge-blade');
    expect(u.ok).toBe(true);
    expect(u.purse.ubits).toBe(0);
    expect(upgrade({ dust: 25, ubits: 3, collection: { 'edge-blade': { tier: 0, bits: 1 } } }, 'edge-blade').ok).toBe(false);
  });
  it('matches give Sync-Bits to the Modules played and pay Mastery levels', () => {
    let p: Purse = { dust: 0, collection: {} };
    for (let i = 0; i < 4; i++) p = applyKernelMatch(p, ['edge-blade', 'arc-blade', 'not-a-card'], true, 10).purse;
    expect(p.collection['edge-blade'].bits).toBe(8);
    expect(p.collection['not-a-card']).toBeUndefined();
    expect(masteryLevel(p.collection['edge-blade'].mxp)).toBe(1);
    expect(p.dust).toBe(40 + 2 * 20);
  });
});

describe('Battle Hub modes', () => {
  it('Breach: six weekly nodes, the same for everyone, unlocking in order', () => {
    const a = breachNodes(new Date(2026, 11, 21)), b = breachNodes(new Date(2026, 11, 24));
    expect(a).toHaveLength(6);
    expect(a.map((n) => n.id)).toEqual(b.map((n) => n.id));
    expect(a[5].bounty.cred).toBeGreaterThan(a[0].bounty.cred);
    expect(nodeOpen(a, { week: '', cleared: [] }, 1)).toBe(false);
    expect(nodeOpen(a, { week: '', cleared: [a[0].id] }, 1)).toBe(true);
  });
  it('Port Direct codes round-trip rules, Rival, strength and seed', () => {
    const setup = { rules: { overclock: false, handBonus: 2, bandwidthBonus: 1 }, rival: 'chrono' as const, strength: 3, seed: 0xdeadbeef };
    const code = portCode(setup);
    expect(code).toMatch(/^PD-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{2}$/);
    expect(parsePort(code)).toEqual(setup);
    expect(parsePort(code.toLowerCase().replace(/-/g, ' '))).toEqual(setup);
    expect(parsePort('PD-BAD')).toBeNull();
  });
});

describe('settling a match', () => {
  const base = () => newProfile('Neo', 'Volt', 'striker');
  const res = (winner: 'p1' | 'p2', stakes: number, reason: 'score' | 'disconnect' = 'score') =>
    ({ winner, reason, stakes, scores: { p1: 10, p2: 5 }, tiles: { p1: 5, p2: 4 } }) as const;
  const ctx = (mode: 'ladder' | 'sandbox' | 'breach' | 'port', r: ReturnType<typeof res>, extra = {}) => {
    const p = base(); const l = p.loadouts[0];
    const log = newReplayLog(1, l, A);
    const s = createMatch(1, l, A);
    log.actions.push({ t: 'turn', p1: [{ cardUid: s.players.p1.hand[0].uid, tile: 5 }], p2: [] });
    return { p, x: { mode, result: { ...r }, loadout: l, rival: 'aegis' as const, rivalRating: 1000, fuses: 0, log, ...extra } };
  };
  const now = new Date(2026, 11, 21);
  it('a ranked win: Shards by stakes, MMR up, Cred, Dust, Sync-Bits to the Module played', () => {
    const { p, x } = ctx('ladder', res('p1', 4));
    const { profile, report } = settleMatch(p, x, now);
    expect(report.shards?.delta).toBe(4);
    expect(profile.ladder).toMatchObject({ rank: 1, shards: 4, played: 1 });
    expect(profile.ladder!.mmr).toBeGreaterThan(1000);
    expect(profile.cred).toBe(p.cred + report.credTotal);
    expect(report.dust).toBe(30);
    expect(Object.values(report.kernel.bits)).toEqual([2]);
    expect(profile.history[0]).toMatchObject({ mode: 'ladder', shards: 4 });
  });
  it('records the Rival\'s RAIL-BEAM in the fuse watch', () => {
    const tel = { fuses: { p1: 0, p2: 1 }, fused: { p1: [], p2: ['rail-beam'] }, rewinds: { p1: 0, p2: 0 }, stasis: { p1: 0, p2: 0 }, detonations: { p1: 0, p2: 0 } };
    const { p, x } = ctx('ladder', res('p2', 1), { tel });
    const a = settleMatch(p, x, now).profile;
    expect(a.fuseStats).toEqual({ 'aegis:rail-beam': { n: 1, won: 1 } });
  });
  it('Port Direct pays no Cred, Dust or Shards and advances only Port Direct missions', () => {
    const { p, x } = ctx('port', res('p1', 8));
    const { profile, report } = settleMatch(p, x, now);
    expect([report.credTotal, report.dust, report.shards]).toEqual([0, 0, undefined]);
    const moved = Object.entries(profile.missions?.progress ?? {}).filter(([, n]) => n > 0).map(([id]) => id);
    expect(moved.length).toBeGreaterThan(0);
    expect(moved.every((id) => /^[dw]-port-/.test(id))).toBe(true);
  });
  it('Breach pays the node bounty once per week', () => {
    const node = breachNodes(now)[0];
    const { p, x } = ctx('breach', res('p1', 1), { node });
    const a = settleMatch(p, x, now);
    expect(a.report.breach?.firstClear).toBe(true);
    expect(a.report.credTotal).toBe(node.bounty.cred);
    const b = settleMatch(a.profile, x, now);
    expect(b.report.breach?.firstClear).toBe(false);
    expect(b.report.credTotal).toBe(0);
  });
});
