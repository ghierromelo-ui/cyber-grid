// ─── Rig Mastery: a 30-level cosmetic track per Rig, fed by Telemetry XP ─────
// Data-driven: tracks live in data/rig_mastery_config.json and their rewards in
// data/rewards_registry.json. Adding AEGIS-09 or CHRONO-07 is a new entry in
// `tracks` (plus its rewards); nothing here is Rig-specific.
//
// Nothing on a track changes match stats: rewards are currencies for cosmetic
// upgrades (Sync-Bits, Flux-Dust, Fork Reroll Coins), look-preset slots, and looks.
//
// Granting is idempotent: a level's reward is recorded in `claimed` when it is
// granted, and every grant checks that list first. Saving the profile once
// after a claim is enough to survive a reload or reconnect.
import { MODULES, RIGS, buildReplay, deckList, isOverclocked, moduleDef, type ReplayLog, type RigId } from '../engine';
import cfgJson from './data/rig_mastery_config.json';
import regJson from './data/rewards_registry.json';
import { grantFork, resolveGodFork } from './kernel';
import type { ModeId } from './modes';
import { moduleSlotsOf, type Profile, type Wear } from './profile';

/** Registry categories (rewards_registry.json `category`). */
export type RewardCategory = 'CURRENCY' | 'TITLE' | 'EMOTE' | 'BADGE' | 'CREST' | 'CUSTOM_SLOT' | 'RIG_VISOR' | 'RIG_PALETTE'
  | 'RIG_MASTER_SKIN' | 'HIT_VFX' | 'AUDIO_STINGER' | 'FORK_FINISH' | 'BOARD_TRIM' | 'GUARANTEED_FORK';
/** Track level reward types (rig_mastery_config.json `rewardType`). */
export type RewardType = 'CURRENCY' | 'TITLE' | 'EMOTE_PACK' | 'BADGE' | 'CUSTOM_SLOT' | 'RIG_SHADER' | 'RIG_SKIN' | 'HIT_VFX'
  | 'AUDIO_STINGER' | 'FORK_FINISH' | 'BOARD_TRIM' | 'GUARANTEED_FORK' | 'MASTER_CHASSIS';
/** Wallet fields a currency grant pays into. */
export type Currency = 'syncBitsUniversal' | 'fluxDust' | 'forkRerollCoins';
export type CurrencyGrant = { kind: 'currency'; currency: Currency; amount: number };
export type Grant =
  | CurrencyGrant
  | { kind: 'unlock'; id: string }
  | { kind: 'slot'; amount: number }
  | { kind: 'godFork'; finish: string; flare: string; cards: string[]; fallback: CurrencyGrant[] };
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export interface RewardDef {
  id: string; name: string; category: RewardCategory; rigRestriction: string | null;
  /** asset:<path> | css:<class> | sfx:<cue> | currency:<wallet field> */
  assetRef: string; isAnimated: boolean; rarity: Rarity; equipSlot: string;
  desc: string; grants: Grant[];
}
export interface MasteryLevel { level: number; xpRequired: number; rewardId: string; rewardType: RewardType; isClaimable: boolean }
export interface MasteryTrack {
  /** Display id from the config (a Rig name such as "STRIKER-01"). */
  rigId: string;
  xp: { complete: number; win: number; streakStep: number; streakCap: number; modeWeight: Record<ModeId, number> };
  surges: {
    fuse: number;
    passive: { keys: string[]; xp: number };
    overclockTurn: { tags: string[]; xp: number };
    collection: { tags: string[]; upgrade: number; fork: number };
  };
  /** Sorted by level; xpRequired is cumulative (total XP to reach the level). */
  levels: MasteryLevel[];
}
export type Track = MasteryTrack & { rig: RigId };

