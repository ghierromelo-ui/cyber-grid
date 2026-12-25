// ─── Daily and weekly missions, and weekly events ────────────────────────────
// Three dailies, two weeklies and one weekly event, picked deterministically
// from the date so every player sees the same set. Missions never require a
// locked Rig. Events rotate each Monday; their final tier grants a cosmetic
// that cannot be bought.
import { PRESETS, type RigId } from '../engine';
import type { MatchSummary } from './economy';

export type Metric = 'finished' | 'wins' | 'fuses' | 'stasis' | 'detonations' | 'ocWins' | 'offMetaWins' | 'rewinds';
export interface MissionDef { id: string; text: string; metric: Metric; goal: number; reward: number; needsRig?: RigId; /** Event tiers: exclusive item granted on claim. */ item?: string }

export const DAILY: MissionDef[] = [
  { id: 'd-play3', text: 'Finish 3 matches', metric: 'finished', goal: 3, reward: 40 },
  { id: 'd-win2', text: 'Win 2 matches', metric: 'wins', goal: 2, reward: 60 },
  { id: 'd-fuse1', text: 'Land a Chain-Fuse', metric: 'fuses', goal: 1, reward: 50 },
  { id: 'd-oc', text: 'Win a match after an accepted Overclock', metric: 'ocWins', goal: 1, reward: 60 },
  { id: 'd-stasis2', text: 'Put 2 enemy Modules in Stasis', metric: 'stasis', goal: 2, reward: 50, needsRig: 'chrono' },
  { id: 'd-mine', text: 'Detonate an Hourglass-Mine', metric: 'detonations', goal: 1, reward: 50, needsRig: 'chrono' },
];
export const WEEKLY: MissionDef[] = [
  { id: 'w-fuse2', text: 'Trigger 2 Chain-Fuses', metric: 'fuses', goal: 2, reward: 150 },
  { id: 'w-offmeta', text: 'Win with an off-meta deck (4+ neutral Modules no recommended deck uses)', metric: 'offMetaWins', goal: 1, reward: 150 },
  { id: 'w-win8', text: 'Win 8 matches', metric: 'wins', goal: 8, reward: 200 },
  { id: 'w-play10', text: 'Finish 10 matches', metric: 'finished', goal: 10, reward: 150 },
  { id: 'w-rewind', text: 'Trigger CHRONO-07\'s Temporal Buffer rewind', metric: 'rewinds', goal: 1, reward: 150, needsRig: 'chrono' },
];

export interface EventDef { id: string; name: string; blurb: string; tiers: MissionDef[] }
/** Rotates weekly. Tier ids start with 'e-' and reset with the week. */
export const EVENTS: EventDef[] = [
  { id: 'ev-rift', name: 'Time Rift', blurb: 'The grid is unstable this week. Keep playing to seal the rift.', tiers: [
    { id: 'e-rift-1', text: 'Finish 4 matches', metric: 'finished', goal: 4, reward: 60 },
    { id: 'e-rift-2', text: 'Land 3 Chain-Fuses', metric: 'fuses', goal: 3, reward: 100 },
    { id: 'e-rift-3', text: 'Win 5 matches', metric: 'wins', goal: 5, reward: 120, item: 'banner-rift' },
  ] },
  { id: 'ev-redline', name: 'Redline Rally', blurb: 'Overclock pays double glory. Push the stakes.', tiers: [
    { id: 'e-red-1', text: 'Finish 4 matches', metric: 'finished', goal: 4, reward: 60 },
    { id: 'e-red-2', text: 'Win 3 matches', metric: 'wins', goal: 3, reward: 100 },
    { id: 'e-red-3', text: 'Win 2 Overclocked matches', metric: 'ocWins', goal: 2, reward: 120, item: 'emblem-gear' },
  ] },
  { id: 'ev-masters', name: 'Grid Masters', blurb: 'Show off your deckbuilding. Creativity is rewarded.', tiers: [
    { id: 'e-mas-1', text: 'Win 2 matches', metric: 'wins', goal: 2, reward: 60 },
    { id: 'e-mas-2', text: 'Land 2 Chain-Fuses', metric: 'fuses', goal: 2, reward: 100 },
    { id: 'e-mas-3', text: 'Win with an off-meta deck', metric: 'offMetaWins', goal: 1, reward: 120, item: 'board-nebula' },
  ] },
];
/** This week's event: rotates in a fixed order, one per week. */
export function activeEvent(now: Date): EventDef {
  const wk = Math.floor(new Date(weekKey(now) + 'T12:00:00Z').getTime() / (7 * 864e5));
  return EVENTS[((wk % EVENTS.length) + EVENTS.length) % EVENTS.length];
}

