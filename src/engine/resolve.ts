// ─── Turn resolution ──────────────────────────────────────────────────────────
// 1) Placement & collisions → 2) On-Reveal (Quick first, Slowed last, then cheapest)
// → 3) Chain-Fuse → 4) Timers (delayed queue) → 5) Cleanup (locks expire, draw,
// bandwidth, final scan + Temporal Buffer rewind). Ongoing effects are derived.
// Pure: takes a state, returns a new one.
import { adjacent, column, diagonalAdjacent, emptyAdjacent, enemyNeighbours, isLocked, mirrorTile, opponent, row, unitAt, unitsOf } from './board';
import { FUSES, RIGS, fuseDef, moduleDef } from './content';
import { countPassive, hasPassive } from './passives';
import { inStasis, isOverclocked, overclockStakes, isQuick, isIndestructible, isUndebuffable, ongoingOf, power, powerBreakdown, printedPower, scores, temporalLinked, tileCounts, unitCost, unitName,
  crownHolder, firstToResolve, hiddenFrom, isArmedTrap, isImmovable, isIsolated, isUntargetable, isBeam, isGlitched, printedOngoing } from './power';
import { rollInt } from './rng';
import type { Card, FramePlayer, GameEvent, MatchResult, MatchState, Play, PlayerId, QueueEntry, RevealEffect, Stakes, TileId, TileState, TileStateKind, Unit } from './types';
import { FUSE_SHAPES, LINES, MAX_CHARGE, MAX_SCRAP_CHARGES, MAX_STAKES, REWIND_MARGIN, TILES, HOT_SWAP_POOL, lastTurn,
  BOUNCE_HAND_LIMIT, CORNERS, TILE_STATE_DELTA, BURN_DAMAGE, MAX_IGNITED, MAX_KINETIC, GLITCH_FOREVER } from './types';
import { extinguishTiles, fuseFits, ignitedTiles, isIgnited, lightTile } from './terrain';
import { bandwidthBonus, canUninstall, drawCards, handLimit, noteCycle, playCost, uninstallCost } from './match';

export interface Resolution { state: MatchState; events: GameEvent[] }

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
/** "You play" / "Rival plays". */
/**
 * Whose eyes the narration is written for: 'You' is this seat, 'Rival' the other. 'p1' for every bot match;
 * in PvP each player resolves the same turn with their own seat, so both read it from their side.
 */
let VIEW: PlayerId = 'p1';
/** FRACTURE-BREAKER damage: base + 1 per Kinetic + 1 per FRACTURED friend, capped. */
export const BREAKER_BASE = 4, BREAKER_MAX = 9;
export function setViewer(p: PlayerId) { VIEW = p; }
export const viewer = () => VIEW;
const does = (p: PlayerId, verb: string) => (p === VIEW ? `You ${verb}` : `Rival ${verb}s`);
const ownerOf = (p: PlayerId) => (p === VIEW ? 'your' : "Rival's");
/** A face-down card is named only to its owner. */
const shown = (u: Unit) => (hiddenFrom(u, VIEW) ? 'face-down Module' : unitName(u));
const whose = (u: Unit) => `${ownerOf(u.owner)} ${shown(u)}`;
const at = (u: Unit) => `${whose(u)} on tile ${u.tile}`;
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const mine0 = (p: PlayerId, a: string, b: string) => (p === VIEW ? a : b);
const PLAYERS: PlayerId[] = ['p1', 'p2'];

/** Fill in fields that saves from older versions may lack. */
function upgrade(s: MatchState) {
  s.queue ??= [];
  s.telemetry ??= { fuses: { p1: 0, p2: 0 }, rewinds: { p1: 0, p2: 0 }, stasis: { p1: 0, p2: 0 }, detonations: { p1: 0, p2: 0 } };
  for (const p of PLAYERS) s.players[p].lastPlaced ??= [];
}

/** Enemy units on the tile's row and column (the "crosshair"), strongest first. */
function crosshair(s: MatchState, tile: TileId, owner: PlayerId, axis: 'row' | 'column' | 'both' = 'both') {
  return unitsOf(s, opponent(owner))
    .filter((e) => e.tile !== tile && ((axis !== 'column' && row(e.tile) === row(tile)) || (axis !== 'row' && column(e.tile) === column(tile))))
    .sort((a, b) => power(s, b) - power(s, a) || a.tile - b.tile);
}

export interface ResolveOptions {
  /** false: skip per-event board snapshots (AI search, simulations). */
  frames?: boolean;
  /** UNINSTALL chosen while planning: the tile each player purges first (it is then free for their plays). */
  purge?: Partial<Record<PlayerId, TileId | null>>;
}
const framePlayers = (s: MatchState): Record<PlayerId, FramePlayer> => {
  const f = (p: PlayerId): FramePlayer => ({ scanBoost: !!s.players[p].scanBoost, charge: s.players[p].charge ?? 0, scrapCharges: s.players[p].scrapCharges ?? 0,
    ...(s.players[p].markUid ? { markUid: s.players[p].markUid, huntBonus: s.players[p].huntBonus ?? 0 } : {}),
    ...(s.players[p].rig === 'crux' ? { kinetic: s.players[p].kinetic ?? 0 } : {}) });
  return { p1: f('p1'), p2: f('p2') };
};

