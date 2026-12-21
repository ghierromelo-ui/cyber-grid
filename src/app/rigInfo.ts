// ─── Rig dossier: presentation data for each bot frame ───────────────────────
import { FUSES, RIGS, type RigId, type TileId } from '../engine';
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
  ratings: [string, number][];
  /** Tiles to light in the passive diagram. */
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
    ratings: [['Power', 5], ['Defense', 2], ['Control', 2], ['Combo', 5]],
    passiveTiles: [4, 5, 7, 8],
    tips: [
      'On the final turn, Blades and Pulses beside a Blade or a Chain-Fuse get +1.',
      'Your first Chain-Fuse refunds 1 Bandwidth for the next turn.',
      'Edge-Blade, Arc-Blade and Lance-Blade chain into OMNI-BLADE.',
    ],
    rivalLines: ['Drill through everything.', 'Lock on. Fire. Repeat.'],
  },
  aegis: {
    title: 'Blade-frame Guardian',
    bio: 'Precision duelist navi with an ignition blade. It locks down the centre of the grid and punishes overreach.',
    move: 'Ignition Blade',
    moveText: 'Surges energy from hilt to tip, lunges and cuts a sweeping arc. Your bot strikes whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 3], ['Defense', 5], ['Control', 5], ['Combo', 2]],
    passiveTiles: [2, 4, 6, 8],
    tips: [
      'Barrier and Node Modules cannot be destroyed, and debuffs on them are halved.',
      'The first enemy debuff or Stasis aimed at you each match is blocked.',
      'Cryo-Spike, Barrier-Bit and Glitch-Mine chain into ZERO-KELVIN.',
    ],
    rivalLines: ['The centre is mine.', 'One cut is all it takes.'],
  },
  chrono: {
    title: 'Clock-frame Tactician',
    bio: 'Time-control navi with an hourglass core. It freezes the Rival\'s best play, sets traps that go off later, and can rewind a lost final turn once.',
    move: 'Epoch Fracture',
    moveText: 'Spins its clock-ring and cracks the moment open in a burst of frozen time. Your bot casts it whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 3], ['Defense', 3], ['Control', 5], ['Combo', 4]],
    passiveTiles: [1, 3, 5, 7, 9],
    tips: [
      'Tick-Lock is Quick: it freezes their strongest Module before most On-Reveals fire.',
      'From Turn 3, a timer next to a friendly Module ticks twice a turn.',
      'Losing on Power at the final scan? Temporal Buffer rewinds once and steps the stakes down.',
      'Tick-Lock, Haste-Bus and Cadence-Blade chain into PARADOX-EDGE.',
    ],
    rivalLines: ['Your turn already ended.', 'I have seen how this goes.'],
  },
};

export const rigFuse = (rig: RigId) => FUSES.find((f) => f.rig === rig)!;
export const rigName = (rig: RigId) => RIGS[rig].name;
