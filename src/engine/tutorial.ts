// ─── Scripted tutorial match ──────────────────────────────────────────────────
// Fixed decks + fixed rival plays, so every lesson lands exactly as described.
// Each step teaches ONE thing: it spotlights one part of the screen and either
// waits for Next or for one small action (pick a card, tap a tile, Lock in).
import { fuseDef } from './content';
import { createMatch } from './match';
import type { MatchState, TileId } from './types';

/** What a step spotlights (the UI maps these to elements on the match screen). */
export type TutorialFocus =
  | 'board' | 'score' | 'turns' | 'hand' | 'bandwidth' | 'lock' | 'overclock' | 'stakes' | 'flushbtn' | 'uninstallbtn'
  | `card:${string}` | `cost:${string}` | `power:${string}` | `tiles:${string}`;

export interface TutorialStep {
  /** Index into TUTORIAL_LESSONS. */
  lesson: number;
  /** The turn whose planning phase shows this step. */
  turn: number;
  title: string;
  /** One or two short sentences. {you} and {rival} become the live scores. */
  text: string;
  focus?: TutorialFocus;
  /**
   * next: read, press Next. select: tap `card` in hand. place: put `card` on `tile`. overclock: press Overclock. lock: press Lock in.
   * open: tap `card` in hand to open it, then flush: press FLUSH. open-tile: tap your card on `tile`, then uninstall: press UNINSTALL.
   */
  do: 'next' | 'select' | 'place' | 'overclock' | 'lock' | 'open' | 'flush' | 'open-tile' | 'uninstall';
  card?: string;
  tile?: TileId;
}

export const TUTORIAL_LESSONS = ['The goal', 'Play a card', 'Neighbours', 'Same tile', 'Chain-Fuse', 'Overclock', 'FLUSH a card', 'UNINSTALL a card', 'Final turn'];

export const TUTORIAL_P1 = ['pulse-1', 'arc-blade', 'lance-blade', 'edge-blade', 'volt-node', 'giga-core', 'pulse-2', 'pulse-3',
  'hydro-node', 'laser-turret', 'virus-bug', 'packet-scout'];
export const TUTORIAL_P2 = ['hydro-node', 'pulse-2', 'pulse-1', 'pulse-3', 'edge-blade', 'arc-blade', 'lance-blade', 'volt-node',
  'packet-scout', 'virus-bug', 'laser-turret', 'giga-core'];

export const TUTORIAL_RIVAL: Record<number, { defId: string; tile: TileId }[]> = {
  1: [{ defId: 'hydro-node', tile: 1 }],
  2: [{ defId: 'pulse-2', tile: 6 }],
  3: [{ defId: 'pulse-1', tile: 8 }],
  4: [{ defId: 'pulse-1', tile: 4 }, { defId: 'pulse-3', tile: 9 }],
  5: [{ defId: 'edge-blade', tile: 6 }],
  6: [{ defId: 'arc-blade', tile: 1 }],
};

const S = (lesson: number, turn: number, title: string, text: string, rest: Partial<TutorialStep> = {}): TutorialStep =>
  ({ lesson, turn, title, text, do: 'next', ...rest });

