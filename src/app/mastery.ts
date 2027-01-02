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
import { MODULES, RIGS, buildReplay, deckList, fuseDef, isOverclocked, moduleDef, type ReplayLog, type RigId } from '../engine';
import cfgJson from './data/rig_mastery_config.json';
import regJson from './data/rewards_registry.json';
import { grantFork, resolveGodFork } from './kernel';
import type { ModeId } from './modes';
import { moduleSlotsOf, type Profile } from './profile';
import { COSMETIC_ITEM_REGISTRY, PERMANENT_MASTERY_TRACKS, RIG_LOOK, matchMasteryLines, type CosmeticItem, type CosmeticItemType } from './masteryRegistry';

/** Registry categories (rewards_registry.json `category`). */
export type RewardCategory = 'CURRENCY' | 'TITLE' | 'EMOTE' | 'BADGE' | 'CREST' | 'CUSTOM_SLOT' | 'RIG_VISOR' | 'RIG_PALETTE'
  | 'RIG_MASTER_SKIN' | 'HIT_VFX' | 'AUDIO_STINGER' | 'FORK_FINISH' | 'BOARD_TRIM' | 'GUARANTEED_FORK'
  /** Registry (permanent tracks): emblem, card finish, card back, chassis skin, Chain-Fuse finisher, the level-30 set. */
  | 'EMBLEM' | 'CARD_FRAME' | 'CARD_BACK' | 'RIG_SKIN' | 'FINISHER' | 'PRESTIGE';
/** Track level reward types (rig_mastery_config.json `rewardType`). */
export type RewardType = 'CURRENCY' | 'TITLE' | 'EMOTE_PACK' | 'BADGE' | 'CUSTOM_SLOT' | 'RIG_SHADER' | 'RIG_SKIN' | 'HIT_VFX'
  | 'AUDIO_STINGER' | 'FORK_FINISH' | 'BOARD_TRIM' | 'GUARANTEED_FORK' | 'MASTER_CHASSIS'
  /** Registry track levels: the cosmetic's own type, or the level-30 bundle. */
  | CosmeticItemType | 'PRESTIGE_BUNDLE';
/** Wallet fields a currency grant pays into. */
export type Currency = 'syncBitsUniversal' | 'fluxDust' | 'forkRerollCoins' | 'cred';
export type CurrencyGrant = { kind: 'currency'; currency: Currency; amount: number };
export type Grant =
  | CurrencyGrant
  | { kind: 'unlock'; id: string }
  /** A wearable item (emblem, card finish, card back, skin): owned, never equipped for you. */
  | { kind: 'item'; id: string }
  | { kind: 'slot'; amount: number }
  | { kind: 'godFork'; finish: string; flare: string; cards: string[]; fallback: CurrencyGrant[] };
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'prestige';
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
  /** 'registry': a permanent track from masteryRegistry.ts, with its own match XP rules. */
  model?: 'registry';
}
export type Track = MasteryTrack & { rig: RigId };

