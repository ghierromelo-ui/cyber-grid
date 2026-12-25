// ─── Kernel Level: cosmetic Module upgrades, Forks and Mastery ──────────────
// Purely visual progression. Upgrading a Module changes how its card looks,
// never its Power, cost or text, and nothing here can be bought with money.
//
//  • Sync-Bits are earned per Module: every Module you play in a match gains
//    bits (more on a win). A Module's bits only upgrade that Module.
//  • Flux-Dust is shared: earned from matches and Firewall Breach nodes.
//  • Upgrading spends both, moves the Module one finish up and raises your
//    Kernel Level (KL). KL is the sum of every upgrade and Fork you own.
//  • A Module at the top finish (Prime) can Fork: it rolls a finish + flare
//    you don't own yet from your Fork pool (deterministic per profile, so a
//    reload can't re-roll it). A Fork Reroll Coin swaps the newest roll for
//    another. Shop Fork frames and Rig Mastery add finishes to the pool.
//    Forks raise KL and Mastery.
//  • Universal Sync-Bits (from Rig Mastery) top up any Module's own bits.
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
  /** Newest rolled Fork (what a Reroll Coin replaces) and how many re-rolls so far. */
  last?: string;
  rolls?: number;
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

export interface ForkPart {
  id: string; name: string;
  /** Shop entitlement needed (Fork frames). */ item?: string;
  /** Rig Mastery unlock needed. */ unlock?: string;
  /** Never rolled: only granted by a guaranteed Fork reward. */ exclusive?: boolean;
}
export const FORK_FINISHES: ForkPart[] = [
  { id: 'ink', name: 'Ink' }, { id: 'gilded', name: 'Gilded' }, { id: 'negative', name: 'Negative' },
  { id: 'noir', name: 'Neon Noir' }, { id: 'glitch', name: 'Glitch' },
  { id: 'chrome', name: 'Chrome', item: 'fork-chrome' }, { id: 'obsidian', name: 'Obsidian', item: 'fork-obsidian' },
  { id: 'halftone-crimson', name: 'Halftone Crimson', unlock: 'fork.halftone-crimson' },
  { id: 'prism-foil', name: 'Prism-Foil', exclusive: true },
];
export const FORK_FLARES: ForkPart[] = [
  { id: 'sparks', name: 'Sparks' }, { id: 'embers', name: 'Embers' }, { id: 'frost', name: 'Frost' },
  { id: 'circuit', name: 'Circuit' }, { id: 'static', name: 'Static' },
  { id: 'gold-lightning', name: 'Gold Lightning', exclusive: true },
];
export const forkName = (key: string) => {
  const [a, b] = key.split(':');
  return `${FORK_FINISHES.find((f) => f.id === a)?.name ?? a} · ${FORK_FLARES.find((f) => f.id === b)?.name ?? b}`;
};
/** What a Fork can roll into, given Shop items and Mastery unlocks. */
export interface ForkCtx { owned?: Record<string, number>; unlocks?: string[]; seed: number }
const available = (f: ForkPart, c: ForkCtx) => !f.exclusive && (!f.item || !!c.owned?.[f.item]) && (!f.unlock || !!c.unlocks?.includes(f.unlock));
export function forkPool(c: ForkCtx): string[] {
  const fins = FORK_FINISHES.filter((f) => available(f, c)), fls = FORK_FLARES.filter((f) => available(f, c));
  return fins.flatMap((f) => fls.map((l) => `${f.id}:${l.id}`));
}
/** FNV-1a: a stable pick, so the same profile and Module always roll the same way. */
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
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

export interface Purse {
  dust: number; collection: Collection;
  /** Universal Sync-Bits (spent after the Module's own). */ ubits?: number;
  /** Fork Reroll Coins. */ rerolls?: number;
}
/** Pay `need` Sync-Bits: the Module's own first, then universal. */
function payBits(own: number, ubits: number, need: number): { own: number; ubits: number } | null {
  if (own + ubits < need) return null;
  const fromOwn = Math.min(own, need);
  return { own: own - fromOwn, ubits: ubits - (need - fromOwn) };
}

export type KernelError = string;
/** Upgrade one Module one tier. */
export function upgrade(p: Purse, id: string): { purse: Purse; ok: boolean; error?: KernelError } {
  const cur = progressOf(p.collection, id);
  if (cur.tier >= MAX_TIER) return { purse: p, ok: false, error: 'Already Prime. Fork it for a new look.' };
  const next = FINISHES[cur.tier + 1];
  const paid = payBits(cur.bits, p.ubits ?? 0, next.bits);
  if (!paid) return { purse: p, ok: false, error: `Needs ${next.bits - cur.bits - (p.ubits ?? 0)} more Sync-Bits (play it in matches).` };
  if (p.dust < next.dust) return { purse: p, ok: false, error: `Needs ${next.dust - p.dust} more Flux-Dust.` };
  return { purse: { ...p, dust: p.dust - next.dust, ubits: paid.ubits, collection: { ...p.collection, [id]: { ...cur, tier: cur.tier + 1, bits: paid.own } } }, ok: true };
}