export const TUTORIAL_STEPS: TutorialStep[] = [
  // ── 0 · The goal ──
  S(0, 1, 'This is the grid', 'You and the Rival place cards on these 9 tiles. You both play at the same time.', { focus: 'board' }),
  S(0, 1, 'Power is your score', 'Every card has Power. Add up your cards on the grid: that is your score. Yours is on the left, the Rival’s on the right.', { focus: 'score' }),
  S(0, 1, 'How to win', 'After the last turn, the higher score wins. This lesson has 6 turns, just like a real match.', { focus: 'turns' }),
  // ── 1 · Play a card ──
  S(1, 1, 'Your cards', 'These are your cards. Each one is called a Module.', { focus: 'hand' }),
  S(1, 1, 'Gold number = Power', 'Pulse-1 has 2 Power. Put it on the grid and your score goes up by 2.', { focus: 'power:pulse-1' }),
  S(1, 1, 'Blue number = cost', 'Playing Pulse-1 costs 1 Bandwidth. Bandwidth is your energy for the turn.', { focus: 'cost:pulse-1' }),
  S(1, 1, 'Your Bandwidth', 'You have 1 to spend now. You get 1 more every turn: 2 on Turn 2, 3 on Turn 3, and so on.', { focus: 'bandwidth' }),
  S(1, 1, 'Pick it up', 'Tap Pulse-1.', { focus: 'card:pulse-1', do: 'select', card: 'pulse-1' }),
  S(1, 1, 'Put it down', 'Now tap the glowing tile 7.', { focus: 'tiles:7', do: 'place', card: 'pulse-1', tile: 7 }),
  S(1, 1, 'Lock in', 'Press Lock in. The Rival is picking in secret right now too.', { focus: 'lock', do: 'lock' }),
  S(1, 2, 'Both cards flip at once', 'The Rival played Hydro-Node on tile 1. Neither of you saw the other’s move until now.', { focus: 'tiles:1,7' }),
  S(1, 2, 'Score check', 'You have {you}, the Rival has {rival}. You are ahead!', { focus: 'score' }),
  // ── 2 · Neighbours ──
  S(2, 2, 'Cards touch their neighbours', 'Some cards change the cards next to them: left, right, above or below.', { focus: 'tiles:1,2,4' }),
  S(2, 2, 'Arc-Blade', 'Arc-Blade gives −1 Power to every enemy touching it. Tap Arc-Blade.', { focus: 'card:arc-blade', do: 'select', card: 'arc-blade' }),
  S(2, 2, 'Right next to it', 'Tap tile 2, beside the Rival’s Hydro-Node.', { focus: 'tiles:2', do: 'place', card: 'arc-blade', tile: 2 }),
  S(2, 2, 'Lock in', 'You spent all 2 Bandwidth. Press Lock in.', { focus: 'lock', do: 'lock' }),
  S(2, 3, 'Destroyed!', 'Hydro-Node had 1 Power. Arc-Blade took 1, so it hit 0, and a card at 0 Power is destroyed.', { focus: 'tiles:1,2' }),
  S(2, 3, 'Read any card', 'Not sure what a card does? Tap it on the grid any time to read it.', { focus: 'board' }),
  // ── 3 · Same tile ──
  S(3, 3, 'Same tile, same turn', 'If you both pick the same empty tile, the card that costs more gets it. The other card goes back to its owner’s hand.', { focus: 'tiles:8' }),
  S(3, 3, 'Lance-Blade costs 3', 'Tap Lance-Blade.', { focus: 'card:lance-blade', do: 'select', card: 'lance-blade' }),
  S(3, 3, 'Take tile 8', 'Tap tile 8. (Psst: the Rival is aiming there too.)', { focus: 'tiles:8', do: 'place', card: 'lance-blade', tile: 8 }),
  S(3, 3, 'Lock in', 'Press Lock in and watch tile 8.', { focus: 'lock', do: 'lock' }),
  S(3, 4, 'You won the tile', 'Your Lance-Blade (cost 3) beat their Pulse-1 (cost 1). Their card went back to their hand.', { focus: 'tiles:8' }),
  // ── 4 · Chain-Fuse ──
  S(4, 4, 'A set of three', 'Arc-Blade, Edge-Blade and Lance-Blade are a set. See the chain icon on them.', { focus: 'tiles:2,8' }),
  S(4, 4, 'Line them up', 'Get all three in one line (row, column or diagonal) or an L-shape and they fuse into one huge card. That is a Chain-Fuse.', { focus: 'tiles:2,5,8' }),
  S(4, 4, 'The missing piece', 'Tap Edge-Blade.', { focus: 'card:edge-blade', do: 'select', card: 'edge-blade' }),
  S(4, 4, 'Fill the gap', 'Tap tile 5, between your two Blades.', { focus: 'tiles:5', do: 'place', card: 'edge-blade', tile: 5 }),
  S(4, 4, 'Spend the rest', 'You still have Bandwidth left. Tap Volt-Node: it gives +2 to your cards touching it.', { focus: 'card:volt-node', do: 'select', card: 'volt-node' }),
  S(4, 4, 'Tile 3', 'Tap tile 3.', { focus: 'tiles:3', do: 'place', card: 'volt-node', tile: 3 }),
  // ── 5 · Overclock ──
  S(5, 4, 'Feeling lucky?', 'Overclock doubles what this match is worth. The Rival must accept it or give up the match.', { focus: 'overclock' }),
  S(5, 4, 'Double it', 'Press Overclock.', { focus: 'overclock', do: 'overclock' }),
  S(5, 4, 'Lock in', 'The Rival accepted. Now press Lock in and watch your Blades.', { focus: 'lock', do: 'lock' }),
  S(4, 5, 'OMNI-BLADE!', `Your three Blades fused into OMNI-BLADE: ${fuseDef('omni-blade').power} Power. It also destroyed every Rival card in its row.`, { focus: 'tiles:4,5,6' }),
  // ── 6 · FLUSH ──
  S(6, 5, 'A card you do not want', 'Hydro-Node only has 1 Power. You would rather have something better in your hand.', { focus: 'card:hydro-node' }),
  S(6, 5, 'FLUSH swaps it', 'FLUSH puts a card at the bottom of your deck and gives you the top card instead. Your first FLUSH each match is free.', { focus: 'card:hydro-node' }),
  S(6, 5, 'Open the card', 'Tap Hydro-Node.', { focus: 'card:hydro-node', do: 'open', card: 'hydro-node' }),
  S(6, 5, 'FLUSH it', 'Press FLUSH.', { focus: 'flushbtn', do: 'flush', card: 'hydro-node' }),
  S(6, 5, 'New card!', 'Hydro-Node went under your deck and you drew Laser-Turret: 6 Power instead of 1.', { focus: 'card:laser-turret' }),
  S(6, 5, 'FLUSH rules', 'One FLUSH per turn. After the free one, each FLUSH costs 1 Bandwidth. It never touches cards on the grid.', { focus: 'bandwidth' }),
  // ── 7 · UNINSTALL ──
  S(7, 5, 'A weak card on the grid', 'Your Pulse-1 on tile 7 only has 2 Power, and it is using one of your 9 tiles.', { focus: 'tiles:7' }),
  S(7, 5, 'UNINSTALL frees the tile', 'UNINSTALL removes one of your own cards from the grid for good. It costs 1 Bandwidth, and the tile is free right away.', { focus: 'tiles:7' }),
  S(7, 5, 'Open the card', 'Tap your Pulse-1 on tile 7.', { focus: 'tiles:7', do: 'open-tile', tile: 7 }),
  S(7, 5, 'UNINSTALL it', 'Press UNINSTALL.', { focus: 'uninstallbtn', do: 'uninstall', tile: 7 }),
  S(7, 5, 'Something bigger', 'Tile 7 is free this same turn. Tap Pulse-3: 6 Power.', { focus: 'card:pulse-3', do: 'select', card: 'pulse-3' }),
  S(7, 5, 'Same tile, new card', 'Tap tile 7.', { focus: 'tiles:7', do: 'place', card: 'pulse-3', tile: 7 }),
  S(7, 5, 'Lock in', 'UNINSTALL (1) + Pulse-3 (3) = 4 Bandwidth. Press Lock in.', { focus: 'lock', do: 'lock' }),
  S(7, 6, 'Upgraded', 'Pulse-1 is gone for good. Pulse-3 now holds tile 7: 6 Power instead of 2.', { focus: 'tiles:7' }),
  // ── 8 · Final turn ──
  S(8, 6, 'Now it says 4x', 'Your Overclock made the match worth 2x. The last turn always doubles it once more: 4x.', { focus: 'stakes' }),
  S(8, 6, 'Last turn', 'Score: you {you}, Rival {rival}. One more play to finish.', { focus: 'score' }),
  S(8, 6, 'Giga-Core', 'Giga-Core has 10 Power, but loses 2 for each empty tile touching it. Tap Giga-Core.', { focus: 'card:giga-core', do: 'select', card: 'giga-core' }),
  S(8, 6, 'No empty neighbours', 'Tap tile 2. It touches OMNI-BLADE, Volt-Node and tile 1, so nothing next to it stays empty.', { focus: 'tiles:2', do: 'place', card: 'giga-core', tile: 2 }),
  S(8, 6, 'Finish it', 'Press Lock in.', { focus: 'lock', do: 'lock' }),
];

/** The tile you UNINSTALL on this turn of the tutorial, if any. */
export function tutorialPurge(turn: number) {
  return TUTORIAL_STEPS.find((st) => st.turn === turn && st.do === 'uninstall')?.tile ?? null;
}

/** Cards you play each turn of the script (tests and the rival AI read this). */
export const tutorialPlays = (turn: number) =>
  TUTORIAL_STEPS.filter((x) => x.turn === turn && x.do === 'place').map((x) => ({ defId: x.card!, tile: x.tile! }));

export function createTutorialMatch(): MatchState {
  return createMatch(2026, { rig: 'striker', neutrals: TUTORIAL_P1.slice(4) }, { rig: 'striker', neutrals: [] }, { p1: TUTORIAL_P1, p2: TUTORIAL_P2 }, undefined, false, { turns: 6 });
}