export function resolveTurn(input: MatchState, plays: Record<PlayerId, Play[]>, opts: ResolveOptions = {}): Resolution {
  const s = clone(input);
  upgrade(s);
  const tel = s.telemetry!;
  const events: GameEvent[] = [];
  // The card whose effect is resolving (On-Reveal, On-Fuse, timer), so each hit can name its attacker.
  let actor: TileId | null = null;
  /** The unit whose effect is resolving, if any (Overclock-Decoy counters it). */
  let actorUid: string | null = null;
  const lastHitBy = new Map<TileId, TileId>();
  const emit = (e: GameEvent) => {
    if (!e.from && e.tiles.length) {
      if (actor != null && HIT_KINDS.has(e.kind)) e.from = actor;
      else if (e.kind === 'destroy' && lastHitBy.has(e.tiles[0])) e.from = lastHitBy.get(e.tiles[0]);
    }
    if (e.from != null && (e.kind === 'debuff' || e.kind === 'blocked')) lastHitBy.set(e.tiles[0], e.from);
    if (opts.frames !== false) e.frame = { units: clone(s.units), tiles: clone(s.tiles), ps: framePlayers(s), turn: s.turn };
    events.push(e);
  };
  const t = s.turn;
  const gone: Unit[] = []; // units removed this turn
  /** FLUSH/UNINSTALL bookkeeping, then SALVAGE-04's Buffer Recycle shown as its own beat (free UNINSTALL, +1 Scrap Charge). */
  const cycle = (p: PlayerId, kind: 'flush' | 'uninstall', tiles: TileId[], free = false) => {
    const b = s.players[p].scrapCharges ?? 0;
    noteCycle(s, p, kind);
    const a = s.players[p].scrapCharges ?? 0;
    if (a <= b && !free) return;
    const who = p === VIEW ? 'your' : "Rival's";
    emit({ kind: 'passive', text: `Buffer Recycle: ${[free && 'free UNINSTALL', a > b && `+1 Scrap Charge (${a}/${MAX_SCRAP_CHARGES})`].filter(Boolean).join(', ')}`, tiles, owner: p,
      badge: [free && 'Free UNINSTALL', a > b && `♻ +1 Scrap · ${a}/${MAX_SCRAP_CHARGES}`].filter(Boolean).join(' · '),
      detail: `SALVAGE-04's passive: ${free ? `${who} first UNINSTALL of the match cost 0 Bandwidth. ` : ''}${a > b ? `The ${kind.toUpperCase()} adds a Scrap Charge (${a} of ${MAX_SCRAP_CHARGES}). With 3 Charges on Turn 4 or 5, the first Purge or Cycle Module played gets +2 Power.` : 'Scrap Charges are already full.'}` });
  };
  // Bandwidth each player leaves unspent this turn (Visor Overcharge banks it as a Charge).
  const unspent = {} as Record<PlayerId, number>;
  for (const p of PLAYERS) {
    const legal = plays[p].filter((pl) => s.players[p].hand.some((c) => c.uid === pl.cardUid));
    const purgeCost = opts.purge?.[p] != null && !canUninstall(s, p, opts.purge[p]!) ? uninstallCost(s, p) : 0;
    unspent[p] = s.players[p].bandwidth - playCost(s, p, legal) - purgeCost;
  }

  // ── 1. Placement & collisions ──
  emit({ kind: 'step', text: 'Reveal', tiles: [] });
  // UNINSTALL first: hidden while planning, it resolves before anything lands, freeing the tile.
  const purged: { p: PlayerId; tile: TileId }[] = [];
  for (const p of PLAYERS) {
    const tile = opts.purge?.[p];
    if (tile == null || canUninstall(s, p, tile)) continue;
    const u = unitAt(s, tile)!;
    const free = uninstallCost(s, p) === 0;
    if (free) { s.players[p].freeUninstallUsed = true; countPassive(s, p, 'salvage.freeUninstall'); }
    scrap(s, u);
    purged.push({ p, tile });
    emit({ kind: 'purge', text: `${does(p, 'uninstall')} ${unitName(u)}`, tiles: [tile], owner: p,
      detail: `${does(p, 'uninstall')} ${unitName(u)} from tile ${tile}: it goes to the scrap heap for good and the tile is free.` });
    cycle(p, 'uninstall', [tile], free);
  }
  const byTile = new Map<TileId, { p: PlayerId; play: Play; card: Card }[]>();
  for (const p of PLAYERS) {
    for (const play of plays[p]) {
      const idx = s.players[p].hand.findIndex((c) => c.uid === play.cardUid);
      if (idx < 0) continue;
      const [card] = s.players[p].hand.splice(idx, 1); // "in flight"; re-added on bounce
      const list = byTile.get(play.tile) ?? [];
      list.push({ p, play, card });
      byTile.set(play.tile, list);
    }
  }
  const placed: Unit[] = [];
  const targets = new Map<string, TileId | undefined>();
  const place = (p: PlayerId, play: Play, card: Card) => {
    const uid = `u${++s.uidCounter}`;
    const u: Unit = { uid, defId: card.defId, kind: 'module', owner: p, tile: play.tile, placedTurn: t, permMods: [], ongoingDisabled: false };
    if (card.echoed) u.echoed = true;
    s.units[uid] = u;
    s.tiles[play.tile].unit = uid;
    u.actSeq = s.actCounter = (s.actCounter ?? 0) + 1;
    placed.push(u);
    targets.set(uid, play.target);
    if (moduleDef(card.defId).ongoing === 'hourglass') {
      s.queue!.push({ id: `q${uid}`, kind: 'mine', owner: p, tile: play.tile, unit: uid, ticks: 2, power: 4 });
    }
    // Overclock-Decoy lands face-down and stays armed until next turn's Chain-Fuse step.
    if (moduleDef(card.defId).ongoing === 'decoy') { u.faceDown = true; u.trapUntil = t + 1; }
    // Tile states: the next Module placed on a Scorched (-1) or Overcharged (+1) tile takes the mark.
    const st = s.depth ? s.tiles[play.tile].state : undefined;
    // TORCH-23 Afterburner Core: the first Module it plays onto an IGNITED tile each turn gets +1. Fires keep burning.
    if (st?.kind === 'ignited') {
      const ps = s.players[p];
      if (hasPassive(s, p, 'torch.afterburn') && ps.afterburnTurn !== t) {
        ps.afterburnTurn = t;
        u.permMods.push({ amount: 1, source: 'Afterburner Core', turn: t });
        afterburn.push(u);
      }
    } else if (st) {
      u.permMods.push({ amount: TILE_STATE_DELTA[st.kind], source: st.kind === 'scorched' ? 'Scorched tile' : 'Overcharged tile', turn: t });
      delete s.tiles[play.tile].state;
      marked.push([u, st.kind]);
    }
  };
  const marked: [Unit, TileStateKind][] = [];
  const afterburn: Unit[] = [];
  const bounce = (p: PlayerId, card: Card) => {
    s.players[p].hand.push(card);
    s.players[p].bonusBandwidthNext += moduleDef(card.defId).cost;
  };
  for (const tile of [...byTile.keys()].sort((a, b) => a - b)) {
    const list = byTile.get(tile)!;
    if (list.length === 1) {
      place(list[0].p, list[0].play, list[0].card);
      const d = moduleDef(list[0].card.defId);
      if (d.ongoing === 'decoy' && list[0].p !== VIEW) {
        emit({ kind: 'place', text: `Rival plays a face-down Module on tile ${tile}`, tiles: [tile], owner: list[0].p,
          detail: `Rival plays a card face-down on tile ${tile}. You will see what it is when it flips.` });
      } else emit({ kind: 'place', text: `${does(list[0].p, 'play')} ${d.name} on tile ${tile}`, tiles: [tile], owner: list[0].p,
        detail: `${does(list[0].p, 'play')} ${d.name} on tile ${tile} (${d.power} Power).${d.onReveal ? ' Its On-Reveal fires below.' : d.ongoing === 'decoy' ? ' It stays face-down to the Rival.' : d.ongoing ? ' Its Ongoing effect works for as long as it stays.' : ''}` });
      continue;
    }
    const [a, b] = list;
    const ca = moduleDef(a.card.defId), cb = moduleDef(b.card.defId);
    if (ca.cost === cb.cost) {
      bounce(a.p, a.card); bounce(b.p, b.card);
      emit({ kind: 'collide', text: `Tile ${tile} clash: both bounce`, tiles: [tile],
        detail: `${cap(ownerOf(a.p))} ${ca.name} and ${ownerOf(b.p)} ${cb.name} both cost ${ca.cost}, so neither lands. Both go back to hand, and each player gets +${ca.cost} Bandwidth next turn.` });
    } else {
      const [win, lose] = ca.cost > cb.cost ? [a, b] : [b, a];
      place(win.p, win.play, win.card);
      bounce(lose.p, lose.card);
      const wd = moduleDef(win.card.defId), ld = moduleDef(lose.card.defId);
      emit({ kind: 'collide', text: `Tile ${tile} clash: ${ownerOf(win.p)} ${wd.name} wins`, tiles: [tile], owner: win.p,
        detail: `Both players picked tile ${tile}. ${cap(ownerOf(win.p))} ${wd.name} (cost ${wd.cost}) beats ${ownerOf(lose.p)} ${ld.name} (cost ${ld.cost}), which goes back to hand. ${lose.p === VIEW ? 'You get' : 'Rival gets'} +${ld.cost} Bandwidth next turn.` });
    }
  }

  for (const [u, kind] of marked) {
    emit({ kind: kind === 'scorched' ? 'debuff' : 'buff', text: `${kind === 'scorched' ? 'Scorched' : 'Overcharged'} tile ${u.tile}: ${shown(u)} ${kind === 'scorched' ? '-1' : '+1'}`, tiles: [u.tile], owner: u.owner,
      detail: `Tile ${u.tile} was ${kind === 'scorched' ? 'Scorched' : 'Overcharged'}, so ${at(u)} lands with ${kind === 'scorched' ? '-1' : '+1'} Power. The mark is used up.` });
  }

  for (const u of afterburn) {
    countPassive(s, u.owner, 'torch.afterburn');
    emit({ kind: 'passive', text: `Afterburner Core: ${shown(u)} +1`, tiles: [u.tile], owner: u.owner, badge: '🔥 +1 Power',
      detail: `TORCH-23's passive: ${at(u)} was played onto a burning tile, so it gets +1 Power (once per turn). The fire keeps burning, and it never burns ${mine0(u.owner, 'your', "Rival's")} Modules.` });
  }

  // ── LOBO-13 Alpha Protocol: Hunt bonus, MARK upkeep, and every move goes through move() ──
  /** +1 Hunt for a friendly move or an ISOLATED landing (at most +2 a turn; unused Hunt is lost at the end of the turn). */
  const hunt = (p: PlayerId, why: string, tiles: TileId[]) => {
    if (!hasPassive(s, p, 'lobo.hunt') || !markOf(p)) return; // nothing to hunt before Turn 2's MARK
    const ps = s.players[p];
    if (ps.huntTurn !== t) { ps.huntTurn = t; ps.huntGained = 0; ps.huntBonus = 0; }
    if ((ps.huntGained ?? 0) >= 2) return;
    ps.huntGained = (ps.huntGained ?? 0) + 1;
    ps.huntBonus = (ps.huntBonus ?? 0) + 1;
    emit({ kind: 'passive', text: `Alpha Protocol: +1 Hunt (${ps.huntBonus})`, tiles, owner: p, badge: `🐺 Hunt +${ps.huntBonus}`,
      detail: `LOBO-13's passive: ${why}, so ${mine0(p, 'your', "Rival's")} next hit on the MARKED enemy this turn deals ${ps.huntBonus} extra damage (at most +2 a turn).` });
  };
  /** A move: Volt-Step grows (+1 each move, at most +2), and a move made by the unit's own side is a Hunt. */
  const afterMove = (u: Unit, by: PlayerId) => {
    u.actSeq = s.actCounter = (s.actCounter ?? 0) + 1;
    if (u.defId === 'volt-step' && u.kind === 'module') {
      const got = u.permMods.filter((m) => m.source === 'Volt-Step').reduce((a, m) => a + m.amount, 0);
      if (got < 2) u.permMods.push({ amount: 1, source: 'Volt-Step', turn: t });
    }
    return by === u.owner;
  };
  const move = (u: Unit, to: TileId, by: PlayerId) => {
    const from = u.tile;
    moveUnit(s, u, to);
    if (afterMove(u, by)) hunt(u.owner, `${shown(u)} moved`, [from, to]);
  };
  /** Swap two of one player's units (counts as one Hunt). */
  const swap = (a: Unit, b: Unit, by: PlayerId) => {
    const ta = a.tile, tb = b.tile;
    s.tiles[ta].unit = b.uid; s.tiles[tb].unit = a.uid;
    a.tile = tb; b.tile = ta;
    for (const q of s.queue ?? []) { if (q.unit === a.uid) q.tile = tb; else if (q.unit === b.uid) q.tile = ta; }
    const own = afterMove(a, by);
    afterMove(b, by);
    if (own) hunt(a.owner, `${shown(a)} swapped places`, [ta, tb]);
  };
  /** Single-target enemy effects skip UNTARGETABLE Modules. */
  const tgt = (e: Unit) => !isUntargetable(s, e);
  const untargetable = (e: Unit, by: string, src: TileId) =>
    emit({ kind: 'blocked', text: `${cap(whose(e))} is UNTARGETABLE`, tiles: [e.tile], owner: e.owner, from: src,
      detail: `${cap(at(e))} is cloaked by Static-Cloak: single-target effects like ${by} can't pick it. Area, row and column hits still land.` });
  /** The enemy this player has MARKED, if it is still on the grid. */
  const markOf = (p: PlayerId): Unit | undefined => {
    const id = s.players[p].markUid;
    const m = id ? s.units[id] : undefined;
    return m && m.owner !== p ? m : undefined;
  };
  const setMark = (p: PlayerId, e: Unit, by: string, from?: TileId) => {
    const was = markOf(p);
    s.players[p].markUid = e.uid;
    (tel.marks ??= { p1: 0, p2: 0 })[p]++;
    emit({ kind: 'info', text: `${by} MARKS ${whose(e)}`, tiles: [e.tile], owner: p, from, badge: '◎ MARKED',
      detail: `${by}: ${at(e)} is now ${mine0(p, 'your', "Rival's")} MARKED target${was && was.uid !== e.uid ? `, replacing ${whose(was)}` : ''}. Only one enemy can be MARKED at a time, and both players can see it.` });
  };
  /** Alpha Protocol: from Turn 2, the strongest enemy is MARKED whenever there is no mark on the grid (ties: lowest tile). */
  const refreshMarks = (turn = t) => {
    for (const p of PLAYERS) {
      if (!hasPassive(s, p, 'lobo.mark') || turn < 2 || markOf(p)) continue;
      const e = unitsOf(s, opponent(p)).sort((a, b) => power(s, b) - power(s, a) || a.tile - b.tile)[0];
      if (!e) { delete s.players[p].markUid; continue; }
      const had = !!s.players[p].markUid;
      countPassive(s, p, 'lobo.mark');
      setMark(p, e, had ? 'Alpha Protocol (the MARK left the grid)' : 'Alpha Protocol');
    }
  };
  refreshMarks();

  // ── Phase-Shifter: a friendly play or UNINSTALL in its row slides it 1 tile toward it (if empty), +1 Power ──
  for (const ph of Object.values(s.units).filter((x) => ongoingOf(x, s) === 'shifter' && x.placedTurn < t).sort((a, b) => a.tile - b.tile)) {
    if (ph.shiftTurn === t) continue;
    const near = [...placed.filter((x) => x.owner === ph.owner && x.uid !== ph.uid).map((x) => x.tile), ...purged.filter((x) => x.p === ph.owner).map((x) => x.tile)]
      .filter((x) => row(x) === row(ph.tile) && x !== ph.tile)
      .sort((a, b) => Math.abs(column(a) - column(ph.tile)) - Math.abs(column(b) - column(ph.tile)) || a - b)[0];
    if (near == null) continue;
    ph.shiftTurn = t;
    const dest = (ph.tile + Math.sign(column(near) - column(ph.tile))) as TileId;
    const from = ph.tile;
    const slid = !s.tiles[dest].unit && s.tiles[dest].lockedOnTurn !== t && !isImmovable(s, ph);
    if (slid) move(ph, dest, ph.owner);
    const bonus = ph.permMods.filter((m) => m.source === 'Phase-Shifter').reduce((a, m) => a + m.amount, 0);
    if (bonus < 3) ph.permMods.push({ amount: 1, source: 'Phase-Shifter', turn: t });
    emit({ kind: 'move', text: `Phase-Shifter ${slid ? `slides ${from} → ${dest}` : 'holds'}${bonus < 3 ? ', +1' : ''}`, tiles: slid ? [from, dest] : [from], owner: ph.owner,
      detail: `${cap(ownerOf(ph.owner))} move on tile ${near} is in Phase-Shifter's row, so it ${slid ? `slides from tile ${from} to ${dest}` : `stays on tile ${from} (the way is blocked)`}${bonus < 3 ? ' and gets +1 Power' : '; its bonus is already +3'}.` });
  }

  // Alpha Protocol: a Module that lands on an ISOLATED tile (no friendly Module next to it) is a Hunt.
  for (const u of placed.filter((x) => s.units[x.uid]).sort((a, b) => a.tile - b.tile)) {
    if (s.players[u.owner].rig === 'lobo' && isIsolated(s, u)) hunt(u.owner, `${shown(u)} landed ISOLATED on tile ${u.tile}`, [u.tile]);
  }

  // ── Debuffs and statuses all pass through here (shields, Hardened Kernel) ──
  const fired = (p: PlayerId, clause: string) => countPassive(s, p, clause);
  const kernelBlocks = (target: Unit, source: string) => {
    const ps = s.players[target.owner];
    if (!hasPassive(s, target.owner, 'aegis.firstBlock') || ps.kernelUsed) return false;
    ps.kernelUsed = true;
    fired(target.owner, 'aegis.firstBlock');
    emit({ kind: 'passive', text: `Hardened Kernel blocks ${source}`, tiles: [target.tile], owner: target.owner, badge: `🛡 ${source} blocked`,
      detail: `AEGIS-09's passive cancels the first enemy debuff or Stasis each match: ${at(target)} is untouched.` });
    return true;
  };
  /** Shield-Capacitor: one of your Shields broke. +1 Charge for a Charge Rig (ZENITH-05), else +1 Power on the Capacitor. At most 3 a match. */
  const capReward = (p: PlayerId) => {
    const ps = s.players[p];
    const capU = unitsOf(s, p).filter((x) => x.defId === 'shield-capacitor' && !inStasis(s, x)).sort((a, b) => a.tile - b.tile)[0];
    if (!capU || (ps.capTriggers ?? 0) >= 3) return;
    if (ps.rig === 'zenith') {
      if ((ps.charge ?? 0) >= MAX_CHARGE) return;
      ps.charge = (ps.charge ?? 0) + 1;
      ps.capTriggers = (ps.capTriggers ?? 0) + 1;
      emit({ kind: 'info', text: `Shield-Capacitor: +1 Charge (${ps.charge}/${MAX_CHARGE})`, tiles: [capU.tile], owner: p,
        detail: `A Shield broke, so ${whose(capU)} stores it as a Charge: ${mine(p, 'you hold', 'Rival holds')} ${ps.charge} of ${MAX_CHARGE}.` });
    } else {
      ps.capTriggers = (ps.capTriggers ?? 0) + 1;
      capU.permMods.push({ amount: 1, source: 'Shield-Capacitor', turn: t });
      emit({ kind: 'buff', text: `Shield-Capacitor +1`, tiles: [capU.tile], owner: p, detail: `A Shield broke, so ${at(capU)} gets +1 Power (${ps.capTriggers} of 3 this match).` });
    }
  };
  /** A Shield blocks the hit and breaks. */
  const breakShield = (target: Unit, source: string) => {
    if (!(target.shield ?? 0)) return false;
    target.shield = target.shield! - 1;
    emit({ kind: 'shield', text: `Shield breaks: ${source} blocked`, tiles: [target.tile], owner: target.owner,
      detail: `${cap(at(target))} had a Shield, so ${source} does nothing. The Shield breaks.` });
    capReward(target.owner);
    return true;
  };
  /**
   * Overclock-Decoy: an enemy hit on one of its owner's Modules in the Decoy's row or column springs it.
   * The attacker gets -3, and the Decoy is spent. Returns true when the hit was aimed at the Decoy itself (cancelled).
   */
  const springTrap = (target: Unit): boolean => {
    const attacker = actorUid ? s.units[actorUid] : undefined;
    if (!attacker || attacker.owner === target.owner) return false;
    const d = unitsOf(s, target.owner).filter((x) => isArmedTrap(x) && (row(x.tile) === row(target.tile) || column(x.tile) === column(target.tile)))
      .sort((a, b) => a.tile - b.tile)[0];
    if (!d) return false;
    d.faceDown = false;
    emit({ kind: 'reveal', text: `Overclock-Decoy springs!`, tiles: [d.tile, attacker.tile], owner: d.owner, from: d.tile,
      detail: `${cap(ownerOf(d.owner))} face-down card on tile ${d.tile} was an Overclock-Decoy. ${cap(whose(attacker))} attacked its line, so it takes -3 Power${d.uid === target.uid ? ' and the hit on the Decoy is cancelled' : ''}.` });
    const [a0, u0] = [actor, actorUid];
    actor = d.tile; actorUid = d.uid;
    applyDelta(attacker, -3, 'Overclock-Decoy', false, true);
    actor = a0; actorUid = u0;
    removeUnit(s, d, null);
    emit({ kind: 'info', text: 'Overclock-Decoy is spent', tiles: [d.tile], owner: d.owner, detail: `The Decoy leaves tile ${d.tile} for the discard pile.` });
    return d.uid === target.uid;
  };
  /** Would this unit still be on the grid after a destruction check? (The FRACTURED and "if it survives" test.) */
  const survives = (u: Unit) => !!s.units[u.uid] && (isIndestructible(s, u) || isArmedTrap(u) || u.defId === 'dead-packet' || powerBreakdown(s, u, { ignoreOngoingNegatives: true }).total > 0);
  /** CRUX-08 Kinetic Fracture: one of its Modules lost Power and survived → +1 Kinetic (at most MAX_KINETIC). */
  const kineticGain = (u: Unit) => {
    const ps = s.players[u.owner];
    if (!hasPassive(s, u.owner, 'crux.kinetic') || u.kind !== 'module' || (ps.kinetic ?? 0) >= MAX_KINETIC) return;
    ps.kinetic = (ps.kinetic ?? 0) + 1;
    fired(u.owner, 'crux.kinetic');
    (tel.kinetic ??= { p1: 0, p2: 0 })[u.owner]++;
    emit({ kind: 'passive', text: `Kinetic Fracture: +1 Kinetic (${ps.kinetic}/${MAX_KINETIC})`, tiles: [u.tile], owner: u.owner, badge: `✦ Kinetic ${ps.kinetic}/${MAX_KINETIC}`,
      detail: `CRUX-08's passive: ${at(u)} took the hit and is still standing, so ${mine0(u.owner, 'you store', 'Rival stores')} 1 Kinetic (${ps.kinetic} of ${MAX_KINETIC}). Glitch-Fist, Rebound-Pulse and FRACTURE-BREAKER spend it.` });
  };
  /** A hit aimed at one enemy, or fired by a Beam (what Intercept-Wall can catch). */
  const SINGLE = new Set<RevealEffect>(['drain', 'virus', 'laser', 'visor', 'flare', 'vent', 'overload', 'iai', 'glitchfist', 'backdraft']);
  const singleHit = (a: Unit) => {
    if (a.kind === 'fuse') return fuseDef(a.defId).onFuse === 'paradox';
    const eff = moduleDef(a.echoOf ?? a.defId).onReveal;
    return isBeam(a) || (!!eff && SINGLE.has(eff));
  };
  let redirecting = false;
  /** Intercept-Wall: catches the first enemy single-target or Beam hit each turn on another of its owner's Modules in its row. */
  const intercept = (target: Unit, amount: number, source: string, pierce: boolean): boolean => {
    const attacker = actorUid ? s.units[actorUid] : undefined;
    if (redirecting || !attacker || attacker.owner === target.owner || !singleHit(attacker)) return false;
    const w = unitsOf(s, target.owner).filter((x) => x.uid !== target.uid && ongoingOf(x, s) === 'intercept' && x.interceptTurn !== t && row(x.tile) === row(target.tile))
      .sort((a, b) => a.tile - b.tile)[0];
    if (!w) return false;
    w.interceptTurn = t;
    (tel.intercepts ??= { p1: 0, p2: 0 })[w.owner]++;
    const hit = Math.min(-1, amount + 1);
    emit({ kind: 'info', text: `${unitName(w)} intercepts ${source}`, tiles: [w.tile, target.tile], owner: w.owner, from: w.tile,
      detail: `${cap(at(w))} throws itself in front of ${at(target)}: the hit lands on the Wall instead, 1 weaker (${hit}). Once per turn.` });
    redirecting = true;
    applyDelta(w, hit, `${source} (intercepted)`, pierce);
    redirecting = false;
    if (survives(w) && s.units[attacker.uid]) {
      const [a0, u0] = [actor, actorUid];
      actor = w.tile; actorUid = w.uid;
      applyDelta(attacker, -2, unitName(w), false, true);
      actor = a0; actorUid = u0;
    }
    return true;
  };
  /** pierce: ignores shields and Hardened Kernel (Overload-Burst, and hits on your own Modules). counter: a trap's or thorn's own hit, which springs no traps and is never redirected. */
  const applyDelta = (target: Unit, amount: number, source: string, pierce = false, counter = false): boolean => {
    if (!s.units[target.uid]) return false;
    if (amount < 0 && !counter && springTrap(target)) return false;
    if (amount < 0 && !counter && intercept(target, amount, source, pierce)) return false;
    if (amount < 0 && !pierce) {
      if (isUndebuffable(s, target)) {
        emit({ kind: 'blocked', text: `${cap(whose(target))} is shielded`, tiles: [target.tile], owner: target.owner,
          detail: `${cap(at(target))} is protected (shield icon), so ${source} does nothing to it.` });
        return false;
      }
      if (breakShield(target, source)) return false;
      if (kernelBlocks(target, source)) return false;
    }
    // Alpha Protocol: the hunter's next hit on its MARKED enemy this turn spends the Hunt bonus.
    const hunter = amount < 0 && !counter ? (actorUid ? s.units[actorUid]?.owner : undefined) : undefined;
    if (hunter && hunter !== target.owner && s.players[hunter].markUid === target.uid && s.players[hunter].huntTurn === t && (s.players[hunter].huntBonus ?? 0) > 0) {
      const b = s.players[hunter].huntBonus!;
      s.players[hunter].huntBonus = 0;
      amount -= b;
      fired(hunter, 'lobo.hunt');
      (tel.huntSpent ??= { p1: 0, p2: 0 })[hunter] += b;
      emit({ kind: 'passive', text: `Alpha Protocol: Hunt bonus -${b}`, tiles: [target.tile], owner: hunter, badge: `🐺 -${b} Hunt`,
        detail: `LOBO-13's passive: this hit lands on the MARKED ${whose(target)}, so it spends the Hunt bonus for ${b} extra damage.` });
    }
    const before = power(s, target);
    target.permMods.push({ amount, source, turn: t });
    // FRACTURED: a Module that loses Power, survives and ends below its printed Power. Back to full: cleared.
    const alive = amount < 0 && target.kind === 'module' && survives(target);
    const cracked = alive && !target.fractured && power(s, target) < printedPower(target);
    if (cracked) { target.fractured = true; (tel.fractures ??= { p1: 0, p2: 0 })[target.owner]++; }
    const healed = amount > 0 && target.fractured && power(s, target) >= printedPower(target);
    if (healed) delete target.fractured;
    const attacker = actorUid ? s.units[actorUid] : undefined;
    const src = `${cap(ownerOf(amount < 0 ? (attacker?.owner ?? opponent(target.owner)) : target.owner))} ${source}`;
    emit({ kind: amount < 0 ? 'debuff' : 'buff', text: `${source}: ${whose(target)} ${amount > 0 ? '+' : ''}${amount}${cracked ? ' · FRACTURED' : ''}`, tiles: [target.tile], owner: target.owner,
      detail: `${src} ${amount < 0 ? 'hits' : 'boosts'} ${at(target)}: ${Math.max(0, before)} → ${Math.max(0, power(s, target))} Power.${cracked ? ' It survives below its printed Power, so it is FRACTURED.' : ''}${healed ? ' It is back to full Power: no longer FRACTURED.' : ''}` });
    if (alive) {
      kineticGain(target);
      // Spike-Capacitor: an enemy hit it survives → -1 to the attacker, +1 here (at most +2).
      if (!counter && ongoingOf(target, s) === 'spike' && attacker && attacker.owner !== target.owner && s.units[attacker.uid]) {
        const [a0, u0] = [actor, actorUid];
        actor = target.tile; actorUid = target.uid;
        applyDelta(attacker, -1, unitName(target), false, true);
        actor = a0; actorUid = u0;
        const got = target.permMods.filter((m) => m.source === 'Spike-Capacitor').reduce((a, m) => a + m.amount, 0);
        if (got < 2 && s.units[target.uid]) applyDelta(target, 1, 'Spike-Capacitor');
      }
    }
    return true;
  };
  /** GLITCH: Ongoing off until the end of turn `until` (GLITCH_FOREVER: until it leaves the grid). single: a targeted effect (UNTARGETABLE skips it). */
  const glitch = (e: Unit, until: number, by: string, single = true): boolean => {
    if (!s.units[e.uid]) return false;
    if (single && !tgt(e)) { untargetable(e, by, actor ?? e.tile); return false; }
    if (isUndebuffable(s, e)) {
      emit({ kind: 'blocked', text: `${cap(whose(e))} is shielded`, tiles: [e.tile], owner: e.owner, detail: `${cap(at(e))} is protected, so ${by}'s GLITCH does nothing to it.` });
      return false;
    }
    if ((e.glitchUntil ?? -1) >= until) return false;
    e.glitchUntil = until;
    (tel.glitches ??= { p1: 0, p2: 0 })[opponent(e.owner)]++;
    const forever = until >= GLITCH_FOREVER;
    emit({ kind: 'disable', text: `${by} GLITCHES ${whose(e)}${forever ? '' : ' (1T)'}`, tiles: [e.tile], owner: e.owner, badge: forever ? '⌁ GLITCH' : '⌁ GLITCH 1T',
      detail: `${cap(at(e))} is GLITCHED ${forever ? 'for good: its Ongoing effect stays off until it leaves the grid' : 'until the end of next turn: its Ongoing effect is off until then'}. Power it already gained stays.` });
    return true;
  };
  const applyStasis = (target: Unit, source: Unit) => {
    if (isUndebuffable(s, target)) {
      emit({ kind: 'blocked', text: `${cap(whose(target))} is shielded`, tiles: [target.tile], owner: target.owner, detail: `${cap(at(target))} is protected, so Stasis does nothing to it.` });
      return false;
    }
    if (springTrap(target) || !s.units[target.uid]) return false;
    if (breakShield(target, 'Stasis')) return false;
    if (kernelBlocks(target, 'Stasis')) return false;
    const victim = s.players[target.owner];
    target.stasisUntil = t + 1;
    victim.delayed = true;
    tel.stasis[source.owner]++;
    emit({ kind: 'stasis', text: `${cap(whose(target))} locked in Stasis`, tiles: [target.tile, source.tile], owner: target.owner,
      detail: `${cap(whose(source))} freezes ${at(target)} until the end of next turn: -1 Power, Ongoing off, On-Reveal skipped, and it can't Chain-Fuse.` });
    return true;
  };

  // ── SALVAGE-04 Buffer Recycle: on Turn 4 or 5 with 3 Charges, the first Purge/Cycle Module landed gets +2 ──
  for (const p of PLAYERS) {
    const ps = s.players[p];
    if (!hasPassive(s, p, 'salvage.surge') || (t !== 4 && t !== 5) || (ps.scrapCharges ?? 0) < MAX_SCRAP_CHARGES || ps.surgeTurn === t) continue;
    const u = placed.find((x) => x.owner === p && s.units[x.uid] && moduleDef(x.defId).tags.some((g) => g === 'purge' || g === 'cycle'));
    if (!u) continue;
    ps.surgeTurn = t;
    ps.scrapCharges = 0;
    tel.scrapConsumed ??= { p1: 0, p2: 0 }; tel.scrapConsumed[p] += MAX_SCRAP_CHARGES;
    fired(p, 'salvage.surge');
    u.permMods.push({ amount: 2, source: 'Buffer Recycle', turn: t });
    emit({ kind: 'passive', text: `Buffer Recycle: ${unitName(u)} +2`, tiles: [u.tile], owner: p,
      detail: `SALVAGE-04's passive spends all 3 Scrap Charges: ${at(u)} gets +2 Power.` });
  }
  /** Weakest other Module of this owner that may leave the grid (not a fuse, not in Stasis, not a Firewall-Wall). */
  const weakestOther = (u: Unit) => unitsOf(s, u.owner)
    .filter((x) => x.uid !== u.uid && x.kind === 'module' && !inStasis(s, x) && ongoingOf(x, s) !== 'wall' && !FUSES.some((f) => f.rig === s.players[u.owner].rig && (f.pieces as readonly string[]).includes(x.defId)))
    .sort((a, b) => power(s, a) - power(s, b) || a.tile - b.tile)[0];
  const mine = (p: PlayerId, a: string, b: string) => (p === VIEW ? a : b);
  /** ZENITH-05: spend every stored Charge, returning how many. */
  const spendCharge = (p: PlayerId) => {
    const c = s.players[p].charge ?? 0;
    s.players[p].charge = 0;
    tel.chargeSpent ??= { p1: 0, p2: 0 }; tel.chargeSpent[p] += c;
    return c;
  };

  const conduit = (x: TileId, by: string) => conduitFire(s, x, by, emit);
  /** Every tile state goes on through here, so Thermal-Conduit sees it. */
  const setState = (x: TileId, st: TileState | undefined, by: string) => {
    if (st) s.tiles[x].state = st; else delete s.tiles[x].state;
    if (st) conduit(x, by);
  };
  /** IGNITE tiles (4 at most on the grid: the oldest goes out to make room). Returns the tiles lit. */
  const ignite = (tiles: TileId[], by: string, owner: PlayerId): TileId[] => {
    if (!s.depth || !tiles.length) return [];
    const out: TileId[] = [];
    for (const x of tiles) {
      const o = lightTile(s, x, by, owner);
      if (o != null) out.push(o);
      conduit(x, by);
    }
    const lit = tiles.filter((x) => isIgnited(s, x));
    tel.ignites ??= { p1: 0, p2: 0 }; tel.ignites[owner] += lit.length;
    const gone2 = out.filter((x) => !lit.includes(x));
    emit({ kind: 'tile', text: `${by}: tile${lit.length > 1 ? 's' : ''} ${lit.join(', ')} IGNITED`, tiles: [...lit, ...gone2], owner,
      detail: `${by} sets tile${lit.length > 1 ? 's' : ''} ${lit.join(', ')} on fire for 2 turns: at the end of each turn the ${mine(owner, "Rival's", 'your')} Module standing there takes -${BURN_DAMAGE} Power.${gone2.length ? ` At most ${MAX_IGNITED} tiles burn at once, so the oldest fire${gone2.length > 1 ? 's' : ''} (tile ${gone2.join(', ')}) went out.` : ''}` });
    return lit;
  };
  /** Put fires out; returns how many. */
  const douse = (tiles: TileId[], by: string, owner: PlayerId, quiet = false) => {
    const hot = tiles.filter((x) => isIgnited(s, x));
    const n = extinguishTiles(s, hot);
    if (n && !quiet) emit({ kind: 'tile', text: `${by} puts out ${n} fire${n > 1 ? 's' : ''}`, tiles: hot, owner, detail: `${by} puts out the fire on tile${n > 1 ? 's' : ''} ${hot.join(', ')}.` });
    return n;
  };
  /** Ash-Harvester: Modules destroyed or UNINSTALLed since the last count → +1 each (at most +4 in all). */
  const ash = (extra = 0) => {
    const n = (s.ashPending ?? 0) + extra;
    s.ashPending = 0;
    if (!n) return;
    for (const h of Object.values(s.units).filter((x) => ongoingOf(x, s) === 'ash').sort((a, b) => a.tile - b.tile)) {
      const got = h.permMods.filter((m) => m.source === 'Ash-Harvester').reduce((a, m) => a + m.amount, 0);
      const add = Math.min(n, 4 - got);
      if (add <= 0) continue;
      h.permMods.push({ amount: add, source: 'Ash-Harvester', turn: t });
      emit({ kind: 'buff', text: `Ash-Harvester +${add}`, tiles: [h.tile], owner: h.owner,
        detail: `${n} Module${n > 1 ? 's' : ''} left the grid (destroyed or UNINSTALLed), so ${at(h)} gets +${add} Power (${got + add} of +4).` });
    }
  };
  /** Depth Engine tile states: stamp a 1-turn mark (it lasts until the end of next turn). */
  const stamp = (tiles: TileId[], kind: TileStateKind, by: string, owner: PlayerId) => {
    if (!s.depth || !tiles.length) return;
    for (const x of tiles) setState(x, { kind, until: t + 1, by }, by);
    emit({ kind: 'tile', text: `${by}: tile${tiles.length > 1 ? 's' : ''} ${tiles.join(', ')} ${kind === 'scorched' ? 'Scorched' : 'Overcharged'}`, tiles, owner,
      detail: `${by} ${kind === 'scorched' ? 'scorches' : 'overcharges'} tile${tiles.length > 1 ? 's' : ''} ${tiles.join(', ')}. The next Module placed there by the end of next turn gets ${kind === 'scorched' ? '-1' : '+1'} Power.` });
  };
  /** Prism-Splitter: a Beam sweeping `path` splits at each friendly Prism into the line at 90° through it (half damage, at least 1). */
  type Dir = 'row' | 'col' | 'd1' | 'd2';
  const lineOf = (x: TileId, d: Dir): TileId[] | null => {
    if (d === 'row') return TILES.filter((y) => row(y) === row(x));
    if (d === 'col') return TILES.filter((y) => column(y) === column(x));
    const diag: TileId[] = d === 'd1' ? [1, 5, 9] : [3, 5, 7];
    return diag.includes(x) ? diag : null;
  };
  const PERP: Record<Dir, Dir> = { row: 'col', col: 'row', d1: 'd2', d2: 'd1' };
  const split = (owner: PlayerId, path: TileId[], dir: Dir, dmg: number, mode: 'all' | 'strongest', name: string, pierce: boolean, bent: Set<TileId>) => {
    for (const pt of path) {
      const pr = unitAt(s, pt);
      if (bent.has(pt) || !pr || pr.owner !== owner || ongoingOf(pr, s) !== 'prism') continue;
      bent.add(pt);
      const nd = PERP[dir];
      const line = lineOf(pt, nd)?.filter((x) => x !== pt);
      if (!line) continue;
      const d2 = Math.max(1, Math.floor(dmg / 2));
      const foes = line.map((x) => unitAt(s, x)).filter((e): e is Unit => !!e && e.owner !== owner).sort((a, b) => power(s, b) - power(s, a) || a.tile - b.tile);
      emit({ kind: 'info', text: `Prism-Splitter splits ${name}: -${d2}`, tiles: [pt, ...line], owner, from: pt,
        detail: `${cap(ownerOf(owner))} ${name} crosses the Prism-Splitter on tile ${pt} and splits along tiles ${line.join(', ')} at half damage (-${d2}).` });
      for (const h of mode === 'all' ? foes : foes.slice(0, 1)) applyDelta(h, -d2, `${name} (split)`, pierce);
      split(owner, line, nd, d2, mode, name, pierce, bent);
    }
  };
  /** Corner-Node: hold all 4 corners with a live Corner-Node among them → Cross-Grid Surge, +1 to all your Modules (once per match). */
  const crossSurge = () => {
    for (const p of PLAYERS) {
      const ps = s.players[p];
      if (ps.crossSurgeUsed) continue;
      const cs = CORNERS.map((x) => unitAt(s, x));
      if (!cs.every((x) => x && x.owner === p) || !cs.some((x) => x!.defId === 'corner-node' && !inStasis(s, x!))) continue;
      ps.crossSurgeUsed = true;
      const all = unitsOf(s, p).sort((a, b) => a.tile - b.tile);
      for (const x of all) x.permMods.push({ amount: 1, source: 'Cross-Grid Surge', turn: t });
      emit({ kind: 'buff', text: 'Cross-Grid Surge! +1 to all', tiles: all.map((x) => x.tile), owner: p,
        detail: `${p === VIEW ? 'You hold' : 'Rival holds'} all four corners with a Corner-Node, so every ${mine(p, 'one of your', "one of Rival's")} Modules gets +1 Power. Once per match.` });
    }
  };
  const sweep = (u: Unit, dir: Dir) => lineOf(u.tile, dir)!.filter((x) => x !== u.tile);
  /** Remove a unit from the grid without sending it anywhere (it goes back to hand). */
  const lift = (x: Unit) => { s.tiles[x.tile].unit = null; delete s.units[x.uid]; if (s.queue) s.queue = s.queue.filter((q) => q.unit !== x.uid); };

  // ── 2. On-Reveal ──
  const fire = (effect: RevealEffect, u: Unit, depth = 0) => {
    const name = unitName(u);
    const p = s.players[u.owner];
    switch (effect) {
      case 'arc':
        for (const e of enemyNeighbours(s, u)) applyDelta(e, -1, name);
        break;
      case 'cryo': {
        const want = targets.get(u.uid);
        const empty = emptyAdjacent(s, u.tile);
        const tile = want && empty.includes(want) ? want : empty.length ? empty[rollInt(s, empty.length)] : null;
        if (tile) {
          s.tiles[tile].lockedOnTurn = t + 1;
          emit({ kind: 'lock', text: `${name} freezes tile ${tile}`, tiles: [tile], owner: u.owner, detail: `${cap(whose(u))} ices tile ${tile}: nobody can place a Module there next turn.` });
        }
        break;
      }
      case 'drain': {
        const foes = enemyNeighbours(s, u).filter(tgt).sort((a, b) => power(s, b) - power(s, a) || a.tile - b.tile);
        if (foes[0] && applyDelta(foes[0], -2, name)) applyDelta(u, 2, name);
        break;
      }
      case 'scout':
        p.extraDrawNext++;
        emit({ kind: 'info', text: `${name}: +1 draw next turn`, tiles: [u.tile], owner: u.owner, detail: `${cap(whose(u))} scouts ahead: ${u.owner === VIEW ? 'you draw' : 'Rival draws'} an extra card next turn.` });
        break;
      case 'virus': {
        const pool = unitsOf(s, opponent(u.owner)).filter((e) => !isUndebuffable(s, e) && tgt(e)).sort((a, b) => a.tile - b.tile);
        if (pool.length) applyDelta(pool[rollInt(s, pool.length)], -2, name);
        break;
      }
      case 'ocmod':
        p.bonusBandwidthNext++;
        emit({ kind: 'info', text: `${name}: +1 Bandwidth next turn`, tiles: [u.tile], owner: u.owner, detail: `${cap(whose(u))} charges up: ${u.owner === VIEW ? 'you have' : 'Rival has'} 1 extra Bandwidth next turn.` });
        break;
      case 'emp':
        for (const e of enemyNeighbours(s, u)) {
          if (e.kind === 'module' && printedOngoing(e) && !e.ongoingDisabled) {
            e.ongoingDisabled = true;
            emit({ kind: 'disable', text: `${name} shuts down ${whose(e)}`, tiles: [e.tile], owner: e.owner, detail: `${cap(whose(u))} switches off the Ongoing effect of ${at(e)} for good. Its Power stays.` });
          }
        }
        break;
      case 'laser': {
        const mt = mirrorTile(u.tile);
        const target = mt ? unitAt(s, mt) : null;
        if (target && target.owner !== u.owner) { if (tgt(target)) applyDelta(target, -2, name); else untargetable(target, name, u.tile); }
        if (mt) {
          const dir: Dir = row(mt) === row(u.tile) ? 'row' : column(mt) === column(u.tile) ? 'col' : [1, 9].includes(u.tile) ? 'd1' : 'd2';
          split(u.owner, [5, mt], dir, 2, 'strongest', name, false, new Set([u.tile]));
        }
        break;
      }
      case 'ticklock': {
        const want = targets.get(u.uid);
        const foes = unitsOf(s, opponent(u.owner)).filter((e) => !inStasis(s, e) && tgt(e))
          .sort((a, b) => power(s, b) - power(s, a) || a.tile - b.tile);
        const pick = foes.find((e) => e.tile === want) ?? foes[0];
        if (pick) applyStasis(pick, u);
        else emit({ kind: 'info', text: `${name}: no enemy to lock`, tiles: [u.tile], owner: u.owner });
        break;
      }
      case 'echo': {
        const pool = (p.lastPlaced ?? []).filter((id) => id !== 'phase-echo');
        if (!pool.length) { emit({ kind: 'info', text: `${name}: nothing to echo from last turn`, tiles: [u.tile], owner: u.owner }); break; }
        const src = pool.reduce((a, b) => (moduleDef(b).cost < moduleDef(a).cost ? b : a));
        u.echoOf = src;
        emit({ kind: 'echo', text: `${moduleDef(u.defId).name} repeats ${moduleDef(src).name} at ${printedPower(u)} Power`, tiles: [u.tile], owner: u.owner });
        const again = moduleDef(src).onReveal;
        if (again && again !== 'echo' && depth === 0) fire(again, u, 1);
        break;
      }
      case 'rewind': {
        const back = unitsOf(s, u.owner)
          .filter((x) => x.uid !== u.uid && x.kind === 'module' && x.placedTurn === t - 1 && moduleDef(x.defId).cost <= 3)
          .sort((a, b) => unitCost(b) - unitCost(a) || a.tile - b.tile)
          .slice(0, 2);
        if (!back.length) { emit({ kind: 'info', text: `${name}: nothing from last turn to rewind`, tiles: [u.tile], owner: u.owner }); break; }
        for (const x of back) {
          removeUnit(s, x, null);
          p.hand.push({ uid: `e${x.uid}`, defId: x.defId, echoed: true });
          p.bonusBandwidthNext++;
        }
        emit({ kind: 'echo', text: `${name} rewinds ${back.map((x) => moduleDef(x.defId).name).join(' and ')} to hand (Echoed)`, tiles: [u.tile, ...back.map((x) => x.tile)], owner: u.owner });
        break;
      }
      case 'gc': {
        // Only clears dead weight: a Module at 2 Power or less.
        const v = weakestOther(u);
        if (v && power(s, v) <= 2) {
          scrap(s, v);
          emit({ kind: 'purge', text: `${name} uninstalls ${unitName(v)}`, tiles: [v.tile], owner: u.owner,
            detail: `${cap(whose(u))} clears ${at(v)} to the scrap heap; the tile is free again.` });
          cycle(u.owner, 'uninstall', [v.tile]);
        }
        // Cap: SALVAGE effects give at most +1 bonus Bandwidth per turn.
        if (p.effectBonusTurn !== t) {
          p.effectBonusTurn = t; p.bonusBandwidthNext++;
          emit({ kind: 'info', text: `${name}: +1 Bandwidth next turn`, tiles: [u.tile], owner: u.owner, detail: `${cap(whose(u))} frees up memory: ${mine(u.owner, 'you have', 'Rival has')} 1 extra Bandwidth next turn.` });
        } else emit({ kind: 'info', text: `${name}: Bandwidth bonus already used this turn`, tiles: [u.tile], owner: u.owner, detail: 'At most +1 bonus Bandwidth per turn comes from these effects.' });
        break;
      }
      case 'hotpatch': {
        const out = p.hand.slice().sort((a, b) => moduleDef(b.defId).cost - moduleDef(a.defId).cost)[0];
        if (!out || !p.deck.length) { emit({ kind: 'info', text: `${name}: nothing to patch`, tiles: [u.tile], owner: u.owner }); break; }
        p.hand.splice(p.hand.indexOf(out), 1);
        const tags = new Set(moduleDef(out.defId).tags);
        const i = p.deck.findIndex((c) => !moduleDef(c.defId).tags.some((g) => tags.has(g)));
        const [got] = p.deck.splice(i < 0 ? 0 : i, 1);
        if (!moduleDef(out.defId).token) p.deck.push(out);
        p.hand.push(got);
        emit({ kind: 'info', text: `${name} cycles a card`, tiles: [u.tile], owner: u.owner,
          detail: u.owner === VIEW ? `Hot-Patch sends your ${moduleDef(out.defId).name} to the bottom of your deck and draws ${moduleDef(got.defId).name}.` : 'Rival Hot-Patches a card in hand for a new one.' });
        (p.scrapHeap ??= []).push({ uid: `f${out.uid}`, defId: out.defId, via: 'flush', turn: t });
        cycle(u.owner, 'flush', [u.tile]);
        break;
      }
      case 'corrupt': {
        const foe = s.players[opponent(u.owner)];
        const card = foe.hand.filter((c) => !moduleDef(c.defId).token).sort((a, b) => moduleDef(a.defId).cost - moduleDef(b.defId).cost)[0];
        if (!card) { emit({ kind: 'info', text: `${name}: nothing to corrupt`, tiles: [u.tile], owner: u.owner }); break; }
        foe.hand.splice(foe.hand.indexOf(card), 1, { uid: `ds${++s.uidCounter}`, defId: 'dead-sector' });
        foe.deck.push(card);
        emit({ kind: 'info', text: `${name} corrupts a card in ${mine(opponent(u.owner), 'your', "Rival's")} hand`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(whose(u))} sends ${mine(opponent(u.owner), `your ${moduleDef(card.defId).name}`, "Rival's cheapest card")} to the bottom of the deck and leaves a DEAD-SECTOR (0 Power) in its place. FLUSH it for 1 Bandwidth.` });
        break;
      }
      case 'reroute': {
        if (p.hand.length >= handLimit(s, u.owner)) { emit({ kind: 'info', text: `${name}: hand is full`, tiles: [u.tile], owner: u.owner }); break; }
        const id = HOT_SWAP_POOL[rollInt(s, HOT_SWAP_POOL.length)];
        p.hand.push({ uid: `rr${++s.uidCounter}`, defId: id });
        emit({ kind: 'info', text: `${name} reroutes a Module to hand`, tiles: [u.tile], owner: u.owner,
          detail: u.owner === VIEW ? `Reroute-Cache adds ${moduleDef(id).name} to your hand (random from the Hot-Swap pool).` : 'Rival adds a random Hot-Swap Module to their hand.' });
        break;
      }
      case 'ghost': {
        const v0 = weakestOther(u);
        const v = v0 && !isImmovable(s, v0) ? v0 : undefined;
        const into = v && p.hand.filter((c) => !moduleDef(c.defId).token && moduleDef(c.defId).cost <= unitCost(v) + 1)
          .sort((a, b) => moduleDef(b.defId).power - moduleDef(a.defId).power || moduleDef(a.defId).cost - moduleDef(b.defId).cost)[0];
        if (!v || !into || moduleDef(into.defId).power <= printedPower(v)) { emit({ kind: 'info', text: `${name}: nothing worth swapping`, tiles: [u.tile], owner: u.owner }); break; }
        const tile = v.tile;
        removeUnit(s, v, null);
        s.players[v.owner].discard.pop(); // it goes back to hand, not the discard
        p.hand.splice(p.hand.indexOf(into), 1, { uid: `g${v.uid}`, defId: v.defId });
        const nu: Unit = { uid: `u${++s.uidCounter}`, defId: into.defId, kind: 'module', owner: u.owner, tile, placedTurn: t, permMods: [], ongoingDisabled: false };
        s.units[nu.uid] = nu; s.tiles[tile].unit = nu.uid;
        emit({ kind: 'purge', text: `${name}: ${moduleDef(v.defId).name} ⇄ ${moduleDef(into.defId).name}`, tiles: [tile], owner: u.owner,
          detail: `${cap(whose(u))} swaps ${moduleDef(v.defId).name} on tile ${tile} back to hand for ${moduleDef(into.defId).name} (no On-Reveal).` });
        break;
      }
      case 'visor': {
        const v = crosshair(s, u.tile, u.owner, 'row').filter(tgt)[0];
        if (v) applyDelta(v, -1, name);
        else emit({ kind: 'info', text: `${name}: no enemy in its row`, tiles: [u.tile], owner: u.owner });
        split(u.owner, sweep(u, 'row'), 'row', 1, 'strongest', name, false, new Set([u.tile]));
        break;
      }
      case 'crimson': {
        const hits = crosshair(s, u.tile, u.owner, 'column');
        if (!hits.length) emit({ kind: 'info', text: `${name}: no enemy in its column`, tiles: [u.tile], owner: u.owner });
        for (const v of hits) applyDelta(v, -2, name);
        split(u.owner, sweep(u, 'col'), 'col', 2, 'all', name, false, new Set([u.tile]));
        stamp(sweep(u, 'col'), 'scorched', name, u.owner);
        break;
      }
      case 'capacitor': {
        const before = p.charge ?? 0;
        p.charge = Math.min(MAX_CHARGE, before + 1);
        emit({ kind: 'info', text: before < MAX_CHARGE ? `${name}: +1 Charge (${p.charge}/${MAX_CHARGE})` : `${name}: Charges already full`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(whose(u))} stores power: ${mine(u.owner, 'you hold', 'Rival holds')} ${p.charge} of ${MAX_CHARGE} Charges.` });
        const want = targets.get(u.uid);
        const empty = emptyAdjacent(s, u.tile);
        const tile = want && empty.includes(want) ? want : empty[0];
        if (tile) stamp([tile], 'overcharged', name, u.owner);
        break;
      }
      case 'gbuffer': {
        const want = targets.get(u.uid);
        const pool = unitsOf(s, u.owner).filter((x) => x.uid !== u.uid && x.kind === 'module' && column(x.tile) === column(u.tile) && !inStasis(s, x) && !isImmovable(s, x) && !x.faceDown)
          .sort((a, b) => Number(!!moduleDef(b.defId).onReveal) - Number(!!moduleDef(a.defId).onReveal) || unitCost(b) - unitCost(a) || a.tile - b.tile);
        const x = pool.find((y) => y.tile === want) ?? pool[0];
        if (!x) { emit({ kind: 'info', text: `${name}: nothing in its column to return`, tiles: [u.tile], owner: u.owner }); break; }
        if (p.hand.length >= Math.min(BOUNCE_HAND_LIMIT, handLimit(s, u.owner))) {
          emit({ kind: 'info', text: `${name} fizzles: hand is full`, tiles: [u.tile, x.tile], owner: u.owner, detail: `${cap(ownerOf(u.owner))} hand already holds ${p.hand.length} cards, so nothing returns.` });
          break;
        }
        lift(x);
        p.hand.push({ uid: `b${x.uid}`, defId: x.defId, discountTurn: t + 1, ...(x.echoed ? { echoed: true } : {}) });
        emit({ kind: 'bounce', text: `${name} returns ${unitName(x)} to hand`, tiles: [x.tile, u.tile], owner: u.owner,
          detail: `${cap(whose(u))} pulls ${unitName(x)} off tile ${x.tile} back to ${mine(u.owner, 'your', "Rival's")} hand. Next turn it costs ${Math.max(1, moduleDef(x.defId).cost - 1)}.` });
        break;
      }
      case 'packet': {
        const mt = mirrorTile(u.tile);
        const open = mt != null && !s.tiles[mt].unit && (s.tiles[mt].lockedOnTurn == null || s.tiles[mt].lockedOnTurn! < t);
        if (open) {
          const from = u.tile;
          move(u, mt!, u.owner);
          emit({ kind: 'move', text: `${name} jumps ${from} → ${mt}`, tiles: [from, mt!], owner: u.owner,
            detail: `${cap(whose(u))} jumps from tile ${from} to the mirrored tile ${mt} and clogs it.` });
        } else {
          u.permMods.push({ amount: 1, source: 'Blocked: holds at 0', turn: t });
          emit({ kind: 'info', text: `${name} is blocked: stays at 0 Power`, tiles: [u.tile], owner: u.owner,
            detail: mt == null ? `${cap(at(u))} has no mirrored tile (the centre), so it stays at 0 Power.` : `Tile ${mt} is taken or frozen, so ${at(u)} stays put at 0 Power.` });
        }
        break;
      }
      case 'siphon': {
        if (depth > 0) { emit({ kind: 'info', text: `${name}: cannot copy itself`, tiles: [u.tile], owner: u.owner }); break; }
        if (p.siphonUsed) { emit({ kind: 'info', text: `${name}: already used this match`, tiles: [u.tile], owner: u.owner }); break; }
        const src = (p.scrapHeap ?? []).slice().reverse().find((c) => {
          const d = moduleDef(c.defId);
          return !d.token && c.defId !== 'scrap-siphon' && !!d.onReveal && d.onReveal !== 'echo' && d.onReveal !== 'siphon';
        });
        if (!src) { emit({ kind: 'info', text: `${name}: no On-Reveal in the Scrap Heap`, tiles: [u.tile], owner: u.owner }); break; }
        p.siphonUsed = true;
        emit({ kind: 'echo', text: `${name} copies ${moduleDef(src.defId).name}`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(whose(u))} reads the Scrap Heap and fires the On-Reveal of ${moduleDef(src.defId).name}, the newest one there. Once per match.` });
        fire(moduleDef(src.defId).onReveal!, u, 1);
        break;
      }
      case 'shieldcap': {
        const fr = adjacent(u.tile).map((x) => unitAt(s, x)).filter((x): x is Unit => !!x && x.owner === u.owner);
        if (!fr.length) { emit({ kind: 'info', text: `${name}: no neighbour to shield`, tiles: [u.tile], owner: u.owner }); break; }
        for (const x of fr) x.shield = (x.shield ?? 0) + 1;
        emit({ kind: 'shield', text: `${name}: +1 Shield to ${fr.length} neighbour${fr.length > 1 ? 's' : ''}`, tiles: [u.tile, ...fr.map((x) => x.tile)], owner: u.owner,
          detail: `${cap(whose(u))} shields ${fr.map((x) => `${shown(x)} (tile ${x.tile})`).join(', ')}. Each Shield blocks the next enemy debuff or Stasis.` });
        break;
      }
      case 'corner':
        if (CORNERS.includes(u.tile)) applyDelta(u, 2, name);
        else emit({ kind: 'info', text: `${name}: not on a corner`, tiles: [u.tile], owner: u.owner });
        break;
      // ── TORCH-23 ──
      case 'cinder': {
        const mt = mirrorTile(u.tile);
        if (mt == null) { emit({ kind: 'info', text: `${name}: no mirrored tile from the centre`, tiles: [u.tile], owner: u.owner }); break; }
        ignite([mt], name, u.owner);
        break;
      }
      case 'flare': {
        const mt = mirrorTile(u.tile);
        const v = mt != null ? unitAt(s, mt) : null;
        if (!v || v.owner === u.owner) { emit({ kind: 'info', text: `${name}: no enemy across`, tiles: [u.tile], owner: u.owner, detail: `${cap(at(u))} has ${mt == null ? 'no mirrored tile (the centre)' : `no enemy on the mirrored tile ${mt}`} to hit.` }); break; }
        if (!tgt(v)) { untargetable(v, name, u.tile); break; }
        const hot = isIgnited(s, mt!);
        applyDelta(v, -3, name);
        if (hot) {
          douse([mt!], name, u.owner);
          if (p.effectBonusTurn !== t) {
            p.effectBonusTurn = t; p.bonusBandwidthNext++;
            emit({ kind: 'info', text: `${name}: +1 Bandwidth next turn`, tiles: [u.tile], owner: u.owner, detail: `${cap(whose(u))} cashed in the fire: ${mine(u.owner, 'you have', 'Rival has')} 1 extra Bandwidth next turn.` });
          } else emit({ kind: 'info', text: `${name}: Bandwidth bonus already used this turn`, tiles: [u.tile], owner: u.owner, detail: 'At most +1 bonus Bandwidth per turn comes from these effects.' });
        }
        break;
      }
      case 'backdraft': {
        const fires = TILES.filter((x) => row(x) === row(u.tile) && isIgnited(s, x));
        if (!fires.length) { emit({ kind: 'info', text: `${name}: no fire in its row`, tiles: [u.tile], owner: u.owner }); break; }
        const opts = unitsOf(s, opponent(u.owner))
          .filter((e) => row(e.tile) === row(u.tile) && !inStasis(s, e) && !isImmovable(s, e) && !isIgnited(s, e.tile) && tgt(e))
          .map((e) => {
            const f = fires.slice().sort((a, b) => Math.abs(column(a) - column(e.tile)) - Math.abs(column(b) - column(e.tile)) || a - b)[0];
            const dest = (e.tile + Math.sign(column(f) - column(e.tile))) as TileId;
            return { e, dest, onto: dest === f };
          })
          .filter((o) => !s.tiles[o.dest].unit && s.tiles[o.dest].lockedOnTurn !== t)
          .sort((a, b) => Number(b.onto) - Number(a.onto) || power(s, b.e) - power(s, a.e) || a.e.tile - b.e.tile);
        const o = opts[0];
        if (!o) { emit({ kind: 'info', text: `${name}: nobody to pull`, tiles: [u.tile], owner: u.owner, detail: `No enemy in row ${row(u.tile) + 1} can be pulled toward the fire (Stasis, an immovable Module or a blocked way).` }); break; }
        const from = o.e.tile;
        move(o.e, o.dest, u.owner);
        emit({ kind: 'move', text: `${name} pulls ${whose(o.e)} ${from} → ${o.dest}`, tiles: [from, o.dest], owner: o.e.owner, from: u.tile,
          detail: `${cap(whose(u))} drags ${whose(o.e)} from tile ${from} to tile ${o.dest}${o.onto ? ', straight into the fire' : ', closer to the fire'}.` });
        if (o.onto && o.e.backdraftTurn !== t) { o.e.backdraftTurn = t; applyDelta(o.e, -2, name); }
        break;
      }
      case 'slag': {
        const n = ignitedTiles(s).length;
        const bonus = Math.min(6, 2 * n);
        if (bonus) applyDelta(u, bonus, name);
        else emit({ kind: 'info', text: `${name}: no fires to feed on`, tiles: [u.tile], owner: u.owner });
        douse(ignitedTiles(s), name, u.owner);
        break;
      }
      // ── Terrain / movement neutrals ──
      case 'scrub': {
        const rowTiles = TILES.filter((x) => row(x) === row(u.tile) && s.tiles[x].state);
        for (const x of rowTiles) setState(x, undefined, name);
        if (!rowTiles.length) { emit({ kind: 'info', text: `${name}: nothing to clear in its row`, tiles: [u.tile], owner: u.owner }); break; }
        emit({ kind: 'tile', text: `${name} clears tile${rowTiles.length > 1 ? 's' : ''} ${rowTiles.join(', ')}`, tiles: rowTiles, owner: u.owner,
          detail: `${cap(whose(u))} wipes every tile state in row ${row(u.tile) + 1} (tile${rowTiles.length > 1 ? 's' : ''} ${rowTiles.join(', ')}).` });
        applyDelta(u, 2, name);
        break;
      }
      case 'mirage': {
        const mt = mirrorTile(u.tile);
        if (mt == null) { emit({ kind: 'info', text: `${name}: no mirrored tile from the centre`, tiles: [u.tile], owner: u.owner }); break; }
        const a = s.tiles[u.tile].state, b = s.tiles[mt].state;
        if (!a && !b) { emit({ kind: 'info', text: `${name}: no tile state to swap`, tiles: [u.tile, mt], owner: u.owner }); break; }
        setState(u.tile, b && { ...b }, name);
        setState(mt, a && { ...a }, name);
        emit({ kind: 'tile', text: `${name} swaps tiles ${u.tile} ⇄ ${mt}`, tiles: [u.tile, mt], owner: u.owner,
          detail: `${cap(whose(u))} swaps the tile states of tile ${u.tile} and tile ${mt}, turns left and all.` });
        break;
      }
      case 'magnet': {
        const foes = unitsOf(s, opponent(u.owner)).filter((e) => column(e.tile) === column(u.tile) && !inStasis(s, e) && !isImmovable(s, e) && tgt(e))
          .sort((a, b) => power(s, a) - power(s, b) || a.tile - b.tile);
        const v = foes[0];
        if (!v) { emit({ kind: 'info', text: `${name}: no enemy it can pull in its column`, tiles: [u.tile], owner: u.owner }); break; }
        const dest = (v.tile + 3 * Math.sign(row(u.tile) - row(v.tile))) as TileId;
        if (s.tiles[dest].unit || s.tiles[dest].lockedOnTurn === t) { emit({ kind: 'info', text: `${name}: the way is blocked`, tiles: [u.tile, v.tile], owner: u.owner, detail: `${cap(at(v))} cannot be pulled: tile ${dest} is taken.` }); break; }
        const from = v.tile;
        move(v, dest, u.owner);
        emit({ kind: 'move', text: `${name} pulls ${whose(v)} ${from} → ${dest}`, tiles: [from, dest], owner: v.owner, from: u.tile,
          detail: `${cap(whose(u))} pulls the weakest enemy in its column, ${whose(v)}, from tile ${from} to tile ${dest}.` });
        break;
      }
      case 'vent': {
        const v = unitsOf(s, opponent(u.owner)).filter(tgt).sort((a, b) => power(s, b) - power(s, a) || a.tile - b.tile)[0];
        const ch = Math.min(2, p.charge ?? 0);
        const fires = ignitedTiles(s).sort((a, b) => Number(s.tiles[a].state!.owner === u.owner) - Number(s.tiles[b].state!.owner === u.owner));
        const fi = Math.min(2, fires.length);
        const useCharge = ch > 0 && ch >= fi;
        const n = useCharge ? ch : fi;
        if (!v || !n) { emit({ kind: 'info', text: `${name}: ${!v ? 'no enemy to hit' : 'no Charges or fires to spend'}`, tiles: [u.tile], owner: u.owner }); break; }
        if (useCharge) {
          p.charge = (p.charge ?? 0) - n;
          tel.chargeSpent ??= { p1: 0, p2: 0 }; tel.chargeSpent[u.owner] += n;
        } else douse(fires.slice(0, n), name, u.owner, true);
        const dmg = Math.min(4, 2 * n);
        emit({ kind: 'info', text: `${name} vents ${n} ${useCharge ? `Charge${n > 1 ? 's' : ''}` : `fire${n > 1 ? 's' : ''}`}: -${dmg}`, tiles: useCharge ? [u.tile, v.tile] : [u.tile, v.tile, ...fires.slice(0, n)], owner: u.owner,
          detail: `${cap(whose(u))} ${useCharge ? `spends ${n} Charge${n > 1 ? 's' : ''}` : `puts out ${n} fire${n > 1 ? 's' : ''} (tile ${fires.slice(0, n).join(', ')})`} for a -${dmg} hit on the strongest enemy (-2 each, at most -4).` });
        applyDelta(v, -dmg, name);
        break;
      }
      // ── LOBO-13 ──
      case 'fangtrace': {
        const mt = mirrorTile(u.tile);
        const across = mt != null ? unitAt(s, mt) : null;
        const e = across && across.owner !== u.owner && tgt(across) ? across
          : unitsOf(s, opponent(u.owner)).filter((x) => column(x.tile) === column(u.tile) && tgt(x)).sort((a, b) => power(s, b) - power(s, a) || a.tile - b.tile)[0];
        if (e) setMark(u.owner, e, name, u.tile);
        else emit({ kind: 'info', text: `${name}: no enemy to MARK`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(at(u))} finds no enemy on its mirrored tile or in its column, so the MARK stays where it was.` });
        if (isIsolated(s, u)) applyDelta(u, 1, `${name} (ISOLATED)`);
        break;
      }
      case 'voltstep': {
        const want = targets.get(u.uid);
        const pool = unitsOf(s, u.owner).filter((x) => x.uid !== u.uid && x.kind === 'module' && !inStasis(s, x) && !isImmovable(s, x) && !x.faceDown);
        if (!pool.length || isImmovable(s, u)) { emit({ kind: 'info', text: `${name}: nothing to swap with`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(at(u))} needs another of ${mine(u.owner, 'your', "Rival's")} Modules that can move (not in Stasis, not immovable).` }); break; }
        const x = pool.find((y) => y.tile === want) ?? pickSwap(s, u, pool);
        const from = u.tile, to = x.tile;
        swap(u, x, u.owner);
        emit({ kind: 'move', text: `${name} swaps ${from} ⇄ ${to}`, tiles: [from, to], owner: u.owner,
          detail: `${cap(whose(u))} trades places with ${shown(x)}: it is now on tile ${to}, ${shown(x)} on tile ${from}. Volt-Step gets +1 Power for the move (at most +2).` });
        break;
      }
      case 'iai': {
        u.sheathTurn = t + 1;
        emit({ kind: 'timer', text: `${name} is SHEATHED`, tiles: [u.tile], owner: u.owner, badge: '⚔ Sheathed',
          detail: `${cap(at(u))} waits with its blade sheathed. Next turn, in the Quick step, it strikes the MARKED enemy for -3 Power wherever it stands, then blinks to an empty diagonal tile. Stasis delays the strike by a turn.` });
        break;
      }
      case 'staticcloak': {
        if (!isIsolated(s, u)) { emit({ kind: 'info', text: `${name}: not ISOLATED`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(at(u))} has a friendly Module next to it, so the cloak doesn't engage.` }); break; }
        u.untargetableUntil = t + 1;
        emit({ kind: 'shield', text: `${name}: UNTARGETABLE`, tiles: [u.tile], owner: u.owner, badge: '◌ Untargetable',
          detail: `${cap(at(u))} stands alone, so it cloaks until the end of next turn: single-target enemy effects can't pick it. Area, row, column and fire damage still land.` });
        const m = markOf(u.owner);
        if (!m || inStasis(s, m) || isImmovable(s, m) || !tgt(m)) { emit({ kind: 'info', text: `${name}: no MARKED enemy to push`, tiles: [u.tile], owner: u.owner }); break; }
        const opts = adjacent(m.tile).filter((x) => !s.tiles[x].unit && s.tiles[x].lockedOnTurn !== t)
          .map((x) => ({ x, allies: adjacent(x).filter((y) => y !== m.tile && unitAt(s, y)?.owner === m.owner).length }))
          .sort((a, b) => a.allies - b.allies || a.x - b.x);
        if (!opts.length) { emit({ kind: 'info', text: `${name}: the MARKED enemy is boxed in`, tiles: [u.tile, m.tile], owner: u.owner }); break; }
        const from = m.tile;
        move(m, opts[0].x, u.owner);
        emit({ kind: 'move', text: `${name} pushes ${whose(m)} ${from} → ${m.tile}`, tiles: [from, m.tile], owner: m.owner, from: u.tile,
          detail: `${cap(whose(u))} shoves the MARKED ${whose(m)} from tile ${from} to tile ${m.tile}, the empty tile with the fewest of its friends next to it.` });
        break;
      }
      case 'crossfang': {
        const mt = mirrorTile(u.tile) ?? u.tile;
        const zone = diagonalAdjacent(mt);
        const hits = zone.map((x) => unitAt(s, x)).filter((e): e is Unit => !!e && e.owner !== u.owner);
        if (!hits.length) { emit({ kind: 'info', text: `${name}: no enemy in the cross`, tiles: [u.tile, ...zone], owner: u.owner,
          detail: `${cap(at(u))} slashes the tiles diagonally next to tile ${mt} (${zone.join(', ')}), but no enemy stands there.` }); break; }
        emit({ kind: 'info', text: `${name} slashes tiles ${zone.join(', ')}: -2`, tiles: [u.tile, ...hits.map((e) => e.tile)], owner: u.owner,
          detail: `${cap(at(u))} cuts across the tiles diagonally next to tile ${mt}: every enemy there gets -2 Power.` });
        const m = markOf(u.owner);
        let marked = false;
        for (const e of hits) if (s.units[e.uid] && applyDelta(e, -2, name) && m && e.uid === m.uid) marked = true;
        if (marked) {
          if (p.effectBonusTurn !== t) {
            p.effectBonusTurn = t; p.bonusBandwidthNext++;
            emit({ kind: 'info', text: `${name}: +1 Bandwidth next turn`, tiles: [u.tile], owner: u.owner, detail: `${cap(whose(u))} hit the MARKED enemy: ${mine(u.owner, 'you have', 'Rival has')} 1 extra Bandwidth next turn.` });
          } else emit({ kind: 'info', text: `${name}: Bandwidth bonus already used this turn`, tiles: [u.tile], owner: u.owner, detail: 'At most +1 bonus Bandwidth per turn comes from these effects.' });
        }
        break;
      }
      // ── CRUX-08 ──
      case 'scarplate': {
        const want = targets.get(u.uid);
        const pool = adjacent(u.tile).map((x) => unitAt(s, x)).filter((x): x is Unit => !!x && x.owner === u.owner && x.kind === 'module' && power(s, x) >= 2)
          .sort((a, b) => power(s, b) - power(s, a) || a.tile - b.tile);
        const x = pool.find((y) => y.tile === want) ?? pool[0];
        if (!x) { emit({ kind: 'info', text: `${name}: no friend next to it can take a hit`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(at(u))} needs one of ${mine(u.owner, 'your', "Rival's")} Modules next to it with 2 Power or more to brace against.` }); break; }
        applyDelta(x, -1, name, true);
        if (survives(x)) applyDelta(u, 2, name);
        break;
      }
      case 'glitchfist': {
        const mt = mirrorTile(u.tile);
        const v = mt != null ? unitAt(s, mt) : null;
        if (!v || v.owner === u.owner) { emit({ kind: 'info', text: `${name}: no enemy across`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(at(u))} has ${mt == null ? 'no mirrored tile (the centre)' : `no enemy on the mirrored tile ${mt}`} to hit.` }); break; }
        if (!tgt(v)) { untargetable(v, name, u.tile); break; }
        glitch(v, t + 1, name);
        const k = Math.min(2, p.kinetic ?? 0);
        if (!k) { emit({ kind: 'info', text: `${name}: no Kinetic to spend`, tiles: [u.tile], owner: u.owner }); break; }
        p.kinetic = (p.kinetic ?? 0) - k;
        (tel.kineticSpent ??= { p1: 0, p2: 0 })[u.owner] += k;
        emit({ kind: 'info', text: `${name} spends ${k} Kinetic: -${2 * k}`, tiles: [u.tile, v.tile], owner: u.owner,
          detail: `${cap(whose(u))} spends ${k} Kinetic (${p.kinetic} left) on a -${2 * k} punch (-2 per Kinetic, at most -4) at ${at(v)}.` });
        applyDelta(v, -2 * k, name);
        break;
      }
      case 'spite': {
        const n = Math.min(5, Object.values(s.units).filter((x) => x.fractured && x.uid !== u.uid).length);
        if (n) applyDelta(u, n, name);
        else emit({ kind: 'info', text: `${name}: nothing FRACTURED to feed on`, tiles: [u.tile], owner: u.owner });
        const rowUnits = TILES.filter((x) => row(x) === row(u.tile) && x !== u.tile).map((x) => unitAt(s, x)).filter((x): x is Unit => !!x);
        if (rowUnits.length) emit({ kind: 'info', text: `${name} shakes its row: -1 to all`, tiles: [u.tile, ...rowUnits.map((x) => x.tile)], owner: u.owner,
          detail: `${cap(at(u))} lashes out at every other Module in row ${row(u.tile) + 1}, friend or foe: -1 Power each.` });
        for (const x of rowUnits) if (s.units[x.uid]) applyDelta(x, -1, name, x.owner === u.owner);
        break;
      }
      case 'rebound': {
        const k = p.kinetic ?? 0;
        if (!k) { emit({ kind: 'info', text: `${name}: no Kinetic to spend`, tiles: [u.tile], owner: u.owner }); break; }
        p.kinetic = 0;
        (tel.kineticSpent ??= { p1: 0, p2: 0 })[u.owner] += k;
        const dmg = Math.min(4, k);
        const foes = unitsOf(s, opponent(u.owner)).filter((e) => column(e.tile) === column(u.tile)).sort((a, b) => a.tile - b.tile);
        const cracked = unitsOf(s, u.owner).filter((x) => x.fractured).sort((a, b) => a.tile - b.tile);
        emit({ kind: 'info', text: `${name} spends ${k} Kinetic`, tiles: [u.tile, ...cracked.map((x) => x.tile), ...foes.map((e) => e.tile)], owner: u.owner,
          detail: `${cap(whose(u))} releases ${k} Kinetic: ${cracked.length ? `up to +${k} Power to each FRACTURED Module of ${mine(u.owner, 'yours', "Rival's")}` : 'no FRACTURED Module to mend'}${foes.length ? `, and -${dmg} Power to every enemy in column ${column(u.tile) + 1}` : ''}.` });
        for (const x of cracked) {
          const heal = Math.min(k, printedPower(x) - power(s, x));
          if (heal > 0 && s.units[x.uid]) applyDelta(x, heal, name);
        }
        for (const e of foes) if (s.units[e.uid]) applyDelta(e, -dmg, name);
        break;
      }
      // ── Neutral Modules v3 ──
      case 'mimic': {
        if (p.mimicUsed) { emit({ kind: 'info', text: `${name}: already used this match`, tiles: [u.tile], owner: u.owner }); break; }
        const NO_COPY = new Set(['fuse-catalyst', 'echo-mimic']);
        const src = (p.lastPlayed ?? []).filter((id) => {
          const d = moduleDef(id);
          return !NO_COPY.has(id) && !!d.ongoing && d.ongoing !== 'hourglass' && d.ongoing !== 'decoy' && !d.tags.includes('fuse');
        }).sort((a, b) => moduleDef(b).cost - moduleDef(a).cost || a.localeCompare(b))[0];
        if (!src) { emit({ kind: 'info', text: `${name}: nothing to copy`, tiles: [u.tile], owner: u.owner,
          detail: `None of the Modules ${mine(u.owner, 'you', 'Rival')} landed last time has an Ongoing effect Echo-Mimic can copy.` }); break; }
        p.mimicUsed = true;
        u.mimicOf = src;
        emit({ kind: 'echo', text: `${moduleDef(u.defId).name} copies ${moduleDef(src).name}`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(whose(u))} takes on the Ongoing effect of ${moduleDef(src).name}: "${moduleDef(src).text}" Its own Power stays ${printedPower(u)}. Once per match.` });
        break;
      }
      case 'nullspike': {
        const mt = mirrorTile(u.tile);
        const v = mt != null ? unitAt(s, mt) : null;
        if (!v || v.owner === u.owner) { emit({ kind: 'info', text: `${name}: no enemy across`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(at(u))} has ${mt == null ? 'no mirrored tile (the centre)' : `no enemy on the mirrored tile ${mt}`} to silence.` }); break; }
        const live = !!ongoingOf(v, s) && !isGlitched(s, v);
        if (glitch(v, GLITCH_FOREVER, name) && live) applyDelta(u, 2, name);
        break;
      }
      case 'tuner': {
        const top = p.deck.slice(0, 3);
        if (!top.length) { emit({ kind: 'info', text: `${name}: deck is empty`, tiles: [u.tile], owner: u.owner }); break; }
        const full = p.hand.length >= Math.min(BOUNCE_HAND_LIMIT, handLimit(s, u.owner));
        const held = new Set([...p.hand.map((c) => c.defId), ...unitsOf(s, u.owner).map((x) => x.defId)]);
        const own = FUSES.filter((f) => f.rig === p.rig || f.rig === null).flatMap((f) => f.pieces as readonly string[]);
        const score = (c: Card) => (own.includes(c.defId) && !held.has(c.defId) ? 100 : 0) + moduleDef(c.defId).power * 2 - moduleDef(c.defId).cost;
        const pick = full ? undefined : top.slice().sort((a, b) => score(b) - score(a) || top.indexOf(a) - top.indexOf(b))[0];
        p.deck.splice(0, top.length);
        const rest = top.filter((c) => c !== pick);
        p.deck.push(...rest);
        if (pick) p.hand.push(pick);
        emit({ kind: 'info', text: pick ? `${name} tunes in a card` : `${name}: hand is full`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(whose(u))} looks at the top ${top.length} card${top.length > 1 ? 's' : ''} of ${mine(u.owner, 'your', "Rival's")} deck${pick ? (u.owner === VIEW ? `, draws ${moduleDef(pick.defId).name}` : ', draws one') : ' but the hand is full'}${rest.length ? ` and puts ${rest.length === 1 ? 'the other' : `the other ${rest.length}`} on the bottom` : ''}.` });
        break;
      }
      case 'vector': {
        const movers = unitsOf(s, u.owner).filter((x) => x.uid !== u.uid && x.kind === 'module' && !inStasis(s, x) && !isImmovable(s, x) && !x.faceDown);
        const opts = movers.flatMap((x) => diagonalAdjacent(x.tile).filter((d) => !s.tiles[d].unit && s.tiles[d].lockedOnTurn !== t).map((d) => {
          const iso = adjacent(d).every((y) => y === x.tile || unitAt(s, y)?.owner !== u.owner);
          return { x, d, iso };
        })).sort((a, b) => Number(b.iso) - Number(a.iso) || (b.iso ? power(s, b.x) - power(s, a.x) : power(s, a.x) - power(s, b.x)) || a.x.tile - b.x.tile || a.d - b.d);
        const o = opts[0];
        if (!o) { emit({ kind: 'info', text: `${name}: nothing can move`, tiles: [u.tile], owner: u.owner,
          detail: `None of ${mine(u.owner, 'your', "Rival's")} other Modules can move to an empty diagonal tile.` }); break; }
        const from = o.x.tile;
        move(o.x, o.d, u.owner);
        emit({ kind: 'move', text: `${name} shifts ${shown(o.x)} ${from} → ${o.d}`, tiles: [from, o.d], owner: u.owner, from: u.tile,
          detail: `${cap(whose(u))} moves ${shown(o.x)} diagonally from tile ${from} to tile ${o.d}${isIsolated(s, o.x) ? ', where it stands ISOLATED' : ''}.` });
        if (isIsolated(s, o.x) && p.vectorTurn !== t) { p.vectorTurn = t; applyDelta(o.x, 1, `${name} (ISOLATED)`); }
        break;
      }
      case 'medic': {
        const x = adjacent(u.tile).map((y) => unitAt(s, y)).filter((y): y is Unit => !!y && y.owner === u.owner && y.kind === 'module' && power(s, y) < printedPower(y))
          .sort((a, b) => (printedPower(b) - power(s, b)) - (printedPower(a) - power(s, a)) || a.tile - b.tile)[0];
        if (!x) { emit({ kind: 'info', text: `${name}: nobody next to it needs repairs`, tiles: [u.tile], owner: u.owner }); break; }
        const wasCracked = !!x.fractured;
        applyDelta(x, Math.min(2, printedPower(x) - power(s, x)), name);
        if (wasCracked || isIgnited(s, x.tile)) {
          x.shield = (x.shield ?? 0) + 1;
          emit({ kind: 'shield', text: `${name}: +1 Shield`, tiles: [x.tile], owner: u.owner,
            detail: `${cap(at(x))} ${wasCracked ? 'was FRACTURED' : 'stands in the fire'}, so ${whose(u)} also gives it a Shield (it blocks the next enemy debuff or Stasis).` });
        }
        break;
      }
      case 'ocsiphon': {
        if (!isOverclocked(s)) { emit({ kind: 'info', text: `${name}: nobody has Overclocked`, tiles: [u.tile], owner: u.owner,
          detail: `${cap(at(u))} only pays out once the stakes have been Overclocked this match.` }); break; }
        applyDelta(u, 2, name);
        if (t < lastTurn(s)) {
          p.crownTurn = t + 1;
          emit({ kind: 'priority', text: `${name}: ${mine(u.owner, 'you take', 'Rival takes')} the Priority Crown next turn`, tiles: [u.tile], owner: u.owner,
            detail: `${cap(whose(u))} cashes in the raised stakes: ${mine(u.owner, 'you hold', 'Rival holds')} the Priority Crown next turn whatever the board Power. A working enemy Clock-Anchor still decides the order.` });
        }
        break;
      }
      case 'overload': {
        const v = crosshair(s, u.tile, u.owner).filter(tgt)[0];
        if (!v) { emit({ kind: 'info', text: `${name}: no enemy in its row or column`, tiles: [u.tile], owner: u.owner }); break; }
        const c = spendCharge(u.owner);
        const dmg = Math.min(8, 2 + 2 * c);
        emit({ kind: 'info', text: `${name} spends ${c} Charge${c === 1 ? '' : 's'}: -${dmg}`, tiles: [u.tile, v.tile], owner: u.owner,
          detail: `${cap(whose(u))} dumps ${c} Charge${c === 1 ? '' : 's'} into one shot (2 + 2 per Charge, at most 8) at the strongest enemy in its row or column.` });
        applyDelta(v, -dmg, name, true);
        const bent = new Set([u.tile]);
        split(u.owner, sweep(u, 'row'), 'row', dmg, 'strongest', name, true, bent);
        split(u.owner, sweep(u, 'col'), 'col', dmg, 'strongest', name, true, bent);
        break;
      }
    }
  };
  const quick = new Set(placed.filter((u) => isQuick(s, u)).map((u) => u.uid));
  const slow = (u: Unit) => (s.players[u.owner].slowNext ? 1 : 0);
  // Depth Engine v2: within each timing step the priority player resolves first (Clock-Anchor can force its owner second).
  const order = s.depth ? firstToResolve(s) : null;
  const rank = (u: Unit) => (order && u.owner !== order.first ? 1 : 0);
  // LOBO-13 Iai-Sheath: blades sheathed last turn strike now, in the Quick step (Priority Crown breaks ties).
  const strikes = Object.values(s.units).filter((x) => x.kind === 'module' && x.sheathTurn === t);
  const steps = [...placed.filter((u) => moduleDef(u.defId).onReveal).map((u) => ({ u, strike: false })), ...strikes.map((u) => ({ u, strike: true }))]
    .sort((a, b) => Number(b.strike || quick.has(b.u.uid)) - Number(a.strike || quick.has(a.u.uid)) || slow(a.u) - slow(b.u) || rank(a.u) - rank(b.u)
      || unitCost(a.u) - unitCost(b.u) || a.u.tile - b.u.tile);
  for (const p of PLAYERS) s.players[p].slowNext = false;
  if (steps.length) emit({ kind: 'step', text: 'On-Reveal', tiles: [] });
  if (order && PLAYERS.every((p) => steps.some((x) => x.u.owner === p))) {
    const f = order.first;
    emit({ kind: 'priority', text: `Priority: ${f === VIEW ? 'you resolve' : 'Rival resolves'} first`, tiles: [], owner: f,
      detail: order.why === 'anchor' ? `${cap(ownerOf(f === 'p1' ? 'p2' : 'p1'))} Clock-Anchor makes ${f === VIEW ? 'Rival' : 'you'} resolve second.`
        : `${f === VIEW ? 'You hold' : 'Rival holds'} the Priority Crown (more Power on the board${t === 1 || scores(input).p1 === scores(input).p2 ? ', or the coin toss on a tie' : ''}), so ${f === VIEW ? 'your' : 'their'} On-Reveals go first in each step. Quick cards still beat standard ones.` });
  }
  const iaiStrike = (u: Unit) => {
    delete u.sheathTurn; delete u.sheathHeld;
    (tel.iai ??= { p1: 0, p2: 0 })[u.owner]++;
    const m = markOf(u.owner);
    if (!m) emit({ kind: 'info', text: 'Iai-Sheath draws: no MARKED enemy', tiles: [u.tile], owner: u.owner, detail: `${cap(at(u))} draws, but ${mine(u.owner, 'you have', 'Rival has')} no MARKED enemy to strike.` });
    else if (!tgt(m)) untargetable(m, 'Iai-Sheath', u.tile);
    else {
      emit({ kind: 'info', text: `Iai-Sheath draws: -3 to the MARKED ${shown(m)}`, tiles: [u.tile, m.tile], owner: u.owner,
        detail: `${cap(at(u))} unsheathes in the Quick step and strikes the MARKED ${at(m)} from across the grid.` });
      applyDelta(m, -3, 'Iai-Sheath');
    }
    const dest = diagonalAdjacent(u.tile).filter((x) => !s.tiles[x].unit && s.tiles[x].lockedOnTurn !== t).sort((a, b) => a - b)[0];
    if (dest == null || !s.units[u.uid] || isImmovable(s, u)) return;
    const from = u.tile;
    move(u, dest, u.owner);
    emit({ kind: 'move', text: `Iai-Sheath blinks ${from} → ${dest}`, tiles: [from, dest], owner: u.owner,
      detail: `After the strike, ${whose(u)} blinks to the empty diagonal tile ${dest}.` });
  };
  const resolvedBy = new Set<PlayerId>();
  for (const { u, strike } of steps) {
    if (!s.units[u.uid]) continue;
    if (strike) {
      if (inStasis(s, u) && !u.sheathHeld) {
        u.sheathTurn = t + 1; u.sheathHeld = true;
        emit({ kind: 'blocked', text: 'Iai-Sheath is in Stasis: strike delayed', tiles: [u.tile], owner: u.owner,
          detail: `${cap(at(u))} is frozen in Stasis, so its strike waits one more turn (only once: next turn it strikes even if still frozen).` });
        continue;
      }
      actor = u.tile; actorUid = u.uid;
      iaiStrike(u);
      actor = null; actorUid = null;
      refreshMarks();
      resolvedBy.add(u.owner);
      continue;
    }
    if (inStasis(s, u)) {
      const iai = moduleDef(u.defId).onReveal === 'iai';
      if (iai) { u.sheathTurn = t + 2; u.sheathHeld = true; }
      emit({ kind: 'blocked', text: `${unitName(u)} is in Stasis: On-Reveal skipped`, tiles: [u.tile], owner: u.owner,
        ...(iai ? { detail: `${cap(at(u))} is frozen before it can act: it stays SHEATHED and strikes a turn later than usual.` } : {}) });
      continue;
    }
    actor = u.tile; actorUid = u.uid;
    fire(moduleDef(u.defId).onReveal!, u);
    actor = null; actorUid = null;
    refreshMarks();
    // Clock-Anchor: an enemy On-Reveal in its column resolved before any of yours: +2 (at most +4).
    for (const a of unitsOf(s, opponent(u.owner)).filter((x) => ongoingOf(x, s) === 'anchor' && s.units[u.uid] && column(x.tile) === column(u.tile)).sort((x, y) => x.tile - y.tile)) {
      if (resolvedBy.has(a.owner)) continue;
      const got = a.permMods.filter((m) => m.source === 'Clock-Anchor').reduce((n, m) => n + m.amount, 0);
      if (got >= 4) continue;
      a.permMods.push({ amount: 2, source: 'Clock-Anchor', turn: t });
      emit({ kind: 'buff', text: `Clock-Anchor +2`, tiles: [a.tile, u.tile], owner: a.owner,
        detail: `${cap(whose(u))} resolved in ${at(a)}'s column before ${mine(a.owner, 'yours', "Rival's")}, so the Anchor gets +2 Power (${got + 2} of +4).` });
    }
    resolvedBy.add(u.owner);
  }
  destroyCheck(s, emit, gone);
  ash();
  crossSurge();
  refreshMarks();

  // ── Overclock-Decoy: unsprung traps flip at the Chain-Fuse beat of the turn after they land, and are spent ──
  for (const d of Object.values(s.units).filter((x) => isArmedTrap(x) && x.trapUntil! <= t).sort((a, b) => a.tile - b.tile)) {
    d.faceDown = false;
    emit({ kind: 'reveal', text: `Overclock-Decoy flips: no attack came`, tiles: [d.tile], owner: d.owner,
      detail: `${cap(ownerOf(d.owner))} face-down card on tile ${d.tile} was an Overclock-Decoy. Nothing attacked its row or column, so it flips and is spent.` });
    removeUnit(s, d, null);
  }

  // ── 3. Chain-Fuses (snapshot: find all, place all, then fire all) ──
  const fusions: { p: PlayerId; fuseId: string; line: [TileId, TileId, TileId]; cat?: string }[] = [];
  for (const p of PLAYERS) {
    const used = new Set<string>();
    for (const line of FUSE_SHAPES) {
      const us = line.map((tt) => unitAt(s, tt));
      if (us.some((x) => !x || x.owner !== p || x.kind !== 'module' || used.has(x.uid) || x.echoed || x.echoOf || inStasis(s, x))) continue;
      const ids = us.map((x) => x!.defId).sort().join();
      let f = FUSES.find((fd) => [...fd.pieces].sort().join() === ids && fuseFits(fd, line));
      let cat: string | undefined;
      // Fuse-Catalyst: one live Catalyst stands in for the missing piece; the other two must be real, different pieces.
      if (!f) {
        const cats = us.filter((x) => ongoingOf(x!, s) === 'catalyst');
        const real = us.filter((x) => x!.defId !== 'fuse-catalyst').map((x) => x!.defId);
        if (cats.length === 1 && real.length === 2 && real[0] !== real[1]) {
          f = FUSES.find((fd) => fuseFits(fd, line) && real.every((r) => (fd.pieces as readonly string[]).includes(r)));
          if (f) cat = (f.pieces as readonly string[]).find((x) => !real.includes(x));
        }
      }
      if (!f) continue;
      us.forEach((x) => used.add(x!.uid));
      fusions.push({ p, fuseId: f.id, line, cat });
    }
  }
  const fused: Unit[] = [];
  if (fusions.length) emit({ kind: 'step', text: 'Chain-Fuse!', tiles: [] });
  for (const fz of fusions) {
    // PHANTOM-WOLF forms on the piece placed or moved last; the others on the middle of their line.
    const mid = fuseDef(fz.fuseId).onFuse === 'phantom'
      ? fz.line.map((tt) => unitAt(s, tt)!).sort((a, b) => (b.actSeq ?? 0) - (a.actSeq ?? 0) || a.tile - b.tile)[0].tile : fz.line[1];
    for (const tt of fz.line) removeUnit(s, unitAt(s, tt)!, null);
    const uid = `u${++s.uidCounter}`;
    const fu: Unit = { uid, defId: fz.fuseId, kind: 'fuse', owner: fz.p, tile: mid, placedTurn: t, permMods: [], ongoingDisabled: false };
    s.units[uid] = fu;
    s.tiles[mid].unit = uid;
    fused.push(fu);
    const fd = fuseDef(fz.fuseId);
    emit({ kind: 'fuse', text: `${does(fz.p, 'fuse')} ${fd.name}!`, tiles: [...fz.line], owner: fz.p, fuseId: fz.fuseId,
      detail: `${fd.pieces.map((x) => moduleDef(x).name).join(', ')} line up on tiles ${fz.line.join('-')}${fz.cat ? ` (Fuse-Catalyst stands in for ${moduleDef(fz.cat).name})` : ''} and merge into ${fd.name} (${fd.power} Power) on tile ${mid}. The other two tiles are freed. ${fd.text}` });
    tel.fuses[fz.p]++;
    (tel.fused ??= { p1: [], p2: [] })[fz.p].push(fz.fuseId);
  }
  // Resolve On-Fuse targets from a snapshot taken after all fusions land
  const fuseActs: [TileId, () => void][] = [];
  let fuseAt: TileId = 5;
  const fuseActions = { push: (f: () => void) => { fuseActs.push([fuseAt, f]); } };
  for (const fu of fused) {
    fuseAt = fu.tile;
    const fd = fuseDef(fu.defId);
    if (fd.onFuse === 'omni') {
      const victims = crosshair(s, fu.tile, fu.owner, 'row');
      fuseActions.push(() => {
        for (const v of victims) {
          if (!s.units[v.uid]) continue;
          if (isIndestructible(s, v)) {
            emit({ kind: 'blocked', text: `${cap(whose(v))} survives OMNI-BLADE`, tiles: [v.tile], owner: v.owner, detail: `${cap(at(v))} is protected, so OMNI-BLADE can't destroy it.` });
          } else { removeUnit(s, v, gone); emit({ kind: 'destroy', text: `OMNI-BLADE shreds ${whose(v)}`, tiles: [v.tile], owner: v.owner, detail: `OMNI-BLADE destroys every enemy in its row: ${at(v)} is gone.` }); }
        }
      });
    } else if (fd.onFuse === 'rail') {
      // Strongest enemy with 15 Power or less (ties: lowest tile number).
      const v = unitsOf(s, opponent(fu.owner)).filter((e) => power(s, e) <= 15 && tgt(e)).sort((x, y) => power(s, y) - power(s, x) || x.tile - y.tile)[0];
      if (v) fuseActions.push(() => {
        if (!s.units[v.uid]) return;
        if (isIndestructible(s, v)) {
          emit({ kind: 'blocked', text: `${cap(whose(v))} survives RAIL-BEAM`, tiles: [v.tile], owner: v.owner, detail: `RAIL-BEAM targets the strongest enemy with 15 Power or less, but ${at(v)} is protected.` });
        } else { removeUnit(s, v, gone); emit({ kind: 'destroy', text: `RAIL-BEAM vaporises ${whose(v)}`, tiles: [v.tile], owner: v.owner, detail: `RAIL-BEAM destroys the strongest enemy with 15 Power or less: ${at(v)} is gone.` }); }
      });
    } else if (fd.onFuse === 'zero') {
      const victims = unitsOf(s, opponent(fu.owner));
      fuseActions.push(() => victims.forEach((v) => s.units[v.uid] && applyDelta(v, -2, 'ZERO-KELVIN')));
    } else if (fd.onFuse === 'zerowaste') {
      fuseActions.push(() => {
        const ps = s.players[fu.owner];
        if (ps.zeroWasteUsed) { emit({ kind: 'info', text: 'ZERO-WASTE already fired this match', tiles: [fu.tile], owner: fu.owner }); return; }
        const c = ps.scrapCharges ?? 0;
        const dmg = Math.min(10, 4 + 2 * c);
        ps.zeroWasteUsed = true; ps.scrapCharges = 0;
        tel.scrapConsumed ??= { p1: 0, p2: 0 }; tel.scrapConsumed[fu.owner] += c;
        const victims = crosshair(s, fu.tile, fu.owner, 'row');
        emit({ kind: 'info', text: `ZERO-WASTE spends ${c} Scrap Charge${c === 1 ? '' : 's'}: -${dmg} to the row`, tiles: [fu.tile, ...victims.map((v) => v.tile)], owner: fu.owner,
          detail: `ZERO-WASTE turns ${c} Scrap Charge${c === 1 ? '' : 's'} into a -${dmg} Power wave (4 + 2 per Charge, at most 10) through every enemy in row ${row(fu.tile) + 1}.` });
        for (const v of victims) if (s.units[v.uid]) applyDelta(v, -dmg, 'ZERO-WASTE');
        stamp(TILES.filter((x) => row(x) === row(fu.tile) && x !== fu.tile), 'scorched', 'ZERO-WASTE', fu.owner);
      });
    } else if (fd.onFuse === 'zenith') {
      fuseActions.push(() => {
        const c = spendCharge(fu.owner);
        const dmg = 3 + c;
        const victims = crosshair(s, fu.tile, fu.owner);
        emit({ kind: 'info', text: `ZENITH-RAY spends ${c} Charge${c === 1 ? '' : 's'}: -${dmg} along row and column`, tiles: [fu.tile, ...victims.map((v) => v.tile)], owner: fu.owner,
          detail: `ZENITH-RAY fires along row ${row(fu.tile) + 1} and column ${column(fu.tile) + 1}: every enemy there gets -${dmg} Power (3 + 1 per Charge).` });
        for (const v of victims) if (s.units[v.uid]) applyDelta(v, -dmg, 'ZENITH-RAY');
        const bent = new Set([fu.tile]);
        split(fu.owner, sweep(fu, 'row'), 'row', dmg, 'all', 'ZENITH-RAY', false, bent);
        split(fu.owner, sweep(fu, 'col'), 'col', dmg, 'all', 'ZENITH-RAY', false, bent);
      });
    } else if (fd.onFuse === 'supernova') {
      fuseActions.push(() => {
        // Enemy-occupied tiles first (strongest first), then empty ones, then your own. Lit lowest priority first so the
        // most important fires are the newest and the last to go out under the 4-tile cap.
        const pri = (x: TileId) => { const e = unitAt(s, x); return e ? (e.owner !== fu.owner ? 2 : 0) : 1; };
        const cross = [...sweep(fu, 'row'), ...sweep(fu, 'col')]
          .sort((a, b) => pri(b) - pri(a) || (unitAt(s, b) ? power(s, unitAt(s, b)!) : 0) - (unitAt(s, a) ? power(s, unitAt(s, a)!) : 0) || a - b);
        ignite(cross.slice(0, MAX_IGNITED).reverse(), 'SUPERNOVA-DRIVE', fu.owner);
        const hot = ignitedTiles(s);
        const dmg = Math.min(6, 2 + hot.length);
        const victims = hot.map((x) => unitAt(s, x)).filter((e): e is Unit => !!e && e.owner !== fu.owner);
        emit({ kind: 'info', text: `SUPERNOVA-DRIVE detonates: -${dmg} on every burning enemy`, tiles: [fu.tile, ...victims.map((v) => v.tile)], owner: fu.owner,
          detail: `${hot.length} tile${hot.length === 1 ? ' is' : 's are'} burning, so every enemy on an IGNITED tile gets -${dmg} Power (2 + 1 per IGNITED tile, at most -6)${victims.length ? '' : ', but none is standing in the fire'}.` });
        for (const v of victims) if (s.units[v.uid]) applyDelta(v, -dmg, 'SUPERNOVA-DRIVE');
      });
    } else if (fd.onFuse === 'phantom') {
      fuseActions.push(() => {
        const ps = s.players[fu.owner];
        if (ps.phantomUsed) { emit({ kind: 'info', text: 'PHANTOM-WOLF already struck this match', tiles: [fu.tile], owner: fu.owner }); return; }
        ps.phantomUsed = true;
        const m = markOf(fu.owner);
        const iso = isIsolated(s, fu);
        if (!m) emit({ kind: 'info', text: 'PHANTOM-WOLF: no MARKED enemy', tiles: [fu.tile], owner: fu.owner });
        else if (!tgt(m)) untargetable(m, 'PHANTOM-WOLF', fu.tile);
        else {
          emit({ kind: 'info', text: `PHANTOM-WOLF hunts the MARKED ${shown(m)}: -5${iso ? ', through Shields' : ''}`, tiles: [fu.tile, m.tile], owner: fu.owner,
            detail: `PHANTOM-WOLF strikes the MARKED ${at(m)} for -5 Power${iso ? '. It stands ISOLATED, so Shields and protection don\'t stop it' : ''}.` });
          applyDelta(m, -5, 'PHANTOM-WOLF', iso);
        }
        // Blink: the empty tile whose mirrored cross holds the most enemies (corners first, then lowest).
        const splashAt = (x: TileId) => diagonalAdjacent(mirrorTile(x) ?? x).filter((y) => { const e = unitAt(s, y); return !!e && e.owner !== fu.owner; }).length;
        const dest = TILES.filter((x) => !s.tiles[x].unit && s.tiles[x].lockedOnTurn !== t)
          .sort((a, b) => splashAt(b) - splashAt(a) || Number(CORNERS.includes(b)) - Number(CORNERS.includes(a)) || a - b)[0];
        if (dest != null) {
          const from = fu.tile;
          move(fu, dest, fu.owner);
          emit({ kind: 'move', text: `PHANTOM-WOLF blinks ${from} → ${dest}`, tiles: [from, dest], owner: fu.owner, detail: `PHANTOM-WOLF vanishes from tile ${from} and reappears on tile ${dest}.` });
        }
        const mt = mirrorTile(fu.tile) ?? fu.tile;
        const hits = diagonalAdjacent(mt).map((x) => unitAt(s, x)).filter((e): e is Unit => !!e && e.owner !== fu.owner);
        emit({ kind: 'info', text: hits.length ? `PHANTOM-WOLF slashes tiles ${diagonalAdjacent(mt).join(', ')}: -2` : 'PHANTOM-WOLF: no enemy in the cross', tiles: [fu.tile, ...hits.map((e) => e.tile)], owner: fu.owner,
          detail: `From tile ${fu.tile}, PHANTOM-WOLF cuts across the tiles diagonally next to tile ${mt}${hits.length ? ': every enemy there gets -2 Power' : ', but no enemy stands there'}.` });
        for (const e of hits) if (s.units[e.uid]) applyDelta(e, -2, 'PHANTOM-WOLF');
      });
    } else if (fd.onFuse === 'breaker') {
      fuseActions.push(() => {
        const ps = s.players[fu.owner];
        if (ps.breakerUsed) { emit({ kind: 'info', text: 'FRACTURE-BREAKER already fired this match', tiles: [fu.tile], owner: fu.owner }); return; }
        ps.breakerUsed = true;
        const foe = opponent(fu.owner);
        for (const e of unitsOf(s, foe).filter((x) => printedOngoing(x) && !x.ongoingDisabled).sort((a, b) => a.tile - b.tile)) glitch(e, t + 1, 'FRACTURE-BREAKER', false);
        const k = ps.kinetic ?? 0;
        ps.kinetic = 0;
        (tel.kineticSpent ??= { p1: 0, p2: 0 })[fu.owner] += k;
        const cracked = unitsOf(s, fu.owner).filter((x) => x.fractured).length;
        const dmg = Math.min(BREAKER_MAX, BREAKER_BASE + k + cracked);
        const enemies = unitsOf(s, foe);
        // The row across; if no enemy stands there, the enemy row with the most Power instead.
        let across = row(mirrorTile(fu.tile) ?? fu.tile);
        const moved = !enemies.some((e) => row(e.tile) === across) && enemies.length > 0;
        if (moved) {
          const rowPow = (r: number) => enemies.filter((e) => row(e.tile) === r).reduce((a, e) => a + power(s, e), 0);
          across = ([0, 1, 2] as const).slice().sort((x, y) => rowPow(y) - rowPow(x) || x - y)[0];
        }
        const victims = enemies.filter((e) => row(e.tile) === across).sort((a, b) => a.tile - b.tile);
        emit({ kind: 'info', text: `FRACTURE-BREAKER spends ${k} Kinetic: -${dmg} to ${moved ? 'the strongest enemy row' : 'the row across'}`, tiles: [fu.tile, ...victims.map((v) => v.tile)], owner: fu.owner,
          detail: `FRACTURE-BREAKER spends ${k} Kinetic and counts ${cracked} FRACTURED Module${cracked === 1 ? '' : 's'} of ${mine(fu.owner, 'yours', "Rival's")}: every enemy in row ${across + 1}${moved ? ' (the row across was empty, so it hits the enemy row with the most Power)' : ''} gets -${dmg} Power (${BREAKER_BASE} + 1 per Kinetic + 1 per FRACTURED, at most -${BREAKER_MAX})${victims.length ? '' : ', but there is no enemy to hit'}.` });
        for (const v of victims) if (s.units[v.uid]) applyDelta(v, -dmg, 'FRACTURE-BREAKER');
      });
    } else if (fd.onFuse === 'paradox') {
      fuseActions.push(() => {
        const v = crosshair(s, fu.tile, fu.owner).filter(tgt)[0];
        if (v) applyDelta(v, -5, 'PARADOX-EDGE');
        s.queue!.push({ id: `q${fu.uid}`, kind: 'afterimage', owner: fu.owner, tile: fu.tile, ticks: 2, power: 5 });
        emit({ kind: 'timer', text: `Afterimage left on tile ${fu.tile}`, tiles: [fu.tile], owner: fu.owner, detail: `PARADOX-EDGE leaves a ghost afterimage on tile ${fu.tile}. It is not a card and takes no space: the tile can still be played on. At the end of next turn it strikes the strongest enemy in its row or column for -5 Power, then fades.` });
      });
    }
  }
  for (const [tile, f] of fuseActs) { actor = tile; actorUid = s.tiles[tile].unit; f(); }
  actor = null; actorUid = null;
  if (fused.length) { destroyCheck(s, emit, gone); ash(); refreshMarks(); }
  announceTemporal(s, emit, fired);

  // ── 4. Timers: every delayed effect ticks down; at 0 it fires ──
  if (s.queue!.length) {
    emit({ kind: 'step', text: 'Timers', tiles: [] });
    const keep: QueueEntry[] = [];
    // Temporal Buffer: timers next to a friendly Module tick twice. Shown once per player before they tick.
    const doubled = (q: QueueEntry) => hasPassive(s, q.owner, 'chrono.timeLink') && t >= 3 &&
      adjacent(q.tile).some((a) => { const n = unitAt(s, a); return !!n && n.owner === q.owner; });
    const fast = new Set(s.queue!.filter(doubled));
    for (const p of PLAYERS) {
      const qs = [...fast].filter((q) => q.owner === p);
      if (!qs.length) continue;
      emit({ kind: 'passive', text: 'Temporal Buffer: timers tick twice', tiles: [...new Set(qs.map((q) => q.tile))], owner: p, badge: '⧗ ticks ×2',
        detail: `CHRONO-07's passive: ${p === VIEW ? 'your' : "Rival's"} timer${qs.length > 1 ? 's' : ''} on tile ${[...new Set(qs.map((q) => q.tile))].join(', ')} ${qs.length > 1 ? 'sit' : 'sits'} next to a friendly Module, so ${qs.length > 1 ? 'they count' : 'it counts'} down 2 this turn instead of 1.` });
    }
    for (const q of s.queue!.slice()) {
      const src = q.unit ? s.units[q.unit] : null;
      if (q.kind === 'mine') {
        if (!src) continue; // mine left the board
        if (src.ongoingDisabled) { emit({ kind: 'info', text: 'Hourglass-Mine defused', tiles: [q.tile], owner: q.owner }); continue; }
        if (inStasis(s, src)) { keep.push(q); emit({ kind: 'timer', text: 'Hourglass-Mine is frozen in Stasis', tiles: [q.tile], owner: q.owner }); continue; }
      }
      const buffered = fast.has(q);
      q.ticks -= buffered ? 2 : 1;
      actor = q.tile; actorUid = q.unit ?? null;
      if (buffered) fired(q.owner, 'chrono.timeLink');
      if (q.ticks > 0) { keep.push(q); continue; }
      tel.detonations[q.owner]++;
      if (q.kind === 'mine') {
        const hits = [crosshair(s, q.tile, q.owner, 'row').filter(tgt)[0], crosshair(s, q.tile, q.owner, 'column').filter(tgt)[0]].filter((x): x is Unit => !!x);
        emit({ kind: 'detonate', text: `${cap(ownerOf(q.owner))} Hourglass-Mine detonates`, tiles: [q.tile, ...hits.map((h) => h.tile)], owner: q.owner,
          detail: `${buffered ? 'Ticked early by Temporal Buffer. ' : ''}The mine on tile ${q.tile} blasts the strongest enemy in its row and column for -${q.power} Power${hits.length ? `: ${hits.map(at).join(' and ')}` : ', but there was nobody there'}.` });
        for (const h of hits) {
          if (s.units[h.uid] && applyDelta(h, -q.power, 'Hourglass-Mine')) {
            const victim = s.players[h.owner];
            victim.slowNext = true; victim.delayed = true;
            emit({ kind: 'stasis', text: `${cap(whose(h))} is Slowed`, tiles: [h.tile], owner: h.owner, detail: `Slowed: ${h.owner === VIEW ? 'your' : "Rival's"} On-Reveals resolve last next turn.` });
          }
        }
        if (src && s.units[src.uid]) removeUnit(s, src, null);
      } else {
        const v = crosshair(s, q.tile, q.owner).filter(tgt)[0];
        emit({ kind: 'detonate', text: `Afterimage on tile ${q.tile} strikes`, tiles: v ? [q.tile, v.tile] : [q.tile], owner: q.owner,
          detail: `${buffered ? 'Ticked early by Temporal Buffer. ' : ''}The afterimage hits the strongest enemy in its row or column for -${q.power} Power${v ? `: ${at(v)}` : ', but there was nobody there'}.` });
        if (v) applyDelta(v, -q.power, 'Afterimage');
      }
    }
    actor = null; actorUid = null;
    s.queue = keep.filter((q) => !q.unit || s.units[q.unit]);
    destroyCheck(s, emit, gone);
    ash();
    refreshMarks();
  }

  // ── Ember-Cloak: next to a fire at the end of the turn, it spreads 1 tile (an enemy's first) and gets +1 (at most +3) ──
  if (s.depth) for (const c of Object.values(s.units).filter((x) => ongoingOf(x, s) === 'ember').sort((a, b) => a.tile - b.tile)) {
    if (![c.tile, ...adjacent(c.tile)].some((x) => isIgnited(s, x))) continue;
    const cand = adjacent(c.tile).filter((x) => !isIgnited(s, x)).map((x) => ({ x, e: unitAt(s, x) })).filter((o) => !o.e || o.e.owner !== c.owner)
      .sort((a, b) => Number(!!b.e) - Number(!!a.e) || (b.e ? power(s, b.e) : 0) - (a.e ? power(s, a.e) : 0) || a.x - b.x);
    if (!cand.length) continue;
    actor = c.tile; actorUid = c.uid;
    ignite([cand[0].x], 'Ember-Cloak', c.owner);
    const got = c.permMods.filter((m) => m.source === 'Ember-Cloak').reduce((a, m) => a + m.amount, 0);
    if (got < 3) applyDelta(c, 1, 'Ember-Cloak');
    actor = null; actorUid = null;
  }

  // ── IGNITED: each burning tile hits the enemy standing on it (Shields soak it first), then ticks down ──
  const burning = ignitedTiles(s);
  if (burning.length) {
    emit({ kind: 'step', text: 'Burn', tiles: [] });
    const spared = new Set<PlayerId>();
    for (const x of burning) {
      const st = s.tiles[x].state!;
      const e = unitAt(s, x);
      if (e && e.owner !== st.owner) {
        if (hasPassive(s, e.owner, 'torch.immune')) { spared.add(e.owner); fired(e.owner, 'torch.immune'); }
        else { actor = x; actorUid = null; applyDelta(e, -BURN_DAMAGE, 'IGNITED burn'); }
      }
    }
    actor = null;
    for (const p of spared) emit({ kind: 'passive', text: 'Afterburner Core: fire-proof', tiles: burning.filter((x) => unitAt(s, x)?.owner === p), owner: p, badge: '🔥 No burn',
      detail: `TORCH-23's passive: ${mine(p, 'your', "Rival's")} Modules never take IGNITED burn.` });
    const out: TileId[] = [];
    for (const x of burning) {
      const st = s.tiles[x].state;
      if (!st || st.kind !== 'ignited') continue;
      st.turns = (st.turns ?? 1) - 1;
      if (st.turns <= 0) { delete s.tiles[x].state; out.push(x); }
    }
    if (out.length) emit({ kind: 'tile', text: `Fire${out.length > 1 ? 's' : ''} out on tile${out.length > 1 ? 's' : ''} ${out.join(', ')}`, tiles: out,
      detail: `The fire${out.length > 1 ? 's' : ''} on tile${out.length > 1 ? 's' : ''} ${out.join(', ')} burned for 2 turns and ${out.length > 1 ? 'go' : 'goes'} out.` });
    destroyCheck(s, emit, gone);
    ash();
    refreshMarks();
  }

  // ── Adrenaline Bus: first full line of three (or Chain-Fuse) refunds 1 Bandwidth ──
  if (t < lastTurn(s)) {
    for (const p of PLAYERS) {
      const ps = s.players[p];
      if (ps.busUsed || !hasPassive(s, p, 'striker.refund')) continue;
      const fusedNow = fused.some((f) => f.owner === p);
      const line = LINES.find((l) => l.every((x) => { const u = unitAt(s, x); return !!u && u.owner === p; }));
      if (!fusedNow && !line) continue;
      ps.busUsed = true;
      ps.bonusBandwidthNext++;
      fired(p, 'striker.refund');
      emit({ kind: 'passive', text: `Adrenaline Bus: ${fusedNow ? 'first Chain-Fuse' : 'first full line'}, +1 Bandwidth next turn`, tiles: line ? [...line] : fused.filter((f) => f.owner === p).map((f) => f.tile), owner: p, badge: '+1 Bandwidth next turn',
        detail: `STRIKER-01's passive: ${p === VIEW ? 'you' : 'Rival'} ${fusedNow ? 'landed a Chain-Fuse' : `${p === VIEW ? 'hold' : 'holds'} a full line on tiles ${line!.join('-')}`} for the first time, so ${p === VIEW ? 'you get' : 'Rival gets'} 1 extra Bandwidth next turn. Once per match.` });
    }
  }

  // ── Idle-Dynamo: end of turn with 1+ Bandwidth unspent → +2 Power (at most +4 in all) ──
  for (const p of PLAYERS) {
    if (unspent[p] < 1) continue;
    for (const d of unitsOf(s, p).filter((x) => ongoingOf(x, s) === 'dynamo').sort((a, b) => a.tile - b.tile)) {
      const got = d.permMods.filter((m) => m.source === 'Idle-Dynamo').reduce((n, m) => n + m.amount, 0);
      const add = Math.min(2, 4 - got);
      if (add <= 0) continue;
      d.permMods.push({ amount: add, source: 'Idle-Dynamo', turn: t });
      emit({ kind: 'buff', text: `Idle-Dynamo +${add}`, tiles: [d.tile], owner: p,
        detail: `${p === VIEW ? 'You' : 'Rival'} left ${unspent[p]} Bandwidth unspent, so ${at(d)} spins up: +${add} Power (${got + add} of +4).` });
    }
  }
  crossSurge();

  // ── 5. Cleanup ──
  // Alpha Protocol: Hunt not spent this turn is lost.
  for (const p of PLAYERS) if (s.players[p].huntBonus) s.players[p].huntBonus = 0;
  for (const tile of Object.values(s.tiles)) if (tile.state && tile.state.kind !== 'ignited' && tile.state.until <= t) delete tile.state;
  delete s.ashPending;
  for (const p of PLAYERS) s.players[p].lastPlaced = placed.filter((u) => u.owner === p).sort((a, b) => a.tile - b.tile).map((u) => u.defId);
  // Echo-Mimic reads the Modules landed on the latest turn that landed any (Echo-Mimic itself aside).
  for (const p of PLAYERS) { const l = s.players[p].lastPlaced!.filter((id) => id !== 'echo-mimic'); if (l.length) s.players[p].lastPlayed = l; }
  for (const u of Object.values(s.units)) {
    // FRACTURED clears once the Module is back to its printed Power (auras count); a spent temporary GLITCH is dropped.
    if (u.fractured && power(s, u) >= printedPower(u)) delete u.fractured;
    if (u.glitchUntil != null && u.glitchUntil <= t) delete u.glitchUntil;
  }
  for (const tile of Object.values(s.tiles)) if (tile.lockedOnTurn !== null && tile.lockedOnTurn <= t) tile.lockedOnTurn = null;
  if (t >= lastTurn(s)) {
    // Announce the Power-based passives that count at the final scan.
    const DERIVED: [string, string, string][] = [
      ['Adrenaline Bus', 'striker.finalBoost', 'Blades and Pulses surge'],
      ['Hardened Kernel', 'aegis.intact', 'untouched centre cross'],
      ['Visor Overcharge', 'zenith.focus', 'stored Charge'],
    ];
    for (const p of PLAYERS) for (const [label, clause, what] of DERIVED) {
      s.players[p].scanBoost = true;
      const amt = (u: Unit) => powerBreakdown(s, u).lines.filter((l) => l.label === label).reduce((a, l) => a + l.amount, 0);
      const got = unitsOf(s, p).filter((u) => amt(u) > 0).sort((a, b) => a.tile - b.tile);
      if (!got.length) continue;
      got.forEach(() => fired(p, clause));
      const total = got.reduce((a, u) => a + amt(u), 0);
      emit({ kind: 'passive', text: `${label}: ${what}, +${total} Power`, tiles: got.map((u) => u.tile), owner: p,
        detail: `${RIGS[s.players[p].rig].name}'s passive ${label} gives ${got.map((u) => `+${amt(u)} Power to ${unitName(u)} (tile ${u.tile})`).join(', ')} for the final scan.` });
    }
    let r = finalScan(s);
    // Temporal Buffer: once per match, a CHRONO-07 losing a close final scan on Power rewinds it to a tie.
    const loser = r.winner === 'draw' ? null : opponent(r.winner);
    const margin = Math.abs(r.scores.p1 - r.scores.p2);
    if (loser && hasPassive(s, loser, 'chrono.rewind') && !s.players[loser].rewindUsed && margin > 0 && margin <= REWIND_MARGIN) {
      s.players[loser].rewindUsed = true;
      tel.rewinds[loser]++;
      fired(loser, 'chrono.rewind');
      const stakesDown = s.stakes > 1;
      if (stakesDown) s.stakes = (s.stakes / 2) as Stakes;
      const tc = r.tiles;
      const winner = tc.p1 !== tc.p2 ? (tc.p1 > tc.p2 ? 'p1' : 'p2') : 'draw';
      r = { ...r, winner, stakes: s.stakes, overclock: overclockStakes(s), rewound: loser };
      const outcome = winner === 'draw' ? 'a draw' : winner === loser ? `a win on tiles (${tc[loser]}–${tc[opponent(loser)]})` : `still a loss on tiles (${tc[loser]}–${tc[opponent(loser)]})`;
      emit({ kind: 'rewind', text: `Temporal Buffer! ${does(loser, 'rewind')} the final scan`,
        tiles: TILES.filter((x) => s.tiles[x].unit && s.units[s.tiles[x].unit!].owner === loser), owner: loser,
        detail: `CHRONO-07's passive: ${loser === VIEW ? 'you were' : 'Rival was'} losing by only ${margin} Power, so the scan becomes a tie decided on tiles held: ${outcome}${stakesDown ? `. Stakes drop to ${s.stakes}x` : ''}.` });
    }
    s.phase = 'ended';
    s.result = r;
    emit({ kind: 'step', text: 'Final scan', tiles: [] });
  } else {
    // Visor Overcharge: unspent Bandwidth at the end of a turn becomes 1 Charge.
    for (const p of PLAYERS) {
      const ps = s.players[p];
      if (!hasPassive(s, p, 'zenith.bank') || unspent[p] <= 0 || (ps.charge ?? 0) >= MAX_CHARGE) continue;
      ps.charge = (ps.charge ?? 0) + 1;
      fired(p, 'zenith.bank');
      emit({ kind: 'passive', text: `Visor Overcharge: +1 Charge (${ps.charge}/${MAX_CHARGE})`, tiles: [], owner: p, badge: `⚡ +1 Charge · ${ps.charge}/${MAX_CHARGE}`,
        detail: `ZENITH-05's passive: ${p === VIEW ? 'you' : 'Rival'} left ${unspent[p]} Bandwidth unspent, so it becomes a Charge (${ps.charge} of ${MAX_CHARGE}). On the final turn each Charge held is +1 Power on the biggest Beam Module.` });
    }
    s.turn = t + 1;
    announceTemporal(s, emit, fired);
    refreshMarks(s.turn);
    const fluxDraw = s.turn === lastTurn(s) && !isOverclocked(s);
    // Final turn: the stakes double once more (not an Overclock; Flux-Capacitor ignores it).
    if (s.turn === lastTurn(s) && s.rules?.finalDouble !== false && !s.finalDoubled) {
      s.stakes = Math.min(MAX_STAKES, s.stakes * 2) as Stakes;
      s.finalDoubled = true;
      emit({ kind: 'info', text: `Final turn: stakes double to ${s.stakes}x`, tiles: [],
        detail: `The final turn has started, so the stakes double automatically to ${s.stakes}x. Aborting now still costs only ${s.stakes / 2}x.` });
    }
    for (const p of PLAYERS) {
      const ps = s.players[p];
      let extra = ps.extraDrawNext;
      if (fluxDraw) extra += unitsOf(s, p).filter((u) => ongoingOf(u, s) === 'flux').length;
      chainLink(s, p, emit);
      drawCards(s, p, 1 + extra);
      ps.extraDrawNext = 0;
      ps.bandwidth = Math.max(s.turn, RIGS[ps.rig].baseBandwidth) + ps.bonusBandwidthNext + bandwidthBonus(s);
      ps.bonusBandwidthNext = 0;
    }
    if (s.depth) s.priority = crownHolder(s);
  }
  return { state: s, events };
}

