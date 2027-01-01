// ─── Rig dossier: presentation data for each bot frame ───────────────────────
import { FUSES, KERNEL_TILES, RIGS, type RigId, type TileId } from '../engine';
import type { Sfx } from './audio';

/** Each Rig's signature move: the bot animation and its sound. */
export const SIG_ACTION = { striker: 'draw', aegis: 'fire', chrono: 'warp', salvage: 'scrap', zenith: 'beam', torch: 'flame', lobo: 'iai', crux: 'smash' } as const satisfies Record<RigId, string>;
export const SIG_SFX: Record<RigId, Sfx> = { striker: 'slash', aegis: 'fire', chrono: 'freeze', salvage: 'fire', zenith: 'fire', torch: 'fire', lobo: 'slash', crux: 'slash' };

/** Each frame's energy colour (aura, glow, shots). The rival is always pink. */
export const RIG_COLOR: Record<RigId, string> = { striker: '#7cc8ff', aegis: '#5ff0ff', chrono: '#c3a6ff', salvage: '#ff6ad5', zenith: '#ffb43d', torch: '#ff6a1f', lobo: '#4d9dff', crux: '#ff3b5c' };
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
  torch: {
    title: 'Wildfire-frame Knight',
    bio: 'Caped fire knight in red armour and a black fur mantle. It sets the grid alight, walks through its own flames and herds rivals into the burn.',
    move: 'Flame Burst',
    moveText: 'Raises a burning fist, the flames flare white-hot, and it hurls a fireball across the grid. Your bot strikes whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 4], ['Defense', 3], ['Control', 4], ['Combo', 4]],
    passiveTiles: [1, 3, 7, 9],
    tips: [
      'Cinder-Vent sets the mirrored tile on fire (1↔9, 3↔7, 2↔8, 4↔6). A Rival Module there burns for -1 at the end of each of the next 2 turns.',
      'Your own Modules never burn, and the first one you play onto a fire each turn gets +1.',
      'At most 4 tiles burn at once: lighting a 5th puts out the oldest. Slag-Furnace cashes every fire in for +2 each.',
      'Cinder-Vent, Ember-Cloak and Flare-Knuckle in a straight line chain into SUPERNOVA-DRIVE, which lights its row and column and blasts every enemy standing in the fire.',
    ],
    rivalLines: ['Everything burns.', 'Step into the fire. I will wait.'],
  },
  lobo: {
    title: 'Volt-stalker Ronin',
    bio: 'Wolf-masked volt hunter in a storm cloak, katana always half-drawn. It marks one rival, waits in the dark, and strikes from across the grid in a single flash.',
    move: 'Iai Flash',
    moveText: 'Draws the volt katana in one motion: a cyan arc splits the air and it is already sheathed again. Your bot strikes whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 3], ['Defense', 3], ['Control', 4], ['Combo', 5]],
    passiveTiles: [1, 3, 5, 7, 9],
    tips: [
      'From Turn 2 the strongest enemy is MARKED (cyan reticle). When it leaves the grid, the next strongest is marked.',
      'Moving a Module, or landing one with no friendly Module beside it (ISOLATED), gives +1 Hunt, up to +2 a turn. Your next hit on the MARKED enemy that turn deals the extra damage.',
      'The corners and the centre never touch each other, so Modules there stay ISOLATED.',
      'Iai-Sheath waits a turn, then strikes the MARKED enemy anywhere in the Quick step. Tick-Lock delays it.',
      'Fang-Tracer, Volt-Step and Iai-Sheath in a straight line, diagonals included, chain into PHANTOM-WOLF: -5 to the MARKED enemy, a blink, and a cross-shaped slash.',
    ],
    rivalLines: ['You are already marked.', 'One draw. One cut.'],
  },
  crux: {
    title: 'Kinetic Brawler',
    bio: 'Silver-haired bruiser behind a cracked tower shield, crimson energy leaking from every scar. Every hit it survives is stored, and it gives all of it back.',
    move: 'Fracture Punch',
    moveText: 'Throws its crimson-charged fist: a shock ring bursts off the knuckles and cracks race across the air. Your bot strikes whenever you win a collision, land a Chain-Fuse or break a rival Module.',
    ratings: [['Power', 4], ['Defense', 4], ['Control', 3], ['Combo', 3]],
    passiveTiles: [4, 5, 6],
    tips: [
      'Each time one of your Modules loses Power and survives, you gain 1 Kinetic (up to 4). Hits from your own cards count too.',
      'A Module that survives a hit below its printed Power is FRACTURED (crimson cracks) until it is back to full. Spite-Core grows with every FRACTURED Module on the grid.',
      'Scar-Plate hits your strongest neighbour for 1 on purpose: +1 Kinetic, and +2 Power on the Plate.',
      'Intercept-Wall takes the first single-target or Beam hit on its row each turn, and hits back for 2 if it survives.',
      'Glitch-Fist silences the Module across from it (GLITCH) and spends Kinetic for a bigger punch. Rebound-Pulse spends all of it to mend your FRACTURED Modules and hit its column.',
      'Scar-Plate, Intercept-Wall and Glitch-Fist in a straight line chain into FRACTURE-BREAKER: GLITCH on every enemy Ongoing and a huge hit on the row across.',
    ],
    rivalLines: ['Hit me. I dare you.', 'Every crack makes me stronger.'],
  },
};

export const rigFuse = (rig: RigId) => FUSES.find((f) => f.rig === rig)!;
export const rigName = (rig: RigId) => RIGS[rig].name;
