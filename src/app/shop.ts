// ─── Shop: free to play, cosmetic-only, never pay-to-win ────────────────────
// Everything is earned by playing: Cred from matches, missions, ladder ranks
// and seasons buys shop items, and a few exclusives come only from weekly
// events. There is no real-money price anywhere. Hard rules, checked by tests:
//   • every shop item has a Cred price, or is an event reward (never both);
//   • Rigs, Cred, Clock-Shards, Sync-Bits and Flux-Dust are never sold;
//   • no item changes Power, Bandwidth, cards, matchmaking or match rules,
//     and nothing is random: daily deals rotate by date, the same for everyone.
import { RIGS, type RigId } from '../engine';
import { COSMETIC_ITEM_REGISTRY, unlockLevel, type CosmeticItem } from './masteryRegistry';

export type ShopCategory = 'rig' | 'skin' | 'foil' | 'cardback' | 'board' | 'audio' | 'profile' | 'convenience';
export type EquipSlot =
  | `skin:${RigId}` | 'foil' | 'cardback' | 'board' | 'sfx' | 'haptics' | 'emblem' | 'banner' | 'frame';
export type ShopRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'prestige';

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  desc: string;
  /** Cred price. Event exclusives have none: they are earned, never bought. */
  price: { cred: number } | null;
  /** 'event': granted by the named weekly event only. 'mastery': earned on a frame's Mastery track, never sold. */
  source?: 'shop' | 'event' | 'mastery';
  /** Mastery items: the track level that unlocks it. */
  masteryLevel?: number;
  event?: string;
  /** Cosmetics occupy one slot; buying or earning never equips anything, the player does. */
  slot?: EquipSlot;
  /** Rig this item is for (skins), or the Rig it unlocks (category 'rig'). */
  rig?: RigId;
  /** Other entitlements needed first (e.g. a CHRONO skin needs CHRONO-07). */
  requires?: string[];
  /** Stackable convenience items (extra deck slots). Default 1. */
  maxOwned?: number;
  /** Presentation data: CSS class or filter the item applies. */
  look?: string;
  /** Shop card trim only. */
  rarity?: ShopRarity;
}

const skin = (rig: RigId, id: string, name: string, desc: string, look: string, cred: number, rarity: ShopRarity = 'rare'): ShopItem => ({
  id, name, category: 'skin', desc, price: { cred }, slot: `skin:${rig}`, rig, look, rarity, requires: rig === 'chrono' || rig === 'salvage' || rig === 'zenith' || rig === 'torch' || rig === 'lobo' || rig === 'crux' ? [`rig-${rig}`] : undefined,
});
const emblem = (id: string, name: string, look: string, cred: number, rarity: ShopRarity = 'common'): ShopItem => ({
  id, name, category: 'profile', slot: 'emblem', look, price: { cred }, rarity, desc: 'Shown next to your handle and in the VS screen.',
});

