// ─── Pulse Ladder: ranked play with Clock-Shards ─────────────────────────────
// Ranks 1–100 in 12 tiers. Every rank takes SHARDS_PER_RANK Clock-Shards. A
// ranked match stakes 1 Shard, the final turn doubles it, and each accepted
// Overclock doubles it again (up to 8). Win: +stakes. Loss: −stakes. Abort:
// −the stakes before the final-turn double, so retreating always costs less.
//
// Once you reach a tier from Packet (rank 10) up, you cannot drop below its
// first rank for the rest of the season. Rank 100 is Root: past it, Shards
// count as Root points, and Root players are ordered by position (#1 is best).
//
// Seasons alternate 5 and 4 weeks. At rollover you are paid Cred for the
// highest tier you reached and start the new season 8 ranks lower.
//
// A hidden matchmaking rating (MMR, Elo-style) moves with every ranked result.
// The Rival bot is picked from a blend of MMR and your Kernel Level bracket.

export const SHARDS_PER_RANK = 10;
export const MAX_RANK = 100;
export const SEASON_DROP = 8;
export const MMR_START = 1000;

export interface TierDef { id: string; name: string; from: number; to: number; color: string; payout: number }
export const TIERS: TierDef[] = [
  { id: 'node', name: 'Node', from: 1, to: 4, color: '#9aa3c7', payout: 25 },
  { id: 'relay', name: 'Relay', from: 5, to: 9, color: '#b98d5f', payout: 50 },
  { id: 'packet', name: 'Packet', from: 10, to: 19, color: '#c9d2e6', payout: 100 },
  { id: 'bus', name: 'Bus', from: 20, to: 29, color: '#ffd34d', payout: 150 },
  { id: 'cache', name: 'Cache', from: 30, to: 39, color: '#3dffc5', payout: 200 },
  { id: 'proxy', name: 'Proxy', from: 40, to: 49, color: '#5ff0ff', payout: 250 },
  { id: 'daemon', name: 'Daemon', from: 50, to: 59, color: '#7c8bff', payout: 300 },
  { id: 'kernel', name: 'Kernel', from: 60, to: 69, color: '#c3a6ff', payout: 350 },
  { id: 'overlord', name: 'Overlord', from: 70, to: 79, color: '#ff6fae', payout: 400 },
  { id: 'singularity', name: 'Singularity', from: 80, to: 89, color: '#ff8a3d', payout: 500 },
  { id: 'apex', name: 'Apex', from: 90, to: 99, color: '#ff3f5e', payout: 600 },
  { id: 'root', name: 'Root', from: 100, to: 100, color: '#ffffff', payout: 800 },
];
export const tierOf = (rank: number): TierDef => TIERS.find((t) => rank >= t.from && rank <= t.to) ?? TIERS[TIERS.length - 1];
/** The lowest rank you can fall to this season from `rank`: the start of its tier, from Packet up. */
export const floorFor = (rank: number) => { const t = tierOf(rank); return t.from >= 10 ? t.from : 1; };

export interface LadderState {
  season: number;
  rank: number;
  /** Shards toward the next rank (0..SHARDS_PER_RANK-1). */
  shards: number;
  /** Root points (only at rank 100). */
  root: number;
  /** Highest rank reached this season (season payout). */
  peak: number;
  mmr: number;
  /** Ranked matches this season. */
  played: number;
  history?: { season: number; peak: number; tier: string; cred: number }[];
  /** Rank rewards claimed this season (see rankRewards.ts). */
  claimed?: number[];
  /** Ranks at or below this were reached before the season started: no rewards for them. */
  claimFrom?: number;
}

export const newLadder = (season: number): LadderState => ({ season, rank: 1, shards: 0, root: 0, peak: 1, mmr: MMR_START, played: 0, history: [] });

/** Add (or remove) Clock-Shards, respecting tier floors. */
export function applyShards(l: LadderState, delta: number): LadderState {
  let { rank, shards, root } = l;
  const floor = floorFor(rank);
  if (delta >= 0) {
    shards += delta;
    while (shards >= SHARDS_PER_RANK && rank < MAX_RANK) { rank++; shards -= SHARDS_PER_RANK; }
    if (rank === MAX_RANK) { root += shards; shards = 0; }
  } else {
    let left = -delta;
    if (rank === MAX_RANK) { root = Math.max(0, root - left); left = 0; } // Root never drops back out
    shards -= left;
    while (shards < 0 && rank > floor) { rank--; shards += SHARDS_PER_RANK; }
    if (shards < 0) shards = 0;
  }
  return { ...l, rank, shards, root, peak: Math.max(l.peak, rank) };
}

