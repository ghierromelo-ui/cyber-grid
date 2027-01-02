// ─── Settle a finished match: every reward, per Battle Hub mode ──────────────
import { deckList, type MatchResult, type PlayerId, type ReplayLog, type RigId, type Telemetry } from '../engine';
import { tallyFuses } from './fuseWatch';
import { credFor, dustFor, shardsFor, summarise, type CredLine } from './economy';
import { applyKernelMatch, kernelLevel, type KernelGain } from './kernel';
import { applyShards, rollSeason, updateMmr, type LadderState } from './ladder';
import { isOffMeta, masteryBoost } from './missions';
import { freshBreach, type BreachNode, type ModeId } from './modes';
import { recordMatch, type Profile, type SavedLoadout } from './profile';
import { addXp, matchXp, overclockTurnWins, pendingLevels, trackFor, withDamage, type RewardDef, type XpLine } from './mastery';

export interface MatchContext {
  mode: ModeId;
  result: MatchResult;
  loadout: SavedLoadout;
  rival: RigId;
  /** Rating of the Rival bot (MMR update). */
  rivalRating: number;
  fuses: number;
  log?: ReplayLog;
  tel?: Telemetry;
  node?: BreachNode;
  /** Modules you played, when they can't be read from `log` as seat p1 (PvP guest). */
  played?: string[];
}
export interface Report {
  mode: ModeId;
  cred: CredLine[];
  credTotal: number;
  shards?: { delta: number; before: LadderState; after: LadderState };
  mmr?: { before: number; after: number };
  dust: number;
  kernel: KernelGain;
  kl: { before: number; after: number };
  breach?: { node: BreachNode; firstClear: boolean; won: boolean };
  season?: { payout: number; tier: string };
  /** Rig Mastery Telemetry XP for the Rig you played. */
  mastery?: { rig: RigId; xp: number; weight: number; lines: XpLine[]; from: number; to: number; pending: number; auto: RewardDef[] };
}

/** A stable key for one match, so settling it twice (reconnect, reload) pays once. */
export const matchKey = (x: Pick<MatchContext, 'log' | 'result'>) =>
  x.log ? `${x.log.seed}:${x.log.actions.length}:${x.result.scores.p1}-${x.result.scores.p2}` : undefined;
const SETTLED_KEPT = 30;

/** Modules you played this match, read from the replay log (cards are numbered in deck-list order). */
export function playedModules(log: ReplayLog | undefined, seat: PlayerId = 'p1'): string[] {
  if (!log) return [];
  const list = deckList(log[seat]);
  return log.actions.flatMap((a) => (a.t === 'turn' ? a[seat].map((pl) => list[Number(pl.cardUid.replace(/^p[12]c/, ''))]).filter(Boolean) : []));
}

/** Season rollover on its own (opening the hub): pays the finished season. */
export function withSeason(p: Profile, now = new Date()): { profile: Profile; payout: number; tier?: string } {
  const r = rollSeason(p.ladder, now);
  if (r.ladder === p.ladder) return { profile: p, payout: 0 };
  return { profile: { ...p, ladder: r.ladder, cred: p.cred + r.payout }, payout: r.payout, tier: r.ended?.tier };
}

