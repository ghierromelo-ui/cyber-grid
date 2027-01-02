// ─── Permanent Rig Mastery registry: 30 levels and 15 cosmetics per frame ────
// Every frame but STRIKER-01 (which keeps its hand-made track in
// data/rig_mastery_config.json) gets its Mastery track from a blueprint here.
// A blueprint names the 15 rewards; this file builds the items, the 30 reward
// nodes and the XP curve, and the look data each cosmetic renders from.
//
// Hard rules, checked by tests:
//   • strictly cosmetic, or Cred / Flux-Dust: nothing changes Power, Bandwidth,
//     cards, matchmaking or match rules;
//   • Mastery rewards can never be bought (they are not in the Shop catalogue
//     and have no price);
//   • permanent: no track expires, nothing is seasonal;
//   • claiming never equips anything: the player chooses what to wear.
//
// A blueprint for a frame that is not in the game yet (ANTE-21) stays dormant
// and goes live, with all its rewards, the day that frame ships.
import { RIGS, type RigId } from '../engine';

/** Frame display names, as the blueprints use them. */
export type RigName = 'STRIKER-01' | 'AEGIS-09' | 'CHRONO-07' | 'SALVAGE-04' | 'ZENITH-05' | 'TORCH-23' | 'LOBO-13' | 'CRUX-08' | 'ANTE-21';

/** Cosmetic item types the permanent Mastery system supports. Zero combat stat modifiers. */
export type CosmeticItemType =
  | 'PROFILE_ICON' | 'TITLE' | 'CARD_FRAME' | 'CARD_BACK' | 'TACTICAL_EMOTE' | 'MODULE_VFX_OVERRIDE'
  | 'PASSIVE_STINGER_SFX' | 'ULTIMATE_FINISHER_VFX' | 'RIG_SKIN' | 'ANIMATED_CREST';
export type CosmeticRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' | 'PRESTIGE';

export interface CosmeticItem {
  id: string;
  rigId: RigName;
  /** The engine frame id (set once the frame exists). */
  rig: RigId;
  name: string;
  type: CosmeticItemType;
  rarity: CosmeticRarity;
  /** Where the look comes from: an emblem mark, a CSS class, a card back, a filter, a sound or an overlay. */
  assetKey: string;
  /** The Module a MODULE_VFX_OVERRIDE or ULTIMATE_FINISHER_VFX plays on. */
  targetModuleId?: string;
  /** Hard-locked: Mastery rewards can never be bought. */
  shopPurchasable: false;
  isPermanent: true;
}

export interface MasteryRewardNode {
  level: number;
  xpRequiredTotal: number;
  rewardType: 'COSMETIC' | 'CURRENCY' | 'PRESTIGE_BUNDLE';
  cosmeticIds?: string[];
  credAmount?: number;
  /** Cosmetic Shards: paid as Flux-Dust, the game's cosmetic-upgrade material. */
  shardAmount?: number;
}

export interface RigMasteryTrack {
  rigId: RigName;
  rig: RigId;
  maxLevel: 30;
  isPermanent: true;
  /** No seasonal expiry. */
  expiresAt: null;
  nodes: MasteryRewardNode[];
}

export interface MatchMasteryInput {
  won: boolean;
  turnsPlayed: number;
  modulesPlayed: number;
  /** You completed your frame's Chain-Fuse this match. */
  ultimateFused: boolean;
  /** You won a match that was Overclocked (accepted raise). */
  overclockWon: boolean;
}

// ============================================================================
// 1. XP CURVE & ANTI-AFK PROGRESSION LOGIC
// ============================================================================

/**
 * Cumulative XP to reach a level (1–30). Early levels come fast; 20–30 take real mastery.
 * Level 1 = 100 XP (about one match), level 15 = 8,360, level 30 = 32,435.
 */
export function getCumulativeXpForLevel(level: number): number {
  if (level <= 0) return 0;
  return Math.round(100 * level + 35 * Math.pow(level - 1, 2));
}

/** One line of the match XP breakdown. */
export interface MasteryXpLine { label: string; xp: number }

/**
 * Mastery XP for a match, line by line.
 * Anti-farming: a match left before Turn 3 with fewer than 3 Modules played gives 0 XP.
 */