// ── Permanent registry tracks (every frame but STRIKER-01) ──
const RAR: Record<CosmeticItem['rarity'], Rarity> = { COMMON: 'common', RARE: 'rare', EPIC: 'epic', LEGENDARY: 'legendary', PRESTIGE: 'prestige' };
const CAT: Record<CosmeticItemType, RewardCategory> = {
  PROFILE_ICON: 'EMBLEM', TITLE: 'TITLE', CARD_FRAME: 'CARD_FRAME', CARD_BACK: 'CARD_BACK', TACTICAL_EMOTE: 'EMOTE', MODULE_VFX_OVERRIDE: 'HIT_VFX',
  PASSIVE_STINGER_SFX: 'AUDIO_STINGER', ULTIMATE_FINISHER_VFX: 'FINISHER', RIG_SKIN: 'RIG_SKIN', ANIMATED_CREST: 'CREST',
};
/** Wearables that live in the wallet (equip slots); the rest are unlocks worn from the Wardrobe. */
const WALLET_TYPES: CosmeticItemType[] = ['PROFILE_ICON', 'CARD_FRAME', 'CARD_BACK', 'RIG_SKIN'];
const ANIMATED: CosmeticItemType[] = ['MODULE_VFX_OVERRIDE', 'ULTIMATE_FINISHER_VFX', 'ANIMATED_CREST'];
const SLOT: Record<CosmeticItemType, string> = {
  PROFILE_ICON: 'emblem', TITLE: 'title', CARD_FRAME: 'foil', CARD_BACK: 'cardback', TACTICAL_EMOTE: 'emote', MODULE_VFX_OVERRIDE: 'rigVfx',
  PASSIVE_STINGER_SFX: 'rigStinger', ULTIMATE_FINISHER_VFX: 'rigFinisher', RIG_SKIN: 'skin', ANIMATED_CREST: 'crest',
};
function itemDesc(it: CosmeticItem): string {
  const R = RIGS[it.rig];
  switch (it.type) {
    case 'PROFILE_ICON': return 'An emblem beside your name and on the VS screen.';
    case 'TITLE': return 'A title shown under your name.';
    case 'CARD_FRAME': return it.rarity === 'RARE' ? 'A brushed-metal border on every Module you play.' : 'An animated neon border on every Module you play.';
    case 'CARD_BACK': return 'The face-down side of your cards, in ' + R.name + ' colours.';
    case 'TACTICAL_EMOTE': return `A grid sticker${it.rarity === 'LEGENDARY' ? ' (animated)' : ''}: pin it on a tile during your turn.`;
    case 'MODULE_VFX_OVERRIDE': return `A new hit effect whenever your ${moduleDef(it.targetModuleId!).name} resolves.`;
    case 'PASSIVE_STINGER_SFX': return `Plays whenever ${R.passiveName} triggers for you.`;
    case 'ULTIMATE_FINISHER_VFX': return `A full-screen finisher when your ${fuseDef(it.targetModuleId!).name} Chain-Fuse lands.`;
    case 'RIG_SKIN': return it.rarity === 'PRESTIGE' ? `The obsidian-and-gold prestige look for ${R.name}.` : `A new colour scheme for ${R.name}.`;
    case 'ANIMATED_CREST': return 'An animated crest behind your name.';
  }
}
const rewardOfItem = (it: CosmeticItem): RewardDef => ({
  id: it.id, name: it.name, category: CAT[it.type], rigRestriction: it.rigId, assetRef: it.assetKey,
  isAnimated: ANIMATED.includes(it.type) || (it.type === 'CARD_FRAME' && it.rarity !== 'RARE') || (it.type === 'TACTICAL_EMOTE' && it.rarity === 'LEGENDARY'),
  rarity: RAR[it.rarity], equipSlot: SLOT[it.type], desc: itemDesc(it),
  grants: [WALLET_TYPES.includes(it.type) ? { kind: 'item', id: it.id } : { kind: 'unlock', id: it.id }],
});
const REG_REWARDS: RewardDef[] = [];
const REG_TRACKS: Track[] = [];
for (const tr of Object.values(PERMANENT_MASTERY_TRACKS)) {
  if (!tr) continue;
  const slug = RIG_LOOK[tr.rig]!.slug;
  const levels: MasteryLevel[] = tr.nodes.map((n) => {
    if (n.rewardType === 'CURRENCY') {
      const id = `${slug}.lv${n.level}`;
      REG_REWARDS.push({ id, name: `${n.credAmount} Cred + ${n.shardAmount} Flux-Dust`, category: 'CURRENCY', rigRestriction: null, assetRef: 'currency:cred',
        isAnimated: false, rarity: 'common', equipSlot: 'wallet', desc: 'Cred for the Shop and Flux-Dust for cosmetic Module upgrades.',
        grants: [{ kind: 'currency', currency: 'cred', amount: n.credAmount! }, { kind: 'currency', currency: 'fluxDust', amount: n.shardAmount! }] });
      return { level: n.level, xpRequired: n.xpRequiredTotal, rewardId: id, rewardType: 'CURRENCY', isClaimable: true };
    }
    const items = n.cosmeticIds!.map((id) => COSMETIC_ITEM_REGISTRY[id]);
    if (n.rewardType === 'PRESTIGE_BUNDLE') {
      const id = `cos_${slug}_prestige_set`;
      const defs = items.map(rewardOfItem);
      REG_REWARDS.push(...defs, { id, name: `${RIGS[tr.rig].name} Prestige Set`, category: 'PRESTIGE', rigRestriction: tr.rigId, assetRef: items[1].assetKey,
        isAnimated: true, rarity: 'prestige', equipSlot: 'bundle', desc: `Level 30: ${items.map((i) => i.name).join(', ')}.`, grants: defs.flatMap((d) => d.grants) });
      return { level: n.level, xpRequired: n.xpRequiredTotal, rewardId: id, rewardType: 'PRESTIGE_BUNDLE', isClaimable: true };
    }
    const def = rewardOfItem(items[0]);
    REG_REWARDS.push(def);
    return { level: n.level, xpRequired: n.xpRequiredTotal, rewardId: def.id, rewardType: items[0].type, isClaimable: true };
  });
  REG_TRACKS.push({
    rigId: tr.rigId, rig: tr.rig, model: 'registry', levels,
    xp: { complete: 60, win: 90, streakStep: 0, streakCap: 0, modeWeight: { ladder: 1, breach: 1, sandbox: 0.5, port: 0, pvp: 1.2 } },
    surges: { fuse: 40, passive: { keys: [], xp: 0 }, overclockTurn: { tags: [], xp: 0 }, collection: { tags: [], upgrade: 0, fork: 0 } },
  });
}