/**
 * CHRONO-07 Temporal Buffer: Time Modules that have just become linked (Turn 3+, a friendly neighbour) get their
 * +1 now, as their own event, so the Power visibly lands; ones no longer linked lose the flag quietly.
 */
function announceTemporal(s: MatchState, emit: (e: GameEvent) => void, fired: (p: PlayerId, c: string) => void) {
  for (const p of PLAYERS) {
    const now = unitsOf(s, p).filter((u) => temporalLinked(s, u)).sort((a, b) => a.tile - b.tile);
    for (const u of unitsOf(s, p)) if (u.tbLinked && !temporalLinked(s, u)) u.tbLinked = false;
    const fresh = now.filter((u) => !u.tbLinked);
    if (!fresh.length) continue;
    for (const u of fresh) { u.tbLinked = true; fired(p, 'chrono.timeLink'); }
    const names = fresh.map((u) => `${unitName(u)} (tile ${u.tile})`).join(', ');
    emit({ kind: 'passive', text: `Temporal Buffer: ${fresh.length > 1 ? `${fresh.length} Time Modules` : unitName(fresh[0])} +1`, tiles: fresh.map((u) => u.tile), owner: p,
      detail: `CHRONO-07's passive: from Turn 3, a Time Module next to a friendly Module gets +1 Power and its timers tick twice as fast. ${p === VIEW ? 'Your' : "Rival's"} ${names} ${fresh.length > 1 ? 'are' : 'is'} now linked: +1 Power each.` });
  }
}

