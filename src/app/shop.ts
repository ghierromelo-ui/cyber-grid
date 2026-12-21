// ─── Shop: cosmetic-first, never pay-to-win ──────────────────────────────────
// Every item has a Cred price, so everything can be earned by playing. A few
// also list an optional premium price (Shards) for the App Store build; the web
// build has no payment provider, so premium checkout reports "unavailable".
// Hard rules, checked by tests: no item changes Power, Bandwidth, cards or
// match rules, and Rigs are only ever sold for Cred.
import type { RigId } from '../engine';

export type Currency = 'cred' | 'premium';
export type ShopCategory = 'rig' | 'skin' | 'foil' | 'board' | 'audio' | 'profile' | 'convenience';
export type EquipSlot =
  | 'skin:striker' | 'skin:aegis' | 'skin:chrono' | 'foil' | 'board' | 'sfx' | 'haptics' | 'emblem' | 'banner' | 'frame';

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  desc: string;
  price: { cred: number; premium?: number };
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

const skin = (rig: RigId, id: string, name: string, desc: string, look: string, cred: number, premium?: number): ShopItem => ({
  id, name, category: 'skin', desc, price: { cred, premium }, slot: `skin:${rig}`, rig, look, requires: rig === 'chrono' ? ['rig-chrono'] : undefined,
});

export const CATALOG: ShopItem[] = [
  { id: 'rig-chrono', name: 'CHRONO-07', category: 'rig', rig: 'chrono', price: { cred: 600 },
    desc: 'Time-control Rig: Stasis, delayed traps, echoes and a once-per-match rewind. Earned with Cred only.' },

  skin('striker', 'skin-striker-crimson', 'Crimson Overdrive', 'Red-hot chassis glow for STRIKER-01.', 'hue-rotate(165deg) saturate(1.25)', 240, 120),
  skin('striker', 'skin-striker-solar', 'Solar Gold', 'Gold plating and amber visor for STRIKER-01.', 'hue-rotate(205deg) saturate(1.4) brightness(1.08)', 240, 120),
  skin('aegis', 'skin-aegis-onyx', 'Onyx Knight', 'Midnight armour with a cold steel blade for AEGIS-09.', 'grayscale(.7) brightness(.82) contrast(1.25)', 240, 120),
  skin('aegis', 'skin-aegis-jade', 'Jade Ward', 'Jade plume and visor glow for AEGIS-09.', 'hue-rotate(250deg) saturate(1.2)', 240, 120),
  skin('chrono', 'skin-chrono-ember', 'Ember Epoch', 'Burning-sand hourglass for CHRONO-07.', 'hue-rotate(140deg) saturate(1.3)', 240, 120),
  skin('chrono', 'skin-chrono-frost', 'Frost Epoch', 'Frozen-time palette for CHRONO-07.', 'hue-rotate(-60deg) saturate(.9) brightness(1.1)', 240, 120),

  { id: 'foil-prism', name: 'Prism Foil', category: 'foil', slot: 'foil', look: 'foil-prism', price: { cred: 300, premium: 150 },
    desc: 'Holographic animated border on every Module you own.' },
  { id: 'foil-gold', name: 'Gold Trim', category: 'foil', slot: 'foil', look: 'foil-gold', price: { cred: 200 }, desc: 'Secret-rare gold frame on your Modules.' },
  { id: 'foil-obsidian', name: 'Obsidian Trim', category: 'foil', slot: 'foil', look: 'foil-obsidian', price: { cred: 200 }, desc: 'Black glass frame with a violet edge.' },

  { id: 'board-hex', name: 'Hex Lattice', category: 'board', slot: 'board', look: 'theme-hex', price: { cred: 250 }, desc: 'Hex-grid shader under the 3x3 board.' },
  { id: 'board-cryo', name: 'Cryo Grid', category: 'board', slot: 'board', look: 'theme-cryo', price: { cred: 250 }, desc: 'Frosted glass tiles and an icy rim.' },
  { id: 'board-redline', name: 'Redline', category: 'board', slot: 'board', look: 'theme-redline', price: { cred: 300, premium: 150 }, desc: 'Board lighting that turns red-hot when the match is Overclocked.' },

  { id: 'sfx-retro', name: 'Retro Cyber SFX', category: 'audio', slot: 'sfx', look: 'retro', price: { cred: 150 }, desc: 'Square-wave chiptune sound effects.' },
  { id: 'haptics-pulse', name: 'Haptic Pulse', category: 'audio', slot: 'haptics', look: 'pulse', price: { cred: 100 }, desc: 'Phone vibration on lock-in, Chain-Fuse and destroy (devices that support it).' },

  { id: 'emblem-bolt', name: 'Bolt Emblem', category: 'profile', slot: 'emblem', look: '⚡', price: { cred: 80 }, desc: 'Shown next to your handle and in the VS screen.' },
  { id: 'emblem-crown', name: 'Crown Emblem', category: 'profile', slot: 'emblem', look: '♛', price: { cred: 120 }, desc: 'Shown next to your handle and in the VS screen.' },
  { id: 'emblem-hourglass', name: 'Hourglass Emblem', category: 'profile', slot: 'emblem', look: '⧗', price: { cred: 80 }, desc: 'Shown next to your handle and in the VS screen.' },
  { id: 'banner-aurora', name: 'Aurora Banner', category: 'profile', slot: 'banner', look: 'banner-aurora', price: { cred: 120 }, desc: 'Profile banner behind your bot.' },
  { id: 'banner-circuit', name: 'Circuit Banner', category: 'profile', slot: 'banner', look: 'banner-circuit', price: { cred: 120 }, desc: 'Profile banner behind your bot.' },
  { id: 'frame-gold', name: 'Gold Badge Frame', category: 'profile', slot: 'frame', look: 'frame-gold', price: { cred: 150 }, desc: 'Gold ring around your bot portrait.' },

  { id: 'deck-slot', name: 'Extra deck slot', category: 'convenience', maxOwned: 3, price: { cred: 200 }, desc: 'Save one more deck (up to 3 extra).' },
  { id: 'replay-export', name: 'Replay export', category: 'convenience', price: { cred: 100 }, desc: 'Download any saved replay as a file to keep or share.' },
];