export interface MissionState { day: string; week: string; progress: Record<string, number>; claimed: string[] }

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** The Monday that starts this date's week. */
export function weekKey(d: Date) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return dayKey(m);
}
function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function pick(pool: MissionDef[], n: number, key: string) {
  return pool.map((m) => ({ m, k: hash(key + m.id) })).sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.m);
}

export function activeMissions(now: Date, unlocked: RigId[]) {
  const ok = (m: MissionDef) => !m.needsRig || unlocked.includes(m.needsRig);
  return { daily: pick(DAILY.filter(ok), 3, dayKey(now)), weekly: pick(WEEKLY.filter(ok), 2, weekKey(now)), event: activeEvent(now) };
}

/** Roll the state over to the current day/week (progress of expired missions is dropped). */
export function freshState(s: MissionState | undefined, now: Date): MissionState {
  const day = dayKey(now), week = weekKey(now);
  const base: MissionState = s ?? { day, week, progress: {}, claimed: [] };
  const keep = (id: string) => (id.startsWith('d-') ? base.day === day : base.week === week);
  return {
    day, week,
    progress: Object.fromEntries(Object.entries(base.progress).filter(([id]) => keep(id))),
    claimed: base.claimed.filter(keep),
  };
}

const gain = (m: Metric, x: MatchSummary): number => {
  switch (m) {
    case 'finished': return x.finished ? 1 : 0;
    case 'wins': return x.won ? 1 : 0;
    case 'fuses': return x.fuses;
    case 'stasis': return x.stasis;
    case 'detonations': return x.detonations;
    case 'ocWins': return x.won && x.overclock >= 2 ? 1 : 0;
    case 'offMetaWins': return x.won && x.offMeta ? 1 : 0;
    case 'rewinds': return x.rewound ? 1 : 0;
  }
};

export function applyMatch(s: MissionState | undefined, x: MatchSummary, now: Date, unlocked: RigId[]): MissionState {
  const st = freshState(s, now);
  const { daily, weekly, event } = activeMissions(now, unlocked);
  const progress = { ...st.progress };
  for (const m of [...daily, ...weekly, ...event.tiers]) progress[m.id] = Math.min(m.goal, (progress[m.id] ?? 0) + gain(m.metric, x));
  return { ...st, progress };
}

/** Claim a finished mission or event tier. Returns the new state, the Cred earned (0 if not claimable) and any item to grant. */
export function claim(s: MissionState | undefined, id: string, now: Date, unlocked: RigId[]): { state: MissionState; cred: number; item?: string } {
  const st = freshState(s, now);
  const { daily, weekly, event } = activeMissions(now, unlocked);
  const m = [...daily, ...weekly, ...event.tiers].find((x) => x.id === id);
  if (!m || st.claimed.includes(id) || (st.progress[id] ?? 0) < m.goal) return { state: st, cred: 0 };
  return { state: { ...st, claimed: [...st.claimed, id] }, cred: m.reward, item: m.item };
}

const META = new Set(Object.values(PRESETS).flat());
/** Off-meta: 4+ neutral Modules that no recommended deck uses. */
export const isOffMeta = (neutrals: string[]) => neutrals.filter((id) => !META.has(id)).length >= 4;
