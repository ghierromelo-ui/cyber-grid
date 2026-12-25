// ─── Kernel Level: cosmetic Module upgrades, Forks and Mastery ──────────────
// Purely visual progression. Upgrading a Module changes how its card looks,
// never its Power, cost or text, and nothing here can be bought with money.
//
//  • Sync-Bits are earned per Module: every Module you play in a match gains
//    bits (more on a win). A Module's bits only upgrade that Module.
//  • Flux-Dust is shared: earned from matches and Firewall Breach nodes.
//  • Upgrading spends both, moves the Module one finish up and raises your
//    Kernel Level (KL). KL is the sum of every upgrade and Fork you own.
//  • A Module at the top finish (Prime) can Fork: you choose a new finish
//    and flare for an alternate look. Forks raise KL and Mastery.
//  • Mastery: each Module has its own track. Playing it and Forking it earn
//    Mastery XP; each level pays Flux-Dust, and some pay Cred.
import { MODULES } from '../engine';

export interface ModuleProgress {
  tier: number;
  bits: number;
  /** Fork looks owned, as "finish:flare". */
  forks?: string[];
  /** Fork look on display ("" or unset: the tier finish). */
  show?: string;
  /** Mastery XP. */
  mxp?: number;
}
export type Collection = Record<string, ModuleProgress>;

export interface FinishTier { tier: number; name: string; bits: number; dust: number; kl: number; blurb: string }
/** Finish tiers, Stock to Prime. Costs are to reach that tier from the one below. */
export const FINISHES: FinishTier[] = [
  { tier: 0, name: 'Stock', bits: 0, dust: 0, kl: 0, blurb: 'Factory card.' },
  { tier: 1, name: 'Plated', bits: 5, dust: 25, kl: 1, blurb: 'Brushed-metal frame.' },
  { tier: 2, name: 'Lit', bits: 10, dust: 50, kl: 2, blurb: 'Neon edge lighting in the Module\'s colour.' },
  { tier: 3, name: 'Breakout', bits: 20, dust: 100, kl: 4, blurb: 'The art breaks out of the frame.' },
  { tier: 4, name: 'Charged', bits: 30, dust: 200, kl: 6, blurb: 'A pulse of energy runs around the frame.' },
  { tier: 5, name: 'Prime', bits: 40, dust: 300, kl: 8, blurb: 'Chrome-gold frame with drifting sparks. Ready to Fork.' },
];
export const MAX_TIER = FINISHES.length - 1;

export interface ForkPart { id: string; name: string; /** Shop entitlement needed (Fork frames). */ item?: string }
export const FORK_FINISHES: ForkPart[] = [
  { id: 'ink', name: 'Ink' }, { id: 'gilded', name: 'Gilded' }, { id: 'negative', name: 'Negative' },
  { id: 'noir', name: 'Neon Noir' }, { id: 'glitch', name: 'Glitch' },
  { id: 'chrome', name: 'Chrome', item: 'fork-chrome' }, { id: 'obsidian', name: 'Obsidian', item: 'fork-obsidian' },
];
export const FORK_FLARES: ForkPart[] = [
  { id: 'sparks', name: 'Sparks' }, { id: 'embers', name: 'Embers' }, { id: 'frost', name: 'Frost' },
  { id: 'circuit', name: 'Circuit' }, { id: 'static', name: 'Static' },
];
export const FORK_COST = { bits: 25, dust: 150, kl: 2, mxp: 10 } as const;

/** Mastery XP needed for each level (index = level − 1). */
export const MASTERY_XP = [10, 30, 60, 100, 150, 210, 280, 360, 450, 550];
export const masteryLevel = (mxp = 0) => MASTERY_XP.filter((x) => mxp >= x).length;
/** Reward for reaching a Mastery level. */
export const masteryReward = (level: number) => ({ dust: 20 * level, cred: level === 5 ? 50 : level === 10 ? 150 : 0 });

export const progressOf = (c: Collection | undefined, id: string): ModuleProgress => c?.[id] ?? { tier: 0, bits: 0 };

/** Kernel Level: every finish tier and Fork you own. */
export function kernelLevel(c: Collection | undefined): number {
  let kl = 0;
  for (const p of Object.values(c ?? {})) {
    for (let t = 1; t <= p.tier; t++) kl += FINISHES[t].kl;
    kl += (p.forks?.length ?? 0) * FORK_COST.kl;
  }
  return kl;
}

export interface Purse { dust: number; collection: Collection }