/**
 * Chain-Link (every Rig): you have a Chain-Fuse started (one or two of its pieces in a line, the rest of
 * that line open) and a missing piece is in your deck but not in your hand → it moves to the top of the
 * deck, so this turn's normal draw is that piece. Same number of cards drawn; it only chooses which.
 * Lines with two pieces down come first.
 */
export function findChainLink(s: MatchState, p: PlayerId): { fuseId: string; piece: string; line: [TileId, TileId, TileId]; open: TileId[]; have: number } | null {
  const ps = s.players[p];
  let best: { fuseId: string; piece: string; line: [TileId, TileId, TileId]; open: TileId[]; have: number } | null = null;
  for (const line of FUSE_SHAPES) {
    const open: TileId[] = [];
    let bad = false;
    const mine: string[] = [];
    for (const t of line) {
      const u = unitAt(s, t);
      if (!u) { if (isLocked(s, t)) bad = true; else open.push(t); }
      else if (u.owner === p && u.kind === 'module' && !u.echoed && !u.echoOf) mine.push(u.defId);
      else bad = true;
    }
    if (bad || !open.length || !mine.length || (best && best.have >= mine.length)) continue;
    for (const f of FUSES) {
      if (!fuseFits(f, line)) continue;
      const left = [...f.pieces] as string[];
      if (!mine.every((m) => { const i = left.indexOf(m); if (i < 0) return false; left.splice(i, 1); return true; })) continue;
      // Pieces still needed that are not in hand; draw one if it is in the deck.
      const piece = left.find((x) => !ps.hand.some((c) => c.defId === x) && ps.deck.some((c) => c.defId === x));
      if (!piece) continue;
      best = { fuseId: f.id, piece, line, open, have: mine.length };
      break;
    }
  }
  return best;
}

