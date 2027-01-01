// ─── Core types for the Cyber-Grid rules engine ───────────────────────────────
// The engine is pure TypeScript: no DOM, no Date, no Math.random.
// Everything random goes through the seeded RNG stored in MatchState, so the
// same inputs always produce the same outputs (needed for a server-authoritative
// PvP server in Phase 2 and for replays).

export type TileId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type PlayerId = 'p1' | 'p2';
export type RigId = 'striker' | 'aegis' | 'chrono' | 'salvage' | 'zenith' | 'torch' | 'lobo' | 'crux';
/** Tag axes: element/type (blade, volt…), role (control, combo…) and timing (time, tempo). */
export type Tag =
  | 'blade' | 'volt' | 'cryo' | 'pulse' | 'hydro' | 'shield' | 'trap' | 'virus' | 'data' | 'laser' | 'core'
  | 'time' | 'control' | 'combo' | 'buff' | 'reset' | 'link' | 'overclock' | 'risk' | 'tempo'
  // SALVAGE-04: Purge (uninstall), Cycle (hand churn), Glitch (the only random effects), plus roles
  | 'purge' | 'cycle' | 'glitch' | 'utility' | 'scaling' | 'random' | 'token'
  // ZENITH-05: Beam (line damage; Laser counts too) and Charge (stored Bandwidth)
  | 'beam' | 'charge'
  // Neutral Modules v2 (geometry, bounce, clog, timing…). 'timing' is not CHRONO-07's 'time'.
  | 'geometry' | 'bounce' | 'clog' | 'economy' | 'move' | 'scrap' | 'timing' | 'fortify' | 'ongoing' | 'swarm'
  // TORCH-23 (Pyro: IGNITED tiles) and the terrain / movement neutrals
  | 'pyro' | 'terrain' | 'spread' | 'strike' | 'trick'
  // LOBO-13 (Volt hunters: MARKED, ISOLATED)
  | 'hunt'
  // CRUX-08 (Kinetic: FRACTURED Modules and GLITCH) and the v3 neutrals
  | 'kinetic' | 'guard' | 'intercept' | 'counter' | 'tech' | 'tutor' | 'restore' | 'wager' | 'fuse';
export type Keyword = 'indestructible' | 'undebuffable';
/** Resolution timing: Quick On-Reveals go first, Delayed effects wait in the timing queue. */
export type Timing = 'quick' | 'standard' | 'delayed';

export type RevealEffect =
  | 'arc' | 'cryo' | 'drain' | 'scout' | 'virus' | 'ocmod' | 'emp' | 'laser' | 'ticklock' | 'echo' | 'rewind'
  | 'gc' | 'hotpatch' | 'corrupt' | 'reroute' | 'ghost'
  | 'visor' | 'crimson' | 'capacitor' | 'overload'
  | 'gbuffer' | 'packet' | 'siphon' | 'shieldcap' | 'corner'
  | 'cinder' | 'flare' | 'backdraft' | 'slag' | 'scrub' | 'mirage' | 'magnet' | 'vent'
  | 'fangtrace' | 'voltstep' | 'iai' | 'staticcloak' | 'crossfang'
  | 'scarplate' | 'glitchfist' | 'spite' | 'rebound'
  | 'mimic' | 'nullspike' | 'tuner' | 'vector' | 'medic' | 'ocsiphon';
export type OngoingEffect =
  | 'edge' | 'lance' | 'volt' | 'barrier' | 'glitch' | 'hydro' | 'wall' | 'mirror' | 'giga'
  | 'hourglass' | 'haste' | 'sync' | 'flux' | 'cadence' | 'recycle' | 'cannon'
  | 'prism' | 'dynamo' | 'shifter' | 'decoy' | 'anchor' | 'relay' | 'parity'
  | 'ember' | 'conduit' | 'ash'
  | 'intercept' | 'catalyst' | 'spike';
export type FuseEffect = 'omni' | 'zero' | 'rail' | 'paradox' | 'zerowaste' | 'zenith' | 'supernova' | 'phantom' | 'breaker';