export const CATALOG: ShopItem[] = [
  { id: 'rig-chrono', name: 'CHRONO-07', category: 'rig', rig: 'chrono', price: { cred: 600 }, rarity: 'legendary',
    desc: 'Time-control Rig: Stasis, delayed traps, echoes and a once-per-match rewind. Earned with Cred only.' },
  { id: 'rig-salvage', name: 'SALVAGE-04', category: 'rig', rig: 'salvage', price: { cred: 1500 }, rarity: 'legendary',
    desc: 'Recycle Rig: 3 Bandwidth from Turn 1, free first UNINSTALL, Scrap Charges and the ZERO-WASTE fuse. Earned with Cred only.' },
  { id: 'rig-zenith', name: 'ZENITH-05', category: 'rig', rig: 'zenith', price: { cred: 1500 }, rarity: 'legendary',
    desc: 'Charge Rig: banks unspent Bandwidth as Charges, fires Beams down rows and columns, and the ZENITH-RAY fuse. Earned with Cred only.' },
  { id: 'rig-torch', name: 'TORCH-23', category: 'rig', rig: 'torch', price: { cred: 1500 }, rarity: 'legendary',
    desc: 'Wildfire Rig: sets tiles on fire that burn Rival Modules every turn, walks through its own flames, and the SUPERNOVA-DRIVE fuse. Earned with Cred only.' },
  { id: 'rig-lobo', name: 'LOBO-13', category: 'rig', rig: 'lobo', price: { cred: 1500 }, rarity: 'legendary',
    desc: 'Hunter Rig: MARKS the strongest Rival, strikes it from anywhere with a sheathed blade, cloaks when it stands alone, and the PHANTOM-WOLF fuse. Earned with Cred only.' },
  { id: 'rig-crux', name: 'CRUX-08', category: 'rig', rig: 'crux', price: { cred: 1500 }, rarity: 'legendary',
    desc: 'Kinetic Rig: turns every hit it survives into Kinetic, GLITCHES enemy Ongoings, catches shots with Intercept-Wall, and the FRACTURE-BREAKER fuse. Earned with Cred only.' },

  skin('striker', 'skin-striker-crimson', 'Crimson Overdrive', 'Red-hot chassis glow for STRIKER-01.', 'hue-rotate(165deg) saturate(1.25)', 240),
  skin('striker', 'skin-striker-solar', 'Solar Gold', 'Gold plating and amber visor for STRIKER-01.', 'hue-rotate(205deg) saturate(1.4) brightness(1.08)', 240),
  skin('striker', 'skin-striker-glitch', 'Glitch Violet', 'Ultraviolet plating with a corrupted-signal sheen for STRIKER-01.', 'hue-rotate(60deg) saturate(1.5) contrast(1.1)', 320, 'epic'),
  skin('striker', 'skin-striker-arctic', 'Arctic Shell', 'Snow-white armour and an ice-blue blade for STRIKER-01.', 'saturate(.35) brightness(1.18) contrast(1.05)', 280),
  skin('aegis', 'skin-aegis-onyx', 'Onyx Knight', 'Midnight armour and a gunmetal cannon for AEGIS-09.', 'grayscale(.7) brightness(.82) contrast(1.25)', 240),
  skin('aegis', 'skin-aegis-jade', 'Jade Ward', 'Jade plating and visor glow for AEGIS-09.', 'hue-rotate(250deg) saturate(1.2)', 240),
  skin('aegis', 'skin-aegis-bastion', 'Crimson Bastion', 'Siege-red plating and a white-hot drill for AEGIS-09.', 'hue-rotate(150deg) saturate(1.35)', 320, 'epic'),
  skin('aegis', 'skin-aegis-sunforge', 'Sunforge', 'Forge-gold armour for AEGIS-09.', 'hue-rotate(200deg) saturate(1.5) brightness(1.1)', 280),
  skin('chrono', 'skin-chrono-ember', 'Ember Epoch', 'Burning-sand hourglass for CHRONO-07.', 'hue-rotate(140deg) saturate(1.3)', 240),
  skin('chrono', 'skin-chrono-frost', 'Frost Epoch', 'Frozen-time palette for CHRONO-07.', 'hue-rotate(-60deg) saturate(.9) brightness(1.1)', 240),
  skin('chrono', 'skin-chrono-verdant', 'Verdant Hour', 'Moss-green clockwork for CHRONO-07.', 'hue-rotate(-140deg) saturate(1.2)', 280),
  skin('salvage', 'skin-salvage-rust', 'Rust Bucket', 'Weathered orange plating for SALVAGE-04.', 'hue-rotate(-170deg) saturate(1.2)', 240),
  skin('salvage', 'skin-salvage-chrome', 'Polished Chrome', 'Mirror-bright chassis for SALVAGE-04.', 'saturate(.3) brightness(1.2) contrast(1.1)', 280),
  skin('zenith', 'skin-zenith-cobalt', 'Cobalt Visor', 'Blue-lit suit and an ice visor for ZENITH-05.', 'hue-rotate(200deg) saturate(1.2)', 240),
  skin('torch', 'skin-torch-bluefire', 'Blue Flame', 'Cobalt armour and a white-blue blaze for TORCH-23.', 'hue-rotate(195deg) saturate(1.3)', 240),
  skin('lobo', 'skin-lobo-crimson', 'Crimson Fang', 'Blood-red cloak lining and a red-lit mask for LOBO-13.', 'hue-rotate(150deg) saturate(1.3)', 240),
  skin('lobo', 'skin-lobo-ghost', 'White Ghost', 'Pale armour and a frost-white storm cloak for LOBO-13.', 'saturate(.3) brightness(1.15) contrast(1.05)', 280),
  skin('crux', 'skin-crux-cobalt', 'Cobalt Fracture', 'Blue-lit cracks and a steel-blue cape for CRUX-08.', 'hue-rotate(210deg) saturate(1.2)', 240),
  skin('crux', 'skin-crux-gold', 'Gilded Scar', 'Gold-lit cracks and a bronze cape for CRUX-08.', 'hue-rotate(40deg) saturate(1.4) brightness(1.08)', 280),
  skin('torch', 'skin-torch-obsidian', 'Obsidian Ash', 'Charred black armour with embers for TORCH-23.', 'grayscale(.75) brightness(.8) contrast(1.3)', 280),
  skin('zenith', 'skin-zenith-stealth', 'Stealth Ops', 'Matte grey armour with a dim visor for ZENITH-05.', 'grayscale(.85) brightness(.85) contrast(1.2)', 280),
  skin('chrono', 'skin-chrono-void', 'Void Dial', 'Near-black chassis with a starlit core for CHRONO-07.', 'brightness(.7) contrast(1.4) saturate(1.3)', 320, 'epic'),

  { id: 'foil-prism', name: 'Prism Foil', category: 'foil', slot: 'foil', look: 'foil-prism', price: { cred: 300 }, rarity: 'epic',
    desc: 'Holographic animated border on every Module you own.' },
  { id: 'foil-gold', name: 'Gold Trim', category: 'foil', slot: 'foil', look: 'foil-gold', price: { cred: 200 }, rarity: 'rare', desc: 'Secret-rare gold frame on your Modules.' },
  { id: 'foil-obsidian', name: 'Obsidian Trim', category: 'foil', slot: 'foil', look: 'foil-obsidian', price: { cred: 200 }, rarity: 'rare', desc: 'Black glass frame with a violet edge.' },
  { id: 'foil-emerald', name: 'Emerald Circuit', category: 'foil', slot: 'foil', look: 'foil-emerald', price: { cred: 180 }, rarity: 'common', desc: 'Green circuit-trace border on your Modules.' },
  { id: 'foil-plasma', name: 'Plasma Pulse', category: 'foil', slot: 'foil', look: 'foil-plasma', price: { cred: 380 }, rarity: 'legendary', desc: 'A pink-and-cyan plasma ring that breathes around every Module.' },

  // Fork frames: extra finishes to choose when you Fork a Prime Module (see kernel.ts).
  { id: 'fork-chrome', name: 'Chrome Fork frame', category: 'foil', price: { cred: 250 }, rarity: 'rare',
    desc: 'Adds the Chrome finish to the Fork menu of every Prime Module.' },
  { id: 'fork-obsidian', name: 'Obsidian Fork frame', category: 'foil', price: { cred: 250 }, rarity: 'rare',
    desc: 'Adds the Obsidian finish to the Fork menu of every Prime Module.' },

  { id: 'board-hex', name: 'Hex Lattice', category: 'board', slot: 'board', look: 'theme-hex', price: { cred: 250 }, rarity: 'rare', desc: 'Hex-grid arena theme under the 3x3 board.' },
  { id: 'board-cryo', name: 'Cryo Grid', category: 'board', slot: 'board', look: 'theme-cryo', price: { cred: 250 }, rarity: 'rare', desc: 'Frosted glass tiles and an icy rim.' },
  { id: 'board-redline', name: 'Redline', category: 'board', slot: 'board', look: 'theme-redline', price: { cred: 300 }, rarity: 'epic', desc: 'Board lighting that turns red-hot when the match is Overclocked.' },
  { id: 'board-sunset', name: 'Synth Sunset', category: 'board', slot: 'board', look: 'theme-sunset', price: { cred: 280 }, rarity: 'rare', desc: 'A retro horizon glowing behind the tiles.' },
  { id: 'board-matrix', name: 'Data Rain', category: 'board', slot: 'board', look: 'theme-matrix', price: { cred: 340 }, rarity: 'epic', desc: 'Green code streams falling under the grid.' },
  { id: 'board-gold', name: 'Gilded Grid', category: 'board', slot: 'board', look: 'theme-gold', price: { cred: 420 }, rarity: 'legendary', desc: 'Polished gold rails and a slow light sweep.' },

  { id: 'sfx-retro', name: 'Retro Cyber SFX', category: 'audio', slot: 'sfx', look: 'retro', price: { cred: 150 }, rarity: 'rare', desc: 'Square-wave chiptune sound effects.' },
  { id: 'haptics-pulse', name: 'Haptic Pulse', category: 'audio', slot: 'haptics', look: 'pulse', price: { cred: 100 }, rarity: 'common', desc: 'Phone vibration on lock-in, Chain-Fuse and destroy (devices that support it).' },

  emblem('emblem-bolt', 'Bolt Emblem', '⚡', 80),
  emblem('emblem-crown', 'Crown Emblem', '♛', 120, 'rare'),
  emblem('emblem-hourglass', 'Hourglass Emblem', '⧗', 80),
  emblem('emblem-star', 'Nova Emblem', '★', 80),
  emblem('emblem-comet', 'Comet Emblem', '☄', 120, 'rare'),
  emblem('emblem-swords', 'Crossed Blades', '⚔', 120, 'rare'),
  emblem('emblem-hexcore', 'Hex Core', '⬢', 160, 'epic'),
  { id: 'banner-aurora', name: 'Aurora Banner', category: 'profile', slot: 'banner', look: 'banner-aurora', price: { cred: 120 }, rarity: 'common', desc: 'Profile banner behind your bot.' },
  { id: 'banner-circuit', name: 'Circuit Banner', category: 'profile', slot: 'banner', look: 'banner-circuit', price: { cred: 120 }, rarity: 'common', desc: 'Profile banner behind your bot.' },
  { id: 'banner-sunset', name: 'Synth Sunset Banner', category: 'profile', slot: 'banner', look: 'banner-sunset', price: { cred: 160 }, rarity: 'rare', desc: 'A neon horizon behind your bot.' },
  { id: 'banner-ember', name: 'Ember Banner', category: 'profile', slot: 'banner', look: 'banner-ember', price: { cred: 200 }, rarity: 'epic', desc: 'Drifting sparks behind your bot.' },
  { id: 'frame-gold', name: 'Gold Badge Frame', category: 'profile', slot: 'frame', look: 'frame-gold', price: { cred: 150 }, rarity: 'rare', desc: 'Gold ring around your bot portrait.' },
  { id: 'frame-neon', name: 'Neon Ring', category: 'profile', slot: 'frame', look: 'frame-neon', price: { cred: 150 }, rarity: 'rare', desc: 'A cyan-and-pink neon ring around your bot portrait.' },
  { id: 'frame-holo', name: 'Holo Halo', category: 'profile', slot: 'frame', look: 'frame-holo', price: { cred: 260 }, rarity: 'epic', desc: 'A turning rainbow halo around your bot portrait.' },

  // Card backs: the face-down side of your Modules, seen when cards land before the reveal.
  { id: 'back-circuit', name: 'Gold Circuit', category: 'cardback', slot: 'cardback', look: 'back-circuit', price: { cred: 120 }, rarity: 'common', desc: 'Gold traces on deep teal.' },
  { id: 'back-chevron', name: 'Pulse Chevron', category: 'cardback', slot: 'cardback', look: 'back-chevron', price: { cred: 120 }, rarity: 'common', desc: 'Mint chevrons racing upward.' },
  { id: 'back-hive', name: 'Neon Hive', category: 'cardback', slot: 'cardback', look: 'back-hive', price: { cred: 160 }, rarity: 'rare', desc: 'A magenta honeycomb.' },
  { id: 'back-striker', name: 'Blade Edge', category: 'cardback', slot: 'cardback', look: 'back-striker', price: { cred: 180 }, rarity: 'rare', desc: 'Slash marks in STRIKER-01 crimson and steel.' },
  { id: 'back-aegis', name: 'Shell Plate', category: 'cardback', slot: 'cardback', look: 'back-aegis', price: { cred: 180 }, rarity: 'rare', desc: 'Armour plating in AEGIS-09 blue.' },
  { id: 'back-chrono', name: 'Clockwork', category: 'cardback', slot: 'cardback', look: 'back-chrono', price: { cred: 180 }, rarity: 'rare', desc: 'Turning dials in CHRONO-07 violet.' },
  { id: 'back-salvage', name: 'Scrap Yard', category: 'cardback', slot: 'cardback', look: 'back-salvage', price: { cred: 180 }, rarity: 'rare', desc: 'Hazard chevrons in SALVAGE-04 pink.' },
  { id: 'back-zenith', name: 'Visor Flare', category: 'cardback', slot: 'cardback', look: 'back-zenith', price: { cred: 180 }, rarity: 'rare', desc: 'Red beams on black and gold, for ZENITH-05.' },
  { id: 'back-lobo', name: 'Moon Fang', category: 'cardback', slot: 'cardback', look: 'back-lobo', price: { cred: 180 }, rarity: 'rare', desc: 'A cyan katana slash on midnight blue, for LOBO-13.' },
  { id: 'back-crux', name: 'Fault Line', category: 'cardback', slot: 'cardback', look: 'back-crux', price: { cred: 180 }, rarity: 'rare', desc: 'Crimson cracks across dark steel plate, for CRUX-08.' },
  { id: 'back-torch', name: 'Wildfire', category: 'cardback', slot: 'cardback', look: 'back-torch', price: { cred: 180 }, rarity: 'rare', desc: 'Flame rays on black and crimson, for TORCH-23.' },
  { id: 'back-ember', name: 'Ember Core', category: 'cardback', slot: 'cardback', look: 'back-ember', price: { cred: 240 }, rarity: 'epic', desc: 'Molten rays around a burning core.' },
  { id: 'back-signal', name: 'Deep Signal', category: 'cardback', slot: 'cardback', look: 'back-signal', price: { cred: 400 }, rarity: 'legendary', desc: 'A starfield with a slow neon shimmer.' },

  // Weekly-event exclusives: earned by finishing that event's final tier.
  { id: 'back-rift', name: 'Rift Back', category: 'cardback', slot: 'cardback', look: 'back-rift', price: null, source: 'event', event: 'ev-rift', rarity: 'epic',
    desc: 'A violet tear in time on every card back. Time Rift event reward.' },
  { id: 'banner-rift', name: 'Time Rift Banner', category: 'profile', slot: 'banner', look: 'banner-rift', price: null, source: 'event', event: 'ev-rift', rarity: 'epic',
    desc: 'A violet tear in time behind your bot. Time Rift event reward.' },
  { id: 'emblem-gear', name: 'Gearheart Emblem', category: 'profile', slot: 'emblem', look: '⚙', price: null, source: 'event', event: 'ev-redline', rarity: 'epic',
    desc: 'A brass gear next to your handle. Redline Rally event reward.' },
  { id: 'board-nebula', name: 'Nebula Grid', category: 'board', slot: 'board', look: 'theme-nebula', price: null, source: 'event', event: 'ev-masters', rarity: 'legendary',
    desc: 'A drifting starfield under the board. Grid Masters event reward.' },

  // Content update: ZENITH-05 and SALVAGE-04 launch items, using their banner art.
  skin('zenith', 'skin-zenith-gilded', 'Gilded Visor', 'Gold-plated suit and a white-hot visor for ZENITH-05.', 'hue-rotate(25deg) saturate(1.5) brightness(1.12)', 320, 'epic'),
  skin('salvage', 'skin-salvage-neon', 'Neon Junker', 'Cyan-and-magenta circuit glow for SALVAGE-04.', 'hue-rotate(-40deg) saturate(1.6) brightness(1.05)', 320, 'epic'),
  skin('aegis', 'skin-aegis-cobalt', 'Cobalt Rampart', 'Deep-blue plating and a cyan core for AEGIS-09.', 'hue-rotate(-25deg) saturate(1.4)', 260),
  skin('striker', 'skin-striker-midnight', 'Midnight Edge', 'Black steel with a violet edge for STRIKER-01.', 'brightness(.78) contrast(1.35) saturate(1.2) hue-rotate(40deg)', 300, 'epic'),
  { id: 'board-skyline', name: 'Visor Skyline', category: 'board', slot: 'board', look: 'theme-skyline', price: { cred: 450 }, rarity: 'legendary',
    desc: 'The night city from the ZENITH-05 reveal, glowing under your grid.' },
  { id: 'board-railyard', name: 'Railgun Grid', category: 'board', slot: 'board', look: 'theme-railyard', price: { cred: 450 }, rarity: 'legendary',
    desc: 'The cyan-and-pink lattice from the SALVAGE-04 reveal under your grid.' },
  { id: 'back-beam', name: 'Beam Lattice', category: 'cardback', slot: 'cardback', look: 'back-beam', price: { cred: 200 }, rarity: 'rare', desc: 'Crimson beams crossing a black grid.' },
  { id: 'back-railgun', name: 'Railgun Rings', category: 'cardback', slot: 'cardback', look: 'back-railgun', price: { cred: 220 }, rarity: 'rare', desc: 'Pink shock rings on cyan circuitry.' },
  { id: 'foil-crimson', name: 'Crimson Charge', category: 'foil', slot: 'foil', look: 'foil-crimson', price: { cred: 320 }, rarity: 'epic', desc: 'A red charge crackling around every Module.' },
  { id: 'frame-visor', name: 'Visor Ring', category: 'profile', slot: 'frame', look: 'frame-visor', price: { cred: 180 }, rarity: 'rare', desc: 'A red-and-gold visor ring around your bot portrait.' },
  { id: 'frame-rail', name: 'Rail Ring', category: 'profile', slot: 'frame', look: 'frame-rail', price: { cred: 180 }, rarity: 'rare', desc: 'A pink-and-cyan ring around your bot portrait.' },
  { id: 'banner-skyline', name: 'Night Skyline Banner', category: 'profile', slot: 'banner', look: 'banner-skyline', price: { cred: 180 }, rarity: 'rare', desc: 'City lights behind your bot.' },
  emblem('emblem-z', 'Z Emblem', 'Ⓩ', 140, 'rare'),
  emblem('emblem-target', 'Scope Emblem', '⌖', 140, 'rare'),

  // Featured-event exclusives (fe-zenith, fe-salvage, fe-striker) and new weekly-event exclusives.
  { id: 'skin-zenith-overcharge', name: 'Overcharge', category: 'skin', slot: 'skin:zenith', rig: 'zenith', requires: ['rig-zenith'], look: 'hue-rotate(-45deg) saturate(1.9) contrast(1.25)',
    price: null, source: 'event', event: 'fe-zenith', rarity: 'legendary', desc: 'Red-hot circuits over black armour for ZENITH-05. A New Challenger event reward.' },
  { id: 'emblem-visor', name: 'Visor Emblem', category: 'profile', slot: 'emblem', look: '◉', price: null, source: 'event', event: 'fe-zenith', rarity: 'epic',
    desc: 'ZENITH-05\'s visor next to your handle. A New Challenger event reward.' },
  { id: 'banner-zenith-burst', name: 'Visor Burst Banner', category: 'profile', slot: 'banner', look: 'banner-zenith-burst', price: null, source: 'event', event: 'fe-zenith', rarity: 'legendary',
    desc: 'ZENITH-05 firing over the night city, behind your bot. A New Challenger event reward.' },
  { id: 'skin-salvage-railgun', name: 'Railgun Rogue', category: 'skin', slot: 'skin:salvage', rig: 'salvage', requires: ['rig-salvage'], look: 'hue-rotate(-60deg) saturate(1.5) brightness(1.08)',
    price: null, source: 'event', event: 'fe-salvage', rarity: 'legendary', desc: 'Cyan armour and pink rails for SALVAGE-04. Scrapyard Uprising event reward.' },
  { id: 'emblem-scrap', name: 'Scrap Emblem', category: 'profile', slot: 'emblem', look: '⚒', price: null, source: 'event', event: 'fe-salvage', rarity: 'epic',
    desc: 'Hammer and pick next to your handle. Scrapyard Uprising event reward.' },
  { id: 'banner-salvage-rail', name: 'Railgun Banner', category: 'profile', slot: 'banner', look: 'banner-salvage-rail', price: null, source: 'event', event: 'fe-salvage', rarity: 'legendary',
    desc: 'SALVAGE-04 firing its rail cannon, behind your bot. Scrapyard Uprising event reward.' },
  { id: 'banner-striker-surge', name: 'Blade Surge Banner', category: 'profile', slot: 'banner', look: 'banner-striker-surge', price: null, source: 'event', event: 'fe-striker', rarity: 'legendary',
    desc: 'STRIKER-01 charging in on a blue circuit field, behind your bot. Blade Mastery event reward.' },
  { id: 'banner-chrono-barrage', name: 'Temporal Barrage Banner', category: 'profile', slot: 'banner', look: 'banner-chrono-barrage', price: { cred: 400 }, rarity: 'legendary',
    desc: 'CHRONO-07 firing its time cannon across the grid, behind your bot.' },
  { id: 'emblem-cadet', name: 'Cadet Emblem', category: 'profile', slot: 'emblem', look: '◈', price: null, source: 'event', event: 'tutorial', rarity: 'rare',
    desc: 'The Grid Cadet mark next to your handle. Earned by finishing the tutorial.' },
  { id: 'emblem-blademaster', name: 'Blademaster Emblem', category: 'profile', slot: 'emblem', look: '✠', price: null, source: 'event', event: 'fe-striker', rarity: 'epic',
    desc: 'The Blademaster cross next to your handle. Blade Mastery event reward.' },
  { id: 'back-blademaster', name: 'Blademaster Back', category: 'cardback', slot: 'cardback', look: 'back-blademaster', price: null, source: 'event', event: 'fe-striker', rarity: 'epic',
    desc: 'Gold blade strokes on crimson. Blade Mastery event reward.' },
  { id: 'skin-striker-blademaster', name: 'Blademaster', category: 'skin', slot: 'skin:striker', rig: 'striker', look: 'hue-rotate(205deg) saturate(1.9) brightness(1.15) contrast(1.1)',
    price: null, source: 'event', event: 'fe-striker', rarity: 'legendary', desc: 'Gold-and-white ceremonial armour for STRIKER-01. Blade Mastery event reward.' },
  { id: 'emblem-recycle', name: 'Recycle Emblem', category: 'profile', slot: 'emblem', look: '♻', price: null, source: 'event', event: 'ev-recycle', rarity: 'epic',
    desc: 'The recycle mark next to your handle. Recycle Rush event reward.' },
  { id: 'back-junkyard', name: 'Junkyard Back', category: 'cardback', slot: 'cardback', look: 'back-junkyard', price: null, source: 'event', event: 'ev-recycle', rarity: 'epic',
    desc: 'Rust-and-mint hazard stripes. Recycle Rush event reward.' },
  { id: 'board-overvolt', name: 'Overvolt Grid', category: 'board', slot: 'board', look: 'theme-overvolt', price: null, source: 'event', event: 'ev-voltage', rarity: 'legendary',
    desc: 'Electric-yellow rails that crackle under the grid. High Voltage event reward.' },

  { id: 'deck-slot', name: 'Extra deck slot', category: 'convenience', maxOwned: 3, price: { cred: 200 }, rarity: 'common', desc: 'Save one more deck (up to 3 extra).' },
  { id: 'replay-export', name: 'Replay export', category: 'convenience', price: { cred: 100 }, rarity: 'common', desc: 'Download any saved replay as a file to keep or share.' },
];