export const REWARDS: RewardDef[] = (regJson as { rewards: RewardDef[] }).rewards;
export const rewardById = (id: string) => REWARDS.find((r) => r.id === id);
/** Config tracks resolved to engine Rig ids (matched by Rig name, e.g. "STRIKER-01" → striker). */
export const TRACKS: Track[] = (cfgJson as { tracks: MasteryTrack[] }).tracks.flatMap((t) => {
  const rig = (Object.keys(RIGS) as RigId[]).find((r) => RIGS[r].name === t.rigId);
  return rig ? [{ ...t, rig, levels: [...t.levels].sort((a, b) => a.level - b.level) }] : [];
});
export const trackFor = (rig: RigId) => TRACKS.find((t) => t.rig === rig);

export interface RigMastery {
  xp: number;
  /** Levels whose reward has been granted (the idempotency ledger). */
  claimed: number[];
  /** Live Damage Counter: Grid Power scored with this Rig. */
  damage?: { total: number; best: number; matches: number };
}
export const masteryOf = (p: Profile, rig: RigId): RigMastery => p.mastery?.[rig] ?? { xp: 0, claimed: [] };

export function levelOf(t: Track, xp: number) { return t.levels.filter((l) => xp >= l.xpRequired).length; }
/** Level, and XP into / needed for the next level. */
export function progress(t: Track, xp: number) {
  const level = levelOf(t, xp);
  const prev = level ? t.levels[level - 1].xpRequired : 0;
  const next = t.levels[level];
  return { level, max: t.levels.length, into: xp - prev, need: next ? next.xpRequired - prev : 0, next };
}
/** Reached levels whose reward has not been granted yet. */
export function pendingLevels(p: Profile, rig: RigId): MasteryLevel[] {
  const t = trackFor(rig); if (!t) return [];
  const m = masteryOf(p, rig), lv = levelOf(t, m.xp);
  return t.levels.filter((l) => l.level <= lv && !m.claimed.includes(l.level));
}
/** Whether claiming this reward needs the player to pick (a guaranteed Fork with several eligible Modules). */
export function needsChoice(r: RewardDef | undefined, p?: Profile): boolean {
  return !!r?.grants.some((g) => g.kind === 'godFork' && (!p || resolveGodFork(p.collection, `${g.finish}:${g.flare}`, g.cards).kind === 'choose'));
}
/** The Modules a guaranteed Fork could still go to. */
export function godForkOptions(p: Profile, r: RewardDef | undefined): string[] {
  const g = r?.grants.find((x) => x.kind === 'godFork');
  if (!g || g.kind !== 'godFork') return [];
  const res = resolveGodFork(p.collection, `${g.finish}:${g.flare}`, g.cards);
  return res.kind === 'choose' ? res.cards : res.kind === 'fork' ? [res.card] : [];
}
export const hasUnlock = (p: Profile, id: string) => !!p.unlocks?.includes(id);

// ── Granting ──
/** Cosmetic slots that auto-equip the first time you unlock something for them. */
const WEAR_SLOTS: [prefix: string, slot: 'title' | 'badge' | 'crest' | 'hitFx' | 'stinger' | 'trim'][] = [
  ['title.', 'title'], ['badge.', 'badge'], ['crest.', 'crest'], ['hitfx.', 'hitFx'], ['stinger.', 'stinger'], ['trim.', 'trim'],
];
/** Per-Rig layers that auto-equip on the track's Rig. */
const RIG_SLOTS: [prefix: string, slot: 'visor' | 'master'][] = [['visor.', 'visor'], ['master.', 'master']];
export function payCurrency(p: Profile, g: CurrencyGrant): Profile {
  return { ...p, [g.currency]: ((p[g.currency] as number | undefined) ?? 0) + g.amount };
}
function applyGrant(p: Profile, g: Grant, rig: RigId, choice?: string): Profile | string {
  switch (g.kind) {
    case 'currency': return payCurrency(p, g);
    case 'slot': return { ...p, customModuleSlots: moduleSlotsOf(p) + g.amount };
    case 'unlock': {
      if (hasUnlock(p, g.id)) return p;
      const wear: Wear = { ...(p.wear ?? {}) };
      for (const [pre, slot] of WEAR_SLOTS) if (g.id.startsWith(pre) && !wear[slot]) wear[slot] = g.id;
      for (const [pre, slot] of RIG_SLOTS) {
        if (g.id.startsWith(pre) && !wear.rig?.[rig]?.[slot]) wear.rig = { ...(wear.rig ?? {}), [rig]: { ...(wear.rig?.[rig] ?? {}), [slot]: g.id } };
      }
      return { ...p, unlocks: [...(p.unlocks ?? []), g.id], wear };
    }
    case 'godFork': {
      const key = `${g.finish}:${g.flare}`;
      const res = resolveGodFork(p.collection, key, g.cards, choice);
      if (res.kind === 'choose') return `Choose ${res.cards.map((c) => moduleDef(c).name).join(' or ')}.`;
      if (res.kind === 'fallback') return g.fallback.reduce(payCurrency, p);
      return { ...p, collection: grantFork(p.collection ?? {}, res.card, key) };
    }
  }
}

