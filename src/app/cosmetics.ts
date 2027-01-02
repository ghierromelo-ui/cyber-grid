// ─── Mastery cosmetics: assets and equip slots for every registry reward ─────
// Unlock ids come from the Rewards Registry (data/rewards_registry.json). Each
// reward's assetRef points at a file under assets/cosmetics (SVG stickers,
// badges, crest, frame and trim; JSON configs for palettes, the visor layer,
// particles and the master chassis), a CSS class, or an audio cue.
import type { RigId } from '../engine';
import type { RewardType } from './mastery';
import { LADDER_TITLES } from './rankRewards';
import { COSMETIC_ITEM_REGISTRY, RIG_LOOK, itemsOfType, type CosmeticItem } from './masteryRegistry';

// ── Registry cosmetics: drawn from each frame's colours, so a new frame needs no new files ──
const svgUri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Split a caption into at most two balanced lines. */
function twoLines(text: string): string[] {
  const w = text.toUpperCase().split(' ');
  if (w.length < 2 || text.length <= 9) return [text.toUpperCase()];
  let best = 1, diff = Infinity;
  for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < diff) { diff = d; best = i; } }
  return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
}
/** A speech-bubble grid sticker in a frame's colours. */
export function stickerSvg(text: string, a: string, b: string, dark: string, flex: boolean): string {
  const lines = twoLines(text);
  const longest = Math.max(...lines.map((l) => l.length));
  const fs = Math.min(30, Math.floor(168 / Math.max(longest, 4)));
  const y0 = lines.length === 1 ? 58 + fs * 0.35 : 50 - fs * 0.1;
  const txt = lines.map((l, i) => `<text x="58" y="${(y0 + i * fs * 1.05).toFixed(1)}" text-anchor="middle" font-family="Impact,'Arial Black',sans-serif" font-style="italic" font-weight="900" font-size="${fs}" fill="#fff" stroke="${dark}" stroke-width="5" paint-order="stroke" letter-spacing=".5">${esc(l)}</text>`).join('');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>`
    + (flex ? `<g opacity=".55">${[0, 45, 90, 135].map((r) => `<rect x="56" y="-6" width="8" height="132" fill="${a}" transform="rotate(${r} 60 60)"/>`).join('')}</g>` : '')
    + `<path d="M12 16 L108 10 L102 84 L60 86 L34 110 L40 86 L8 88 Z" fill="${dark}" stroke="url(#g)" stroke-width="6" stroke-linejoin="round"/>`
    + `<path d="M20 22 L100 17 L98 30 L19 34 Z" fill="url(#g)" opacity=".85"/>${txt}</svg>`);
}
/** The obsidian-and-gold prestige crest, with the frame's colour in the core. */
export function crestSvg(a: string, b: string): string {
  const hex = (r: number) => Array.from({ length: 6 }, (_, i) => { const t = (Math.PI / 3) * i - Math.PI / 2; return `${(50 + r * Math.cos(t)).toFixed(1)},${(50 + r * Math.sin(t)).toFixed(1)}`; }).join(' ');
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="au" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2b0"/><stop offset=".45" stop-color="#ffd86b"/><stop offset="1" stop-color="#8a5a12"/></linearGradient>`
    + `<radialGradient id="core"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs>`
    + `${[0, 60, 120].map((r) => `<path d="M50 2 L54 20 L50 24 L46 20 Z" fill="url(#au)" transform="rotate(${r} 50 50)"/><path d="M50 98 L54 80 L50 76 L46 80 Z" fill="url(#au)" transform="rotate(${r} 50 50)"/>`).join('')}`
    + `<polygon points="${hex(38)}" fill="#0b0b12" stroke="url(#au)" stroke-width="6"/><polygon points="${hex(27)}" fill="none" stroke="url(#au)" stroke-width="1.5" opacity=".7"/>`
    + `<polygon points="${hex(15)}" fill="url(#core)"/><path d="M50 30 L53 47 L70 50 L53 53 L50 70 L47 53 L30 50 L47 47 Z" fill="#fff" opacity=".85"/></svg>`);
}
const lookOf = (it: CosmeticItem) => RIG_LOOK[it.rig]!;
const REG_TITLES = Object.fromEntries(itemsOfType('TITLE').map((i) => [i.id, i.name]));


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
  ...REG_TITLES,
};
export interface Badge { name: string; src: string; cls: string; animated: boolean }
/** Avatar badges (front layer) and crests (back layer) on profile and lobby cards. */
export const BADGES: Record<string, Badge> = {
  'badge.adrenaline-core': { name: 'Adrenaline Core', src: ASSET_URL['badges/adrenaline-core.svg'], cls: 'bdg-core', animated: true },
};
export const CRESTS: Record<string, Badge> = {
  'crest.apex-striker': { name: 'Apex Striker', src: ASSET_URL['crests/apex-striker.svg'], cls: 'crest-apex', animated: true },
  ...Object.fromEntries(itemsOfType('ANIMATED_CREST').map((i) => [i.id, { name: i.name, src: crestSvg(lookOf(i).a, lookOf(i).b), cls: 'crest-prestige', animated: true }])),
};
export interface Emote { id: string; name: string; src: string; animated?: boolean; pack: number; rig?: RigId }
interface PackFile { pack: number; animated: boolean; stickers: { id: string; name: string; sprite: string }[] }
export const EMOTES: Emote[] = [1, 2, 3].flatMap((n) => {
  const pk = ASSET_JSON[`emotes/pack-${n}.json`] as PackFile;
  return pk.stickers.map((s) => ({ id: s.id, name: s.name, src: ASSET_URL[`emotes/${s.sprite}`], animated: pk.animated, pack: n }));
}).concat(itemsOfType('TACTICAL_EMOTE').map((i) => {
  const L = lookOf(i), flex = i.rarity === 'LEGENDARY';
  return { id: i.id, name: i.name, src: stickerSvg(i.name, L.a, L.b, L.dark, flex), animated: flex, pack: 0, rig: i.rig };
}));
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
export const HIT_FX: Record<string, HitFxFile> = {
  'hitfx.crimson-arcs': ASSET_JSON['particles/crimson-spark-arcs.json'] as HitFxFile,
  // Registry: one signature Module per frame, in that frame's colours.
  ...Object.fromEntries(itemsOfType('MODULE_VFX_OVERRIDE').map((i) => {
    const L = lookOf(i);
    return [i.id, { id: i.id, name: i.name, cards: [i.targetModuleId!], emitter: { sparks: 18, arcs: 4, lifeMs: 800, speed: [42, 104], spreadDeg: 360, size: [2, 5], gravity: 40, colors: [L.a, L.b, '#ffffff', L.a], arcColor: L.a, arcGlow: '#ffffff' } }];
  })),
};
/** Registry Module VFX, passive stingers and Chain-Fuse finishers are worn per frame. */
export const RIG_FX = (type: 'MODULE_VFX_OVERRIDE' | 'PASSIVE_STINGER_SFX' | 'ULTIMATE_FINISHER_VFX', rig: RigId) => itemsOfType(type, rig);
export const regItem = (id: string | undefined) => (id ? COSMETIC_ITEM_REGISTRY[id] : undefined);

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
  PROFILE_ICON: '⬢', CARD_FRAME: '▣', CARD_BACK: '▤', TACTICAL_EMOTE: '☺', MODULE_VFX_OVERRIDE: '✶', PASSIVE_STINGER_SFX: '♫',
  ULTIMATE_FINISHER_VFX: '✹', ANIMATED_CREST: '✸', PRESTIGE_BUNDLE: '♛',
};
export const TYPE_LABEL: Record<RewardType, string> = {
  CURRENCY: 'Currency', TITLE: 'Title', EMOTE_PACK: 'Emotes', BADGE: 'Badge', CUSTOM_SLOT: 'Look slot', RIG_SHADER: 'Visor shader', RIG_SKIN: 'Chassis skin',
  PROFILE_ICON: 'Emblem', CARD_FRAME: 'Card finish', CARD_BACK: 'Card back', TACTICAL_EMOTE: 'Grid sticker', MODULE_VFX_OVERRIDE: 'Module VFX',
  PASSIVE_STINGER_SFX: 'Passive stinger', ULTIMATE_FINISHER_VFX: 'Chain-Fuse finisher', ANIMATED_CREST: 'Animated crest', PRESTIGE_BUNDLE: 'Prestige set',
  HIT_VFX: 'Hit VFX', AUDIO_STINGER: 'Audio stinger', FORK_FINISH: 'Fork finish', BOARD_TRIM: 'Board trim', GUARANTEED_FORK: 'Guaranteed Fork', MASTER_CHASSIS: 'Master chassis',
};
export const bootLogId = (rig: RigId) => `feature.boot-log.${rig}`;

/** Per-frame card finishes (the foil slot sets them as a body class). */
export function masteryCss(): string {
  return Object.entries(RIG_LOOK).map(([rig, L]) => L && [
    `:is(body.foil-m1-${rig},.foil-m1-${rig}) .card{--fa:${L.a};--fb:${L.b};box-shadow:0 0 0 2px #e4e9f2,0 0 0 5px ${L.b},0 0 0 7px ${L.a},0 0 16px ${L.a}88}`,
    `:is(body.foil-m2-${rig},.foil-m2-${rig}) .card{--fa:${L.a};--fb:${L.b};animation:mfoil 1.8s ease-in-out infinite}`,
  ].join('\n')).join('\n');
}
if (typeof document !== 'undefined' && !document.getElementById('mastery-looks')) {
  const st = document.createElement('style'); st.id = 'mastery-looks'; st.textContent = masteryCss(); document.head.appendChild(st);
}