export function settleMatch(p0: Profile, x: MatchContext, now = new Date()): { profile: Profile; report: Report } {
  const key = matchKey(x);
  if (key && p0.settled?.includes(key)) {
    // Already paid: report what it would have paid, change nothing.
    const { report } = settleMatch({ ...p0, settled: [] }, x, now);
    return { profile: p0, report };
  }
  const season = withSeason(p0, now);
  let p = season.profile;
  const r = x.result;
  const won = r.winner === 'p1';
  const outcome = won ? 'win' : r.winner === 'p2' ? 'loss' : 'draw';

  // Cred (never negative)
  const c = credFor(r, 'p1', p.stats.streak, x.mode);
  const cred = [...c.lines];
  // Breach: bounty for the first clear of a node this week
  let breach: Report['breach'];
  let bountyBits = 0, bountyDust = 0;
  if (x.mode === 'breach' && x.node) {
    const b = freshBreach(p.breach, now);
    const firstClear = won && !b.cleared.includes(x.node.id);
    if (firstClear) {
      cred.push({ label: `${x.node.name} bounty`, amount: x.node.bounty.cred });
      bountyBits = x.node.bounty.bits; bountyDust = x.node.bounty.dust;
      p = { ...p, breach: { ...b, cleared: [...b.cleared, x.node.id] } };
    } else p = { ...p, breach: b };
    breach = { node: x.node, firstClear, won };
  }

  // Clock-Shards and MMR (Ladder)
  let shards: Report['shards'], mmr: Report['mmr'];
  if (x.mode === 'ladder' && p.ladder) {
    const delta = shardsFor(r, 'p1', x.mode);
    const after = applyShards(p.ladder, delta);
    const m = updateMmr(p.ladder.mmr, x.rivalRating, won ? 1 : r.winner === 'draw' ? 0.5 : 0);
    shards = { delta, before: p.ladder, after: { ...after, mmr: m } };
    mmr = { before: p.ladder.mmr, after: m };
    p = { ...p, ladder: { ...after, mmr: m, played: after.played + 1 } };
  }

  // Kernel: Sync-Bits, Flux-Dust, Mastery
  const klBefore = kernelLevel(p.collection);
  const dust = dustFor(r, 'p1', x.mode) + bountyDust;
  const k = applyKernelMatch({ dust: p.fluxDust ?? 0, collection: p.collection ?? {} }, (x.played ?? playedModules(x.log)), won, dust, 1 + bountyBits);
  if (k.gain.cred) cred.push({ label: 'Mastery rewards', amount: k.gain.cred });
  p = { ...p, fluxDust: k.purse.dust, collection: k.purse.collection };

  // Rig Mastery: Telemetry XP and the Live Damage Counter
  let mastery: Report['mastery'];
  const track = trackFor(x.loadout.rig);
  if (track) {
    const finished = !(r.reason === 'disconnect' && r.winner !== 'p1');
    const xp = matchXp(track, {
      mode: x.mode, won, finished, streakBefore: p0.stats.streak, fuses: x.fuses,
      passive: x.tel?.passive?.p1, ocTurns: overclockTurnWins(x.log, track.surges.overclockTurn.tags),
      // Registry tracks: anti-AFK needs turns and Modules played; Overclock wins earn a bonus.
      turnsPlayed: x.log ? x.log.actions.filter((a) => a.t === 'turn').length : r.reason === 'score' ? 6 : 0,
      modulesPlayed: (x.played ?? playedModules(x.log)).length,
      overclockWon: won && (r.overclock ?? 1) > 1,
    });
    const boost = masteryBoost(now, track.rig);
    if (boost > 1 && xp.total > 0) {
      const extra = Math.round(xp.total * (boost - 1));
      xp.lines = [...xp.lines, { label: `Event bonus (${boost}x)`, xp: extra } as XpLine];
      xp.total += extra;
    }
    const up = addXp(p, track.rig, xp.total);
    p = up.profile;
    if (finished && r.reason === 'score') p = withDamage(p, track.rig, r.scores.p1);
    mastery = { rig: track.rig, xp: xp.total, weight: xp.weight, lines: xp.lines, from: up.from, to: up.to, auto: up.auto, pending: pendingLevels(p, track.rig).length };
  }

  // Fuse watch: which fused cards landed, for both seats, and whether that side won.
  p = { ...p, fuseStats: tallyFuses(p.fuseStats, x.tel, { p1: x.loadout.rig, p2: x.rival }, r.winner) };

  const credTotal = cred.reduce((a, l) => a + l.amount, 0);
  const sum = summarise(r, x.loadout.rig, x.tel, isOffMeta(x.loadout.neutrals), x.mode,
    { played: (x.played ?? playedModules(x.log)), rival: x.rival, masteryXp: mastery?.xp ?? 0 });
  p = recordMatch(p, {
    at: now.getTime(), rig: x.loadout.rig, rival: x.rival, outcome, reason: r.reason, you: r.scores.p1, them: r.scores.p2,
    stakes: r.stakes, cred: credTotal, credLines: cred, fuses: x.fuses, rewound: r.rewound === 'p1', replay: x.log,
    mode: x.mode, ...(shards ? { shards: shards.delta } : {}),
  }, sum, now, x.mode === 'port' ? (m) => m.mode === 'port' : true);
  return {
    profile: { ...p, mode: x.mode, ...(key ? { settled: [key, ...(p.settled ?? [])].slice(0, SETTLED_KEPT) } : {}) },
    report: {
      mode: x.mode, cred, credTotal, shards, mmr, dust: k.gain.dust, kernel: k.gain,
      kl: { before: klBefore, after: kernelLevel(p.collection) }, breach,
      ...(season.payout ? { season: { payout: season.payout, tier: season.tier ?? '' } } : {}), mastery,
    },
  };
}
