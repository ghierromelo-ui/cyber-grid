// ─── Shop: free to play, cosmetic-only, never pay-to-win ────────────────────
// Everything is earned by playing: Cred from matches, missions and seasons
// buys shop items, and a few exclusives come only from weekly events.
// Cosmetic items may also carry an optional store offer (price.store) for the
// mobile builds. No payment provider is connected in the web build, so store
// offers show as unavailable here. Hard rules, checked by tests:
//   • every shop item has a Cred price, so nothing is money-only;
//   • store offers exist only on cosmetic categories (skins, Fork and foil
//     frames, arena themes, SFX/haptics, profile badges, deck slots);
//   • Rigs, Cred, Clock-Shards, Sync-Bits and Flux-Dust are never sold;
//   • no item changes Power, Bandwidth, cards, matchmaking or match rules,
//     and nothing is random.
import { RIGS, type RigId } from '../engine';

export type ShopCategory = 'rig' | 'skin' | 'foil' | 'board' | 'audio' | 'profile' | 'convenience';
/** Categories that may carry an optional store offer. */
export const STORE_CATEGORIES: ShopCategory[] = ['skin', 'foil', 'board', 'audio', 'profile', 'convenience'];
/** Optional real-money offer for a cosmetic (mobile builds only). */
export interface StoreOffer { sku: string; usd: number }
export type EquipSlot =
  | `skin:${RigId}` | 'foil' | 'board' | 'sfx' | 'haptics' | 'emblem' | 'banner' | 'frame';

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  desc: string;
  /** Cred price, plus an optional store offer for cosmetics. Event exclusives have none: they are earned, never bought. */
  price: { cred: number; store?: StoreOffer } | null;
  /** 'event': granted by the named weekly event only. */
  source?: 'shop' | 'event';
  event?: string;
  /** Cosmetics occupy one slot; buying never equips something else away. */
  slot?: EquipSlot;
  /** Rig this item is for (skins), or the Rig it unlocks (category 'rig'). */
  rig?: RigId;
  /** Other entitlements needed first (e.g. a CHRONO skin needs CHRONO-07). */
  requires?: string[];
  /** Stackable convenience items (extra deck slots). Default 1. */
  maxOwned?: number;
  /** Presentation data: CSS class or filter the item applies. */
  look?: string;
}

const store = (id: string, usd: number): StoreOffer => ({ sku: `cg.cosmetic.${id}`, usd });
const skin = (rig: RigId, id: string, name: string, desc: string, look: string, cred: number, usd?: number): ShopItem => ({
  id, name, category: 'skin', desc, price: { cred, ...(usd ? { store: store(id, usd) } : {}) }, slot: `skin:${rig}`, rig, look, requires: rig === 'chrono' ? ['rig-chrono'] : undefined,
});