export interface ModuleDef {
  id: string;
  name: string;
  cost: number;
  power: number;
  rig: RigId | null; // null = neutral
  tags: Tag[];
  fusePiece: boolean;
  onReveal?: RevealEffect;
  ongoing?: OngoingEffect;
  /** When the effect resolves (default 'standard'). */
  timing: Timing;
  /** Deckbuilding copy cap. Every card is 1 since unrestricted deckbuilding (MAX_COPIES_PER_DECK). */
  copyCap: 1 | 2;
  /** What answers this card, shown in the Library (balance + teaching aid). */
  counterTag?: string;
  /** Rarity treatment. Legendary and special-edition cards get the holographic shine (Chain-Fuses always do). */
  edition?: 'legendary' | 'special';
  /** A token made during a match (DEAD-SECTOR): never in decks or the Library, and Flushing it deletes it. */
  token?: boolean;
  text: string;
}

export interface FuseDef {
  id: string;
  name: string;
  pieces: [string, string, string];
  power: number;
  rig: RigId | null;
  keywords: Keyword[];
  onFuse: FuseEffect;
  /** 'line': only forms in a straight line (row, column or diagonal), never a bent chain. */
  shape?: 'line';
  text: string;
}

export interface RigDef {
  id: RigId;
  name: string;
  style: string;
  passiveName: string;
  passiveText: string;
  /** Rig-locked Modules. Neutral slots = DECK_SIZE - signature.length. */
  signature: string[];
  /** Cards in your starting hand. */
  openingHand: number;
  /** Bandwidth floor per turn (Bandwidth = max(turn, this) + bonuses). */
  baseBandwidth: number;
  /** Most cards this Rig can hold (default HAND_LIMIT). */
  handLimit?: number;
  /** Counter-play note for the Library/Guide. */
  counterPlay: string;
}

/** A card in a deck or hand. Phase 2: add serial number, finish, etc. */
export interface Card {
  uid: string;
  defId: string;
  /** Returned by Epoch-Rewind: cannot be part of a Chain-Fuse again. */
  echoed?: boolean;
  /** Bounced by Ghost-Buffer: on this turn it costs 1 less (at least MIN_BOUNCE_COST). */
  discountTurn?: number;
}

/** A Scrap Heap entry: a FLUSHed or UNINSTALLed card, oldest first. */
export interface ScrapCard extends Card {
  via?: 'flush' | 'uninstall';
  turn?: number;
}

export interface PowerMod {
  amount: number;
  source: string; // human-readable source name
  /** Turn it was applied (lets Temporal Buffer undo a turn's damage). */
  turn?: number;
}

/** A Module or fused unit on the board. */
export interface Unit {
  uid: string;
  defId: string; // ModuleDef.id or FuseDef.id
  kind: 'module' | 'fuse';
  owner: PlayerId;
  tile: TileId;
  placedTurn: number;
  permMods: PowerMod[]; // On-Reveal / On-Fuse deltas; persist for the match
  ongoingDisabled: boolean; // EMP-Pulse
  /** In Stasis while match turn <= stasisUntil: Ongoing off, -1 Power, no On-Reveal, cannot fuse. */
  stasisUntil?: number;
  /** Echoed (returned by Epoch-Rewind and replayed): cannot Chain-Fuse. */
  echoed?: boolean;
  /** Phase-Echo: the Module it repeats (base Power = 75% of that Module's printed Power). */
  echoOf?: string;
  /** CHRONO-07 Temporal Buffer: its +1 counts once announced on the board (set and cleared by resolve). */
  tbLinked?: boolean;
  /** Shield-Capacitor Shields: each one blocks the next enemy debuff or Stasis. */
  shield?: number;
  /** Overclock-Decoy: face-down (a card back to the Rival) and armed while set. */
  faceDown?: boolean;
  /** Overclock-Decoy: flips and is spent at the Chain-Fuse beat of this turn. */
  trapUntil?: number;
  /** Phase-Shifter: turn it last triggered (once per turn). */
  shiftTurn?: number;
  /** Thermal-Conduit: turn it last stamped a tile (once per turn). */
  conduitTurn?: number;
  /** Backdraft-Valve: turn this unit last took the forced-onto-fire hit (once per turn per target). */
  backdraftTurn?: number;
  /** LOBO-13 Iai-Sheath: SHEATHED, it strikes in the Quick step of this turn (Stasis pushes it back a turn). */
  sheathTurn?: number;
  /** Iai-Sheath has already been held back once by Stasis: the delayed strike lands even if it is still frozen. */
  sheathHeld?: boolean;
  /** LOBO-13 Static-Cloak: UNTARGETABLE while the match turn is at or before this. */
  untargetableUntil?: number;
  /** Order in which units were last placed or moved (PHANTOM-WOLF lands on the newest piece). */
  actSeq?: number;
  /** FRACTURED: lost Power, survived, and is below its printed Power (cleared once back to it). */
  fractured?: boolean;
  /** GLITCH: Ongoing off while the match turn is at or before this (GLITCH_FOREVER: until it leaves the grid). */
  glitchUntil?: number;
  /** Intercept-Wall: turn it last redirected a hit (once per turn). */
  interceptTurn?: number;
  /** Echo-Mimic: the Module whose Ongoing it copied. */
  mimicOf?: string;
}

