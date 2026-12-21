// ─── Turn resolution ──────────────────────────────────────────────────────────
// 1) Placement & collisions → 2) On-Reveal → 3) Chain-Fuse → 4) Ongoing (derived)
// → 5) Cleanup (locks expire, draw, bandwidth). Pure: takes a state, returns a new one.
import { emptyAdjacent, enemyNeighbours, mirrorTile, opponent, unitAt, unitsOf } from './board';
import { FUSES, fuseDef, moduleDef } from './content';
import { isIndestructible, isUndebuffable, power, powerBreakdown, scores, tileCounts, unitCost, unitName } from './power';
import { rollInt } from './rng';
import type { GameEvent, MatchState, Play, PlayerId, TileId, Unit } from './types';
import { LINES, MAX_TURNS } from './types';
import { drawCards } from './match';

export interface Resolution { state: MatchState; events: GameEvent[] }

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const who = (p: PlayerId) => (p === 'p1' ? 'You' : 'Rival');

export function resolveTurn(input: MatchState, plays: Record<PlayerId, Play[]>, opts: { frames?: boolean } = {}): Resolution {
  const s = clone(input);
  const events: GameEvent[] = [];
  const emit = (e: GameEvent) => {
    if (opts.frames !== false) e.frame = { units: clone(s.units), tiles: clone(s.tiles) };
    events.push(e);
  };
  const t = s.turn;

  // ── 1. Placement & collisions ──
  emit({ kind: 'step', text: 'Reveal', tiles: [] });
  const byTile = new Map<TileId, { p: PlayerId; play: Play }[]>();
  for (const p of ['p1', 'p2'] as PlayerId[]) {
    for (const play of plays[p]) {
      const idx = s.players[p].hand.findIndex((c) => c.uid === play.cardUid);
      if (idx < 0) continue;
      s.players[p].hand.splice(idx, 1);
      // card stays "in flight"; re-added on bounce
      const list = byTile.get(play.tile) ?? [];
      list.push({ p, play });
      byTile.set(play.tile, list);
    }
  }
  const cardDef = (p: PlayerId, play: Play) => moduleDef(findCardDef(input, p, play.cardUid));
  const placed: Unit[] = [];
  const targets = new Map<string, TileId | undefined>();
  const place = (p: PlayerId, play: Play) => {
    const uid = `u${++s.uidCounter}`;
    const u: Unit = { uid, defId: cardDef(p, play).id, kind: 'module', owner: p, tile: play.tile, placedTurn: t, permMods: [], ongoingDisabled: false };
    s.units[uid] = u;
    s.tiles[play.tile].unit = uid;
    placed.push(u);
    targets.set(uid, play.target);
  };
  const bounce = (p: PlayerId, play: Play) => {
    s.players[p].hand.push({ uid: play.cardUid, defId: cardDef(p, play).id });
    s.players[p].bonusBandwidthNext += cardDef(p, play).cost;
  };
  for (const tile of [...byTile.keys()].sort((a, b) => a - b)) {
    const list = byTile.get(tile)!;
    if (list.length === 1) {
      place(list[0].p, list[0].play);
      emit({ kind: 'place', text: `${who(list[0].p)}: ${cardDef(list[0].p, list[0].play).name}`, tiles: [tile], owner: list[0].p });
      continue;
    }
    const [a, b] = list;
    const ca = cardDef(a.p, a.play), cb = cardDef(b.p, b.play);
    if (ca.cost === cb.cost) {
      bounce(a.p, a.play); bounce(b.p, b.play);
      emit({ kind: 'collide', text: `Collision on tile ${tile}: ${ca.name} vs ${cb.name}. Equal cost, both bounce`, tiles: [tile] });
    } else {
      const [win, lose] = ca.cost > cb.cost ? [a, b] : [b, a];
      place(win.p, win.play);
      bounce(lose.p, lose.play);
      emit({ kind: 'collide', text: `Collision on tile ${tile}: ${cardDef(win.p, win.play).name} wins, ${cardDef(lose.p, lose.play).name} bounces`, tiles: [tile], owner: win.p });
    }
  }

  // ── 2. On-Reveal (cheapest first, then lowest tile) ──
  const applyDelta = (target: Unit, amount: number, source: string): boolean => {
    if (amount < 0 && isUndebuffable(s, target)) {
      emit({ kind: 'blocked', text: `${unitName(target)} is shielded from ${source}`, tiles: [target.tile], owner: target.owner });
      return false;
    }
    target.permMods.push({ amount, source });
    emit({ kind: amount < 0 ? 'debuff' : 'buff', text: `${source}: ${unitName(target)} ${amount > 0 ? '+' : ''}${amount}`, tiles: [target.tile], owner: target.owner });
    return true;
  };
  const reveals = placed
    .filter((u) => moduleDef(u.defId).onReveal)
    .sort((a, b) => unitCost(a) - unitCost(b) || a.tile - b.tile);
  if (reveals.length) emit({ kind: 'step', text: 'On-Reveal', tiles: [] });
  for (const u of reveals) {
    if (!s.units[u.uid]) continue;
    const name = unitName(u);
    const p = s.players[u.owner];
    switch (moduleDef(u.defId).onReveal) {
      case 'arc':
        for (const e of enemyNeighbours(s, u)) applyDelta(e, -1, name);
        break;
      case 'cryo': {
        const want = targets.get(u.uid);
        const empty = emptyAdjacent(s, u.tile);
        const tile = want && empty.includes(want) ? want : empty.length ? empty[rollInt(s, empty.length)] : null;
        if (tile) {
          s.tiles[tile].lockedOnTurn = t + 1;
          emit({ kind: 'lock', text: `${name} freezes tile ${tile} for next turn`, tiles: [tile], owner: u.owner });
        }
        break;
      }
      case 'drain': {
        const foes = enemyNeighbours(s, u).sort((a, b) => power(s, b) - power(s, a) || a.tile - b.tile);
        if (foes[0] && applyDelta(foes[0], -2, name)) applyDelta(u, 2, name);
        break;
      }
      case 'scout':
        p.extraDrawNext++;
        emit({ kind: 'info', text: `${name}: +1 draw next turn`, tiles: [u.tile], owner: u.owner });
        break;
      case 'virus': {
        const pool = unitsOf(s, opponent(u.owner)).filter((e) => !isUndebuffable(s, e)).sort((a, b) => a.tile - b.tile);
        if (pool.length) applyDelta(pool[rollInt(s, pool.length)], -2, name);
        break;
      }
      case 'ocmod':
        p.bonusBandwidthNext++;
        emit({ kind: 'info', text: `${name}: +1 Bandwidth next turn`, tiles: [u.tile], owner: u.owner });
        break;
      case 'emp':
        for (const e of enemyNeighbours(s, u)) {
          if (e.kind === 'module' && moduleDef(e.defId).ongoing && !e.ongoingDisabled) {
            e.ongoingDisabled = true;
            emit({ kind: 'disable', text: `${name} shuts down ${unitName(e)}'s Ongoing effect`, tiles: [e.tile], owner: e.owner });
          }
        }
        break;
      case 'laser': {
        const mt = mirrorTile(u.tile);
        const target = mt ? unitAt(s, mt) : null;
        if (target && target.owner !== u.owner) applyDelta(target, -2, name);
        break;
      }
    }
  }
  destroyCheck(s, emit);

  // ── 3. Chain-Fuses (snapshot: find all, place all, then fire all) ──
  const fusions: { p: PlayerId; fuseId: string; line: [TileId, TileId, TileId] }[] = [];
  for (const p of ['p1', 'p2'] as PlayerId[]) {
    const used = new Set<string>();
    for (const line of LINES) {
      const us = line.map((tt) => unitAt(s, tt));
      if (us.some((x) => !x || x.owner !== p || x.kind !== 'module' || used.has(x.uid))) continue;
      const ids = us.map((x) => x!.defId).sort().join();
      const f = FUSES.find((fd) => [...fd.pieces].sort().join() === ids);
      if (!f) continue;
      us.forEach((x) => used.add(x!.uid));
      fusions.push({ p, fuseId: f.id, line });
    }
  }
  const fused: Unit[] = [];
  if (fusions.length) emit({ kind: 'step', text: 'Chain-Fuse!', tiles: [] });
  for (const fz of fusions) {
    for (const tt of fz.line) {
      const old = unitAt(s, tt)!;
      removeUnit(s, old);
    }
    const mid = fz.line[1];
    const uid = `u${++s.uidCounter}`;
    const fu: Unit = { uid, defId: fz.fuseId, kind: 'fuse', owner: fz.p, tile: mid, placedTurn: t, permMods: [], ongoingDisabled: false };
    s.units[uid] = fu;
    s.tiles[mid].unit = uid;
    fused.push(fu);
    emit({ kind: 'fuse', text: `${who(fz.p)} fuse ${fuseDef(fz.fuseId).name}!`, tiles: [...fz.line], owner: fz.p });
  }
  // Resolve On-Fuse targets from a snapshot taken after all fusions land
  const fuseActions: (() => void)[] = [];
  for (const fu of fused) {
    const fd = fuseDef(fu.defId);
    if (fd.onFuse === 'omni') {
      const victims = enemyNeighbours(s, fu).filter((e) => power(s, e) <= 3);
      fuseActions.push(() => {
        for (const v of victims) {
          if (!s.units[v.uid]) continue;
          if (isIndestructible(s, v)) emit({ kind: 'blocked', text: `${unitName(v)} survives OMNI-BLADE`, tiles: [v.tile], owner: v.owner });
          else { removeUnit(s, v); emit({ kind: 'destroy', text: `OMNI-BLADE shreds ${unitName(v)}`, tiles: [v.tile], owner: v.owner }); }
        }
      });
    } else if (fd.onFuse === 'zero') {
      const victims = unitsOf(s, opponent(fu.owner));
      fuseActions.push(() => victims.forEach((v) => s.units[v.uid] && applyDelta(v, -2, 'ZERO-KELVIN')));
    }
  }
  fuseActions.forEach((f) => f());
  if (fused.length) destroyCheck(s, emit);

  // ── 5. Cleanup ──
  for (const tile of Object.values(s.tiles)) if (tile.lockedOnTurn !== null && tile.lockedOnTurn <= t) tile.lockedOnTurn = null;
  if (t >= MAX_TURNS) {
    const sc = scores(s), tc = tileCounts(s);
    const winner: PlayerId | 'draw' = sc.p1 !== sc.p2 ? (sc.p1 > sc.p2 ? 'p1' : 'p2') : tc.p1 !== tc.p2 ? (tc.p1 > tc.p2 ? 'p1' : 'p2') : 'draw';
    s.phase = 'ended';
    s.result = { winner, reason: 'score', scores: sc, tiles: tc, stakes: s.stakes };
    emit({ kind: 'step', text: 'Final scan', tiles: [] });
  } else {
    s.turn = t + 1;
    for (const p of ['p1', 'p2'] as PlayerId[]) {
      const ps = s.players[p];
      drawCards(s, p, 1 + ps.extraDrawNext);
      ps.extraDrawNext = 0;
      ps.bandwidth = s.turn + ps.bonusBandwidthNext;
      ps.bonusBandwidthNext = 0;
    }
  }
  return { state: s, events };
}

function findCardDef(s: MatchState, p: PlayerId, cardUid: string) {
  const c = s.players[p].hand.find((x) => x.uid === cardUid);
  if (!c) throw new Error(`Card ${cardUid} not in ${p}'s hand`);
  return c.defId;
}

/** Remove a unit from the board; Modules go to the discard pile (fused units vanish). */
function removeUnit(s: MatchState, u: Unit) {
  s.tiles[u.tile].unit = null;
  delete s.units[u.uid];
  if (u.kind === 'module') s.players[u.owner].discard.push({ uid: `d${u.uid}`, defId: u.defId });
}

/** Units at ≤0 power (ignoring ongoing debuffs) are destroyed unless protected. */
function destroyCheck(s: MatchState, emit: (e: GameEvent) => void) {
  const doomed = Object.values(s.units)
    .filter((u) => powerBreakdown(s, u, { ignoreOngoingNegatives: true }).total <= 0)
    .sort((a, b) => a.tile - b.tile);
  for (const u of doomed) {
    if (isIndestructible(s, u)) continue;
    removeUnit(s, u);
    emit({ kind: 'destroy', text: `${unitName(u)} is destroyed`, tiles: [u.tile], owner: u.owner });
  }
}