function chainLink(s: MatchState, p: PlayerId, emit: (e: GameEvent) => void) {
  const ps = s.players[p];
  if (ps.hand.length >= handLimit(s, p)) return;
  const l = findChainLink(s, p);
  if (!l) return;
  const i = ps.deck.findIndex((c) => c.defId === l.piece);
  ps.deck.unshift(ps.deck.splice(i, 1)[0]);
  const tel = s.telemetry!;
  (tel.links ??= { p1: 0, p2: 0 })[p]++;
  emit({ kind: 'info', text: `Chain-Link: ${p === VIEW ? 'you draw' : 'Rival draws'} ${p === VIEW ? moduleDef(l.piece).name : 'the last piece'}`, tiles: [...l.line], owner: p,
    detail: `${p === VIEW ? 'You have' : 'Rival has'} ${l.have === 2 ? 'two pieces' : 'a piece'} of ${fuseDef(l.fuseId).name} on tiles ${l.line.join('-')} with room for the rest, so this turn's draw is a missing piece${p === VIEW ? `, ${moduleDef(l.piece).name}` : ''}. Fill the line with all three pieces to Chain-Fuse.` });
}

/** Event kinds that one card does to another: these carry the attacker's tile in `from`. */
const HIT_KINDS = new Set<GameEvent['kind']>(['buff', 'debuff', 'destroy', 'blocked', 'stasis', 'lock', 'disable', 'purge', 'echo']);