export const REWARDS: RewardDef[] = [...(regJson as { rewards: RewardDef[] }).rewards, ...REG_REWARDS];
export const rewardById = (id: string) => REWARDS.find((r) => r.id === id);
/** Config tracks resolved to engine Rig ids (matched by Rig name, e.g. "STRIKER-01" → striker). */
export const TRACKS: Track[] = (cfgJson as { tracks: MasteryTrack[] }).tracks.flatMap((t) => {
  const rig = (Object.keys(RIGS) as RigId[]).find((r) => RIGS[r].name === t.rigId);
  return rig ? [{ ...t, rig, levels: [...t.levels].sort((a, b) => a.level - b.level) }] : [];
}).concat(REG_TRACKS.filter((t) => !(cfgJson as { tracks: MasteryTrack[] }).tracks.some((c) => c.rigId === t.rigId)));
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
// Claiming never equips anything: rewards go into your unlocks or wallet and you
// choose what to wear in Profile › Customize.
export function payCurrency(p: Profile, g: CurrencyGrant): Profile {
  return { ...p, [g.currency]: ((p[g.currency] as number | undefined) ?? 0) + g.amount };
}
function applyGrant(p: Profile, g: Grant, choice?: string): Profile | string {
  switch (g.kind) {
    case 'currency': return payCurrency(p, g);
    case 'slot': return { ...p, customModuleSlots: moduleSlotsOf(p) + g.amount };
    case 'unlock': return hasUnlock(p, g.id) ? p : { ...p, unlocks: [...(p.unlocks ?? []), g.id] };
    case 'item': return p.owned?.[g.id] ? p : { ...p, owned: { ...(p.owned ?? {}), [g.id]: 1 } };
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
    const r = applyGrant(next, g, choice);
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
  /** Registry tracks: turns played, Modules you played, and whether you won an Overclocked match. */
  turnsPlayed?: number; modulesPlayed?: number; overclockWon?: boolean;
}
/** XP for one match, already weighted by mode. */
export function matchXp(t: Track, x: MatchXpInput): { total: number; lines: XpLine[]; weight: number } {
  if (t.model === 'registry') {
    const reg = matchMasteryLines({ won: x.won, turnsPlayed: x.turnsPlayed ?? 0, modulesPlayed: x.modulesPlayed ?? 0, ultimateFused: x.fuses > 0, overclockWon: !!x.overclockWon });
    const weight = t.xp.modeWeight[x.mode] ?? 0;
    return { total: Math.round(reg.reduce((a, l) => a + l.xp, 0) * weight), lines: reg, weight };
  }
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