// ── Mastery wearables: earned on a frame's Mastery track, equipped like Shop items, never sold ──
const masteryItem = (it: CosmeticItem): ShopItem | undefined => {
  const base = { id: it.id, name: it.name, price: null, source: 'mastery' as const, rig: it.rig, masteryLevel: unlockLevel(it.id),
    rarity: it.rarity.toLowerCase() as ShopRarity, desc: `${RIGS[it.rig].name} Mastery reward.` };
  const val = it.assetKey.slice(it.assetKey.indexOf(':') + 1);
  switch (it.type) {
    case 'PROFILE_ICON': return { ...base, category: 'profile', slot: 'emblem', look: val, desc: `${RIGS[it.rig].name} Mastery emblem: shown next to your handle and on the VS screen.` };
    case 'CARD_FRAME': return { ...base, category: 'foil', slot: 'foil', look: val, desc: `${RIGS[it.rig].name} Mastery card finish.` };
    case 'CARD_BACK': return { ...base, category: 'cardback', slot: 'cardback', look: val, desc: `${RIGS[it.rig].name} Mastery card back.` };
    case 'RIG_SKIN': return { ...base, category: 'skin', slot: `skin:${it.rig}`, look: val, desc: `${RIGS[it.rig].name} Mastery skin.` };
    default: return undefined;
  }
};
/** Wallet items from the Mastery registry. Not part of CATALOG, so the Shop never lists or sells them. */
export const MASTERY_ITEMS: ShopItem[] = Object.values(COSMETIC_ITEM_REGISTRY).flatMap((i) => masteryItem(i) ?? []);
/** Everything that can fill an equip slot: Shop items and Mastery wearables. */
export const WEARABLES: ShopItem[] = [...CATALOG, ...MASTERY_ITEMS];
export const itemById = (id: string) => CATALOG.find((i) => i.id === id) ?? MASTERY_ITEMS.find((i) => i.id === id);