function finalScan(s: MatchState): MatchResult {
  const sc = scores(s), tc = tileCounts(s);
  const winner: PlayerId | 'draw' = sc.p1 !== sc.p2 ? (sc.p1 > sc.p2 ? 'p1' : 'p2') : tc.p1 !== tc.p2 ? (tc.p1 > tc.p2 ? 'p1' : 'p2') : 'draw';
  return { winner, reason: 'score', scores: sc, tiles: tc, stakes: s.stakes, overclock: overclockStakes(s) };
}

/**
 * Volt-Step's swap partner when the player named none: the swap that lines up PHANTOM-WOLF first, then one that leaves
 * Volt-Step ISOLATED, then a fuse piece, then the lowest tile.
 */
function pickSwap(s: MatchState, u: Unit, pool: Unit[]): Unit {
  const f = FUSES.find((x) => x.onFuse === 'phantom')!;
  const score = (x: Unit) => {
    const ta = u.tile, tb = x.tile;
    s.tiles[ta].unit = x.uid; s.tiles[tb].unit = u.uid; u.tile = tb; x.tile = ta;
    const ready = FUSE_SHAPES.some((line) => fuseFits(f, line) && [...line.map((tt) => unitAt(s, tt))].every((y) => y && y.owner === u.owner && y.kind === 'module' && !inStasis(s, y))
      && line.map((tt) => unitAt(s, tt)!.defId).sort().join() === [...f.pieces].sort().join());
    const v = (ready ? 100 : 0) + (isIsolated(s, u) ? 4 : 0) + ((f.pieces as readonly string[]).includes(x.defId) ? 1 : 0);
    s.tiles[ta].unit = u.uid; s.tiles[tb].unit = x.uid; u.tile = ta; x.tile = tb;
    return v;
  };
  return pool.map((x) => ({ x, v: score(x) })).sort((a, b) => b.v - a.v || a.x.tile - b.x.tile)[0].x;
}