export function matchMasteryLines(input: MatchMasteryInput): MasteryXpLine[] {
  if (input.turnsPlayed < 3 && input.modulesPlayed < 3) return [];
  const lines: MasteryXpLine[] = [{ label: 'Match complete', xp: 60 }];
  lines.push(input.won ? { label: 'Win', xp: 90 } : { label: 'Played to the end', xp: 30 });
  const mods = Math.min(input.modulesPlayed, 10);
  if (mods > 0) lines.push({ label: `Modules played ×${mods}`, xp: mods * 5 });
  if (input.ultimateFused) lines.push({ label: 'Chain-Fuse', xp: 40 });
  if (input.overclockWon) lines.push({ label: 'Won Overclocked', xp: 35 });
  return lines;
}
export function calculateMatchMasteryXp(input: MatchMasteryInput): number {
  return matchMasteryLines(input).reduce((a, l) => a + l.xp, 0);
}

export function getLevelFromXp(xp: number): number {
  let level = 0;
  for (let lvl = 1; lvl <= 30; lvl++) {
    if (xp >= getCumulativeXpForLevel(lvl)) level = lvl;
    else break;
  }
  return level;
}

// ============================================================================
// 2. RIG MASTERY BLUEPRINTS
// ============================================================================

/** Sound design for a frame's passive stinger (Web Audio synth). */
export interface StingerDef { wave: OscillatorType; notes: number[]; gap: number; dur: number; sweep: [number, number]; noise: 'lowpass' | 'bandpass' | 'highpass'; hit: boolean }
/** Finisher overlay shapes, combined per frame. */
export type FinisherShape = 'drop' | 'shatter' | 'melt' | 'lance' | 'nova' | 'slash' | 'quake' | 'barrage';
/** Card-back patterns (see CardBack.tsx). */
export type BackPattern = 'grid' | 'circuit' | 'chevron' | 'hive' | 'slash' | 'plate' | 'dial' | 'rays' | 'stars' | 'rift' | 'hazard';

interface RigCosmeticBlueprint {
  rigId: RigName;
  slug: string;
  emblemName: string;
  title1: string;
  frame1Name: string;
  emote1Name: string;
  vfxModuleId: string;
  vfxModuleName: string;
  cardBackName: string;
  skin1Name: string;
  stingerName: string;
  frame2Name: string;
  title2: string;
  ultimateModuleId: string;
  ultimateVfxName: string;
  emote2Name: string;
  prestigeSkinName: string;
  prestigeCrestName: string;
  title3: string;
  /** How it all looks: frame colours (bright, deep, dark), the card back, skins, stinger and finisher. */
  look: {
    a: string; b: string; dark: string;
    back: BackPattern;
    skin: string; prestigeSkin: string;
    stinger: StingerDef;
    finisher: FinisherShape[];
  };
}