/** Timing queue entry: a delayed effect waiting to fire. Ticks down at the end of each turn. */
export interface QueueEntry {
  id: string;
  kind: 'mine' | 'afterimage';
  owner: PlayerId;
  tile: TileId;
  /** The unit that owns this timer (mines). Removed if that unit leaves the board. */
  unit?: string;
  ticks: number;
  power: number;
}

export interface Telemetry {
  /** How often each Rig passive clause actually did something, per player (key: e.g. 'aegis.intact'). */
  passive?: Record<PlayerId, Record<string, number>>;
  fuses: Record<PlayerId, number>;
  /** Fuse ids each player landed, in order. */
  fused?: Record<PlayerId, string[]>;
  rewinds: Record<PlayerId, number>;
  stasis: Record<PlayerId, number>;
  detonations: Record<PlayerId, number>;
  flush?: Record<PlayerId, number>;
  uninstall?: Record<PlayerId, number>;
  scrapConsumed?: Record<PlayerId, number>;
  /** Chain-Link draws (the missing fuse piece pulled to the top of the deck). */
  links?: Record<PlayerId, number>;
  chargeSpent?: Record<PlayerId, number>;
  /** Tiles each player set on fire (IGNITED), refreshes included. */
  ignites?: Record<PlayerId, number>;
  /** LOBO-13: marks placed (auto and Fang-Tracer), Hunt bonus spent on the MARKED enemy, Iai-Sheath strikes. */
  marks?: Record<PlayerId, number>;
  huntSpent?: Record<PlayerId, number>;
  iai?: Record<PlayerId, number>;
  /** CRUX-08: Kinetic gained and spent, Modules that became FRACTURED, GLITCHes applied, Intercept-Wall redirects. */
  kinetic?: Record<PlayerId, number>;
  kineticSpent?: Record<PlayerId, number>;
  fractures?: Record<PlayerId, number>;
  glitches?: Record<PlayerId, number>;
  intercepts?: Record<PlayerId, number>;
}

export type TileStateKind = 'scorched' | 'overcharged' | 'ignited';
/**
 * Terrain on a tile. SCORCHED / OVERCHARGED: the next Module placed here gets the delta, then the mark is gone.
 * IGNITED: lasts `turns` end-of-turn ticks; each tick burns the enemy (of `owner`) standing on it for -1.
 */
export interface TileState {
  kind: TileStateKind;
  until: number;
  by: string;
  /** IGNITED: the player whose fire it is (their Modules are not burned). */
  owner?: PlayerId;
  /** IGNITED: end-of-turn ticks left (2, then 1). */
  turns?: number;
  /** IGNITED: when it was lit, for the oldest-first cap (lower = older). */
  seq?: number;
}
export interface Tile {
  id: TileId;
  unit: string | null; // Unit uid
  lockedOnTurn: number | null; // Cryo-Spike lock (turn during which nobody may play here)
  /** Depth Engine: SCORCHED (-1) or OVERCHARGED (+1) until the end of turn `until`. */
  state?: TileState;
}

export interface Play {
  cardUid: string;
  tile: TileId;
  target?: TileId; // Cryo-Spike lock choice
}