export const itemById = (id: string) => CATALOG.find((i) => i.id === id);

/** Rigs everyone owns from the start. */
export const FREE_RIGS: RigId[] = ['striker', 'aegis'];

// ── Entitlement state machine ──
//   locked ──(requirements met)──▶ available ──buy(cred)──▶ owned ──equip──▶ equipped
//                                    │  ▲                     ▲  ◀──unequip──┘
//                          buy(premium)  └─ failed/unavailable │
//                                    ▼                         │
//                                 pending ──────── paid ───────┘
export type EntitlementState = 'locked' | 'available' | 'pending' | 'owned' | 'equipped';

export interface Wallet {
  cred: number;
  premium: number;
  owned: Record<string, number>; // item id → count
  equipped: Partial<Record<EquipSlot, string>>;
  pending?: string | null;
}

export const ownsRig = (w: Wallet, rig: RigId) => FREE_RIGS.includes(rig) || !!w.owned[`rig-${rig}`];
export const unlockedRigs = (w: Wallet): RigId[] => (['striker', 'aegis', 'chrono'] as RigId[]).filter((r) => ownsRig(w, r));

export function entitlement(w: Wallet, item: ShopItem): EntitlementState {
  if (w.pending === item.id) return 'pending';
  const n = w.owned[item.id] ?? 0;
  if (item.slot && w.equipped[item.slot] === item.id) return 'equipped';
  if (n >= (item.maxOwned ?? 1)) return 'owned';
  if ((item.requires ?? []).some((r) => !w.owned[r])) return 'locked';
  return 'available';
}

export type ShopEvent =
  | { type: 'buy'; id: string; currency: Currency }
  | { type: 'paid'; id: string }       // premium provider confirmed
  | { type: 'failed'; id: string }     // premium provider declined/unavailable
  | { type: 'equip'; id: string }
  | { type: 'unequip'; slot: EquipSlot };

export interface Transition { wallet: Wallet; ok: boolean; error?: string; startPremium?: string }

/** Pure reducer. Cred purchases settle at once; premium purchases go to 'pending' until the provider answers. */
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
      if (state === 'locked') return fail(`Unlock ${(item.requires ?? []).map((r) => itemById(r)?.name ?? r).join(', ')} first.`);
      if (state !== 'available') return fail(state === 'pending' ? 'Purchase already in progress.' : 'Already owned.');
      if (e.currency === 'premium') {
        if (item.price.premium == null) return fail('This item is Cred only.');
        if (w.pending) return fail('Another purchase is in progress.');
        return { wallet: { ...w, pending: item.id }, ok: true, startPremium: item.id };
      }
      if (w.cred < item.price.cred) return fail(`You need ${item.price.cred - w.cred} more Cred.`);
      return { wallet: grant({ ...w, cred: w.cred - item.price.cred }, item), ok: true };
    }
    case 'paid':
      if (w.pending !== item.id) return fail('No matching purchase in progress.');
      return { wallet: grant({ ...w, pending: null }, item), ok: true };
    case 'failed':
      return { wallet: { ...w, pending: w.pending === item.id ? null : w.pending }, ok: true };
    case 'equip':
      if (!item.slot) return fail('Nothing to equip.');
      if (state !== 'owned' && state !== 'equipped') return fail('Buy it first.');
      return { wallet: { ...w, equipped: { ...w.equipped, [item.slot]: item.id } }, ok: true };
  }
}

function grant(w: Wallet, item: ShopItem): Wallet {
  const owned = { ...w.owned, [item.id]: (w.owned[item.id] ?? 0) + 1 };
  // Cosmetics equip on purchase if their slot is empty, so you see what you bought.
  const equipped = item.slot && !w.equipped[item.slot] ? { ...w.equipped, [item.slot]: item.id } : w.equipped;
  return { ...w, owned, equipped };
}

/** Payment provider seam for the App Store build. The web build has none. */
export interface PaymentProvider { name: string; available: boolean; purchase(itemId: string): Promise<'paid' | 'failed' | 'unavailable'> }
export const webProvider: PaymentProvider = { name: 'web', available: false, purchase: async () => 'unavailable' };

/** Cosmetic look for an equipped slot (or undefined). */
export const lookFor = (w: Wallet | undefined, slot: EquipSlot) => {
  const id = w?.equipped[slot];
  return id ? itemById(id)?.look : undefined;
};

/** Everything cosmetic the player has equipped, resolved for rendering. */
export interface Looks { skin?: string; foil?: string; board?: string; sfx?: string; haptics?: string; emblem?: string; banner?: string; frame?: string }
export function looksOf(w: Wallet, rig: RigId): Looks {
  return {
    skin: lookFor(w, `skin:${rig}`), foil: lookFor(w, 'foil'), board: lookFor(w, 'board'), sfx: lookFor(w, 'sfx'),
    haptics: lookFor(w, 'haptics'), emblem: lookFor(w, 'emblem'), banner: lookFor(w, 'banner'), frame: lookFor(w, 'frame'),
  };
}