/** Remove a unit from the board; Modules go to the discard pile (fused units vanish). Pass `gone` to record a destruction. */
function removeUnit(s: MatchState, u: Unit, gone: Unit[] | null) {
  s.tiles[u.tile].unit = null;
  delete s.units[u.uid];
  if (s.queue) s.queue = s.queue.filter((q) => q.unit !== u.uid);
  if (u.kind === 'module') s.players[u.owner].discard.push({ uid: `d${u.uid}`, defId: u.defId });
  // Relay-Anchor destroyed: its tile becomes Overcharged until the end of next turn.
  if (gone && s.depth && u.defId === 'relay-anchor') s.tiles[u.tile].state = { kind: 'overcharged', until: s.turn + 1, by: 'Relay-Anchor' };
  gone?.push(u);
}

/**
 * Thermal-Conduit: another effect (not a Thermal-Conduit, so two can never feed each other) put a tile state on its
 * tile → Overcharge an empty tile next to it, the lowest-numbered one with no state (the next Module placed there gets
 * +1). Once per Conduit per turn. Returns the tile it Overcharged.
 */
export function conduitFire(s: MatchState, x: TileId, by: string, emit: (e: GameEvent) => void): TileId | null {
  const c = unitAt(s, x);
  if (!c || by === 'Thermal-Conduit' || ongoingOf(c, s) !== 'conduit' || c.conduitTurn === s.turn) return null;
  const dest = emptyAdjacent(s, x).filter((y) => !s.tiles[y].state).sort((a, b) => a - b)[0];
  if (dest == null) return null;
  c.conduitTurn = s.turn;
  s.tiles[dest].state = { kind: 'overcharged', until: s.turn + 1, by: 'Thermal-Conduit' };
  emit({ kind: 'tile', text: `Thermal-Conduit: tile ${dest} Overcharged`, tiles: [x, dest], owner: c.owner, from: x,
    detail: `${by} changed the tile under ${c.owner === VIEW ? 'your' : "Rival's"} Thermal-Conduit (tile ${x}), so it routes the energy next door: tile ${dest} is Overcharged (the next Module placed there gets +1). Once per turn.` });
  return dest;
}

