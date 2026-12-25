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
  3: [{ defId: 'pulse-1', tile: 3 }],
  4: [{ defId: 'pulse-1', tile: 5 }, { defId: 'pulse-3', tile: 9 }],
  5: [{ defId: 'arc-blade', tile: 8 }],
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  { turn: 1, phase: 'info', title: 'Welcome, Operator',
    text: 'This is the Cyber-Grid: 9 tiles that you and the Rival share. After Turn 5, whoever has more total Power on the grid wins.' },
  { turn: 1, phase: 'info', title: 'Cards and Bandwidth',
    text: 'Each turn you get Bandwidth equal to the turn number, so 1 on Turn 1 and 5 on Turn 5. The hex on a card is its cost. The yellow number is its Power.' },
  { turn: 1, phase: 'plan', title: 'Play your first Module',
    text: 'Drag Pulse-1 onto tile 7 (bottom left). Or tap the card, then tap the tile. Then press Lock in.',
    expect: [{ defId: 'pulse-1', tile: 7 }] },
  { turn: 1, phase: 'info', title: 'Both sides reveal at once',
    text: 'You and the Rival choose in secret, then everything reveals together. No waiting for turns. The Rival dropped a Hydro-Node on tile 1.' },
  { turn: 2, phase: 'plan', title: 'Adjacency',
    text: 'Modules affect the tiles directly above, below, left and right of them. When Arc-Blade reveals, it gives -1 to every adjacent enemy. Put it on tile 2, next to the Hydro-Node.',
    expect: [{ defId: 'arc-blade', tile: 2 }] },
  { turn: 2, phase: 'info', title: 'Destroyed!',
    text: 'The Hydro-Node fell to 0 Power and was destroyed. Tap any Module on the grid to see how its Power adds up.' },
  { turn: 3, phase: 'plan', title: 'Same tile? Higher cost wins',
    text: 'Lance-Blade gets +2 while an enemy is in its column. Play it on tile 3. If both players pick the same empty tile, the more expensive card takes it.',
    expect: [{ defId: 'lance-blade', tile: 3 }] },
  { turn: 3, phase: 'info', title: 'Collision won',
    text: 'The Rival also went for tile 3, with a cost-1 card. Your cost-3 Lance won, and their card bounced back to their hand. Your Rig, STRIKER-01, has Adrenaline Bus: your first full line of three (or first Chain-Fuse) refunds 1 Bandwidth, and on the final turn Blades and Pulses next to a Blade get +1.' },
  { turn: 4, phase: 'plan', title: 'Chain-Fuse and Overclock',
    text: 'Edge, Arc and Lance in one line fuse into OMNI-BLADE. Place Edge-Blade on tile 1 to finish the row, and Volt-Node on tile 4 to boost your Pulse-1. You are ahead, so press Overclock to double the stakes.',
    expect: [{ defId: 'edge-blade', tile: 1 }, { defId: 'volt-node', tile: 4 }], overclock: true },
  { turn: 4, phase: 'info', title: 'OMNI-BLADE!',
    text: 'The three Blades fused into a 14-Power unit on the middle tile. That freed tiles 1 and 3, and the fusion shredded the weak enemy beside it. The Rival accepted your Overclock, so the stakes are now 2x, and the final turn doubles them again to 4x.' },
  { turn: 5, phase: 'plan', title: 'The finisher',
    text: 'Giga-Core has 10 Power but loses 2 for each empty tile beside it. Tile 5 is almost surrounded, so it is safe there. Play it and lock in the final turn.',
    expect: [{ defId: 'giga-core', tile: 5 }] },
];

export function createTutorialMatch(): MatchState {
  return createMatch(2026, { rig: 'striker', neutrals: TUTORIAL_P1.slice(4) }, { rig: 'striker', neutrals: [] }, { p1: TUTORIAL_P1, p2: TUTORIAL_P2 });
}
