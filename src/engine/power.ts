// ─── Power is derived, never stored ───────────────────────────────────────────
// power = base (or Mirror/Echo copy) + permanent mods + ongoing auras + rig passive.
// Ongoing effects are recomputed on every read, so a buff can never "stick"
// after its source leaves the board.
import { emptyAdjacent, enemyNeighbours, friendlyNeighbours, neighbours, column, unitsOf, opponent } from './board';
import { fuseDef, isFuseId, moduleDef } from './content';
import { hasPassive } from './passives';

/** Stakes from Overclocks alone (the final-turn double removed). */
export const overclockStakes = (s: MatchState) => (s.finalDoubled ? s.stakes / 2 : s.stakes);
/** At least one Overclock was accepted this match. */
export const isOverclocked = (s: MatchState) => overclockStakes(s) > 1;
import type { Card, MatchState, ModuleDef, PlayerId, Tag, TileId, Unit } from './types';
import { CENTER, MIN_BOUNCE_COST } from './types';

export function unitName(u: Unit) {
  if (isFuseId(u.defId)) return fuseDef(u.defId).name;
  const copy = u.echoOf ?? u.mimicOf;
  return copy ? `${moduleDef(u.defId).name} (${moduleDef(copy).name})` : moduleDef(u.defId).name;
}
export function printedPower(u: Unit) {
  if (isFuseId(u.defId)) return fuseDef(u.defId).power;
  if (u.echoOf) return Math.floor(moduleDef(u.echoOf).power * 0.75);
  return moduleDef(u.defId).power;
}
export function unitCost(u: Unit) {
  return isFuseId(u.defId) ? 0 : moduleDef(u.defId).cost;
}
function mdef(u: Unit): ModuleDef | null {
  return u.kind === 'module' ? moduleDef(u.defId) : null;
}
const tagsOf = (u: Unit): Tag[] => mdef(u)?.tags ?? [];

/** Stasis lasts while the match turn is at or before stasisUntil. */
export const inStasis = (s: MatchState, u: Unit) => u.stasisUntil != null && s.turn <= u.stasisUntil;

/** GLITCH: Ongoing off while the match turn is at or before glitchUntil (Null-Spike's lasts until it leaves the grid). */
export const isGlitched = (s: Pick<MatchState, 'turn'>, u: Unit) => u.glitchUntil != null && s.turn <= u.glitchUntil;
/** The Ongoing a Module prints, or the one Echo-Mimic copied (whether or not it is switched off right now). */
export const printedOngoing = (u: Unit) => (u.kind === 'module' ? (u.mimicOf ? moduleDef(u.mimicOf).ongoing : moduleDef(u.defId).ongoing) : undefined);

/** Is this unit's Ongoing effect live? (EMP turns it off for good; Stasis and GLITCH for a while.) */
export function ongoingOf(u: Unit, s?: MatchState) {
  const d = mdef(u);
  if (!d || u.ongoingDisabled || (s && (inStasis(s, u) || isGlitched(s, u)))) return undefined;
  return u.mimicOf ? moduleDef(u.mimicOf).ongoing : d.ongoing;
}

/** Quick: its On-Reveal resolves before standard ones (printed, or next to a live Haste-Bus). */
export function isQuick(s: MatchState, u: Unit) {
  if (mdef(u)?.timing === 'quick') return true;
  return friendlyNeighbours(s, u).some((n) => ongoingOf(n, s) === 'haste');
}

function barrierAdjacent(s: MatchState, u: Unit) {
  return friendlyNeighbours(s, u).some((n) => ongoingOf(n, s) === 'barrier');
}

/** Relay-Anchor on the centre tile: cannot be moved or debuffed. */
export const centreRelay = (s: MatchState, u: Unit) => u.tile === CENTER && ongoingOf(u, s) === 'relay';

export function isUndebuffable(s: MatchState, u: Unit) {
  if (u.kind === 'fuse' && fuseDef(u.defId).keywords.includes('undebuffable')) return true;
  if (centreRelay(s, u)) return true;
  return barrierAdjacent(s, u);
}

/** Cannot be bounced, slid or swapped off its tile: Firewall-Wall, a centre Relay-Anchor, a Chain-Fuse. */
export function isImmovable(s: MatchState, u: Unit) {
  return u.kind === 'fuse' || ongoingOf(u, s) === 'wall' || centreRelay(s, u);
}

