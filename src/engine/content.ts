// ─── Content: the Rigs, their Modules, neutrals and Chain-Fuses ─────────────────
// Pure data. Effect behaviour lives in power.ts / resolve.ts keyed by effect id.
import type { FuseDef, ModuleDef, RigDef, RigId } from './types';

type Opt = 'tags' | 'fusePiece' | 'timing' | 'copyCap';
const M = (m: Omit<ModuleDef, Opt> & Partial<Pick<ModuleDef, Opt>>): ModuleDef => ({
  tags: [], fusePiece: false, timing: 'standard', copyCap: 1, ...m,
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
  M({ id: 'barrier-bit', name: 'Barrier-Bit', cost: 1, power: 2, rig: 'aegis', tags: ['shield'], fusePiece: true, ongoing: 'barrier', counterTag: 'EMP-Pulse',
    text: 'Ongoing: adjacent friendly Modules cannot be destroyed or debuffed.' }),
  M({ id: 'cryo-spike', name: 'Cryo-Spike', cost: 2, power: 3, rig: 'aegis', tags: ['cryo'], fusePiece: true, onReveal: 'cryo',
    text: 'On-Reveal: freeze 1 adjacent empty tile next turn. Nobody can play there.' }),
  M({ id: 'glitch-mine', name: 'Glitch-Mine', cost: 3, power: 3, rig: 'aegis', tags: ['trap'], fusePiece: true, ongoing: 'glitch', counterTag: 'EMP-Pulse',
    text: 'Ongoing: adjacent enemy Modules have -2 Power.' }),
  M({ id: 'data-drain', name: 'Data-Drain', cost: 4, power: 4, rig: 'aegis', tags: ['data'], onReveal: 'drain', counterTag: 'Barrier-Bit',
    text: 'On-Reveal: steal 2 Power from the strongest adjacent enemy.' }),
  // Neutrals
  M({ id: 'pulse-1', name: 'Pulse-1', cost: 1, power: 2, rig: null, tags: ['pulse'], fusePiece: true, text: 'No effect. Reliable Turn 1 play.' }),
  M({ id: 'pulse-2', name: 'Pulse-2', cost: 2, power: 4, rig: null, tags: ['pulse'], fusePiece: true, text: 'No effect. Strong vanilla stats.' }),
  M({ id: 'pulse-3', name: 'Pulse-3', cost: 3, power: 6, rig: null, tags: ['pulse'], fusePiece: true, text: 'No effect. High raw power.' }),
  M({ id: 'hydro-node', name: 'Hydro-Node', cost: 1, power: 1, rig: null, tags: ['hydro'], ongoing: 'hydro',
    text: '+3 Power while next to any Volt or Cryo Module.' }),
  M({ id: 'packet-scout', name: 'Packet-Scout', cost: 1, power: 1, rig: null, tags: ['data'], copyCap: 1, onReveal: 'scout',
    text: 'On-Reveal: draw 1 extra Module next turn.' }),
  M({ id: 'firewall-wall', name: 'Firewall-Wall', cost: 2, power: 4, rig: null, tags: ['shield'], ongoing: 'wall',
    text: 'Ongoing: cannot be moved or destroyed.' }),
  M({ id: 'virus-bug', name: 'Virus-Bug', cost: 2, power: 2, rig: null, tags: ['virus'], onReveal: 'virus', counterTag: 'Barrier-Bit',
    text: 'On-Reveal: -2 Power to a random enemy Module.' }),
  M({ id: 'overclock-mod', name: 'Overclock-Mod', cost: 2, power: 1, rig: null, tags: ['overclock'], copyCap: 1, onReveal: 'ocmod',
    text: 'On-Reveal: +1 Bandwidth next turn.' }),
  M({ id: 'emp-pulse', name: 'EMP-Pulse', cost: 3, power: 3, rig: null, tags: ['control'], copyCap: 1, onReveal: 'emp',
    text: 'On-Reveal: switch off the Ongoing effects of adjacent enemies for good.' }),
  M({ id: 'mirror-node', name: 'Mirror-Node', cost: 3, power: 2, rig: null, tags: ['combo'], ongoing: 'mirror',
    text: 'Copies the printed Power of the strongest adjacent friendly Module.' }),
  M({ id: 'laser-turret', name: 'Laser-Turret', cost: 4, power: 6, rig: null, tags: ['laser'], copyCap: 1, onReveal: 'laser', counterTag: 'Tick-Lock',
    text: 'On-Reveal: -2 Power to the enemy on the mirrored tile (1↔9, 2↔8, 3↔7, 4↔6).' }),
  M({ id: 'giga-core', name: 'Giga-Core', cost: 5, power: 10, rig: null, tags: ['core'], copyCap: 1, ongoing: 'giga', counterTag: 'Hourglass-Mine',
    text: '-2 Power for each empty tile next to it. High-risk finisher.' }),
  // CHRONO-07 signatures (time control)
  M({ id: 'tick-lock', name: 'Tick-Lock', cost: 1, power: 2, rig: 'chrono', tags: ['time', 'control'], fusePiece: true, onReveal: 'ticklock', timing: 'quick',
    counterTag: 'Barrier-Bit',
    text: 'Quick. On-Reveal: the strongest enemy Module enters Stasis until the end of next turn: -1 Power, Ongoing off, no On-Reveal, cannot fuse.' }),
  M({ id: 'phase-echo', name: 'Phase-Echo', cost: 2, power: 3, rig: 'chrono', tags: ['time', 'combo'], onReveal: 'echo',
    counterTag: 'Tick-Lock',
    text: 'On-Reveal: repeats the cheapest Module you landed last turn here, at 75% of its Power (rounded down), firing its On-Reveal again.' }),
  M({ id: 'hourglass-mine', name: 'Hourglass-Mine', cost: 2, power: 0, rig: 'chrono', tags: ['time', 'trap'], ongoing: 'hourglass', timing: 'delayed',
    counterTag: 'EMP-Pulse',
    text: 'Trap with a 2-turn timer. At 0 it detonates: -4 Power to the strongest enemy in its row and in its column, and Slows them. Then it is spent.' }),
  M({ id: 'haste-bus', name: 'Haste-Bus', cost: 1, power: 2, rig: 'chrono', tags: ['time', 'buff'], fusePiece: true, ongoing: 'haste',
    counterTag: 'Arc-Blade',
    text: 'Ongoing: adjacent friendly Modules are Quick (their On-Reveals go first). Adjacent friendly Time Modules get +1 Power.' }),
  M({ id: 'epoch-rewind', name: 'Epoch-Rewind', cost: 3, power: 4, rig: 'chrono', tags: ['time', 'reset'], onReveal: 'rewind',
    counterTag: 'Lance-Blade',
    text: 'On-Reveal: up to 2 of your Modules played last turn (cost 3 or less) return to your hand, Echoed, and you get +1 Bandwidth next turn for each. Echoed cards cannot Chain-Fuse again.' }),
  // Cross-rig combo neutrals
  M({ id: 'sync-relay', name: 'Sync-Relay', cost: 2, power: 2, rig: null, tags: ['link', 'combo'], ongoing: 'sync',
    counterTag: 'EMP-Pulse',
    text: 'Ongoing: links with the strongest adjacent friendly Module that has a different tag. Both get +2 Power.' }),
  M({ id: 'flux-capacitor', name: 'Flux-Capacitor', cost: 1, power: 1, rig: null, tags: ['overclock', 'risk'], copyCap: 1, ongoing: 'flux',
    counterTag: 'Virus-Bug',
    text: '+3 Power while the stakes are Overclocked. If they are not when the final turn starts, draw 1 extra Module.' }),
  M({ id: 'cadence-blade', name: 'Cadence-Blade', cost: 2, power: 3, rig: null, tags: ['blade', 'tempo'], fusePiece: true, copyCap: 1, ongoing: 'cadence',
    counterTag: 'Barrier-Bit',
    text: '+2 Power once any enemy Module has been put in Stasis or Slowed this match.' }),
  // SALVAGE-04 signatures (recycling: Purge, Cycle and Glitch)
  M({ id: 'garbage-collect', name: 'Garbage-Collect', cost: 1, power: 2, rig: 'salvage', tags: ['purge', 'utility'], fusePiece: true, onReveal: 'gc',
    counterTag: 'Tick-Lock',
    text: 'On-Reveal: Uninstall your weakest other Module that is not in Stasis (it goes to the scrap heap and frees its tile), and +1 Bandwidth next turn.' }),
  M({ id: 'hot-patch', name: 'Hot-Patch', cost: 1, power: 1, rig: 'salvage', tags: ['cycle', 'combo'], onReveal: 'hotpatch',
    counterTag: 'Corrupt-Cache',
    text: 'On-Reveal: put your most expensive card in hand at the bottom of your deck, then draw the first card with none of its tags (or the top card).' }),
  M({ id: 'corrupt-cache', name: 'Corrupt-Cache', cost: 2, power: 3, rig: 'salvage', tags: ['glitch', 'control'], onReveal: 'corrupt',
    counterTag: 'Barrier-Bit',
    text: "On-Reveal: the cheapest card in the Rival's hand goes to the bottom of their deck and a DEAD-SECTOR (0 Power) takes its place." }),
  M({ id: 'recycle-core', name: 'Recycle-Core', cost: 2, power: 2, rig: 'salvage', tags: ['cycle', 'scaling'], fusePiece: true, ongoing: 'recycle',
    counterTag: 'EMP-Pulse',
    text: '+1 Power for each FLUSH or UNINSTALL you made this match (at most +4).' }),
  M({ id: 'reroute-cache', name: 'Reroute-Cache', cost: 1, power: 1, rig: 'salvage', tags: ['glitch', 'random'], onReveal: 'reroute',
    counterTag: 'Virus-Bug',
    text: 'On-Reveal: add a random Module from the Hot-Swap pool to your hand: Pulse-1, Packet-Scout, Tick-Lock or Barrier-Bit.' }),
  M({ id: 'ghost-swap', name: 'Ghost-Swap', cost: 2, power: 2, rig: 'salvage', tags: ['purge', 'tempo'], fusePiece: true, onReveal: 'ghost',
    counterTag: 'Tick-Lock',
    text: 'On-Reveal: swap your weakest other Module (not in Stasis) with the strongest card in your hand that costs at most 1 more. The new one does not fire its On-Reveal.' }),
  // ZENITH-05 signatures (Beam and Charge). Laser-Turret also counts as a Beam.
  M({ id: 'visor-shot', name: 'Visor-Shot', cost: 1, power: 2, rig: 'zenith', tags: ['beam'], fusePiece: true, onReveal: 'visor', timing: 'quick',
    counterTag: 'Barrier-Bit',
    text: 'Quick. On-Reveal: -1 Power to the strongest enemy in its row.' }),
  M({ id: 'arm-cannon', name: 'Arm-Cannon', cost: 2, power: 2, rig: 'zenith', tags: ['beam', 'charge'], fusePiece: true, ongoing: 'cannon',
    counterTag: 'Tick-Lock',
    text: '+1 Power for each turn it has stayed on the grid (at most +3).' }),
  M({ id: 'crimson-beam', name: 'Crimson-Beam', cost: 3, power: 5, rig: 'zenith', tags: ['beam'], fusePiece: true, onReveal: 'crimson',
    counterTag: 'Barrier-Bit',
    text: 'On-Reveal: -2 Power to every enemy in its column.' }),
  M({ id: 'capacitor-belt', name: 'Capacitor-Belt', cost: 1, power: 2, rig: 'zenith', tags: ['charge', 'utility'], onReveal: 'capacitor',
    counterTag: 'Virus-Bug',
    text: 'On-Reveal: gain 1 Charge (up to 3).' }),
  M({ id: 'overload-burst', name: 'Overload-Burst', cost: 4, power: 5, rig: 'zenith', tags: ['beam', 'risk'], onReveal: 'overload',
    counterTag: 'Tick-Lock',
    text: 'On-Reveal: spend all your Charges. The strongest enemy in its row or column gets -(2 + 2 per Charge) Power, at most -8. Burns through shields.' }),
  // Neutral Modules v2: geometry, bounce, clog, timing and scaling. Any Rig can run them.
  M({ id: 'prism-splitter', name: 'Prism-Splitter', cost: 2, power: 1, rig: null, tags: ['beam', 'geometry'], ongoing: 'prism', counterTag: 'EMP-Pulse',
    text: 'Ongoing: your Beams that cross this tile split into the line at 90° through it, hitting there for half damage (at least 1). Once per Prism per beam.' }),
  M({ id: 'ghost-buffer', name: 'Ghost-Buffer', cost: 2, power: 2, rig: null, tags: ['cycle', 'bounce'], onReveal: 'gbuffer', counterTag: 'Tick-Lock',
    text: 'On-Reveal: return another of your Modules in this column (not in Stasis) to your hand. Next turn it costs 1 less (at least 1). Fizzles if your hand holds 6 cards.' }),
  M({ id: 'dead-packet', name: 'Dead-Packet', cost: 1, power: -1, rig: null, tags: ['glitch', 'clog'], onReveal: 'packet', counterTag: 'RAIL-BEAM',
    text: 'On-Reveal: jumps to the mirrored tile (1↔9, 2↔8, 3↔7, 4↔6) if it is empty, clogging it. If not, it stays here at 0 Power. Low Power never destroys it.' }),
  M({ id: 'idle-dynamo', name: 'Idle-Dynamo', cost: 2, power: 1, rig: null, tags: ['charge', 'economy'], ongoing: 'dynamo', counterTag: 'Virus-Bug',
    text: 'End of turn: if you left 1 or more Bandwidth unspent, +2 Power (at most +4).' }),
  M({ id: 'phase-shifter', name: 'Phase-Shifter', cost: 1, power: 2, rig: null, tags: ['move', 'tempo'], ongoing: 'shifter', counterTag: 'Cryo-Spike',
    text: 'When you play or UNINSTALL another Module in its row, it slides 1 tile toward it (if empty) and gets +1 Power. Once per turn, at most +3.' }),
  M({ id: 'scrap-siphon', name: 'Scrap-Siphon', cost: 2, power: 2, rig: null, tags: ['purge', 'scrap'], onReveal: 'siphon', counterTag: 'Tick-Lock',
    text: 'On-Reveal: copies the On-Reveal of the newest card in your Scrap Heap (FLUSHed or UNINSTALLed) that has one, except Scrap-Siphon and Phase-Echo. Once per match.' }),
  M({ id: 'overclock-decoy', name: 'Overclock-Decoy', cost: 1, power: 0, rig: null, tags: ['timing', 'trap'], ongoing: 'decoy', counterTag: 'Tick-Lock',
    text: 'Trap, face-down to the Rival. The first enemy hit on one of your Modules in its row or column springs it: a hit on the Decoy is cancelled and the attacker gets -3 Power. Unsprung, it flips at next turn\'s Chain-Fuse step and is spent.' }),
  M({ id: 'clock-anchor', name: 'Clock-Anchor', cost: 2, power: 2, rig: null, tags: ['timing', 'control'], ongoing: 'anchor', counterTag: 'EMP-Pulse',
    text: 'Ongoing: you resolve second (if both players have one, normal priority). +2 Power each time an enemy On-Reveal in this column resolves before yours (at most +4).' }),
  M({ id: 'shield-capacitor', name: 'Shield-Capacitor', cost: 2, power: 1, rig: null, tags: ['fortify', 'charge'], onReveal: 'shieldcap', counterTag: 'Overload-Burst',
    text: 'On-Reveal: adjacent friendly Modules get a Shield (blocks the next enemy debuff or Stasis). When one of your Shields breaks: +1 Charge for ZENITH-05, otherwise +1 Power here. At most 3 times a match.' }),
  M({ id: 'relay-anchor', name: 'Relay-Anchor', cost: 1, power: 1, rig: null, tags: ['geometry', 'ongoing'], ongoing: 'relay', counterTag: 'Arc-Blade',
    text: 'Ongoing: adjacent friendly Modules +1 Power. On the centre tile it cannot be moved or debuffed. When destroyed, its tile becomes Overcharged.' }),
  M({ id: 'parity-core', name: 'Parity-Core', cost: 3, power: 2, rig: null, tags: ['ongoing', 'scaling'], ongoing: 'parity', counterTag: 'Virus-Bug',
    text: 'Ongoing: your Modules tied for your highest Power get +2. Worked out once, after every other effect.' }),
  M({ id: 'corner-node', name: 'Corner-Node', cost: 1, power: 1, rig: null, tags: ['geometry', 'swarm'], onReveal: 'corner', counterTag: 'Cryo-Spike',
    text: 'On-Reveal: +2 Power on a corner tile. Hold all 4 corners with a Corner-Node among them: Cross-Grid Surge, +1 Power to all your Modules (once per match).' }),
  // TORCH-23: Pyro. IGNITED tiles burn the enemy on them for -1 at the end of each turn, for 2 turns (4 on the grid at most).
  M({ id: 'cinder-vent', name: 'Cinder-Vent', cost: 1, power: 3, rig: 'torch', tags: ['pyro', 'terrain'], fusePiece: true, onReveal: 'cinder',
    counterTag: 'Cryo-Scrubber',
    text: 'On-Reveal: IGNITE the mirrored tile (1↔9, 2↔8, 3↔7, 4↔6) for 2 turns.' }),
  M({ id: 'ember-cloak', name: 'Ember-Cloak', cost: 2, power: 2, rig: 'torch', tags: ['pyro', 'spread'], fusePiece: true, ongoing: 'ember',
    counterTag: 'EMP-Pulse',
    text: 'End of turn: if this tile or a tile next to it is IGNITED, spread IGNITED to 1 neighbouring tile (an enemy\'s first) and get +1 Power (at most +3).' }),
  M({ id: 'flare-knuckle', name: 'Flare-Knuckle', cost: 2, power: 3, rig: 'torch', tags: ['pyro', 'strike'], fusePiece: true, onReveal: 'flare',
    counterTag: 'Shield-Capacitor',
    text: 'On-Reveal: -3 Power to the enemy on the mirrored tile. If that tile is IGNITED: also put the fire out and get +1 Bandwidth next turn.' }),
  M({ id: 'backdraft-valve', name: 'Backdraft-Valve', cost: 3, power: 3, rig: 'torch', tags: ['pyro', 'control'], onReveal: 'backdraft',
    counterTag: 'Tick-Lock',
    text: 'On-Reveal: pull 1 enemy in this row 1 tile toward an IGNITED tile (if the way is empty). Pulled onto the fire: -2 Power.' }),
  M({ id: 'slag-furnace', name: 'Slag-Furnace', cost: 4, power: 4, rig: 'torch', tags: ['pyro', 'scaling'], onReveal: 'slag',
    counterTag: 'Cryo-Scrubber',
    text: 'On-Reveal: +2 Power for each IGNITED tile on the grid (at most +6), then put every fire out.' }),
  // LOBO-13: Volt hunters. MARKED (one enemy at a time) and ISOLATED (no friendly Module next to it, diagonals don't count).
  M({ id: 'fang-tracer', name: 'Fang-Tracer', cost: 1, power: 2, rig: 'lobo', tags: ['volt', 'hunt'], fusePiece: true, onReveal: 'fangtrace',
    counterTag: 'Firewall-Wall',
    text: 'On-Reveal: MARK the enemy on the mirrored tile (none there: the strongest enemy in this column). +1 Power if ISOLATED.' }),
  M({ id: 'volt-step', name: 'Volt-Step', cost: 1, power: 2, rig: 'lobo', tags: ['volt', 'move'], fusePiece: true, onReveal: 'voltstep',
    counterTag: 'Tick-Lock',
    text: 'On-Reveal: swap places with another of your Modules (not in Stasis, not immovable). +1 Power each time this moves (at most +2).' }),
  M({ id: 'iai-sheath', name: 'Iai-Sheath', cost: 2, power: 2, rig: 'lobo', tags: ['volt', 'timing'], fusePiece: true, onReveal: 'iai',
    counterTag: 'Tick-Lock',
    text: 'SHEATHED: on the turn after it lands it strikes in the Quick step: -3 Power to the MARKED enemy, wherever it is, then blinks to an empty diagonal tile. Stasis delays the strike a turn.' }),
  M({ id: 'static-cloak', name: 'Static-Cloak', cost: 2, power: 3, rig: 'lobo', tags: ['volt', 'control'], onReveal: 'staticcloak',
    counterTag: 'Crimson-Beam',
    text: 'On-Reveal, if ISOLATED: UNTARGETABLE until the end of next turn (single-target enemy effects skip it), and push the MARKED enemy 1 tile away from its friends.' }),
  M({ id: 'cross-fang', name: 'Cross-Fang', cost: 3, power: 3, rig: 'lobo', tags: ['volt', 'strike'], onReveal: 'crossfang',
    counterTag: 'Shield-Capacitor',
    text: 'On-Reveal: -2 Power to every enemy diagonally next to the mirrored tile. If that hits the MARKED enemy: +1 Bandwidth next turn.' }),
  // Terrain and movement neutrals (any Rig).
  M({ id: 'cryo-scrubber', name: 'Cryo-Scrubber', cost: 1, power: 2, rig: null, tags: ['utility', 'terrain'], onReveal: 'scrub', counterTag: 'Virus-Bug',
    text: 'On-Reveal: clear every tile state (IGNITED, Scorched, Overcharged) in this row. +2 Power if it cleared any.' }),
  M({ id: 'mirage-relay', name: 'Mirage-Relay', cost: 1, power: 1, rig: null, tags: ['timing', 'trick'], onReveal: 'mirage', counterTag: 'Cryo-Scrubber',
    text: 'On-Reveal: swap the tile states of this tile and the mirrored tile, turns left included.' }),
  M({ id: 'thermal-conduit', name: 'Thermal-Conduit', cost: 2, power: 1, rig: null, tags: ['terrain', 'economy'], ongoing: 'conduit', counterTag: 'EMP-Pulse',
    text: 'Ongoing: when another effect puts a tile state on this tile, Overcharge an empty tile next to it (the next Module placed there gets +1). Once per turn.' }),
  M({ id: 'magnet-rail', name: 'Magnet-Rail', cost: 2, power: 2, rig: null, tags: ['move', 'geometry'], onReveal: 'magnet', counterTag: 'Relay-Anchor',
    text: 'On-Reveal: pull the weakest enemy in this column (not in Stasis) 1 tile toward this row, if the way is empty.' }),
  M({ id: 'ash-harvester', name: 'Ash-Harvester', cost: 2, power: 2, rig: null, tags: ['scrap', 'scaling'], ongoing: 'ash', counterTag: 'Virus-Bug',
    text: 'Ongoing: whenever any Module on the grid is destroyed or UNINSTALLed, +1 Power (at most +4).' }),
  M({ id: 'overload-vent', name: 'Overload-Vent', cost: 3, power: 3, rig: null, tags: ['charge', 'pyro'], onReveal: 'vent', counterTag: 'Shield-Capacitor',
    text: 'On-Reveal: spend up to 2 Charges or put out up to 2 IGNITED tiles (whichever you have more of): -2 Power per one spent to the strongest enemy, at most -4.' }),
  // CRUX-08: Kinetic brawler. Every hit it survives is fuel: FRACTURED Modules and stored Kinetic.
  M({ id: 'scar-plate', name: 'Scar-Plate', cost: 1, power: 2, rig: 'crux', tags: ['kinetic', 'guard'], fusePiece: true, onReveal: 'scarplate',
    counterTag: 'Tick-Lock',
    text: 'On-Reveal: -1 Power to your strongest Module next to it. If that Module survives, +2 Power here.' }),
  M({ id: 'intercept-wall', name: 'Intercept-Wall', cost: 2, power: 3, rig: 'crux', tags: ['kinetic', 'intercept'], fusePiece: true, ongoing: 'intercept',
    counterTag: 'Null-Spike',
    text: 'Ongoing: the first enemy single-target or Beam hit each turn on another of your Modules in its row hits this instead, 1 weaker (at least 1). If it survives, the attacker gets -2 Power.' }),
  M({ id: 'glitch-fist', name: 'Glitch-Fist', cost: 2, power: 3, rig: 'crux', tags: ['kinetic', 'glitch'], fusePiece: true, onReveal: 'glitchfist',
    counterTag: 'Barrier-Bit',
    text: 'On-Reveal: GLITCH the enemy on the mirrored tile until the end of next turn (its Ongoing is off), and spend up to 2 Kinetic: -2 Power to it per Kinetic (at most -4).' }),
  M({ id: 'spite-core', name: 'Spite-Core', cost: 3, power: 3, rig: 'crux', tags: ['kinetic', 'scaling'], onReveal: 'spite',
    counterTag: 'Medic-Drone',
    text: 'On-Reveal: +1 Power for each FRACTURED Module on the grid (both sides, at most +5), then -1 Power to every other Module in its row (both sides).' }),
  M({ id: 'rebound-pulse', name: 'Rebound-Pulse', cost: 4, power: 4, rig: 'crux', tags: ['kinetic', 'counter'], onReveal: 'rebound',
    counterTag: 'Tick-Lock',
    text: 'On-Reveal: spend all your Kinetic. For each one, +1 Power to each of your FRACTURED Modules (up to its printed Power) and -1 Power to every enemy in its column (at most -4).' }),
  // Neutral Modules v3: fuse, copy, silence, tutor, geometry, restore, thorns and wager. Any Rig can run them.
  M({ id: 'fuse-catalyst', name: 'Fuse-Catalyst', cost: 2, power: 1, rig: null, tags: ['fuse', 'utility'], ongoing: 'catalyst', counterTag: 'Null-Spike',
    text: 'Ongoing: stands in for the one missing piece of a Chain-Fuse in a line with it. The other two must be real, different pieces. One Catalyst per fuse; GLITCH switches it off.' }),
  M({ id: 'echo-mimic', name: 'Echo-Mimic', cost: 3, power: 1, rig: null, tags: ['combo', 'ongoing'], onReveal: 'mimic', counterTag: 'EMP-Pulse',
    text: 'On-Reveal (once per match): copies the Ongoing effect of a Module you landed on your last turn before this one (the most expensive it can copy). Cannot copy Fuse-Catalyst, Echo-Mimic, Hourglass-Mine or Overclock-Decoy.' }),
  M({ id: 'null-spike', name: 'Null-Spike', cost: 2, power: 2, rig: null, tags: ['glitch', 'tech'], onReveal: 'nullspike', counterTag: 'Barrier-Bit',
    text: 'On-Reveal: GLITCH the enemy on the mirrored tile for good (its Ongoing stays off until it leaves the grid). +2 Power if that switched off a working Ongoing.' }),
  M({ id: 'pulse-tuner', name: 'Pulse-Tuner', cost: 2, power: 2, rig: null, tags: ['cycle', 'tutor'], onReveal: 'tuner', counterTag: 'Corrupt-Cache',
    text: 'On-Reveal: look at the top 3 cards of your deck. Draw the best one (a missing Chain-Fuse piece first, then the strongest) if your hand holds fewer than 6 cards. The rest go to the bottom.' }),
  M({ id: 'vector-relay', name: 'Vector-Relay', cost: 1, power: 2, rig: null, tags: ['move', 'geometry'], onReveal: 'vector', counterTag: 'Cryo-Spike',
    text: 'On-Reveal: move another of your Modules (not in Stasis, movable) 1 tile diagonally to an empty tile, ISOLATED if it can be. If it lands ISOLATED (no friendly Module next to it): +1 Power to it (once per turn).' }),
  M({ id: 'medic-drone', name: 'Medic-Drone', cost: 1, power: 1, rig: null, tags: ['fortify', 'restore'], onReveal: 'medic', counterTag: 'Virus-Bug',
    text: 'On-Reveal: restore up to 2 Power to the most damaged of your Modules next to it (up to its printed Power). If it was FRACTURED or stands on an IGNITED tile, it also gets a Shield.' }),
  M({ id: 'spike-capacitor', name: 'Spike-Capacitor', cost: 2, power: 2, rig: null, tags: ['kinetic', 'trap'], ongoing: 'spike', counterTag: 'EMP-Pulse',
    text: 'Ongoing: when an enemy effect takes Power from it and it survives, the attacker gets -1 Power and this gets +1 (at most +2).' }),
  M({ id: 'overclock-siphon', name: 'Overclock-Siphon', cost: 3, power: 3, rig: null, tags: ['timing', 'wager'], onReveal: 'ocsiphon', counterTag: 'Clock-Anchor',
    text: 'On-Reveal: if either player has Overclocked this match, +2 Power and take the Priority Crown next turn. A working enemy Clock-Anchor still decides the order.' }),
  // Token: made by Corrupt-Cache, never in a deck.
  M({ id: 'dead-sector', name: 'DEAD-SECTOR', cost: 1, power: 0, rig: null, tags: ['token'], token: true, copyCap: 1,
    text: 'Corrupted data. 0 Power. FLUSH it (always 1 Bandwidth) to delete it.' }),
];

export const FUSES: FuseDef[] = [
  { id: 'omni-blade', name: 'OMNI-BLADE', pieces: ['edge-blade', 'arc-blade', 'lance-blade'], power: 14, rig: 'striker',
    keywords: [], onFuse: 'omni', text: 'On-Fuse: destroys every enemy in its row.' },
  { id: 'zero-kelvin', name: 'ZERO-KELVIN', pieces: ['cryo-spike', 'barrier-bit', 'glitch-mine'], power: 9, rig: 'aegis',
    keywords: [], onFuse: 'zero', text: 'On-Fuse: -2 Power to every enemy on the board.' },
  { id: 'rail-beam', name: 'RAIL-BEAM', pieces: ['pulse-1', 'pulse-2', 'pulse-3'], power: 11, rig: null,
    keywords: [], onFuse: 'rail', text: 'On-Fuse: destroys the strongest enemy with 15 Power or less.' },
  { id: 'paradox-edge', name: 'PARADOX-EDGE', pieces: ['tick-lock', 'haste-bus', 'cadence-blade'], power: 10, rig: 'chrono',
    keywords: [], onFuse: 'paradox', text: 'On-Fuse: -5 Power to the strongest enemy in its row or column. A 5-Power afterimage strikes again at the end of next turn.' },
  { id: 'zero-waste', name: 'ZERO-WASTE', pieces: ['garbage-collect', 'recycle-core', 'ghost-swap'], power: 11, rig: 'salvage',
    keywords: [], onFuse: 'zerowaste', text: 'On-Fuse (once per match): spends all your Scrap Charges. Every enemy in its row gets -(4 + 2 per Charge) Power, at most -10.' },
  { id: 'zenith-ray', name: 'ZENITH-RAY', pieces: ['visor-shot', 'arm-cannon', 'crimson-beam'], power: 10, rig: 'zenith',
    keywords: [], onFuse: 'zenith', text: 'On-Fuse: spends all your Charges. Every enemy in its row and column gets -(3 + 1 per Charge) Power.' },
  { id: 'supernova-drive', name: 'SUPERNOVA-DRIVE', pieces: ['cinder-vent', 'ember-cloak', 'flare-knuckle'], power: 9, rig: 'torch', shape: 'line',
    keywords: [], onFuse: 'supernova', text: 'Straight lines only. On-Fuse: IGNITE the tiles in its row and column (enemies\' first), then every enemy on an IGNITED tile gets -(2 + 1 per IGNITED tile) Power, at most -6.' },
  { id: 'phantom-wolf', name: 'PHANTOM-WOLF', pieces: ['fang-tracer', 'volt-step', 'iai-sheath'], power: 9, rig: 'lobo', shape: 'line',
    keywords: [], onFuse: 'phantom', text: 'Straight lines only, diagonals included. Forms on the piece placed or moved last. On-Fuse (once per match): -5 Power to the MARKED enemy (through Shields if PHANTOM-WOLF is ISOLATED), then it blinks to an empty tile and -2 Power to every enemy diagonally next to its new mirrored tile.' },
  { id: 'fracture-breaker', name: 'FRACTURE-BREAKER', pieces: ['scar-plate', 'intercept-wall', 'glitch-fist'], power: 10, rig: 'crux', shape: 'line',
    keywords: [], onFuse: 'breaker', text: 'Straight lines only. On-Fuse (once per match): GLITCH every enemy Module with an Ongoing until the end of next turn, then spend all your Kinetic: every enemy in the row across from it gets -(4 + 1 per Kinetic + 1 per FRACTURED Module of yours) Power, at most -9. If no enemy stands in that row, it hits the enemy row with the most Power instead.' },
];

export const RIGS: Record<RigId, RigDef> = {
  striker: {
    id: 'striker', name: 'STRIKER-01', style: 'Aggro / Combo', passiveName: 'Adrenaline Bus',
    passiveText: 'The first time you hold a full line of three Modules (row, column or diagonal) or land a Chain-Fuse before the final turn, +1 Bandwidth next turn. On the final turn, your Blade and Pulse Modules next to a friendly Blade or Chain-Fuse get +1 Power.',
    signature: ['edge-blade', 'arc-blade', 'lance-blade', 'volt-node'], openingHand: 5, baseBandwidth: 1,
    counterPlay: 'Break up its lines before Turn 4: Cryo-Spike the third tile of a row, Glitch-Mine next to the Blades, or Tick-Lock a fuse piece. Its +1 comes only on the final turn.',
  },
  aegis: {
    id: 'aegis', name: 'AEGIS-09', style: 'Control / Disruption', passiveName: 'Hardened Kernel',
    passiveText: 'The first enemy debuff, Stasis or Slow aimed at your Modules each match is blocked. On the final turn, your Modules on the centre cross (the centre and the four middle-edge tiles) that no enemy has debuffed get +1 Power.',
    signature: ['barrier-bit', 'cryo-spike', 'glitch-mine', 'data-drain'], openingHand: 4, baseBandwidth: 1,
    counterPlay: 'Spend a cheap debuff first to burn the Kernel block, then debuff its centre cross before the final turn: each debuffed Module loses its +1. EMP-Pulse switches off its Barrier and Glitch auras.',
  },
  chrono: {
    id: 'chrono', name: 'CHRONO-07', style: 'Time Control / Tempo', passiveName: 'Temporal Buffer',
    passiveText: 'From Turn 3, your Time Modules next to another friendly Module get +1 Power, and your timers there tick twice as fast. Once per match, if you would lose the final scan by 3 Power or less, rewind it to a tie: the tiebreaker (most tiles held) decides, and Overclocked stakes drop one step. Cannot save a tiebreaker loss.',
    signature: ['tick-lock', 'phase-echo', 'hourglass-mine', 'haste-bus', 'epoch-rewind'], openingHand: 4, baseBandwidth: 2,
    counterPlay: 'Win big or wide: a lead of 4+ Power, or more tiles held, beats the rewind. Split its Time Modules apart, and EMP-Pulse defuses Hourglass-Mines and Haste-Bus.',
  },
  salvage: {
    id: 'salvage', name: 'SALVAGE-04', style: 'Recycle / Hand Control', passiveName: 'Buffer Recycle',
    passiveText: 'Your first UNINSTALL each match is free. Every FLUSH or UNINSTALL you make gives 1 Scrap Charge (up to 3). On Turn 4 or 5, with 3 Charges, the first Purge or Cycle Module you play that turn gets +2 Power and spends all 3.',
    signature: ['garbage-collect', 'hot-patch', 'corrupt-cache', 'recycle-core', 'reroute-cache', 'ghost-swap'], openingHand: 4, baseBandwidth: 3, handLimit: 6,
    counterPlay: 'It starts with 3 Bandwidth but holds only 6 cards and its Modules are small. Tick-Lock its Purge targets (Stasis blocks UNINSTALL), Barrier-Bit stops Corrupt-Cache, and keep your row thin to blunt ZERO-WASTE.',
  },
  zenith: {
    id: 'zenith', name: 'ZENITH-05', style: 'Charge / Beam Burst', passiveName: 'Visor Overcharge',
    passiveText: 'Each turn before the final one that you end with Bandwidth left unspent, gain 1 Charge (up to 3). On the final turn, your biggest Beam Module (highest printed Power) gets +1 Power for each Charge you still hold. Overload-Burst and ZENITH-RAY spend Charges for bigger hits.',
    signature: ['visor-shot', 'arm-cannon', 'crimson-beam', 'capacitor-belt', 'overload-burst'], openingHand: 4, baseBandwidth: 1,
    counterPlay: 'It skips plays to charge up, so take the board early while it banks. Spread out: its Beams hit along rows and columns. Tick-Lock or EMP-Pulse the Arm-Cannon before it grows. Barrier-Bit stops most beams, but not Overload-Burst.',
  },
  torch: {
    id: 'torch', name: 'TORCH-23', style: 'Thermal Area-Denial / Wildfire', passiveName: 'Afterburner Core',
    passiveText: 'IGNITED tiles never burn your Modules. The first Module you play onto an IGNITED tile each turn gets +1 Power.',
    signature: ['cinder-vent', 'ember-cloak', 'flare-knuckle', 'backdraft-valve', 'slag-furnace'], openingHand: 4, baseBandwidth: 3, handLimit: 6,
    counterPlay: 'Its fires burn for only 2 turns and at most 4 burn at once. Cryo-Scrubber clears a whole row, Shields soak the burn, and Tick-Lock or Relay-Anchor on the centre stop Backdraft-Valve pulling you in. Keep off the mirrored tiles of its Cinder-Vents.',
  },
  lobo: {
    id: 'lobo', name: 'LOBO-13', style: 'Volt-Stalker / Iaijutsu Hunt', passiveName: 'Alpha Protocol',
    passiveText: 'From Turn 2, the strongest enemy is MARKED, and a new one is marked whenever it leaves the grid. Each time one of your Modules moves, or lands on an ISOLATED tile (no friendly Module next to it), gain +1 Hunt (at most +2 a turn). Your next hit on the MARKED enemy that turn deals the Hunt bonus as extra damage.',
    signature: ['fang-tracer', 'volt-step', 'iai-sheath', 'static-cloak', 'cross-fang'], openingHand: 4, baseBandwidth: 3, handLimit: 6,
    counterPlay: 'It hunts one target at a time: crowd your Modules together so its Static-Cloak push and Cross-Fang splash find friends, and keep the MARKED one Shielded. Tick-Lock a sheathed Iai-Sheath to delay it, and AoE and row or column hits still reach a cloaked Module.',
  },
  crux: {
    id: 'crux', name: 'CRUX-08', style: 'Kinetic Brawler / Counter-Punch', passiveName: 'Kinetic Fracture',
    passiveText: 'Each time one of your Modules loses Power (from either side) and survives, gain 1 Kinetic (up to 4; every hit counts). Any Module that survives a hit below its printed Power is FRACTURED until it is back to full. Glitch-Fist, Rebound-Pulse and FRACTURE-BREAKER spend Kinetic.',
    signature: ['scar-plate', 'intercept-wall', 'glitch-fist', 'spite-core', 'rebound-pulse'], openingHand: 4, baseBandwidth: 3, handLimit: 6,
    counterPlay: 'It wants to be hit: finish Modules off instead of chipping them, and spend Shields on its Scar-Plate targets. Keep your big single hits out of an Intercept-Wall row, Medic-Drone heals away FRACTURED, and EMP-Pulse or Null-Spike shuts the Wall down.',
  },
};

/** Modules a player can own and put in a deck (tokens are made during a match). */
export const COLLECTIBLE = MODULES.filter((m) => !m.token);
export const NEUTRAL_IDS = MODULES.filter((m) => m.rig === null && !m.token).map((m) => m.id);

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

/** Suggested neutral loadouts per rig, one copy of each card (used as defaults and by the AI). */
export const PRESETS: Record<RigId, string[]> = {
  striker: ['pulse-1', 'pulse-2', 'clock-anchor', 'hydro-node', 'packet-scout', 'virus-bug', 'laser-turret', 'giga-core'],
  aegis: ['pulse-1', 'pulse-2', 'pulse-3', 'relay-anchor', 'hydro-node', 'firewall-wall', 'emp-pulse', 'giga-core'],
  chrono: ['pulse-2', 'pulse-3', 'cadence-blade', 'sync-relay', 'firewall-wall', 'laser-turret', 'giga-core'],
  salvage: ['pulse-2', 'pulse-3', 'sync-relay', 'firewall-wall', 'laser-turret', 'giga-core'],
  zenith: ['pulse-1', 'pulse-2', 'pulse-3', 'firewall-wall', 'sync-relay', 'laser-turret', 'giga-core'],
  torch: ['pulse-1', 'pulse-2', 'pulse-3', 'firewall-wall', 'sync-relay', 'laser-turret', 'giga-core'],
  lobo: ['pulse-1', 'pulse-2', 'pulse-3', 'firewall-wall', 'sync-relay', 'laser-turret', 'giga-core'],
  crux: ['pulse-1', 'pulse-2', 'pulse-3', 'firewall-wall', 'sync-relay', 'laser-turret', 'giga-core'],
};

/** Neutral slots a rig's deck has (12 cards in all). */
export const neutralSlots = (rig: RigId) => 12 - RIGS[rig].signature.length;
