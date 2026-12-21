// ─── Rig dossier: presentation data for each bot frame ───────────────────────
import { FUSES, RIGS, type RigId, type TileId } from '../engine';

/** Each frame's energy colour (aura, glow, shots). The rival is always pink. */
export const RIG_COLOR: Record<RigId, string> = { striker: '#5ff0ff', aegis: '#7cc8ff' };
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
      'Place Modules next to each other: every Module with an adjacency bonus gets +1 more.',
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
    passiveTiles: [4, 5, 6],
    tips: [
      'Hold the middle row: your Modules there get +1 Power and cannot be destroyed.',
      'Cryo-Spike, Barrier-Bit and Glitch-Mine chain into ZERO-KELVIN.',
    ],
    rivalLines: ['The centre is mine.', 'One cut is all it takes.'],
  },
};

export const rigFuse = (rig: RigId) => FUSES.find((f) => f.rig === rig)!;
export const rigName = (rig: RigId) => RIGS[rig].name;