export interface PlayerState {
  id: PlayerId;
  rig: RigId;
  deck: Card[];
  hand: Card[];
  discard: Card[];
  bandwidth: number;
  bonusBandwidthNext: number;
  extraDrawNext: number;
  /** Defs this player landed on the board last turn (Phase-Echo). */
  lastPlaced?: string[];
  /** One of this player's Modules has been put in Stasis or Slowed this match (Cadence-Blade). */
  delayed?: boolean;
  /** Slowed: next turn this player's On-Reveals resolve after the other player's. */
  slowNext?: boolean;
  /** Once-per-match flags. */
  rewindUsed?: boolean;
  kernelUsed?: boolean;
  /** STRIKER-01's Adrenaline Bus refund has been used. */
  busUsed?: boolean;
  /** The final scan has started for this player: the end-of-match passive bonuses (Adrenaline Bus,
   *  Hardened Kernel, Visor Overcharge) now count. Set the moment they are announced, so the
   *  Power visibly lands then instead of quietly counting all through the final turn. */
  scanBoost?: boolean;
  // ── FLUSH / UNINSTALL (every Rig) ──
  /** The one free FLUSH of the match is spent. */
  freeFlushUsed?: boolean;
  /** Turn of this player's last FLUSH (max 1 per turn). */
  flushTurn?: number;
  /** FLUSH and UNINSTALL actions this match (both count Module effects that do the same). */
  flushCount?: number;
  uninstallCount?: number;
  /** Scrap Heap (open information): every FLUSHed and UNINSTALLed card, oldest first. Uninstalled ones are out for good. */
  scrapHeap?: ScrapCard[];
  /** Scrap-Siphon has copied an On-Reveal (once per match). */
  siphonUsed?: boolean;
  /** Corner-Node's Cross-Grid Surge has fired (once per match). */
  crossSurgeUsed?: boolean;
  /** Shield-Capacitor break rewards given this match (at most 3). */
  capTriggers?: number;
  // ── SALVAGE-04 (Buffer Recycle) ──
  freeUninstallUsed?: boolean;
  scrapCharges?: number;
  /** Turn the +2 surge last fired (max once per turn). */
  surgeTurn?: number;
  /** ZERO-WASTE has fired its On-Fuse (once per match). */
  zeroWasteUsed?: boolean;
  /** Turn on which an effect last granted bonus Bandwidth (cap: +1 per turn from SALVAGE effects). */
  effectBonusTurn?: number;
  // ── ZENITH-05 (Visor Overcharge) ──
  /** Charges stored from unspent Bandwidth and Capacitor-Belt (up to MAX_CHARGE). */
  charge?: number;
  // ── TORCH-23 (Afterburner Core) ──
  /** Turn on which Afterburner Core last gave its +1 (once per turn). */
  afterburnTurn?: number;
  // ── LOBO-13 (Alpha Protocol) ──
  /** The enemy unit this player has MARKED (at most one; a new mark replaces the old). */
  markUid?: string;
  /** Hunt bonus waiting for the next hit on the MARKED enemy (at most +2 a turn, gone at the end of the turn). */
  huntBonus?: number;
  /** Hunt bonus gained this turn, and which turn that was (the +2 cap). */
  huntGained?: number;
  huntTurn?: number;
  /** PHANTOM-WOLF has fired its On-Fuse (once per match). */
  phantomUsed?: boolean;
  // ── CRUX-08 (Kinetic Fracture) ──
  /** Kinetic stored (0..MAX_KINETIC): +1 each time one of your Modules loses Power and survives. */
  kinetic?: number;
  /** FRACTURE-BREAKER has fired its On-Fuse (once per match). */
  breakerUsed?: boolean;
  // ── v3 neutrals ──
  /** Echo-Mimic has copied an Ongoing (once per match). */
  mimicUsed?: boolean;
  /** The Modules this player landed on the latest turn they landed any (Echo-Mimic reads it). */
  lastPlayed?: string[];
  /** Overclock-Siphon: this player takes the Priority Crown on this turn. */
  crownTurn?: number;
  /** Vector-Relay: turn its ISOLATED +1 was last given (once per turn). */
  vectorTurn?: number;
}

export interface MatchResult {
  winner: PlayerId | 'draw';
  reason: 'score' | 'disconnect';
  scores: Record<PlayerId, number>;
  tiles: Record<PlayerId, number>;
  stakes: number;
  /** Stakes from accepted Overclocks only (without the final-turn double). */
  overclock?: number;
  /** CHRONO-07's Temporal Buffer rewound the final turn for this player. */
  rewound?: PlayerId;
}

