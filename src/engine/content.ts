// ─── Appendix A content: 2 Rigs, 20 Modules, 3 Chain-Fuses ────────────────────
// Pure data. Effect behaviour lives in power.ts / resolve.ts keyed by effect id.
import type { FuseDef, ModuleDef, RigDef, RigId } from './types';

const M = (m: Omit<ModuleDef, 'tags' | 'fusePiece'> & Partial<Pick<ModuleDef, 'tags' | 'fusePiece'>>): ModuleDef => ({
  tags: [], fusePiece: false, ...m,
});

export const MODULES: ModuleDef[] = [
  // Striker-01 signatures
  M({ id: 'edge-blade', name: 'Edge-Blade', cost: 1, power: 2, rig: 'striker', tags: ['blade'], fusePiece: true, ongoing: 'edge',
    text: '+1 Power while next to another friendly Blade.' }),
  M({ id: 'arc-blade', name: 'Arc-Blade', cost: 2, power: 3, rig: 'striker', tags: ['blade'], fusePiece: true, onReveal: 'arc',
    text: 'On-Reveal: -1 Power to each adjacent enemy.' }),
  M({ id: 'lance-blade', name: 'Lance-Blade', cost: 3, power: 5, rig: 'striker', tags: ['blade'], fusePiece: true, ongoing: 'lance',
    text: '+2 Power while an enemy is in the same column.' }),
  M({ id: 'volt-node', name: 'Volt-Node', cost: 2, power: 2, rig: 'striker', tags: ['volt'], ongoing: 'volt',
    text: 'Ongoing: +2 Power to each adjacent friendly Module.' }),
  // Aegis-09 signatures
  M({ id: 'barrier-bit', name: 'Barrier-Bit', cost: 1, power: 2, rig: 'aegis', fusePiece: true, ongoing: 'barrier',
    text: 'Ongoing: adjacent friendly Modules cannot be destroyed or debuffed.' }),
  M({ id: 'cryo-spike', name: 'Cryo-Spike', cost: 2, power: 3, rig: 'aegis', tags: ['cryo'], fusePiece: true, onReveal: 'cryo',
    text: 'On-Reveal: freeze 1 adjacent empty tile next turn. Nobody can play there.' }),
  M({ id: 'glitch-mine', name: 'Glitch-Mine', cost: 3, power: 4, rig: 'aegis', fusePiece: true, ongoing: 'glitch',
    text: 'Ongoing: adjacent enemy Modules have -2 Power.' }),
  M({ id: 'data-drain', name: 'Data-Drain', cost: 4, power: 5, rig: 'aegis', onReveal: 'drain',
    text: 'On-Reveal: steal 2 Power from the strongest adjacent enemy.' }),
  // Neutrals
  M({ id: 'pulse-1', name: 'Pulse-1', cost: 1, power: 2, rig: null, tags: ['pulse'], fusePiece: true, text: 'No effect. Reliable Turn 1 play.' }),
  M({ id: 'pulse-2', name: 'Pulse-2', cost: 2, power: 4, rig: null, tags: ['pulse'], fusePiece: true, text: 'No effect. Strong vanilla stats.' }),
  M({ id: 'pulse-3', name: 'Pulse-3', cost: 3, power: 6, rig: null, tags: ['pulse'], fusePiece: true, text: 'No effect. High raw power.' }),
  M({ id: 'hydro-node', name: 'Hydro-Node', cost: 1, power: 1, rig: null, ongoing: 'hydro',
    text: '+3 Power while next to any Volt or Cryo Module.' }),
  M({ id: 'packet-scout', name: 'Packet-Scout', cost: 1, power: 1, rig: null, onReveal: 'scout',
    text: 'On-Reveal: draw 1 extra Module next turn.' }),
  M({ id: 'firewall-wall', name: 'Firewall-Wall', cost: 2, power: 4, rig: null, ongoing: 'wall',
    text: 'Ongoing: cannot be moved or destroyed.' }),
  M({ id: 'virus-bug', name: 'Virus-Bug', cost: 2, power: 2, rig: null, onReveal: 'virus',
    text: 'On-Reveal: -2 Power to a random enemy Module.' }),
  M({ id: 'overclock-mod', name: 'Overclock-Mod', cost: 2, power: 1, rig: null, onReveal: 'ocmod',
    text: 'On-Reveal: +1 Bandwidth next turn.' }),
  M({ id: 'emp-pulse', name: 'EMP-Pulse', cost: 3, power: 3, rig: null, onReveal: 'emp',
    text: 'On-Reveal: switch off the Ongoing effects of adjacent enemies for good.' }),
  M({ id: 'mirror-node', name: 'Mirror-Node', cost: 3, power: 2, rig: null, ongoing: 'mirror',
    text: 'Copies the printed Power of the strongest adjacent friendly Module.' }),
  M({ id: 'laser-turret', name: 'Laser-Turret', cost: 4, power: 6, rig: null, onReveal: 'laser',
    text: 'On-Reveal: -2 Power to the enemy on the mirrored tile (1↔9, 2↔8, 3↔7, 4↔6).' }),
  M({ id: 'giga-core', name: 'Giga-Core', cost: 5, power: 10, rig: null, ongoing: 'giga',
    text: '-2 Power for each empty tile next to it. High-risk finisher.' }),
];