/** Rigs everyone owns from the start. */
/** A frame is free unless the Shop sells it (a 'rig' item in CATALOG). */
export const FREE_RIGS: RigId[] = (Object.keys(RIGS) as RigId[]).filter((r) => !CATALOG.some((i) => i.category === 'rig' && i.rig === r));

// ── Entitlement state machine ──
//   locked ──(requirements met)──▶ available ──buy (Cred)──▶ owned ──equip──▶ equipped
//                                                ▲            ▲  ◀──unequip──┘
//   event item: locked until its event tier ── grant ────────┘
export type EntitlementState = 'locked' | 'available' | 'owned' | 'equipped';

export interface Wallet {
  cred: number;
  owned: Record<string, number>; // item id → count
  equipped: Partial<Record<EquipSlot, string>>;
}

export const ownsRig = (w: Wallet, rig: RigId) => FREE_RIGS.includes(rig) || !!w.owned[`rig-${rig}`];
export const unlockedRigs = (w: Wallet): RigId[] => (Object.keys(RIGS) as RigId[]).filter((r) => ownsRig(w, r));
/** Frames every new player owns. */
export const freeRigs = (): RigId[] => unlockedRigs({ cred: 0, owned: {}, equipped: {} });

export function entitlement(w: Wallet, item: ShopItem): EntitlementState {
  const n = w.owned[item.id] ?? 0;
  if (item.slot && w.equipped[item.slot] === item.id) return 'equipped';
  if (n >= (item.maxOwned ?? 1)) return 'owned';
  if (!item.price || (item.requires ?? []).some((r) => !w.owned[r])) return 'locked';
  return 'available';
}