export const CATALOG: ShopItem[] = [
  { id: 'rig-chrono', name: 'CHRONO-07', category: 'rig', rig: 'chrono', price: { cred: 600 },
    desc: 'Time-control Rig: Stasis, delayed traps, echoes and a once-per-match rewind. Earned with Cred only.' },

  skin('striker', 'skin-striker-crimson', 'Crimson Overdrive', 'Red-hot chassis glow for STRIKER-01.', 'hue-rotate(165deg) saturate(1.25)', 240, 1.99),
  skin('striker', 'skin-striker-solar', 'Solar Gold', 'Gold plating and amber visor for STRIKER-01.', 'hue-rotate(205deg) saturate(1.4) brightness(1.08)', 240),
  skin('aegis', 'skin-aegis-onyx', 'Onyx Knight', 'Midnight armour and a gunmetal cannon for AEGIS-09.', 'grayscale(.7) brightness(.82) contrast(1.25)', 240, 1.99),
  skin('aegis', 'skin-aegis-jade', 'Jade Ward', 'Jade plating and visor glow for AEGIS-09.', 'hue-rotate(250deg) saturate(1.2)', 240),
  skin('chrono', 'skin-chrono-ember', 'Ember Epoch', 'Burning-sand hourglass for CHRONO-07.', 'hue-rotate(140deg) saturate(1.3)', 240, 1.99),
  skin('chrono', 'skin-chrono-frost', 'Frost Epoch', 'Frozen-time palette for CHRONO-07.', 'hue-rotate(-60deg) saturate(.9) brightness(1.1)', 240),

  { id: 'foil-prism', name: 'Prism Foil', category: 'foil', slot: 'foil', look: 'foil-prism', price: { cred: 300, store: store('foil-prism', 2.99) },
    desc: 'Holographic animated border on every Module you own.' },
  { id: 'foil-gold', name: 'Gold Trim', category: 'foil', slot: 'foil', look: 'foil-gold', price: { cred: 200 }, desc: 'Secret-rare gold frame on your Modules.' },
  { id: 'foil-obsidian', name: 'Obsidian Trim', category: 'foil', slot: 'foil', look: 'foil-obsidian', price: { cred: 200 }, desc: 'Black glass frame with a violet edge.' },

  // Fork frames: extra finishes to choose when you Fork a Prime Module (see kernel.ts).
  { id: 'fork-chrome', name: 'Chrome Fork frame', category: 'foil', price: { cred: 250, store: store('fork-chrome', 1.99) },
    desc: 'Adds the Chrome finish to the Fork menu of every Prime Module.' },
  { id: 'fork-obsidian', name: 'Obsidian Fork frame', category: 'foil', price: { cred: 250, store: store('fork-obsidian', 1.99) },
    desc: 'Adds the Obsidian finish to the Fork menu of every Prime Module.' },

  { id: 'board-hex', name: 'Hex Lattice', category: 'board', slot: 'board', look: 'theme-hex', price: { cred: 250, store: store('board-hex', 1.99) }, desc: 'Hex-grid arena theme under the 3x3 board.' },
  { id: 'board-cryo', name: 'Cryo Grid', category: 'board', slot: 'board', look: 'theme-cryo', price: { cred: 250 }, desc: 'Frosted glass tiles and an icy rim.' },
  { id: 'board-redline', name: 'Redline', category: 'board', slot: 'board', look: 'theme-redline', price: { cred: 300 }, desc: 'Board lighting that turns red-hot when the match is Overclocked.' },

  { id: 'sfx-retro', name: 'Retro Cyber SFX', category: 'audio', slot: 'sfx', look: 'retro', price: { cred: 150, store: store('sfx-retro', 0.99) }, desc: 'Square-wave chiptune sound effects.' },
  { id: 'haptics-pulse', name: 'Haptic Pulse', category: 'audio', slot: 'haptics', look: 'pulse', price: { cred: 100 }, desc: 'Phone vibration on lock-in, Chain-Fuse and destroy (devices that support it).' },

  { id: 'emblem-bolt', name: 'Bolt Emblem', category: 'profile', slot: 'emblem', look: '⚡', price: { cred: 80 }, desc: 'Shown next to your handle and in the VS screen.' },
  { id: 'emblem-crown', name: 'Crown Emblem', category: 'profile', slot: 'emblem', look: '♛', price: { cred: 120, store: store('emblem-crown', 0.99) }, desc: 'Shown next to your handle and in the VS screen.' },
  { id: 'emblem-hourglass', name: 'Hourglass Emblem', category: 'profile', slot: 'emblem', look: '⧗', price: { cred: 80 }, desc: 'Shown next to your handle and in the VS screen.' },
  { id: 'banner-aurora', name: 'Aurora Banner', category: 'profile', slot: 'banner', look: 'banner-aurora', price: { cred: 120 }, desc: 'Profile banner behind your bot.' },
  { id: 'banner-circuit', name: 'Circuit Banner', category: 'profile', slot: 'banner', look: 'banner-circuit', price: { cred: 120 }, desc: 'Profile banner behind your bot.' },
  { id: 'frame-gold', name: 'Gold Badge Frame', category: 'profile', slot: 'frame', look: 'frame-gold', price: { cred: 150 }, desc: 'Gold ring around your bot portrait.' },

  // Weekly-event exclusives: earned by finishing that event's final tier.
  { id: 'banner-rift', name: 'Time Rift Banner', category: 'profile', slot: 'banner', look: 'banner-rift', price: null, source: 'event', event: 'ev-rift',
    desc: 'A violet tear in time behind your bot. Time Rift event reward.' },
  { id: 'emblem-gear', name: 'Gearheart Emblem', category: 'profile', slot: 'emblem', look: '⚙', price: null, source: 'event', event: 'ev-redline',
    desc: 'A brass gear next to your handle. Redline Rally event reward.' },
  { id: 'board-nebula', name: 'Nebula Grid', category: 'board', slot: 'board', look: 'theme-nebula', price: null, source: 'event', event: 'ev-masters',
    desc: 'A drifting starfield under the board. Grid Masters event reward.' },

  { id: 'deck-slot', name: 'Extra deck slot', category: 'convenience', maxOwned: 3, price: { cred: 200, store: store('deck-slot', 0.99) }, desc: 'Save one more deck (up to 3 extra).' },
  { id: 'replay-export', name: 'Replay export', category: 'convenience', price: { cred: 100 }, desc: 'Download any saved replay as a file to keep or share.' },
];

