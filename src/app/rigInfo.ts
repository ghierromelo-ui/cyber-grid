// ─── Rig dossier: presentation data for each bot frame ───────────────────────
import { FUSES, KERNEL_TILES, RIGS, type RigId, type TileId } from '../engine';
import type { Sfx } from './audio';

/** Each Rig's signature move: the bot animation and its sound. */
export const SIG_ACTION = { striker: 'fire', aegis: 'draw', chrono: 'warp' } as const satisfies Record<RigId, string>;
export const SIG_SFX: Record<RigId, Sfx> = { striker: 'fire', aegis: 'slash', chrono: 'freeze' };

/** Each frame's energy colour (aura, glow, shots). The rival is always pink. */
export const RIG_COLOR: Record<RigId, string> = { striker: '#5ff0ff', aegis: '#7cc8ff', chrono: '#c3a6ff' };
export const RIVAL_COLOR = '#ff3f86';

export interface RigInfo {
  title: string; bio: string;
  move: string; moveText: string;
  /** Measured by the passive audit (npm run passives): see docs/passive-audit.md. */
  ratings: [string, number][];
  /** Tiles to light in the passive diagram: where the passive works. */
  passiveTiles: TileId[];
  tips: string[];
  rivalLines: string[];
}

export const RIG_INFO: Record<RigId, RigInfo> = {
  striker: {
    title: 'Beetle-frame Gunner',
    bio: 'Heavy assault navi built around a plasma drill-cannon. It hits hardest when its Modules stand shoulder to shoulder.',
    move: 'Plasma Drill Cannon',
    moveText: 'Charges the drill-cannon with lightning and fires twin plasma shots. Your bot fires it whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 4], ['Defense', 2], ['Control', 2], ['Combo', 5]],
    passiveTiles: [4, 5, 6],
    tips: [
      'Fill a row, column or diagonal by Turn 3 or 4: your first full line refunds 1 Bandwidth for the next turn.',
      'On the final turn, Blades and Pulses beside a Blade or a Chain-Fuse get +1.',
      'You start with 5 cards, one more than the other Rigs.',
      'Edge-Blade, Arc-Blade and Lance-Blade chain into OMNI-BLADE.',
    ],
    rivalLines: ['Drill through everything.', 'Lock on. Fire. Repeat.'],
  },
  aegis: {
    title: 'Blade-frame Guardian',
    bio: 'Precision duelist navi with an ignition blade. It locks down the centre of the grid and punishes overreach.',
    move: 'Ignition Blade',
    moveText: 'Surges energy from hilt to tip, lunges and cuts a sweeping arc. Your bot strikes whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 4], ['Defense', 5], ['Control', 5], ['Combo', 2]],
    passiveTiles: [...KERNEL_TILES],
    tips: [
      'Hold the centre cross: on the final turn, every untouched Module there gets +1.',
      'The first enemy debuff, Stasis or Slow aimed at you each match is blocked, so a Module that gets hit loses only its own bonus.',
      'Cryo-Spike, Barrier-Bit and Glitch-Mine chain into ZERO-KELVIN.',
    ],
    rivalLines: ['The centre is mine.', 'One cut is all it takes.'],
  },
  chrono: {
    title: 'Clock-frame Tactician',
    bio: 'Time-control navi with an hourglass core. It freezes the Rival\'s best play, sets traps that go off later, and can rewind a lost final turn once.',
    move: 'Epoch Fracture',
    moveText: 'Spins its clock-ring and cracks the moment open in a burst of frozen time. Your bot casts it whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 3], ['Defense', 3], ['Control', 4], ['Combo', 4]],
    passiveTiles: [2, 5, 6],
    tips: [
      'Tick-Lock is Quick: it freezes their strongest Module before most On-Reveals fire.',
      'From Turn 3, keep Time Modules next to a friend: +1 Power each, and timers there tick twice a turn.',
      'Lose the final scan by 3 or less? The rewind makes it a tie, so hold more tiles than the Rival.',
      'Tick-Lock, Haste-Bus and Cadence-Blade chain into PARADOX-EDGE.',
    ],
    rivalLines: ['Your turn already ended.', 'I have seen how this goes.'],
  },
};

export const rigFuse = (rig: RigId) => FUSES.find((f) => f.rig === rig)!;
export const rigName = (rig: RigId) => RIGS[rig].name;