export interface ClaimResult { profile: Profile; ok: boolean; error?: string; reward?: RewardDef }
/** Grant one reached level's reward, once. `choice` picks the card for a guaranteed Fork. */
export function claim(p: Profile, rig: RigId, level: number, choice?: string): ClaimResult {
  const t = trackFor(rig);
  const l = t?.levels.find((x) => x.level === level);
  if (!t || !l) return { profile: p, ok: false, error: 'No such level.' };
  const m = masteryOf(p, rig);
  if (m.claimed.includes(level)) return { profile: p, ok: false, error: 'Already claimed.' };
  if (levelOf(t, m.xp) < level) return { profile: p, ok: false, error: `Reach level ${level} first.` };
  const reward = rewardById(l.rewardId);
  if (!reward) return { profile: p, ok: false, error: 'Unknown reward.' };
  let next = p;
  for (const g of reward.grants) {
    const r = applyGrant(next, g, rig, choice);
    if (typeof r === 'string') return { profile: p, ok: false, error: r, reward };
    next = r;
  }
  const mast = { ...(next.mastery ?? {}), [rig]: { ...m, claimed: [...m.claimed, level].sort((a, b) => a - b) } };
  return { profile: { ...next, mastery: mast }, ok: true, reward };
}
/** Claim every reached reward that needs no choice. */
export function claimAll(p: Profile, rig: RigId): { profile: Profile; rewards: RewardDef[] } {
  const rewards: RewardDef[] = [];
  for (const l of pendingLevels(p, rig)) {
    if (needsChoice(rewardById(l.rewardId), p)) continue;
    const r = claim(p, rig, l.level);
    if (r.ok) { p = r.profile; rewards.push(r.reward!); }
  }
  return { profile: p, rewards };
}

/** Add Telemetry XP; levels marked not claimable are granted on the spot. */
export function addXp(p: Profile, rig: RigId, xp: number): { profile: Profile; from: number; to: number; auto: RewardDef[] } {
  const t = trackFor(rig);
  if (!t || xp <= 0) { const lv = t ? levelOf(t, masteryOf(p, rig).xp) : 0; return { profile: p, from: lv, to: lv, auto: [] }; }
  const m = masteryOf(p, rig);
  const from = levelOf(t, m.xp);
  let next: Profile = { ...p, mastery: { ...(p.mastery ?? {}), [rig]: { ...m, xp: m.xp + Math.round(xp) } } };
  const auto: RewardDef[] = [];
  for (const l of pendingLevels(next, rig)) {
    if (l.isClaimable) continue;
    const r = claim(next, rig, l.level);
    if (r.ok) { next = r.profile; auto.push(r.reward!); }
  }
  return { profile: next, from, to: levelOf(t, masteryOf(next, rig).xp), auto };
}