/** Bandwidth a card in hand costs now: Ghost-Buffer's bounce makes it 1 cheaper next turn (at least MIN_BOUNCE_COST). */
export function cardCost(s: Pick<MatchState, 'turn'>, c: Card) {
  const cost = moduleDef(c.defId).cost;
  return c.discountTurn === s.turn ? Math.max(MIN_BOUNCE_COST, cost - 1) : cost;
}

/** LOBO-13 ISOLATED: no friendly Module orthogonally next to it (diagonals don't count). Read when the effect fires. */
export const isIsolated = (s: MatchState, u: Unit) => friendlyNeighbours(s, u).length === 0;
/** LOBO-13 UNTARGETABLE (Static-Cloak): single-target enemy effects skip it; area, row, column and burn effects still land. */
export const isUntargetable = (s: Pick<MatchState, 'turn'>, u: Unit) => u.untargetableUntil != null && s.turn <= u.untargetableUntil;
/** Iai-Sheath still SHEATHED: it strikes on sheathTurn. */
export const isSheathed = (s: Pick<MatchState, 'turn'>, u: Unit) => u.sheathTurn != null && s.turn <= u.sheathTurn;

/** Armed Overclock-Decoy: face-down until it springs or flips. */
export const isArmedTrap = (u: Unit) => !!u.faceDown && u.defId === 'overclock-decoy';
/** Shown to `viewer`: a face-down card hides from the Rival. */
export const hiddenFrom = (u: Unit, viewer: PlayerId) => !!u.faceDown && u.owner !== viewer;