export type KernelError = string;
/** Upgrade one Module one tier. */
export function upgrade(p: Purse, id: string): { purse: Purse; ok: boolean; error?: KernelError } {
  const cur = progressOf(p.collection, id);
  if (cur.tier >= MAX_TIER) return { purse: p, ok: false, error: 'Already Prime. Fork it for a new look.' };
  const next = FINISHES[cur.tier + 1];
  if (cur.bits < next.bits) return { purse: p, ok: false, error: `Needs ${next.bits - cur.bits} more Sync-Bits (play it in matches).` };
  if (p.dust < next.dust) return { purse: p, ok: false, error: `Needs ${next.dust - p.dust} more Flux-Dust.` };
  return { purse: { dust: p.dust - next.dust, collection: { ...p.collection, [id]: { ...cur, tier: cur.tier + 1, bits: cur.bits - next.bits } } }, ok: true };
}

/** Fork a Prime Module into a chosen finish and flare. Returns any Mastery level-ups. */
export function fork(p: Purse, id: string, finish: string, flare: string, owned: Record<string, number> = {}):
  { purse: Purse; ok: boolean; error?: KernelError; levels?: number[] } {
  const cur = progressOf(p.collection, id);
  const fin = FORK_FINISHES.find((f) => f.id === finish), fl = FORK_FLARES.find((f) => f.id === flare);
  if (!fin || !fl) return { purse: p, ok: false, error: 'Unknown finish or flare.' };
  if (cur.tier < MAX_TIER) return { purse: p, ok: false, error: 'Upgrade it to Prime first.' };
  if (fin.item && !owned[fin.item]) return { purse: p, ok: false, error: `${fin.name} needs its Fork frame from the Shop.` };
  const key = `${finish}:${flare}`;
  if (cur.forks?.includes(key)) return { purse: p, ok: false, error: 'You already own this Fork.' };
  if (cur.bits < FORK_COST.bits) return { purse: p, ok: false, error: `Needs ${FORK_COST.bits - cur.bits} more Sync-Bits.` };
  if (p.dust < FORK_COST.dust) return { purse: p, ok: false, error: `Needs ${FORK_COST.dust - p.dust} more Flux-Dust.` };
  const before = masteryLevel(cur.mxp), mxp = (cur.mxp ?? 0) + FORK_COST.mxp;
  const levels = range(before + 1, masteryLevel(mxp));
  const dust = p.dust - FORK_COST.dust + levels.reduce((a, l) => a + masteryReward(l).dust, 0);
  return {
    purse: { dust, collection: { ...p.collection, [id]: { ...cur, bits: cur.bits - FORK_COST.bits, forks: [...(cur.forks ?? []), key], show: key, mxp } } },
    ok: true, levels,
  };
}
const range = (a: number, b: number) => (b < a ? [] : Array.from({ length: b - a + 1 }, (_, i) => a + i));

export interface KernelGain { bits: Record<string, number>; dust: number; mastery: { id: string; level: number }[]; cred: number }

/**
 * Apply one match: each Module played gains Sync-Bits (+1, +1 more on a win,
 * times `bitsMult`) and Mastery XP (+2, +1 on a win). Mastery level-ups pay
 * Flux-Dust and sometimes Cred.
 */
export function applyKernelMatch(p: Purse, played: string[], won: boolean, dust: number, bitsMult = 1): { purse: Purse; gain: KernelGain } {
  const collection = { ...p.collection };
  const gain: KernelGain = { bits: {}, dust, mastery: [], cred: 0 };
  const known = new Set(MODULES.map((m) => m.id));
  for (const id of new Set(played)) {
    if (!known.has(id)) continue;
    const cur = progressOf(collection, id);
    const b = (1 + (won ? 1 : 0)) * bitsMult;
    const mxp = (cur.mxp ?? 0) + 2 + (won ? 1 : 0);
    for (const level of range(masteryLevel(cur.mxp) + 1, masteryLevel(mxp))) {
      const r = masteryReward(level);
      gain.mastery.push({ id, level }); gain.dust += r.dust; gain.cred += r.cred;
    }
    collection[id] = { ...cur, bits: cur.bits + b, mxp };
    gain.bits[id] = b;
  }
  return { purse: { dust: p.dust + gain.dust, collection }, gain };
}

/** CSS classes for a card's look: tier finish, or the Fork on display. */
export function finishClass(pr: ModuleProgress | undefined): string {
  if (!pr) return '';
  const [fin, fl] = (pr.show ?? '').split(':');
  return [`kt-${pr.tier}`, fin ? `fk-${fin}` : '', fl ? `fl-${fl}` : ''].filter(Boolean).join(' ');
}
