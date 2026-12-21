// ─── Power is derived, never stored ───────────────────────────────────────────
// power = base (or Mirror copy) + permanent mods + ongoing auras + rig passive.
// Ongoing effects are recomputed on every read, so a buff can never "stick"
// after its source leaves the board.
import { emptyAdjacent, enemyNeighbours, friendlyNeighbours, neighbours, column, unitsOf, opponent } from './board';
import { fuseDef, isFuseId, moduleDef } from './content';
import type { MatchState, ModuleDef, Unit } from './types';
import { MIDDLE_ROW } from './types';

export function unitName(u: Unit) {
  return isFuseId(u.defId) ? fuseDef(u.defId).name : moduleDef(u.defId).name;
}
export function printedPower(u: Unit) {
  return isFuseId(u.defId) ? fuseDef(u.defId).power : moduleDef(u.defId).power;
}
export function unitCost(u: Unit) {
  return isFuseId(u.defId) ? 0 : moduleDef(u.defId).cost;
}
function mdef(u: Unit): ModuleDef | null {
  return u.kind === 'module' ? moduleDef(u.defId) : null;
}
/** Is this unit's Ongoing effect live? (EMP turns it off permanently.) */
export function ongoingOf(u: Unit) {
  const d = mdef(u);
  return d && !u.ongoingDisabled ? d.ongoing : undefined;
}

function barrierAdjacent(s: MatchState, u: Unit) {
  return friendlyNeighbours(s, u).some((n) => ongoingOf(n) === 'barrier');
}

export function isUndebuffable(s: MatchState, u: Unit) {
  if (u.kind === 'fuse' && fuseDef(u.defId).keywords.includes('undebuffable')) return true;
  return barrierAdjacent(s, u);
}

export function isIndestructible(s: MatchState, u: Unit) {
  if (u.kind === 'fuse' && fuseDef(u.defId).keywords.includes('indestructible')) return true;
  if (ongoingOf(u) === 'wall') return true;
  if (s.players[u.owner].rig === 'aegis' && MIDDLE_ROW.includes(u.tile)) return true;
  return barrierAdjacent(s, u);
}

export interface PowerLine { label: string; amount: number }
export interface PowerBreakdown { total: number; lines: PowerLine[] }

/**
 * Full power calculation with a human-readable breakdown (used by tooltips).
 * opts.ignoreOngoingNegatives is used by the destruction check: ongoing
 * debuffs (Glitch-Mine, Giga-Core) can push a unit to 0 but never destroy it.
 */
export function powerBreakdown(s: MatchState, u: Unit, opts: { ignoreOngoingNegatives?: boolean } = {}): PowerBreakdown {
  const lines: PowerLine[] = [];
  const og = ongoingOf(u);
  let base = printedPower(u);
  let gotBonus = false;

  if (og === 'mirror') {
    const friends = friendlyNeighbours(s, u).filter((n) => n.defId !== 'mirror-node');
    if (friends.length) {
      const best = Math.max(...friends.map(printedPower));
      base = best;
      gotBonus = best > printedPower(u);
      lines.push({ label: `Base (mirrored)`, amount: best });
    } else lines.push({ label: 'Base', amount: base });
  } else lines.push({ label: 'Base', amount: base });

  for (const m of u.permMods) lines.push({ label: m.source, amount: m.amount });

  if (og === 'edge' && friendlyNeighbours(s, u).some((n) => mdef(n)?.tags.includes('blade'))) {
    lines.push({ label: 'Blade link', amount: 1 }); gotBonus = true;
  }
  if (og === 'lance' && unitsOf(s, opponent(u.owner)).some((e) => column(e.tile) === column(u.tile))) {
    lines.push({ label: 'Enemy in column', amount: 2 }); gotBonus = true;
  }
  if (og === 'hydro' && neighbours(s, u).some((n) => mdef(n)?.tags.some((t) => t === 'volt' || t === 'cryo'))) {
    lines.push({ label: 'Hydro reaction', amount: 3 }); gotBonus = true;
  }
  const volts = friendlyNeighbours(s, u).filter((n) => ongoingOf(n) === 'volt').length;
  if (volts) { lines.push({ label: `Volt-Node aura${volts > 1 ? ` ×${volts}` : ''}`, amount: 2 * volts }); gotBonus = true; }

  const rig = s.players[u.owner].rig;
  if (rig === 'striker' && gotBonus) lines.push({ label: 'Overdrive Core', amount: 1 });
  if (rig === 'aegis' && MIDDLE_ROW.includes(u.tile)) lines.push({ label: 'Firewall Core', amount: 1 });

  if (!opts.ignoreOngoingNegatives) {
    const glitches = enemyNeighbours(s, u).filter((n) => ongoingOf(n) === 'glitch').length;
    if (glitches) {
      if (isUndebuffable(s, u)) lines.push({ label: 'Glitch-Mine (blocked)', amount: 0 });
      else lines.push({ label: `Glitch-Mine${glitches > 1 ? ` ×${glitches}` : ''}`, amount: -2 * glitches });
    }
    if (og === 'giga') {
      const empty = emptyAdjacent(s, u.tile).length;
      if (empty) lines.push({ label: `${empty} empty neighbour${empty > 1 ? 's' : ''}`, amount: -2 * empty });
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