const BLUEPRINTS: RigCosmeticBlueprint[] = [
  {
    rigId: 'AEGIS-09', slug: 'aegis09',
    emblemName: 'Aegis Core Sigil', title1: 'Shield-Bearer', frame1Name: 'Brushed Titanium Frame', emote1Name: 'Hold the Line',
    vfxModuleId: 'barrier-bit', vfxModuleName: 'Hex-Prism Barrier VFX', cardBackName: 'Fortress Blueprint Back',
    skin1Name: 'Bastion-Chrome AEGIS-09', stingerName: 'Hardened Kernel Lock-In SFX', frame2Name: 'Kinetic Aegis Neon Frame',
    title2: 'Kernel Warden', ultimateModuleId: 'zero-kelvin', ultimateVfxName: 'Orbital Fortress Drop Finisher',
    emote2Name: 'Not a Scratch', prestigeSkinName: 'Obsidian Bulwark AEGIS-09', prestigeCrestName: 'Obsidian-Gold Bulwark Crest', title3: 'Unbreakable',
    look: {
      a: '#5ff0ff', b: '#1458a8', dark: '#06173f', back: 'grid',
      skin: 'grayscale(.6) brightness(1.15) contrast(1.15)', prestigeSkin: 'brightness(.74) contrast(1.4) sepia(.55) saturate(1.7) hue-rotate(-12deg)',
      stinger: { wave: 'square', notes: [64, 71, 76], gap: 0.05, dur: 0.16, sweep: [300, 4200], noise: 'bandpass', hit: true },
      finisher: ['drop', 'quake'],
    },
  },
  {
    rigId: 'CHRONO-07', slug: 'chrono07',
    emblemName: 'Chrono Dial Sigil', title1: 'Timekeeper', frame1Name: 'Brushed Chronometer Frame', emote1Name: 'Tick-Tock',
    vfxModuleId: 'tick-lock', vfxModuleName: 'Fractured Clockface Stasis VFX', cardBackName: 'Hourglass Matrix Back',
    skin1Name: 'Zero-Hour Cobalt CHRONO-07', stingerName: 'Temporal Rewind Stinger SFX', frame2Name: 'Quantum Pulse Neon Frame',
    title2: 'Stasis Architect', ultimateModuleId: 'paradox-edge', ultimateVfxName: 'Time-Freeze Shatter Finisher',
    emote2Name: 'Already Calculated', prestigeSkinName: 'Eternal Paradox CHRONO-07', prestigeCrestName: 'Obsidian-Gold Paradox Crest', title3: 'Out of Time',
    look: {
      a: '#c3a6ff', b: '#4c2a9a', dark: '#130a38', back: 'dial',
      skin: 'hue-rotate(-55deg) saturate(1.45)', prestigeSkin: 'brightness(.74) contrast(1.4) sepia(.5) saturate(1.6) hue-rotate(-4deg)',
      stinger: { wave: 'sine', notes: [84, 79, 76, 72], gap: 0.07, dur: 0.22, sweep: [6000, 400], noise: 'highpass', hit: false },
      finisher: ['shatter', 'nova'],
    },
  },
  {
    rigId: 'SALVAGE-04', slug: 'salvage04',
    emblemName: 'Salvage Claw Sigil', title1: 'Scrap Runner', frame1Name: 'Welded Alloy Frame', emote1Name: 'Trash Compacted',
    vfxModuleId: 'garbage-collect', vfxModuleName: 'Plasma Crusher Purge VFX', cardBackName: 'Scrapyard Schematic Back',
    skin1Name: 'Hazard-Yellow SALVAGE-04', stingerName: 'Buffer Recycle Hydraulic SFX', frame2Name: 'Overclocked Furnace Frame',
    title2: 'Heap Broker', ultimateModuleId: 'zero-waste', ultimateVfxName: 'Meltdown Incinerator Wave Finisher',
    emote2Name: 'Nothing Wasted', prestigeSkinName: 'Gilded Recycler SALVAGE-04', prestigeCrestName: 'Obsidian-Gold Salvage Crest', title3: 'Zero Waste',
    look: {
      a: '#ffd23f', b: '#ff6ad5', dark: '#1a0d26', back: 'circuit',
      skin: 'hue-rotate(95deg) saturate(1.5) brightness(1.08)', prestigeSkin: 'brightness(.78) contrast(1.35) sepia(.6) saturate(1.8) hue-rotate(-10deg)',
      stinger: { wave: 'sawtooth', notes: [40, 43, 47], gap: 0.09, dur: 0.18, sweep: [2400, 180], noise: 'lowpass', hit: true },
      finisher: ['melt', 'nova'],
    },
  },
  {
    rigId: 'ZENITH-05', slug: 'zenith05',
    emblemName: 'Visor Z-Core Sigil', title1: 'Rangefinder', frame1Name: 'Gunmetal Optics Frame', emote1Name: 'Charging Up',
    vfxModuleId: 'crimson-beam', vfxModuleName: 'Orbital Lock-On Beam VFX', cardBackName: 'Artillery Telemetry Back',
    skin1Name: 'Stealth-Matte ZENITH-05', stingerName: 'Visor Overcharge Hum SFX', frame2Name: 'Crimson Laser-Sight Frame',
    title2: 'Beam Virtuoso', ultimateModuleId: 'zenith-ray', ultimateVfxName: 'Sky-Piercing Solar Lance Finisher',
    emote2Name: 'Target Vaporized', prestigeSkinName: 'Apex Supernova ZENITH-05', prestigeCrestName: 'Obsidian-Gold Zenith Crest', title3: 'Skybreaker',
    look: {
      a: '#ffb43d', b: '#ff3b4a', dark: '#0b0508', back: 'rays',
      skin: 'saturate(.35) brightness(.8) contrast(1.25)', prestigeSkin: 'brightness(.8) contrast(1.35) sepia(.45) saturate(1.9) hue-rotate(-6deg)',
      stinger: { wave: 'sawtooth', notes: [55, 62, 67, 74], gap: 0.06, dur: 0.3, sweep: [120, 2200], noise: 'bandpass', hit: true },
      finisher: ['lance', 'nova'],
    },
  },
  {
    rigId: 'TORCH-23', slug: 'torch23',
    emblemName: 'Furnace Flame Sigil', title1: 'Pyro-Tech', frame1Name: 'Charred Carbon Frame', emote1Name: 'Feel the Heat',
    vfxModuleId: 'cinder-vent', vfxModuleName: 'Blue-Flame Ignition VFX', cardBackName: 'Ember-Cloak Grid Back',
    skin1Name: 'Ash-Walker TORCH-23', stingerName: 'Afterburner Roar SFX', frame2Name: 'Molten Slag Animated Frame',
    title2: 'Wildfire Marshal', ultimateModuleId: 'supernova-drive', ultimateVfxName: 'Grid-Wide Napalm Nova Finisher',
    emote2Name: 'Burn It Down', prestigeSkinName: 'White-Hot Sovereign TORCH-23', prestigeCrestName: 'Obsidian-Gold Inferno Crest', title3: 'Cinder King',
    look: {
      a: '#ff8a1f', b: '#d1235a', dark: '#120304', back: 'hive',
      skin: 'grayscale(.7) brightness(.85) contrast(1.3)', prestigeSkin: 'brightness(1.15) contrast(1.2) sepia(.4) saturate(1.5) hue-rotate(8deg)',
      stinger: { wave: 'sawtooth', notes: [45, 52], gap: 0.12, dur: 0.5, sweep: [200, 5000], noise: 'lowpass', hit: true },
      finisher: ['nova', 'melt'],
    },
  },
  {
    rigId: 'LOBO-13', slug: 'lobo13',
    emblemName: 'Quad-Sensor Wolf Sigil', title1: 'Pack Scout', frame1Name: 'Brushed Silver Fang Frame', emote1Name: 'Target Marked',
    vfxModuleId: 'iai-sheath', vfxModuleName: 'Afterimage Katana Flash VFX', cardBackName: 'Volt-Cloak Circuit Back',
    skin1Name: 'Night-Prowler LOBO-13', stingerName: 'Katana Unsheathe Chime SFX', frame2Name: 'Electric Cyan Arc Frame',
    title2: 'Volt-Stalker', ultimateModuleId: 'phantom-wolf', ultimateVfxName: 'Dual-Slash Lightning Eclipse Finisher',
    emote2Name: 'Too Slow', prestigeSkinName: 'Alpha Ronin LOBO-13', prestigeCrestName: 'Obsidian-Gold Lupine Crest', title3: 'Lone Wolf',
    look: {
      a: '#7ee8ff', b: '#4d9dff', dark: '#030716', back: 'circuit',
      skin: 'brightness(.7) contrast(1.35) hue-rotate(20deg) saturate(1.3)', prestigeSkin: 'brightness(.76) contrast(1.4) sepia(.55) saturate(1.7) hue-rotate(-14deg)',
      stinger: { wave: 'sine', notes: [91, 96, 103], gap: 0.04, dur: 0.5, sweep: [2000, 9000], noise: 'highpass', hit: false },
      finisher: ['slash', 'lance'],
    },
  },
  {
    rigId: 'CRUX-08', slug: 'crux08',
    emblemName: 'Fractured Shield Sigil', title1: 'Point-Guard', frame1Name: 'Scarred Gunmetal Frame', emote1Name: 'Hit Me Harder',
    vfxModuleId: 'intercept-wall', vfxModuleName: 'Shatter-Shockwave Intercept VFX', cardBackName: 'Kinetic Fracture Grid Back',
    skin1Name: 'Riot-Breaker CRUX-08', stingerName: 'Kinetic Impact Thud SFX', frame2Name: 'Crimson Glitch-Static Frame',
    title2: 'Counter-Vanguard', ultimateModuleId: 'fracture-breaker', ultimateVfxName: 'Crimson Glitch Quake Finisher',
    emote2Name: 'Return to Sender', prestigeSkinName: 'Shattered Vanguard CRUX-08', prestigeCrestName: 'Obsidian-Gold Fracture Crest', title3: 'Unbroken',
    look: {
      a: '#ff3b5c', b: '#8a8f9c', dark: '#0c0609', back: 'rift',
      skin: 'hue-rotate(200deg) saturate(1.2) brightness(1.05)', prestigeSkin: 'brightness(.74) contrast(1.45) sepia(.5) saturate(1.6) hue-rotate(-18deg)',
      stinger: { wave: 'triangle', notes: [36, 31], gap: 0.08, dur: 0.35, sweep: [900, 60], noise: 'lowpass', hit: true },
      finisher: ['quake', 'shatter'],
    },
  },
  {
    rigId: 'ANTE-21', slug: 'ante21',
    emblemName: 'Hex-Chip Dealer Sigil', title1: 'Card-Shark', frame1Name: 'Magenta Trim Frame', emote1Name: 'Check or Fold?',
    vfxModuleId: 'kinetic-ace', vfxModuleName: 'Neon Card-Fan Burst VFX', cardBackName: 'Stacked Deck Holo Back',
    skin1Name: 'High-Roller ANTE-21', stingerName: 'Kinetic Shuffle Snap SFX', frame2Name: 'Neon Jackpot Animated Frame',
    title2: 'Pit Boss', ultimateModuleId: 'royal-flush', ultimateVfxName: 'Triple-Arc Jackpot Barrage Finisher',
    emote2Name: 'House Always Wins', prestigeSkinName: 'House Sovereign ANTE-21', prestigeCrestName: 'Obsidian-Gold Dealer Crest', title3: 'All In',
    look: {
      a: '#ff4fd8', b: '#ffd86b', dark: '#1a0424', back: 'stars',
      skin: 'hue-rotate(40deg) saturate(1.5)', prestigeSkin: 'brightness(.78) contrast(1.35) sepia(.5) saturate(1.7)',
      stinger: { wave: 'square', notes: [88, 91, 95, 100], gap: 0.03, dur: 0.06, sweep: [3000, 8000], noise: 'highpass', hit: false },
      finisher: ['barrage', 'nova'],
    },
  },
];

