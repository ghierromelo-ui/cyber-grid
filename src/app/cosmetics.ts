// ─── Mastery cosmetics: assets and equip slots for every registry reward ─────
// Unlock ids come from the Rewards Registry (data/rewards_registry.json). Each
// reward's assetRef points at a file under assets/cosmetics (SVG stickers,
// badges, crest, frame and trim; JSON configs for palettes, the visor layer,
// particles and the master chassis), a CSS class, or an audio cue.
import type { RigId } from '../engine';
import type { RewardType } from './mastery';
import { LADDER_TITLES } from './rankRewards';

/** Every file under assets/cosmetics, by path relative to it (e.g. "emotes/calculated.svg") → URL. */
const URLS = import.meta.glob<string>('./assets/cosmetics/**/*.{svg,png}', { eager: true, import: 'default', query: '?url' });
const JSONS = import.meta.glob<unknown>('./assets/cosmetics/**/*.json', { eager: true, import: 'default' });
const rel = (k: string) => k.replace('./assets/cosmetics/', '');
export const ASSET_URL: Record<string, string> = Object.fromEntries(Object.entries(URLS).map(([k, v]) => [rel(k), v]));
export const ASSET_JSON: Record<string, unknown> = Object.fromEntries(Object.entries(JSONS).map(([k, v]) => [rel(k), v]));
/** Resolve "asset:<path>" (or a bare path) to a URL or parsed JSON. */
export const assetUrl = (ref: string) => ASSET_URL[ref.replace(/^asset:cosmetics\//, '')];
export const assetJson = <T,>(ref: string) => ASSET_JSON[ref.replace(/^asset:cosmetics\//, '')] as T | undefined;

export const TITLES: Record<string, string> = {
  'title.overdrive-cadet': 'Overdrive Cadet',
  'title.first-strike-specialist': 'First-Strike Specialist',
  'title.combo-architect': 'Combo Architect',
  'title.unstoppable-bus': 'Unstoppable Bus',
  ...LADDER_TITLES,
};
export interface Badge { name: string; src: string; cls: string; animated: boolean }
/** Avatar badges (front layer) and crests (back layer) on profile and lobby cards. */
export const BADGES: Record<string, Badge> = {
  'badge.adrenaline-core': { name: 'Adrenaline Core', src: ASSET_URL['badges/adrenaline-core.svg'], cls: 'bdg-core', animated: true },
};
export const CRESTS: Record<string, Badge> = {
  'crest.apex-striker': { name: 'Apex Striker', src: ASSET_URL['crests/apex-striker.svg'], cls: 'crest-apex', animated: true },
};
export interface Emote { id: string; name: string; src: string; animated?: boolean; pack: number }
interface PackFile { pack: number; animated: boolean; stickers: { id: string; name: string; sprite: string }[] }
export const EMOTES: Emote[] = [1, 2, 3].flatMap((n) => {
  const pk = ASSET_JSON[`emotes/pack-${n}.json`] as PackFile;
  return pk.stickers.map((s) => ({ id: s.id, name: s.name, src: ASSET_URL[`emotes/${s.sprite}`], animated: pk.animated, pack: n }));
});
export const emoteById = (id: string) => EMOTES.find((e) => e.id === id);
export const BOOT_FRAME = ASSET_URL['frames/boot-log.svg'];
export const TRIM_SRC: Record<string, string> = { 'trim.striker-bus': ASSET_URL['trims/striker-bus.svg'] };

// ── Rig layers ──
export interface VisorPose { mask: string; x: number; y: number; width: number; height: number; center: [number, number] }
export interface VisorDef { id: string; name: string; rig: string; tint: { matrix: number[] }; glow: string; flare: { color: string; period: number }; poses: Record<string, VisorPose> }
/** Visor shaders by unlock id, with the Rig they fit. */
export const VISORS: Record<string, { def: VisorDef; rig: RigId; masks: Record<string, string> }> = {
  'visor.solar-flare-amber': (() => {
    const def = ASSET_JSON['visor/solar-flare-amber.json'] as VisorDef;
    return { def, rig: 'striker' as RigId, masks: Object.fromEntries(Object.entries(def.poses).map(([p, v]) => [p, ASSET_URL[`visor/${v.mask}`]])) };
  })(),
};
export const visorFits = (id: string, rig: RigId) => VISORS[id]?.rig === rig;

export interface MasterDef { id: string; name: string; palette: string; wings: { feathers: number; spreadDeg: number; baseDeg: number; length: number; colors: string[] }; plume: { colors: string[]; periodS: number }; finisher: { turn: number; banner: string; durationMs: number } }
/** Master chassis skins by unlock id: a palette remap, the aura overlay, and the finisher. */
export const MASTERS: Record<string, { def: MasterDef; rig: RigId; palette: string; aura: string; finisher: string }> = {
  'master.ascendant-solar-prime': (() => {
    const def = ASSET_JSON['rigs/ascendant-solar-prime.json'] as MasterDef;
    return { def, rig: 'striker' as RigId, palette: 'ascendant-solar-prime', aura: 'solar-prime', finisher: 'solar-prime' };
  })(),
};
export const masterSkin = (id: string) => MASTERS[id];
export const SOLAR_PRIME = MASTERS['master.ascendant-solar-prime'].def;

export interface SparkConfig { sparks: number; arcs: number; lifeMs: number; speed: [number, number]; spreadDeg: number; size: [number, number]; gravity: number; colors: string[]; arcColor: string; arcGlow: string }
interface HitFxFile { id: string; name: string; cards: string[]; emitter: SparkConfig }
/** Hit VFX by unlock id: which Modules trigger it and the particle emitter config. */
export const HIT_FX: Record<string, HitFxFile> = { 'hitfx.crimson-arcs': ASSET_JSON['particles/crimson-spark-arcs.json'] as HitFxFile };

/** Slots with one item each: equip or take off. */
export const TOGGLES: Record<string, { name: string; slot: 'hitFx' | 'stinger' | 'trim'; note: string }> = {
  'hitfx.crimson-arcs': { name: 'Crimson Spark Arcs', slot: 'hitFx', note: 'Spark arcs when your Pulse-1/2/3 or Edge-Blade resolves.' },
  'stinger.turbine-redline': { name: 'Turbine Redline', slot: 'stinger', note: 'Replaces the Chain-Fuse sound when you complete one.' },
  'trim.striker-bus': { name: 'Striker Bus Conduits', slot: 'trim', note: 'Crimson-gold rails around your half of the board.' },
};
/** Modules that show the Crimson Spark Arcs hit VFX. */
export const HIT_FX_CARDS = HIT_FX['hitfx.crimson-arcs'].cards;

export const TYPE_ICON: Record<RewardType, string> = {
  CURRENCY: '◆', TITLE: '❝', EMOTE_PACK: '☺', BADGE: '⬢', CUSTOM_SLOT: '+', RIG_SHADER: '◐', RIG_SKIN: '◑', HIT_VFX: '✶',
  AUDIO_STINGER: '♫', FORK_FINISH: '⑂', BOARD_TRIM: '▦', GUARANTEED_FORK: '★', MASTER_CHASSIS: '♛',
};
export const TYPE_LABEL: Record<RewardType, string> = {
  CURRENCY: 'Currency', TITLE: 'Title', EMOTE_PACK: 'Emotes', BADGE: 'Badge', CUSTOM_SLOT: 'Look slot', RIG_SHADER: 'Visor shader', RIG_SKIN: 'Chassis palette',
  HIT_VFX: 'Hit VFX', AUDIO_STINGER: 'Audio stinger', FORK_FINISH: 'Fork finish', BOARD_TRIM: 'Board trim', GUARANTEED_FORK: 'Guaranteed Fork', MASTER_CHASSIS: 'Master chassis',
};
export const bootLogId = (rig: RigId) => `feature.boot-log.${rig}`;