export type Stakes = 1 | 2 | 4 | 8;
/** Rule toggles for custom matches. Every field is optional; unset means the standard rule. */
export interface MatchRules {
  /** Overclock raises allowed (default true). */
  overclock?: boolean;
  /** Stakes double when the final turn starts (default true). */
  finalDouble?: boolean;
  /** Extra cards in both opening hands (0-2). */
  handBonus?: number;
  /** Extra Bandwidth every turn for both players (0-2). */
  bandwidthBonus?: number;
}

export interface MatchState {
  rng: number; // RNG state
  uidCounter: number;
  /** Counts placements and moves, newest highest (Unit.actSeq). */
  actCounter?: number;
  turn: number; // 1..maxTurns
  /** Turns in this match: 6 from replay v6 on; unset means 5 (older matches and replays). */
  maxTurns?: number;
  phase: 'planning' | 'overclock-response' | 'ended';
  /** 1x base; Overclock doubles (cap MAX_STAKES); the final turn doubles once more. */
  stakes: Stakes;
  /** The final-turn auto-double has been applied (it does not count as an Overclock). */
  finalDoubled?: boolean;
  /** Custom rules (Port Direct lobbies). Unset: standard rules. */
  rules?: MatchRules;
  lastRaiser: PlayerId | null;
  pendingRaiseBy: PlayerId | null;
  tiles: Record<TileId, Tile>;
  units: Record<string, Unit>;
  players: Record<PlayerId, PlayerState>;
  result: MatchResult | null;
  /** Delayed effects (Hourglass-Mine, Paradox-Edge afterimage). */
  queue?: QueueEntry[];
  /** Depth Engine v2 rules (priority order, tile states). Set on new matches; unset in older replays. */
  depth?: 2;
  /** Who holds the Priority Crown this turn: the higher board Power (seeded coin on Turn 1 and ties). */
  priority?: PlayerId;
  /** IGNITED tiles lit so far this match (gives each new fire its place in the oldest-first queue). */
  igniteSeq?: number;
  /** Modules destroyed or UNINSTALLed since Ash-Harvester last counted (cleared within the turn). */
  ashPending?: number;
  telemetry?: Telemetry;
}

/** Visual/log events emitted by resolveTurn; the UI replays them as animation frames. */
export interface GameEvent {
  kind:
    | 'step' | 'place' | 'collide' | 'bounce' | 'reveal' | 'buff' | 'debuff'
    | 'blocked' | 'lock' | 'disable' | 'fuse' | 'destroy' | 'info'
    | 'stasis' | 'timer' | 'detonate' | 'echo' | 'rewind' | 'passive'
    /** UNINSTALL / Purge / swap: a Module leaves the grid by its owner's choice. */
    | 'purge'
    /** Depth Engine v2: a Module slides or jumps tiles; a Shield is granted or breaks; a tile gets a state; the Priority Crown. */
    | 'move' | 'shield' | 'tile' | 'priority';
  /** Short headline (on-board banner). */
  text: string;
  /** Full sentence for the live feed: who did what, where, and the result. */
  detail?: string;
  /** For 'fuse' events: which Chain-Fuse formed. */
  fuseId?: string;
  tiles: TileId[];
  owner?: PlayerId;
  /** The tile of the card that caused this (attacker or source), when it is on the grid. */
  from?: TileId;
  /** Board after this event (units + tiles), for frame-by-frame playback. */
  frame?: { units: Record<string, Unit>; tiles: Record<TileId, Tile>; ps?: Record<PlayerId, FramePlayer>; turn?: number };
  /** Passive events: a short result shown on the tiles (or the player's meter) once the cut-in clears, e.g. "+1 Bandwidth next turn". */
  badge?: string;
}
/** The per-player counters a playback frame carries, so meters and final-scan bonuses move with the events. */
export interface FramePlayer { scanBoost: boolean; charge: number; scrapCharges: number;
  /** LOBO-13: the MARKED enemy's uid, and the Hunt bonus waiting for it. */
  markUid?: string; huntBonus?: number;
  /** CRUX-08: Kinetic stored. */
  kinetic?: number }