// ── Telemetry XP ──
export interface XpLine { label: string; xp: number }
export interface MatchXpInput {
  mode: ModeId; won: boolean; finished: boolean; streakBefore: number;
  /** Chain-Fuses you completed. */ fuses: number;
  /** Passive triggers for you this match (Telemetry.passive.p1). */ passive?: Record<string, number>;
  /** Overclocked turns you won with a surge-tagged Module (see overclockTurnWins). */ ocTurns: number;
}
/** XP for one match, already weighted by mode. */
export function matchXp(t: Track, x: MatchXpInput): { total: number; lines: XpLine[]; weight: number } {
  const lines: XpLine[] = [];
  if (x.finished) lines.push({ label: 'Match complete', xp: t.xp.complete });
  if (x.won) {
    lines.push({ label: 'Win', xp: t.xp.win });
    const streak = Math.max(0, x.streakBefore);
    if (streak > 0) lines.push({ label: `Win streak ×${streak + 1}`, xp: Math.min(t.xp.streakCap, t.xp.streakStep * streak) });
  }
  if (x.fuses) lines.push({ label: `Chain-Fuse ×${x.fuses}`, xp: t.surges.fuse * x.fuses });
  const pas = t.surges.passive.keys.reduce((a, k) => a + (x.passive?.[k] ?? 0), 0);
  if (pas) lines.push({ label: `${RIGS[t.rig].passiveName} ×${pas}`, xp: t.surges.passive.xp * pas });
  if (x.ocTurns) lines.push({ label: `Overclocked turn won ×${x.ocTurns}`, xp: t.surges.overclockTurn.xp * x.ocTurns });
  const weight = t.xp.modeWeight[x.mode] ?? 0;
  const total = Math.round(lines.reduce((a, l) => a + l.xp, 0) * weight);
  return { total, lines, weight };
}

/**
 * Overclocked turns you won while playing a Module with one of `tags`:
 * the turn resolved under an accepted Overclock (not just the final-turn
 * double), you played such a Module that turn, and you led on Grid Power
 * after its scan. Rebuilt from the replay log, so it is deterministic.
 */
export function overclockTurnWins(log: ReplayLog | undefined, tags: string[]): number {
  if (!log) return 0;
  let steps; try { steps = buildReplay(log); } catch { return 0; }
  let wins = 0;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.kind !== 'plays' || !isOverclocked(s.state)) continue;
    const tagged = (s.plays?.p1 ?? []).some((pl) => moduleDef(pl.defId).tags.some((g) => tags.includes(g)));
    const end = steps.slice(i + 1).find((x) => x.kind === 'end' && x.turn === s.turn);
    if (!tagged || !end) continue;
    const sc = end.text.match(/You (\d+), Rival (\d+)/);
    if (sc && +sc[1] > +sc[2]) wins++;
  }
  return wins;
}

/** Collection surge: XP for upgrading/Forking a surge-tagged Module that is in one of your decks for that Rig. */
export function collectionXp(p: Profile, moduleId: string, action: 'upgrade' | 'fork'): { rig: RigId; xp: number }[] {
  const m = MODULES.find((x) => x.id === moduleId);
  if (!m) return [];
  return TRACKS.flatMap((t) => {
    const c = t.surges.collection;
    if (!m.tags.some((g) => c.tags.includes(g))) return [];
    const inDeck = p.loadouts.some((l) => l.rig === t.rig && deckList(l).includes(moduleId));
    return inDeck ? [{ rig: t.rig, xp: action === 'upgrade' ? c.upgrade : c.fork }] : [];
  });
}
/** Apply collection-surge XP for every track it touches. */
export function withCollectionXp(p: Profile, moduleId: string, action: 'upgrade' | 'fork') {
  const gains = collectionXp(p, moduleId, action);
  const ups: { rig: RigId; xp: number; from: number; to: number; auto: RewardDef[] }[] = [];
  for (const g of gains) { const r = addXp(p, g.rig, g.xp); p = r.profile; ups.push({ ...g, from: r.from, to: r.to, auto: r.auto }); }
  return { profile: p, gains: ups };
}

/** Live Damage Counter update after a finished match. */
export function withDamage(p: Profile, rig: RigId, power: number): Profile {
  if (!trackFor(rig)) return p;
  const m = masteryOf(p, rig);
  const d = m.damage ?? { total: 0, best: 0, matches: 0 };
  return { ...p, mastery: { ...(p.mastery ?? {}), [rig]: { ...m, damage: { total: d.total + power, best: Math.max(d.best, power), matches: d.matches + 1 } } } };
}