// ── Daily deals: three items a day at DEAL_OFF off, picked from the date (same for everyone) ──
export const DEAL_OFF = 0.3;
const dayHash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const dayOf = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
export function dailyDeals(now: Date): ShopItem[] {
  const pool = CATALOG.filter((i) => i.price && i.category !== 'rig' && !i.maxOwned);
  const key = dayOf(now);
  return pool.map((i) => ({ i, k: dayHash(key + i.id) })).sort((a, b) => a.k - b.k).slice(0, 3).map((x) => x.i);
}
/** Cred price today: deals are DEAL_OFF cheaper. Without a date, the list price. */
export function priceOf(item: ShopItem, now?: Date): number {
  if (!item.price) return 0;
  return now && dailyDeals(now).some((d) => d.id === item.id) ? Math.round(item.price.cred * (1 - DEAL_OFF) / 5) * 5 : item.price.cred;
}

export type ShopEvent =
  | { type: 'buy'; id: string; now?: Date }
  | { type: 'grant'; id: string }      // mission or event reward
  | { type: 'equip'; id: string }
  | { type: 'unequip'; slot: EquipSlot };

export interface Transition { wallet: Wallet; ok: boolean; error?: string }

/** Pure reducer. Purchases settle at once, in Cred only. */
export function shopReduce(w: Wallet, e: ShopEvent): Transition {
  const fail = (error: string): Transition => ({ wallet: w, ok: false, error });
  if (e.type === 'unequip') {
    const equipped = { ...w.equipped }; delete equipped[e.slot];
    return { wallet: { ...w, equipped }, ok: true };
  }
  const item = itemById(e.id);
  if (!item) return fail('Unknown item.');
  const state = entitlement(w, item);
  switch (e.type) {
    case 'buy': {
      if (item.source === 'mastery') return fail(`Mastery reward: reach ${RIGS[item.rig!].name} Mastery level ${item.masteryLevel} to earn it.`);
      if (!item.price) return fail('Event reward: earn it by finishing the event.');
      if (state === 'locked') return fail(`Unlock ${(item.requires ?? []).map((r) => itemById(r)?.name ?? r).join(', ')} first.`);
      if (state !== 'available') return fail('Already owned.');
      const cost = priceOf(item, e.now);
      if (w.cred < cost) return fail(`You need ${cost - w.cred} more Cred.`);
      return { wallet: grant({ ...w, cred: w.cred - cost }, item), ok: true };
    }
    case 'grant':
      if (state === 'owned' || state === 'equipped') return { wallet: w, ok: true };
      return { wallet: grant(w, item), ok: true };
    case 'equip':
      if (!item.slot) return fail('Nothing to equip.');
      if (state !== 'owned' && state !== 'equipped') return fail(item.price ? 'Buy it first.' : item.source === 'mastery' ? 'Earn it on its Mastery track first.' : 'Earn it in its event first.');
      return { wallet: { ...w, equipped: { ...w.equipped, [item.slot]: item.id } }, ok: true };
  }
}