/** Slide or jump a unit to an empty tile (its timers follow it). */
function moveUnit(s: MatchState, u: Unit, to: TileId) {
  s.tiles[u.tile].unit = null;
  for (const q of s.queue ?? []) if (q.unit === u.uid) q.tile = to;
  u.tile = to;
  s.tiles[to].unit = u.uid;
}

/** UNINSTALL: off the grid for good, into the owner's scrap heap. */
function scrap(s: MatchState, u: Unit) {
  s.tiles[u.tile].unit = null;
  delete s.units[u.uid];
  if (s.queue) s.queue = s.queue.filter((q) => q.unit !== u.uid);
  (s.players[u.owner].scrapHeap ??= []).push({ uid: `s${u.uid}`, defId: u.defId, via: 'uninstall', turn: s.turn });
  s.ashPending = (s.ashPending ?? 0) + 1;
}

/** Units at ≤0 power (ignoring ongoing debuffs) are destroyed unless protected. Armed Hourglass-Mines are Traps and stay. */
function destroyCheck(s: MatchState, emit: (e: GameEvent) => void, gone: Unit[]) {
  const doomed = Object.values(s.units)
    .filter((u) => !(u.defId === 'hourglass-mine' && !u.ongoingDisabled))
    // Armed traps and Dead-Packet (junk data) are never destroyed for low Power.
    .filter((u) => !isArmedTrap(u) && u.defId !== 'dead-packet')
    .filter((u) => powerBreakdown(s, u, { ignoreOngoingNegatives: true }).total <= 0)
    .sort((a, b) => a.tile - b.tile);
  for (const u of doomed) {
    if (isIndestructible(s, u)) continue;
    removeUnit(s, u, gone);
    if (u.kind === 'module') s.ashPending = (s.ashPending ?? 0) + 1; // Ash-Harvester: destroyed at 0 Power
    emit({ kind: 'destroy', text: `${cap(whose(u))} is destroyed`, tiles: [u.tile], owner: u.owner, detail: `${cap(at(u))} fell to 0 Power or below and is removed from the grid.${s.tiles[u.tile].state?.by === 'Relay-Anchor' ? ` Its tile is now Overcharged: the next Module placed there gets +1.` : ''}` });
  }
}