// ── Priority (Depth Engine v2) ──
/** Seeded coin for Turn 1 and ties: read from the RNG state without advancing it. */
export function priorityCoin(s: MatchState): PlayerId {
  return (Math.imul((s.rng ^ Math.imul(s.turn + 1, 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 31) === 0 ? 'p1' : 'p2';
}
/** Priority Crown for the coming turn: the higher total board Power; Turn 1 and ties go to the seeded coin. */
export function crownHolder(s: MatchState): PlayerId {
  // Overclock-Siphon: a player who seized the Crown for this turn holds it (both did: the normal rule).
  const seized = (['p1', 'p2'] as PlayerId[]).filter((p) => s.players[p].crownTurn === s.turn);
  if (seized.length === 1) return seized[0];
  const sc = scores(s);
  if (s.turn <= 1 || sc.p1 === sc.p2) return priorityCoin(s);
  return sc.p1 > sc.p2 ? 'p1' : 'p2';
}
/** Players with a live Clock-Anchor on the grid (they resolve second). */
export const anchorsOf = (s: MatchState) => (['p1', 'p2'] as PlayerId[]).filter((p) => unitsOf(s, p).some((u) => ongoingOf(u, s) === 'anchor'));
/**
 * Who resolves first this turn among standard On-Reveals. One Clock-Anchor forces its owner second;
 * two cancel out and the Priority Crown decides.
 */
export function firstToResolve(s: MatchState): { first: PlayerId; why: 'crown' | 'anchor' } {
  const a = anchorsOf(s);
  if (a.length === 1) return { first: a[0] === 'p1' ? 'p2' : 'p1', why: 'anchor' };
  return { first: s.priority ?? crownHolder(s), why: 'crown' };
}

/** Why a unit cannot be destroyed, if it cannot. */
export function indestructibleReason(s: MatchState, u: Unit): 'fuse' | 'wall' | 'barrier' | null {
  if (u.kind === 'fuse' && fuseDef(u.defId).keywords.includes('indestructible')) return 'fuse';
  if (ongoingOf(u, s) === 'wall') return 'wall';
  if (barrierAdjacent(s, u)) return 'barrier';
  return null;
}
export const isIndestructible = (s: MatchState, u: Unit) => indestructibleReason(s, u) !== null;

/** Sync-Relay's partner: the strongest adjacent friendly Module sharing none of its tags. */
export function syncPartner(s: MatchState, relay: Unit): Unit | null {
  const own = tagsOf(relay);
  const cands = friendlyNeighbours(s, relay).filter((n) => {
    const t = tagsOf(n);
    return t.length > 0 && !t.some((x) => own.includes(x));
  });
  cands.sort((a, b) => printedPower(b) - printedPower(a) || a.tile - b.tile);
  return cands[0] ?? null;
}

const BUS_TAGS: Tag[] = ['blade', 'pulse'];
/** ZENITH-05's Beam Modules: the Beam tag, and Laser-Turret's Laser tag. */
export const isBeam = (u: Unit) => tagsOf(u).some((t) => t === 'beam' || t === 'laser');
/** Visor Overcharge's final-turn target: this player's Beam Module with the highest printed Power (ties: lowest tile). */
export function focusTarget(s: MatchState, owner: Unit['owner']): Unit | null {
  return unitsOf(s, owner).filter((x) => x.kind === 'module' && isBeam(x) && !inStasis(s, x))
    .sort((a, b) => printedPower(b) - printedPower(a) || a.tile - b.tile)[0] ?? null;
}
/** AEGIS-09's home ground: the centre and the four middle-edge tiles. */
export const KERNEL_TILES: TileId[] = [2, 4, 5, 6, 8];

export interface PowerLine { label: string; amount: number }
export interface PowerBreakdown { total: number; lines: PowerLine[] }

/**
 * Full power calculation with a human-readable breakdown (used by tooltips).
 * opts.ignoreOngoingNegatives is used by the destruction check: ongoing
 * debuffs (Glitch-Mine, Giga-Core, Stasis) can push a unit to 0 but never destroy it.
 */
/** CHRONO-07 Temporal Buffer: from Turn 3, a Time Module next to a friendly Module. Its +1 counts once resolve has announced it (u.tbLinked). */
export function temporalLinked(s: MatchState, u: Unit): boolean {
  return hasPassive(s, u.owner, 'chrono.timeLink') && s.turn >= 3 && tagsOf(u).includes('time') && friendlyNeighbours(s, u).length > 0;
}

export function powerBreakdown(s: MatchState, u: Unit, opts: { ignoreOngoingNegatives?: boolean; noParity?: boolean } = {}): PowerBreakdown {
  const lines: PowerLine[] = [];
  const og = ongoingOf(u, s);
  const base = printedPower(u);

  if (og === 'mirror') {
    const friends = friendlyNeighbours(s, u).filter((n) => n.defId !== 'mirror-node');
    if (friends.length) lines.push({ label: `Base (mirrored)`, amount: Math.max(...friends.map(printedPower)) });
    else lines.push({ label: 'Base', amount: base });
  } else lines.push({ label: u.echoOf ? `Base (echo of ${moduleDef(u.echoOf).name})` : 'Base', amount: base });

  for (const m of u.permMods) lines.push({ label: m.source, amount: m.amount });

  if (og === 'edge' && friendlyNeighbours(s, u).some((n) => tagsOf(n).includes('blade'))) lines.push({ label: 'Blade link', amount: 1 });
  if (og === 'lance' && unitsOf(s, opponent(u.owner)).some((e) => column(e.tile) === column(u.tile))) lines.push({ label: 'Enemy in column', amount: 2 });
  if (og === 'hydro' && neighbours(s, u).some((n) => tagsOf(n).some((t) => t === 'volt' || t === 'cryo'))) lines.push({ label: 'Hydro reaction', amount: 3 });
  if (og === 'flux' && isOverclocked(s)) lines.push({ label: 'Overclocked', amount: 3 });
  if (og === 'cadence' && s.players[opponent(u.owner)].delayed) lines.push({ label: 'Enemy delayed', amount: 2 });
  if (og === 'sync' && syncPartner(s, u)) lines.push({ label: 'Sync link', amount: 2 });
  // RECYCLE-CORE: +1 per friendly FLUSH/UNINSTALL this match, at most +4 (so at most 6 Power).
  if (og === 'recycle') { const ps = s.players[u.owner]; const n = Math.min(4, (ps.flushCount ?? 0) + (ps.uninstallCount ?? 0)); if (n) lines.push({ label: 'Recycled', amount: n }); }

  // ARM-CANNON: +1 per turn it has stayed on the grid, at most +3.
  if (og === 'cannon') { const n = Math.min(3, s.turn - u.placedTurn); if (n > 0) lines.push({ label: 'Charging', amount: n }); }

  const fr = friendlyNeighbours(s, u);
  const volts = fr.filter((n) => ongoingOf(n, s) === 'volt').length;
  if (volts) lines.push({ label: `Volt-Node aura${volts > 1 ? ` ×${volts}` : ''}`, amount: 2 * volts });
  if (tagsOf(u).includes('time')) {
    const buses = fr.filter((n) => ongoingOf(n, s) === 'haste').length;
    if (buses) lines.push({ label: `Haste-Bus${buses > 1 ? ` ×${buses}` : ''}`, amount: buses });
  }
  const anchors = fr.filter((n) => ongoingOf(n, s) === 'relay').length;
  if (anchors) lines.push({ label: `Relay-Anchor${anchors > 1 ? ` ×${anchors}` : ''}`, amount: anchors });
  const relays = fr.filter((n) => ongoingOf(n, s) === 'sync' && syncPartner(s, n)?.uid === u.uid).length;
  if (relays) lines.push({ label: `Sync link${relays > 1 ? ` ×${relays}` : ''}`, amount: 2 * relays });

  if (u.tbLinked && temporalLinked(s, u)) {
    lines.push({ label: 'Temporal Buffer', amount: 1 });
  }
  // Hardened Kernel: on the final turn, AEGIS-09's Modules on the centre cross that no enemy has debuffed get +1.
  if (hasPassive(s, u.owner, 'aegis.intact') && s.players[u.owner].scanBoost && u.kind === 'module' && KERNEL_TILES.includes(u.tile) && !u.permMods.some((m) => m.amount < 0) && !inStasis(s, u)) {
    lines.push({ label: 'Hardened Kernel', amount: 1 });
  }
  if (hasPassive(s, u.owner, 'striker.finalBoost') && s.players[u.owner].scanBoost && tagsOf(u).some((t) => BUS_TAGS.includes(t)) && fr.some((n) => n.kind === 'fuse' || tagsOf(n).includes('blade'))) {
    lines.push({ label: 'Adrenaline Bus', amount: 1 });
  }

  // Visor Overcharge: on the final turn, ZENITH-05's biggest Beam Module gets +1 per Charge held.
  if (hasPassive(s, u.owner, 'zenith.focus') && s.players[u.owner].scanBoost && (s.players[u.owner].charge ?? 0) > 0 && focusTarget(s, u.owner)?.uid === u.uid) {
    lines.push({ label: 'Visor Overcharge', amount: s.players[u.owner].charge! });
  }

  if (!opts.ignoreOngoingNegatives) {
    const hit = (label: string, amount: number) => lines.push({ label, amount });
    const glitches = enemyNeighbours(s, u).filter((n) => ongoingOf(n, s) === 'glitch').length;
    if (glitches) {
      if (isUndebuffable(s, u)) lines.push({ label: 'Glitch-Mine (blocked)', amount: 0 });
      else hit(`Glitch-Mine${glitches > 1 ? ` ×${glitches}` : ''}`, -2 * glitches);
    }
    if (og === 'giga') {
      const empty = emptyAdjacent(s, u.tile).length;
      if (empty) lines.push({ label: `${empty} empty neighbour${empty > 1 ? 's' : ''}`, amount: -2 * empty });
    }
    if (inStasis(s, u)) hit('Stasis', -1);
  }
  // PARITY-CORE: one final pass. Each friendly Module's Power is worked out without Parity, and the
  // ones tied for the highest get +2 per live Parity-Core. Nothing is re-evaluated after it.
  if (!opts.noParity && u.kind === 'module') {
    const cores = unitsOf(s, u.owner).filter((x) => ongoingOf(x, s) === 'parity').length;
    if (cores) {
      const sub = { ignoreOngoingNegatives: opts.ignoreOngoingNegatives, noParity: true };
      const mine = lines.reduce((a, l) => a + l.amount, 0);
      const top = Math.max(...unitsOf(s, u.owner).filter((x) => x.kind === 'module').map((x) => (x.uid === u.uid ? mine : powerBreakdown(s, x, sub).total)));
      if (mine === top) lines.push({ label: `Parity-Core${cores > 1 ? ` ×${cores}` : ''}`, amount: 2 * cores });
    }
  }
  const total = lines.reduce((a, l) => a + l.amount, 0);
  return { total, lines };
}

export const power = (s: MatchState, u: Unit) => powerBreakdown(s, u).total;
/** Score contribution: power floored at 0. */
export const scorePower = (s: MatchState, u: Unit) => Math.max(0, power(s, u));

export function scores(s: MatchState) {
  const r = { p1: 0, p2: 0 };
  for (const u of Object.values(s.units)) r[u.owner] += scorePower(s, u);
  return r;
}
export function tileCounts(s: MatchState) {
  const r = { p1: 0, p2: 0 };
  for (const u of Object.values(s.units)) r[u.owner]++;
  return r;
}