export const FUSES: FuseDef[] = [
  { id: 'omni-blade', name: 'OMNI-BLADE', pieces: ['edge-blade', 'arc-blade', 'lance-blade'], power: 14, rig: 'striker',
    keywords: [], onFuse: 'omni', text: 'On-Fuse: destroys adjacent enemies with 3 or less Power.' },
  { id: 'zero-kelvin', name: 'ZERO-KELVIN', pieces: ['cryo-spike', 'barrier-bit', 'glitch-mine'], power: 10, rig: 'aegis',
    keywords: [], onFuse: 'zero', text: 'On-Fuse: -2 Power to every enemy on the board.' },
  { id: 'rail-beam', name: 'RAIL-BEAM', pieces: ['pulse-1', 'pulse-2', 'pulse-3'], power: 15, rig: null,
    keywords: ['indestructible', 'undebuffable'], onFuse: 'rail', text: 'Pure raw power. Cannot be debuffed or destroyed.' },
];

export const RIGS: Record<RigId, RigDef> = {
  striker: {
    id: 'striker', name: 'STRIKER-01', style: 'Aggro / Combo', passiveName: 'Overdrive Core',
    passiveText: 'Your Modules get +1 extra Power while any adjacency bonus is active on them.',
    signature: ['edge-blade', 'arc-blade', 'lance-blade', 'volt-node'],
  },
  aegis: {
    id: 'aegis', name: 'AEGIS-09', style: 'Control / Disruption', passiveName: 'Firewall Core',
    passiveText: 'Your Modules in the middle row (tiles 4-5-6) get +1 Power and cannot be destroyed.',
    signature: ['barrier-bit', 'cryo-spike', 'glitch-mine', 'data-drain'],
  },
};

export const NEUTRAL_IDS = MODULES.filter((m) => m.rig === null).map((m) => m.id);

const MOD_INDEX = new Map(MODULES.map((m) => [m.id, m]));
const FUSE_INDEX = new Map(FUSES.map((f) => [f.id, f]));

export function moduleDef(id: string): ModuleDef {
  const d = MOD_INDEX.get(id);
  if (!d) throw new Error(`Unknown module ${id}`);
  return d;
}
export function fuseDef(id: string): FuseDef {
  const d = FUSE_INDEX.get(id);
  if (!d) throw new Error(`Unknown fuse ${id}`);
  return d;
}
export function isFuseId(id: string) {
  return FUSE_INDEX.has(id);
}

/** Suggested 8-card neutral loadouts per rig (used as defaults and by the AI). */
export const PRESETS: Record<RigId, string[]> = {
  striker: ['pulse-1', 'pulse-2', 'pulse-3', 'hydro-node', 'packet-scout', 'virus-bug', 'laser-turret', 'giga-core'],
  aegis: ['pulse-1', 'pulse-2', 'pulse-3', 'hydro-node', 'firewall-wall', 'emp-pulse', 'mirror-node', 'giga-core'],
};
