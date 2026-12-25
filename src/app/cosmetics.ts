// ─── Mastery cosmetics: how each unlock id looks in the UI ───────────────────
// Unlock ids come from the Rewards Registry (data/rewards_registry.json).
import type { RigId } from '../engine';
import type { RewardType } from './mastery';

export const TITLES: Record<string, string> = {
  'title.overdrive-cadet': 'Overdrive Cadet',
  'title.first-strike-specialist': 'First-Strike Specialist',
  'title.combo-architect': 'Combo Architect',
  'title.unstoppable-bus': 'Unstoppable Bus',
};
export interface Badge { name: string; glyph: string; cls: string }
export const BADGES: Record<string, Badge> = {
  'badge.adrenaline-core': { name: 'Adrenaline Core', glyph: '◉', cls: 'bdg-core' },
  'badge.apex-striker': { name: 'Apex Striker', glyph: '⬢', cls: 'bdg-apex' },
};
export interface Emote { id: string; name: string; glyph: string; animated?: boolean }
export const EMOTES: Emote[] = [
  { id: 'emote.blade-salute', name: 'Blade Salute', glyph: '⚔' },
  { id: 'emote.overclock-grin', name: 'Overclock Grin', glyph: '⚡' },
  { id: 'emote.static-sweat', name: 'Static Sweat', glyph: '💧' },
  { id: 'emote.chain-fuse-hype', name: 'Chain-Fuse Hype', glyph: '⛓' },
  { id: 'emote.calculated', name: 'Calculated', glyph: '◎' },
  { id: 'emote.redline-alarm', name: 'Redline Alarm', glyph: '🚨' },
  { id: 'emote.limit-break-aura', name: 'Limit Break Aura', glyph: '✦', animated: true },
  { id: 'emote.gg-cross-slash', name: 'GG Cross-Slash', glyph: '✕', animated: true },
];
export const TOGGLES: Record<string, { name: string; slot: 'hitFx' | 'stinger' | 'trim'; note: string }> = {
  'hitfx.crimson-arcs': { name: 'Crimson Spark Arcs', slot: 'hitFx', note: 'When your Pulse-1/2/3 or Edge-Blade lands.' },
  'stinger.turbine-redline': { name: 'Turbine Redline', slot: 'stinger', note: 'Plays when you trigger a Chain-Fuse.' },
  'trim.striker-bus': { name: 'Striker Bus Conduits', slot: 'trim', note: 'Corner trim on the 3x3 board.' },
};
/** Modules that show the Crimson Spark Arcs hit VFX. */
export const HIT_FX_CARDS = ['pulse-1', 'pulse-2', 'pulse-3', 'edge-blade'];

export const TYPE_ICON: Record<RewardType, string> = {
  CURRENCY: '◆', TITLE: '❝', EMOTE_PACK: '☺', BADGE: '⬢', CUSTOM_SLOT: '+', RIG_SHADER: '◐', RIG_SKIN: '◑', HIT_VFX: '✶',
  AUDIO_STINGER: '♫', FORK_FINISH: '⑂', BOARD_TRIM: '▦', GUARANTEED_FORK: '★', MASTER_CHASSIS: '♛',
};
export const TYPE_LABEL: Record<RewardType, string> = {
  CURRENCY: 'Currency', TITLE: 'Title', EMOTE_PACK: 'Emotes', BADGE: 'Badge', CUSTOM_SLOT: 'Deck slot', RIG_SHADER: 'Shader', RIG_SKIN: 'Chassis palette',
  HIT_VFX: 'Hit VFX', AUDIO_STINGER: 'Audio stinger', FORK_FINISH: 'Fork finish', BOARD_TRIM: 'Board trim', GUARANTEED_FORK: 'Guaranteed Fork', MASTER_CHASSIS: 'Master chassis',
};
export const bootLogId = (rig: RigId) => `feature.boot-log.${rig}`;