export const itemById = (id: string) => CATALOG.find((i) => i.id === id);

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

export type ShopEvent =
  | { type: 'buy'; id: string }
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
      if (!item.price) return fail('Event reward: earn it by finishing the event.');
      if (state === 'locked') return fail(`Unlock ${(item.requires ?? []).map((r) => itemById(r)?.name ?? r).join(', ')} first.`);
      if (state !== 'available') return fail('Already owned.');
      if (w.cred < item.price.cred) return fail(`You need ${item.price.cred - w.cred} more Cred.`);
      return { wallet: grant({ ...w, cred: w.cred - item.price.cred }, item), ok: true };
    }
    case 'grant':
      if (state === 'owned' || state === 'equipped') return { wallet: w, ok: true };
      return { wallet: grant(w, item), ok: true };
    case 'equip':
      if (!item.slot) return fail('Nothing to equip.');
      if (state !== 'owned' && state !== 'equipped') return fail(item.price ? 'Buy it first.' : 'Earn it in its event first.');
      return { wallet: { ...w, equipped: { ...w.equipped, [item.slot]: item.id } }, ok: true };
  }
}

function grant(w: Wallet, item: ShopItem): Wallet {
  const owned = { ...w.owned, [item.id]: (w.owned[item.id] ?? 0) + 1 };
  // Cosmetics equip when granted if their slot is empty, so you see what you earned.
  const equipped = item.slot && !w.equipped[item.slot] ? { ...w.equipped, [item.slot]: item.id } : w.equipped;
  return { ...w, owned, equipped };
}

/** Cosmetic look for an equipped slot (or undefined). */
export const lookFor = (w: Wallet | undefined, slot: EquipSlot) => {
  const id = w?.equipped[slot];
  return id ? itemById(id)?.look : undefined;
};

/** Everything cosmetic the player has equipped, resolved for rendering. */
export interface Looks {
  skin?: string; foil?: string; board?: string; sfx?: string; haptics?: string; emblem?: string; banner?: string; frame?: string;
  /** Rig Mastery cosmetics: aura overlay, title, badge, hit VFX, Chain-Fuse stinger, board trim. */
  palette?: string; aura?: string; finisher?: string; visor?: string; title?: string; badge?: string; crest?: string; hitFx?: string; stinger?: string; trim?: string;
}
export function looksOf(w: Wallet, rig: RigId): Looks {
  return {
    skin: lookFor(w, `skin:${rig}`), foil: lookFor(w, 'foil'), board: lookFor(w, 'board'), sfx: lookFor(w, 'sfx'),
    haptics: lookFor(w, 'haptics'), emblem: lookFor(w, 'emblem'), banner: lookFor(w, 'banner'), frame: lookFor(w, 'frame'),
  };
}
