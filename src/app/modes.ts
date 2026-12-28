// ─── JACK-IN Battle Hub: the four ways to play ───────────────────────────────
import { RIGS, type MatchRules, type RigId } from '../engine';
import { weekKey } from './missions';

export type ModeId = 'ladder' | 'sandbox' | 'breach' | 'port' | 'pvp';
export interface ModeDef { id: ModeId; name: string; kicker: string; blurb: string; rewards: string }
export const MODES: ModeDef[] = [
  { id: 'ladder', name: 'Pulse Ladder', kicker: 'Ranked',
    blurb: 'Climb 100 ranks for Clock-Shards. Overclock to raise the stakes, Abort to cut your losses.',
    rewards: 'Clock-Shards, Cred, Sync-Bits, Flux-Dust' },
  { id: 'sandbox', name: 'Sandbox Link', kicker: 'Unranked',
    blurb: 'Test a deck against any frame. No Clock-Shards won or lost.',
    rewards: 'Cred, Sync-Bits, Flux-Dust' },
  { id: 'breach', name: 'Firewall Breach', kicker: 'PvE event',
    blurb: 'Crack this week\'s firewall node by node. Each node has a twist and a bounty.',
    rewards: 'Node bounties: Cred, Sync-Bits, Flux-Dust' },
  { id: 'port', name: 'Port Direct', kicker: 'Custom lobby',
    blurb: 'Set the rules, pick the Rival, share a port code so a friend can run the same match.',
    rewards: 'Sync-Bits only (practice)' },
  { id: 'pvp', name: 'Live PvP', kicker: 'Player vs player',
    blurb: 'Real players, simultaneous turns. Quick Match for PvP Rating, or challenge a friend with a code.',
    rewards: 'PvP Rating, Cred, Sync-Bits, Flux-Dust' },
];
export const modeDef = (id: ModeId) => MODES.find((m) => m.id === id)!;

// ── Firewall Breach: six nodes a week, the last one a boss ──
export interface BreachNode {
  id: string; name: string; twist: string; rival: RigId; rating: number; rules?: MatchRules;
  bounty: { cred: number; bits: number; dust: number };
}
const TWISTS: { name: string; twist: string; rules?: MatchRules }[] = [
  { name: 'Outer Port', twist: 'Standard rules.' },
  { name: 'Surge Relay', twist: 'Both players get +1 Bandwidth every turn.', rules: { bandwidthBonus: 1 } },
  { name: 'Wide Buffer', twist: 'Both players start with 1 extra card.', rules: { handBonus: 1 } },
  { name: 'Locked Bus', twist: 'No Overclock: stakes only double on the final turn.', rules: { overclock: false } },
  { name: 'Flat Line', twist: 'No final-turn double.', rules: { finalDouble: false } },
  { name: 'Overflow', twist: '+1 Bandwidth and +1 card for both players.', rules: { bandwidthBonus: 1, handBonus: 1 } },
];
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/** This week's firewall: deterministic from the week, the same for every player. */
export function breachNodes(now: Date): BreachNode[] {
  const wk = weekKey(now);
  const rigs = Object.keys(RIGS) as RigId[];
  // Node 1 is always standard rules; nodes 2-5 take the other twists in a weekly order.
  const twists = TWISTS.slice(1).map((t) => ({ t, k: hash(wk + t.name) })).sort((a, b) => a.k - b.k).map((x) => x.t);
  return Array.from({ length: 6 }, (_, n) => {
    const boss = n === 5;
    const tw = n === 0 ? TWISTS[0] : twists[(n - 1) % twists.length];
    return {
      id: `${wk}-n${n + 1}`,
      name: boss ? 'Core Firewall' : `${tw.name}`,
      twist: boss ? 'Boss: an Elite Rival with +1 Bandwidth for both players.' : tw.twist,
      rival: rigs[hash(wk + n) % rigs.length],
      rating: boss ? 1300 : 880 + n * 70,
      rules: boss ? { bandwidthBonus: 1 } : tw.rules,
      bounty: boss ? { cred: 150, bits: 3, dust: 120 } : { cred: 30 + n * 10, bits: 1, dust: 30 + n * 10 },
    };
  });
}
export interface BreachState { week: string; cleared: string[] }
export const freshBreach = (b: BreachState | undefined, now: Date): BreachState =>
  b && b.week === weekKey(now) ? b : { week: weekKey(now), cleared: [] };
/** Nodes unlock in order: the next one opens when the previous is cleared. */
export const nodeOpen = (nodes: BreachNode[], b: BreachState, i: number) => i === 0 || b.cleared.includes(nodes[i - 1].id);

// ── Port Direct: custom rules, shareable as a port code ──
export interface PortSetup { rules: MatchRules; rival: RigId; strength: number; seed: number }
const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no 0/O/1/I
/** Encode a lobby as a code like PD-7K2M-QX9A-4C: rules, Rival, strength and seed. */
export function portCode(p: PortSetup): string {
  const rigs = Object.keys(RIGS) as RigId[];
  const flags = (p.rules.overclock === false ? 1 : 0) | (p.rules.finalDouble === false ? 2 : 0)
    | ((p.rules.handBonus ?? 0) << 2) | ((p.rules.bandwidthBonus ?? 0) << 4) | (Math.max(0, rigs.indexOf(p.rival)) << 6) | (p.strength << 9);
  let n = (BigInt(flags) << 32n) | BigInt(p.seed >>> 0);
  let s = '';
  for (let i = 0; i < 10; i++) { s = ALPHA[Number(n % 32n)] + s; n /= 32n; }
  return `PD-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
export function parsePort(code: string): PortSetup | null {
  const s = code.toUpperCase().replace(/^PD-?/, '').replace(/[^0-9A-Z]/g, '');
  if (s.length !== 10) return null;
  let n = 0n;
  for (const ch of s) { const v = ALPHA.indexOf(ch); if (v < 0) return null; n = n * 32n + BigInt(v); }
  const seed = Number(n & 0xffffffffn), flags = Number(n >> 32n);
  const rigs = Object.keys(RIGS) as RigId[];
  const rival = rigs[(flags >> 6) & 7], strength = (flags >> 9) & 3;
  const hb = (flags >> 2) & 3, bb = (flags >> 4) & 3;
  if (!rival || hb > 2 || bb > 2) return null;
  const rules: MatchRules = {};
  if (flags & 1) rules.overclock = false;
  if (flags & 2) rules.finalDouble = false;
  if (hb) rules.handBonus = hb;
  if (bb) rules.bandwidthBonus = bb;
  return { rules, rival, strength, seed };
}