/** Fork a Prime Module: roll an unowned look from the pool. Returns the look and any Mastery level-ups. */
export function fork(p: Purse, id: string, c: ForkCtx):
  { purse: Purse; ok: boolean; error?: KernelError; levels?: number[]; key?: string } {
  const cur = progressOf(p.collection, id);
  if (cur.tier < MAX_TIER) return { purse: p, ok: false, error: 'Upgrade it to Prime first.' };
  const options = forkPool(c).filter((x) => !cur.forks?.includes(x));
  if (!options.length) return { purse: p, ok: false, error: 'You own every look in your Fork pool. Unlock more finishes first.' };
  const paid = payBits(cur.bits, p.ubits ?? 0, FORK_COST.bits);
  if (!paid) return { purse: p, ok: false, error: `Needs ${FORK_COST.bits - cur.bits - (p.ubits ?? 0)} more Sync-Bits.` };
  if (p.dust < FORK_COST.dust) return { purse: p, ok: false, error: `Needs ${FORK_COST.dust - p.dust} more Flux-Dust.` };
  const key = options[hash(`${c.seed}:${id}:${cur.forks?.length ?? 0}:${cur.rolls ?? 0}`) % options.length];
  const before = masteryLevel(cur.mxp), mxp = (cur.mxp ?? 0) + FORK_COST.mxp;
  const levels = range(before + 1, masteryLevel(mxp));
  const dust = p.dust - FORK_COST.dust + levels.reduce((a, l) => a + masteryReward(l).dust, 0);
  return {
    purse: { ...p, dust, ubits: paid.ubits, collection: { ...p.collection, [id]: { ...cur, bits: paid.own, forks: [...(cur.forks ?? []), key], show: key, mxp, last: key } } },
    ok: true, levels, key,
  };
}

export type ForkPartKind = 'finish' | 'flare';
/**
 * Spend a Fork Reroll Coin on one part of a Forked look: re-roll its finish
 * (the background) or its flare (the particles) and keep the other part.
 * `key` picks which of the Module's Forks; it defaults to the newest roll.
 * The new look is never one the Module already owns, and the roll is seeded,
 * so reloading cannot fish for a better result.
 */
export function reroll(p: Purse, id: string, c: ForkCtx, part: ForkPartKind = 'finish', key?: string):
  { purse: Purse; ok: boolean; error?: KernelError; key?: string } {
  const cur = progressOf(p.collection, id);
  const target = key ?? cur.last;
  if (!target || !cur.forks?.includes(target)) return { purse: p, ok: false, error: 'Fork this Module first: a coin re-rolls one of its Forks.' };
  if (!(p.rerolls ?? 0)) return { purse: p, ok: false, error: 'No Fork Reroll Coins. Earn them on a Rig Mastery track.' };
  const [fin, fl] = target.split(':');
  const options = forkPool(c).filter((x) => {
    const [a, b] = x.split(':');
    return !cur.forks!.includes(x) && (part === 'finish' ? b === fl && a !== fin : a === fin && b !== fl);
  });
  if (!options.length) return { purse: p, ok: false, error: `No other ${part} left in your Fork pool for this look.` };
  const rolls = (cur.rolls ?? 0) + 1;
  const next = options[hash(`${c.seed}:${id}:reroll:${part}:${rolls}`) % options.length];
  const forks = cur.forks.map((x) => (x === target ? next : x));
  const show = cur.show === target || cur.last === target ? next : cur.show;
  return {
    purse: { ...p, rerolls: (p.rerolls ?? 1) - 1, collection: { ...p.collection, [id]: { ...cur, forks, show, last: cur.last === target ? next : cur.last, rolls } } },
    ok: true, key: next,
  };
}

/**
 * Resolve a guaranteed Fork reward (e.g. the Prismatic Overdrive Pack):
 * the eligible Modules are those in `cards` that don't own `key` yet.
 * None eligible → pay the fallback. One → it gets the look. Several → the
 * player picks (`choice`). Pure and deterministic; the reward's claim ledger
 * makes it one-shot.
 */
export type GodForkResult = { kind: 'fork'; card: string } | { kind: 'fallback' } | { kind: 'choose'; cards: string[] };
export function resolveGodFork(c: Collection | undefined, key: string, cards: string[], choice?: string): GodForkResult {
  const eligible = cards.filter((id) => !progressOf(c, id).forks?.includes(key));
  if (!eligible.length) return { kind: 'fallback' };
  if (eligible.length === 1) return { kind: 'fork', card: eligible[0] };
  if (choice && eligible.includes(choice)) return { kind: 'fork', card: choice };
  return { kind: 'choose', cards: eligible };
}

/** A guaranteed Fork (reward): adds the look directly, any tier, no cost. */
export function grantFork(c: Collection, id: string, key: string): Collection {
  const cur = progressOf(c, id);
  if (cur.forks?.includes(key)) return c;
  return { ...c, [id]: { ...cur, forks: [...(cur.forks ?? []), key], show: key } };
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
  return { purse: { ...p, dust: p.dust + gain.dust, collection }, gain };
}

/** CSS classes for a card's look: tier finish, or the Fork on display. */
export function finishClass(pr: ModuleProgress | undefined): string {
  if (!pr) return '';
  const [fin, fl] = (pr.show ?? '').split(':');
  return [`kt-${pr.tier}`, fin ? `fk-${fin}` : '', fl ? `fl-${fl}` : ''].filter(Boolean).join(' ');
}