function grant(w: Wallet, item: ShopItem): Wallet {
  const owned = { ...w.owned, [item.id]: (w.owned[item.id] ?? 0) + 1 };
  // Never equipped for you: the player chooses what to wear (the unlock screen offers "Equip now").
  return { ...w, owned };
}

/** Cosmetic look for an equipped slot (or undefined). */
export const lookFor = (w: Wallet | undefined, slot: EquipSlot) => {
  const id = w?.equipped[slot];
  return id ? itemById(id)?.look : undefined;
};

/** Everything cosmetic the player has equipped, resolved for rendering. */
export interface Looks {
  skin?: string; foil?: string; cardback?: string; board?: string; sfx?: string; haptics?: string; emblem?: string; banner?: string; frame?: string;
  /** Rig Mastery cosmetics: aura overlay, title, badge, hit VFX, Chain-Fuse stinger, board trim. */
  palette?: string; aura?: string; finisher?: string; visor?: string; title?: string; badge?: string; crest?: string; hitFx?: string; stinger?: string; trim?: string;
  /** Registry Mastery (per frame): passive stinger and Chain-Fuse finisher unlock ids. */
  passiveSfx?: string; ultFx?: string;
}
export function looksOf(w: Wallet, rig: RigId): Looks {
  return {
    skin: lookFor(w, `skin:${rig}`), foil: lookFor(w, 'foil'), cardback: lookFor(w, 'cardback'), board: lookFor(w, 'board'), sfx: lookFor(w, 'sfx'),
    haptics: lookFor(w, 'haptics'), emblem: lookFor(w, 'emblem'), banner: lookFor(w, 'banner'), frame: lookFor(w, 'frame'),
  };
}