// ============================================================================
// 3. REGISTRY BUILDER
// ============================================================================

/** Engine frame for a display name, or undefined while the frame is not in the game. */
export const rigOfName = (name: string): RigId | undefined => (Object.keys(RIGS) as RigId[]).find((r) => RIGS[r].name === name);

export const COSMETIC_ITEM_REGISTRY: Record<string, CosmeticItem> = {};
export const PERMANENT_MASTERY_TRACKS: Partial<Record<RigId, RigMasteryTrack>> = {};
/** Look data per live frame (colours, stinger, finisher shapes, the frame's name). */
export const RIG_LOOK: Partial<Record<RigId, RigCosmeticBlueprint['look'] & { name: string; slug: string }>> = {};
/** Blueprints waiting for their frame (e.g. ANTE-21). */
export const DORMANT_BLUEPRINTS: RigName[] = [];

for (const bp of BLUEPRINTS) {
  const rig = rigOfName(bp.rigId);
  if (!rig) { DORMANT_BLUEPRINTS.push(bp.rigId); continue; }
  RIG_LOOK[rig] = { ...bp.look, name: bp.rigId, slug: bp.slug };
  const s = bp.slug;
  const reg = (id: string, name: string, type: CosmeticItemType, rarity: CosmeticRarity, assetKey: string, targetModuleId?: string) => {
    COSMETIC_ITEM_REGISTRY[id] = { id, rigId: bp.rigId, rig, name, type, rarity, assetKey, ...(targetModuleId ? { targetModuleId } : {}), shopPurchasable: false, isPermanent: true };
    return id;
  };
  // The 15 permanent cosmetics
  const icon = reg(`cos_${s}_icon_01`, bp.emblemName, 'PROFILE_ICON', 'COMMON', `emblem:sig-${rig}`);
  const t1 = reg(`cos_${s}_title_01`, bp.title1, 'TITLE', 'COMMON', `title:${s}_t1`);
  const f1 = reg(`cos_${s}_frame_01`, bp.frame1Name, 'CARD_FRAME', 'RARE', `css:foil-m1-${rig}`);
  const e1 = reg(`cos_${s}_emote_01`, bp.emote1Name, 'TACTICAL_EMOTE', 'RARE', `emote:${s}_e1`);
  const vfx = reg(`cos_${s}_vfx_mod`, bp.vfxModuleName, 'MODULE_VFX_OVERRIDE', 'EPIC', `vfx:${s}_sig`, bp.vfxModuleId);
  const back = reg(`cos_${s}_cardback`, bp.cardBackName, 'CARD_BACK', 'RARE', `back:back-m-${rig}`);
  const sk1 = reg(`cos_${s}_skin_01`, bp.skin1Name, 'RIG_SKIN', 'EPIC', `filter:${bp.look.skin}`);
  const sting = reg(`cos_${s}_sfx_stinger`, bp.stingerName, 'PASSIVE_STINGER_SFX', 'EPIC', `sfx:st-${rig}`);
  const f2 = reg(`cos_${s}_frame_02`, bp.frame2Name, 'CARD_FRAME', 'EPIC', `css:foil-m2-${rig}`);
  const t2 = reg(`cos_${s}_title_02`, bp.title2, 'TITLE', 'EPIC', `title:${s}_t2`);
  const ult = reg(`cos_${s}_vfx_ult`, bp.ultimateVfxName, 'ULTIMATE_FINISHER_VFX', 'LEGENDARY', `finisher:${rig}`, bp.ultimateModuleId);
  const e2 = reg(`cos_${s}_emote_02`, bp.emote2Name, 'TACTICAL_EMOTE', 'LEGENDARY', `emote:${s}_e2_flex`);
  const skP = reg(`cos_${s}_skin_prestige`, bp.prestigeSkinName, 'RIG_SKIN', 'PRESTIGE', `filter:${bp.look.prestigeSkin}`);
  const crest = reg(`cos_${s}_crest_prestige`, bp.prestigeCrestName, 'ANIMATED_CREST', 'PRESTIGE', `crest:${rig}`);
  const t3 = reg(`cos_${s}_title_03`, bp.title3, 'TITLE', 'PRESTIGE', `title:${s}_t3_prestige`);

  const milestones: Record<number, { type: 'COSMETIC' | 'PRESTIGE_BUNDLE'; ids: string[] }> = {
    1: { type: 'COSMETIC', ids: [icon] }, 3: { type: 'COSMETIC', ids: [t1] }, 5: { type: 'COSMETIC', ids: [f1] },
    7: { type: 'COSMETIC', ids: [e1] }, 10: { type: 'COSMETIC', ids: [vfx] }, 12: { type: 'COSMETIC', ids: [back] },
    15: { type: 'COSMETIC', ids: [sk1] }, 18: { type: 'COSMETIC', ids: [sting] }, 20: { type: 'COSMETIC', ids: [f2] },
    23: { type: 'COSMETIC', ids: [t2] }, 25: { type: 'COSMETIC', ids: [ult] }, 28: { type: 'COSMETIC', ids: [e2] },
    30: { type: 'PRESTIGE_BUNDLE', ids: [skP, crest, t3] },
  };
  const nodes: MasteryRewardNode[] = [];
  for (let level = 1; level <= 30; level++) {
    const m = milestones[level];
    if (m) nodes.push({ level, xpRequiredTotal: getCumulativeXpForLevel(level), rewardType: m.type, cosmeticIds: m.ids });
    else {
      // Filler between milestones: Cred + Cosmetic Shards (Flux-Dust), growing every ten levels.
      const tier = level <= 10 ? 1 : level <= 20 ? 2 : 3;
      nodes.push({ level, xpRequiredTotal: getCumulativeXpForLevel(level), rewardType: 'CURRENCY', credAmount: tier * 50, shardAmount: tier * 25 });
    }
  }
  PERMANENT_MASTERY_TRACKS[rig] = { rigId: bp.rigId, rig, maxLevel: 30, isPermanent: true, expiresAt: null, nodes };
}

/** Registry items of one type (optionally for one frame). */
export const itemsOfType = (type: CosmeticItemType, rig?: RigId) =>
  Object.values(COSMETIC_ITEM_REGISTRY).filter((i) => i.type === type && (!rig || i.rig === rig));
/** The level a registry item unlocks at. */
export function unlockLevel(id: string): number | undefined {
  const it = COSMETIC_ITEM_REGISTRY[id];
  return it ? PERMANENT_MASTERY_TRACKS[it.rig]?.nodes.find((n) => n.cosmeticIds?.includes(id))?.level : undefined;
}
/** Which frame's Chain-Fuse an ultimate finisher plays on. */
export const finisherFor = (rig: RigId) => itemsOfType('ULTIMATE_FINISHER_VFX', rig)[0];