/** Projected Root position from Root points (lower is better; local estimate until online ladders). */
export const rootPosition = (root: number) => Math.max(1, Math.round(2500 / (1 + root / 8)));
export const rankLabel = (l: Pick<LadderState, 'rank' | 'root'>) =>
  l.rank >= MAX_RANK ? `Root #${rootPosition(l.root)}` : `${tierOf(l.rank).name} · Rank ${l.rank}`;

// ── Seasons ──
const EPOCH = new Date(2026, 11, 27); // Season 1 starts Sunday 27 December 2026, local time
const WEEK = 7 * 864e5;
const NAMES = ['Static Bloom', 'Null Horizon', 'Ghost Signal', 'Iron Lattice', 'Neon Tide', 'Quiet Fork', 'Solar Cache', 'Deep Packet'];
export interface Season { id: number; name: string; start: Date; end: Date; weeks: number }
/** Seasons alternate 5 and 4 weeks from the epoch. */
export function seasonAt(now: Date): Season {
  let id = 1, start = EPOCH.getTime();
  const t = now.getTime();
  if (t < start) return { id: 1, name: NAMES[0], start: EPOCH, end: new Date(start + 5 * WEEK), weeks: 5 };
  for (;;) {
    const weeks = id % 2 ? 5 : 4;
    const end = start + weeks * WEEK;
    if (t < end) return { id, name: NAMES[(id - 1) % NAMES.length], start: new Date(start), end: new Date(end), weeks };
    start = end; id++;
  }
}
export const daysLeft = (s: Season, now: Date) => Math.max(0, Math.ceil((s.end.getTime() - now.getTime()) / 864e5));

/** Move a ladder into the current season: pay the old season's peak tier and drop SEASON_DROP ranks. */
export function rollSeason(l: LadderState | undefined, now: Date): { ladder: LadderState; payout: number; ended?: { season: number; tier: string } } {
  const cur = seasonAt(now).id;
  if (!l) return { ladder: newLadder(cur), payout: 0 };
  // Saved under the old calendar (which started in November): that ladder is this season now, with no payout.
  if (l.season > cur) return { ladder: { ...l, season: cur, history: (l.history ?? []).filter((h) => h.season < cur) }, payout: 0 };
  if (l.season === cur) return { ladder: l, payout: 0 };
  const t = tierOf(l.peak);
  const payout = l.played > 0 ? t.payout : 0;
  const rank = Math.max(1, l.rank - SEASON_DROP);
  const history = [{ season: l.season, peak: l.peak, tier: t.name, cred: payout }, ...(l.history ?? [])].slice(0, 12);
  return {
    ladder: { ...l, season: cur, rank, shards: 0, root: 0, peak: rank, played: 0, history, claimed: [], claimFrom: rank },
    payout, ended: { season: l.season, tier: t.name },
  };
}

// ── MMR and matchmaking ──
export function updateMmr(mmr: number, opponent: number, score: 0 | 0.5 | 1, k = 24) {
  const expected = 1 / (1 + 10 ** ((opponent - mmr) / 400));
  return Math.round(mmr + k * (score - expected));
}
/** Kernel Level bracket: cosmetic progress stands in for collection depth. */
export const klBracket = (kl: number) => Math.min(9, Math.floor(kl / 40));
/** Matchmaking rating: mostly MMR, partly the KL bracket. */
export const matchRating = (mmr: number, kl: number) => Math.round(0.75 * mmr + 0.25 * (900 + 60 * klBracket(kl)));

export interface BotStrength { rating: number; label: string; samples: number; noise: number }
/** Rival bot settings for a rating: wider search and less noise as rating rises. */
export function botFor(rating: number): BotStrength {
  const samples = Math.round(Math.max(8, Math.min(320, 12 * 2 ** ((rating - 800) / 120))));
  const noise = Math.max(0, Math.round((1050 - rating) / 40));
  const label = rating < 900 ? 'Rookie' : rating < 1050 ? 'Operator' : rating < 1200 ? 'Veteran' : rating < 1350 ? 'Elite' : 'Root-class';
  return { rating, label, samples, noise };
}
export const STRENGTHS: { id: string; label: string; rating: number }[] = [
  { id: 'rookie', label: 'Rookie', rating: 850 },
  { id: 'operator', label: 'Operator', rating: 1000 },
  { id: 'veteran', label: 'Veteran', rating: 1150 },
  { id: 'elite', label: 'Elite', rating: 1300 },
];
