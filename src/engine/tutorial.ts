// ─── Scripted tutorial match ──────────────────────────────────────────────────
// Fixed decks + fixed rival plays, so every lesson lands exactly as described.
import { createMatch } from './match';
import type { MatchState, TileId } from './types';

export interface TutorialStep {
  turn: number;
  phase: 'info' | 'plan'; // info: read + Next; plan: do the action, then Lock in
  title: string;
  text: string;
  expect?: { defId: string; tile: TileId }[];
  overclock?: boolean;
}

export const TUTORIAL_P1 = ['pulse-1', 'arc-blade', 'lance-blade', 'edge-blade', 'volt-node', 'giga-core', 'pulse-2', 'pulse-3',
  'hydro-node', 'packet-scout', 'virus-bug', 'laser-turret'];
export const TUTORIAL_P2 = ['hydro-node', 'pulse-2', 'pulse-1', 'pulse-3', 'edge-blade', 'arc-blade', 'lance-blade', 'volt-node',
  'packet-scout', 'virus-bug', 'laser-turret', 'giga-core'];

export const TUTORIAL_RIVAL: Record<number, { defId: string; tile: TileId }[]> = {
  1: [{ defId: 'hydro-node', tile: 1 }],
  2: [{ defId: 'pulse-2', tile: 6 }],
  3: [{ defId: 'pulse-1', tile: 8 }],
  4: [{ defId: 'pulse-1', tile: 4 }, { defId: 'pulse-3', tile: 9 }],
  5: [{ defId: 'arc-blade', tile: 1 }],
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  { turn: 1, phase: 'info', title: 'Welcome, Operator',
    text: 'You and the Rival share these 9 tiles. This lesson lasts 5 turns (real matches last 6). At the end, whoever has more total Power on the grid wins.' },
  { turn: 1, phase: 'info', title: 'Cost and Power',
    text: 'Cyan ◆ number (top-left): what the card costs. Gold number: its Power, which adds to your score. The orb at the bottom shows your Bandwidth to spend: 1 on Turn 1, 2 on Turn 2, and so on.' },
  { turn: 1, phase: 'plan', title: 'Play your first Module',
    text: 'Drag Pulse-1 onto the glowing tile 7 (bottom left), then press Lock in.',
    expect: [{ defId: 'pulse-1', tile: 7 }] },
  { turn: 1, phase: 'info', title: 'Reveal!',
    text: 'Both players choose in secret, then everything appears at once. The Rival played a Hydro-Node on tile 1.' },
  { turn: 2, phase: 'plan', title: 'Neighbours matter',
    text: 'Cards affect the tiles touching them. Arc-Blade gives −1 to enemies next to it. Play it on tile 2, beside the Hydro-Node.',
    expect: [{ defId: 'arc-blade', tile: 2 }] },
  { turn: 2, phase: 'info', title: 'Destroyed!',
    text: 'The Hydro-Node hit 0 Power and was destroyed. Tip: tap any card on the grid to see its Power.' },
  { turn: 3, phase: 'plan', title: 'Same tile?',
    text: 'Play Lance-Blade on tile 8, straight below your Arc-Blade. If both players pick the same tile, the more expensive card gets it.',
    expect: [{ defId: 'lance-blade', tile: 8 }] },
  { turn: 3, phase: 'info', title: 'Tile won',
    text: 'The Rival tried tile 8 too, with a cheaper card. Your Lance-Blade won the tile and their card went back to their hand.' },
  { turn: 4, phase: 'plan', title: 'Chain-Fuse',
    text: 'Three Blades in a line fuse into one big card. Play Edge-Blade on the middle tile 5 and Volt-Node on tile 3. Then press Overclock to double the stakes, and Lock in.',
    expect: [{ defId: 'edge-blade', tile: 5 }, { defId: 'volt-node', tile: 3 }], overclock: true },
  { turn: 4, phase: 'info', title: 'OMNI-BLADE!',
    text: 'Your Blades fused into OMNI-BLADE: 14 Power on tile 5, and it destroyed every Rival card in its row. The Rival accepted your Overclock, so this match is worth double.' },
  { turn: 5, phase: 'info', title: 'Two more tools',
    text: 'In real matches you can also FLUSH a card you do not want (bottom of your deck, draw the top one; the first is free) and UNINSTALL one of your Modules for 1 Bandwidth to free its tile. Tap a card to find both buttons.' },
  { turn: 5, phase: 'plan', title: 'The finisher',
    text: 'Last turn! Giga-Core has 10 Power but loses Power next to empty tiles. Play it on tile 2, between your Volt-Node and OMNI-BLADE, then Lock in.',
    expect: [{ defId: 'giga-core', tile: 2 }] },
];

export function createTutorialMatch(): MatchState {
  return createMatch(2026, { rig: 'striker', neutrals: TUTORIAL_P1.slice(4) }, { rig: 'striker', neutrals: [] }, { p1: TUTORIAL_P1, p2: TUTORIAL_P2 }, undefined, false, { turns: 5 });
}