/** The board as it was at an event, for playback: units, tiles and whether the final-scan bonuses count yet. */
export function frameState(before: MatchState, f: NonNullable<GameEvent['frame']>): MatchState {
  const players = f.ps ? { p1: { ...before.players.p1, ...f.ps.p1 }, p2: { ...before.players.p2, ...f.ps.p2 } } : before.players;
  return { ...before, units: f.units, tiles: f.tiles, players, turn: f.turn ?? before.turn };
}

export const TILES: TileId[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const MIDDLE_ROW: TileId[] = [4, 5, 6];
export const LINES: [TileId, TileId, TileId][] = [
  [1, 2, 3], [4, 5, 6], [7, 8, 9],
  [1, 4, 7], [2, 5, 8], [3, 6, 9],
  [1, 5, 9], [3, 5, 7],
];
/** Bent chains (L-shapes): three tiles touching side by side, corner in the middle (where the fuse lands). */
export const BENDS: [TileId, TileId, TileId][] = ([[1, 2, 4, 5], [2, 3, 5, 6], [4, 5, 7, 8], [5, 6, 8, 9]] as TileId[][]).flatMap(([a, b, c, d]) => [
  [b, a, c], [a, b, d], [a, c, d], [b, d, c],
] as [TileId, TileId, TileId][]);
/** Every shape a Chain-Fuse can form in: straight lines first, then bent chains. The middle tile gets the fuse. */
export const FUSE_SHAPES: [TileId, TileId, TileId][] = [...LINES, ...BENDS];
/** Turns in a new match. Older saved matches and replays keep 5 (see lastTurn). */
export const MAX_TURNS = 6;
export const LEGACY_TURNS = 5;
/** Final turn of this match. */
export const lastTurn = (s: { maxTurns?: number }) => s.maxTurns ?? LEGACY_TURNS;
export const isFinalTurn = (s: { maxTurns?: number; turn: number }) => s.turn >= lastTurn(s);
/** FLUSH after the free one, and UNINSTALL: Bandwidth each. */
export const FLUSH_COST = 1;
export const UNINSTALL_COST = 1;
export const MAX_SCRAP_CHARGES = 3;
/** ZENITH-05 stores at most this many Charges. */
export const MAX_CHARGE = 3;
/** REROUTE-CACHE draws from this curated, non-legendary pool (the only random card generation). */
export const HOT_SWAP_POOL = ['pulse-1', 'packet-scout', 'tick-lock', 'barrier-bit'] as const;
/** Highest stakes: two Overclocks plus the final-turn double (1 → 2 → 4 → 8). */
export const MAX_STAKES = 8;
/** Default opening hand (each Rig sets its own: RigDef.openingHand). */
export const OPENING_HAND = 4;
/** Draws past this stay in the deck (a safety rule; normal play never reaches it). */
export const HAND_LIMIT = 8;
/** Temporal Buffer rewinds a final-scan loss on Power of at most this many points. */
export const REWIND_MARGIN = 3;
export const DECK_SIZE = 12;
// ── Unrestricted deckbuilding + Depth Engine v2 ──
/** Copies of any one card a deck may hold. */
export const MAX_COPIES_PER_DECK = 1;
/** Bounced cards fizzle when the hand already holds this many (or the Rig's own limit, if lower). */
export const BOUNCE_HAND_LIMIT = 6;
/** A discounted card never costs less than this. */
export const MIN_BOUNCE_COST = 1;
export const CORNERS: TileId[] = [1, 3, 7, 9];
export const CENTER: TileId = 5;
/** Tile-state Power deltas for the next Module placed. */
export const TILE_STATE_DELTA: Record<'scorched' | 'overcharged', number> = { scorched: -1, overcharged: 1 };
// ── IGNITED (TORCH-23 and the terrain neutrals) ──
/** End-of-turn ticks an IGNITED tile lasts. */
export const IGNITE_TURNS = 2;
/** Most IGNITED tiles on the grid at once: lighting a 5th puts out the oldest. */
export const MAX_IGNITED = 4;
/** Burn per end-of-turn tick to the enemy standing on an IGNITED tile. */
export const BURN_DAMAGE = 1;
// ── CRUX-08: Kinetic, FRACTURED and GLITCH ──
/** Most Kinetic CRUX-08 can store. */
export const MAX_KINETIC = 4;
/** glitchUntil for a permanent GLITCH (Null-Spike): it lasts until the Module leaves the grid. */
export const GLITCH_FOREVER = 9999;
