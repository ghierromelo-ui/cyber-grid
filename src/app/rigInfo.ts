// ─── Rig dossier: presentation data for each bot frame ───────────────────────
import { FUSES, KERNEL_TILES, RIGS, type RigId, type TileId } from '../engine';
import type { Sfx } from './audio';

/** Each Rig's signature move: the bot animation and its sound. */
export const SIG_ACTION = { striker: 'draw', aegis: 'fire', chrono: 'warp', salvage: 'scrap', zenith: 'beam' } as const satisfies Record<RigId, string>;
export const SIG_SFX: Record<RigId, Sfx> = { striker: 'slash', aegis: 'fire', chrono: 'freeze', salvage: 'fire', zenith: 'fire' };

/** Each frame's energy colour (aura, glow, shots). The rival is always pink. */
export const RIG_COLOR: Record<RigId, string> = { striker: '#7cc8ff', aegis: '#5ff0ff', chrono: '#c3a6ff', salvage: '#ff6ad5', zenith: '#ffb43d' };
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
    title: 'Blade-frame Striker',
    bio: 'Fast assault navi with an ignition blade. It hits hardest when its Blades stand shoulder to shoulder and chain into OMNI-BLADE.',
    move: 'Ignition Blade',
    moveText: 'Surges energy from hilt to tip, lunges and cuts a sweeping arc. Your bot strikes whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 4], ['Defense', 2], ['Control', 2], ['Combo', 5]],
    passiveTiles: [4, 5, 6],
    tips: [
      'Fill a row, column or diagonal by Turn 3 or 4: your first full line refunds 1 Bandwidth for the next turn.',
      'On the final turn, Blades and Pulses beside a Blade or a Chain-Fuse get +1.',
      'You start with 5 cards, one more than the other Rigs.',
      'Edge-Blade, Arc-Blade and Lance-Blade chain into OMNI-BLADE.',
    ],
    rivalLines: ['Too slow.', 'One cut is all it takes.'],
  },
  aegis: {
    title: 'Beetle-frame Gunner',
    bio: 'Armoured siege navi built around a plasma drill-cannon. It holds the centre of the grid and shoots down anything that overreaches.',
    move: 'Plasma Drill Cannon',
    moveText: 'Charges the drill-cannon with lightning and fires twin plasma shots. Your bot fires it whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 4], ['Defense', 5], ['Control', 5], ['Combo', 2]],
    passiveTiles: [...KERNEL_TILES],
    tips: [
      'Hold the centre cross: on the final turn, every untouched Module there gets +1.',
      'The first enemy debuff, Stasis or Slow aimed at you each match is blocked, so a Module that gets hit loses only its own bonus.',
      'Cryo-Spike, Barrier-Bit and Glitch-Mine chain into ZERO-KELVIN.',
    ],
    rivalLines: ['The centre is mine.', 'Lock on. Fire. Repeat.'],
  },
  chrono: {
    title: 'Clock-frame Tactician',
    bio: 'Horned time-hacker navi in a long coat, casting holo-glyphs from an open palm. It freezes the Rival\'s best play, sets traps that go off later, and can rewind a lost final turn once.',
    move: 'Epoch Fracture',
    moveText: 'Thrusts out an open palm and cracks the moment open in a ring of frozen time. Your bot casts it whenever you win a collision, land a Chain-Fuse or break a rival Module.',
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
  salvage: {
    title: 'Scrap-frame Recycler',
    bio: 'Scarf-wrapped scavenger navi with a salvage arm-cannon. It strips its own spent Modules off the grid, cycles its hand, and turns every scrap into a later surge.',
    move: 'Scrap Cannon',
    moveText: 'Braces its arm-cannon and fires a blast of recycled data, scrap and all. Your bot uses it whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 3], ['Defense', 2], ['Control', 4], ['Combo', 4]],
    passiveTiles: [1, 5, 9],
    tips: [
      'Starts every turn with at least 3 Bandwidth, but holds only 6 cards: FLUSH what you cannot use.',
      'Your first UNINSTALL is free. Clear a spent 1-Power Module and drop a big one on the same tile that turn.',
      'Each FLUSH or UNINSTALL is a Scrap Charge (up to 3). On Turn 4 or 5, a full stack gives your first Purge or Cycle Module +2.',
      'Garbage-Collect, Recycle-Core and Ghost-Swap chain into ZERO-WASTE, which spends your Charges as a row-wide hit.',
    ],
    rivalLines: ['Nothing goes to waste.', 'Your best card is my spare part.'],
  },
  zenith: {
    title: 'Visor-frame Artillery',
    bio: 'Visor-eyed navi with a heavy arm-cannon and gold armour. It holds its fire to charge up, then burns whole rows and columns off the grid.',
    move: 'Visor Burst',
    moveText: 'Levels its arm-cannon, the visor flares, and a red beam tears across the grid. Your bot fires whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 4], ['Defense', 3], ['Control', 5], ['Combo', 4]],
    passiveTiles: [2, 5, 8],
    tips: [
      'End a turn with Bandwidth left over and you bank 1 Charge (up to 3). Skipping a weak play can be worth it.',
      'Overload-Burst spends every Charge: -(2 + 2 per Charge) to the strongest enemy in its row or column.',
      'Charges you still hold on the final turn are +1 Power each on your biggest Beam Module. Laser-Turret counts as a Beam.',
      'Visor-Shot, Arm-Cannon and Crimson-Beam chain into ZENITH-RAY, which fires down its row and column.',
    ],
    rivalLines: ['Charging. Hold still.', 'One shot. That is all I need.'],
  },
};

export const rigFuse = (rig: RigId) => FUSES.find((f) => f.rig === rig)!;
export const rigName = (rig: RigId) => RIGS[rig].name;
