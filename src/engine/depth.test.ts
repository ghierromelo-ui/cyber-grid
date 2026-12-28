// Unrestricted deckbuilding, the 12 v2 Neutral Modules and the Depth Engine (tile states, priority, Scrap Heap).
import { describe, expect, it } from 'vitest';
import {
  BOUNCE_HAND_LIMIT, COLLECTIBLE, NEUTRAL_IDS, PRESETS, RIGS, buildReplay, cardCost, createMatch, crownHolder, firstToResolve, flushCard,
  moduleDef, neutralSlots, newReplayLog, normalizeNeutrals, power, resolveTurn, unitAt, validateLoadout,
  type GameEvent, type MatchState, type PlayerId, type RigId, type TileId,
} from './index';
import { neutralExport } from './neutralExport';
import neutralJson from '../../schemas/neutral_modules_v1.json';

const fresh = (r1: RigId = 'striker', r2: RigId = 'striker', depth = true) => {
  const s = createMatch(7, { rig: r1, neutrals: PRESETS[r1] }, { rig: r2, neutrals: PRESETS[r2] }, undefined, undefined, false, { depth });
  s.players.p1.hand = []; s.players.p2.hand = [];
  s.players.p1.bandwidth = 10; s.players.p2.bandwidth = 10;
  return s;
};
let n = 0;
const put = (s: MatchState, p: PlayerId, defId: string, tile: TileId, placedTurn = 0) => {
  const uid = `t${++n}`;
  s.units[uid] = { uid, defId, kind: 'module', owner: p, tile, placedTurn, permMods: [], ongoingDisabled: false };
  s.tiles[tile].unit = uid;
  return s.units[uid];
};
const give = (s: MatchState, p: PlayerId, defId: string) => { const uid = `h${++n}`; s.players[p].hand.push({ uid, defId }); return uid; };
const run = (s: MatchState, p1: [string, TileId, TileId?][] = [], p2: [string, TileId, TileId?][] = [], purge?: Partial<Record<PlayerId, TileId>>) =>
  resolveTurn(s, {
    p1: p1.map(([d, tile, target]) => ({ cardUid: give(s, 'p1', d), tile, ...(target ? { target } : {}) })),
    p2: p2.map(([d, tile, target]) => ({ cardUid: give(s, 'p2', d), tile, ...(target ? { target } : {}) })),
  }, { purge });
const pw = (s: MatchState, t: TileId) => power(s, unitAt(s, t)!);
const NEW = ['prism-splitter', 'ghost-buffer', 'dead-packet', 'idle-dynamo', 'phase-shifter', 'scrap-siphon',
  'overclock-decoy', 'clock-anchor', 'shield-capacitor', 'relay-anchor', 'parity-core', 'corner-node'];

describe('unrestricted deckbuilding', () => {
  it('schemas/neutral_modules_v1.json matches the engine (run npm run neutral-json after changes)', () => {
    expect(neutralJson).toEqual(JSON.parse(JSON.stringify(neutralExport())));
    expect(neutralExport().neutralModules.map((m) => m.id)).toEqual(NEW);
  });
  it('the 12 v2 neutrals exist with their printed stats', () => {
    const stats = NEW.map((id) => [moduleDef(id).cost, moduleDef(id).power]);
    expect(stats).toEqual([[2, 1], [2, 2], [1, -1], [2, 1], [1, 2], [2, 2], [1, 0], [2, 2], [2, 1], [1, 1], [3, 2], [1, 1]]);
    for (const id of NEW) { expect(moduleDef(id).rig).toBeNull(); expect(NEUTRAL_IDS).toContain(id); }
  });
  it('one copy of every card, and any Rig can slot any neutral', () => {
    for (const m of COLLECTIBLE) expect(m.copyCap).toBe(1);
    for (const rig of Object.keys(RIGS) as RigId[]) {
      const neutrals = [...NEW, ...NEUTRAL_IDS].filter((x, i, a) => a.indexOf(x) === i).slice(0, neutralSlots(rig));
      expect(validateLoadout({ rig, neutrals }), rig).toBeNull();
      expect(validateLoadout({ rig, neutrals: PRESETS[rig] }), rig).toBeNull();
    }
  });
  it('old decks with two copies are cut to one and refilled from the preset', () => {
    const out = normalizeNeutrals('striker', ['pulse-2', 'pulse-2', 'pulse-3', 'pulse-3', 'giga-core'], PRESETS.striker);
    expect(out).toHaveLength(neutralSlots('striker'));
    expect(new Set(out).size).toBe(out.length);
    expect(validateLoadout({ rig: 'striker', neutrals: out })).toBeNull();
  });
});

describe('Prism-Splitter', () => {
  it('splits Visor-Shot into the perpendicular line at half damage (at least 1)', () => {
    const s = fresh('zenith');
    put(s, 'p1', 'prism-splitter', 2);
    put(s, 'p2', 'pulse-2', 3); put(s, 'p2', 'pulse-3', 8);
    const r = run(s, [['visor-shot', 1]]).state;
    expect(pw(r, 3)).toBe(3);
    expect(pw(r, 8)).toBe(5);
  });
  it('splits Crimson-Beam: every enemy on the crossing line takes half', () => {
    const s = fresh('zenith');
    put(s, 'p1', 'prism-splitter', 4);
    put(s, 'p2', 'pulse-3', 7); put(s, 'p2', 'pulse-2', 5); put(s, 'p2', 'pulse-2', 6);
    const r = run(s, [['crimson-beam', 1]]).state;
    expect(pw(r, 7)).toBe(4);
    expect([pw(r, 5), pw(r, 6)]).toEqual([3, 3]);
  });
  it('splits Laser-Turret at the centre and ZENITH-RAY along its lines', () => {
    const s = fresh('zenith');
    put(s, 'p1', 'prism-splitter', 5);
    put(s, 'p2', 'pulse-2', 6); put(s, 'p2', 'pulse-3', 2);
    const r = run(s, [['laser-turret', 4]]).state;
    expect(pw(r, 6)).toBe(2);
    expect(pw(r, 2)).toBe(5);

    const z = fresh('zenith', 'striker');
    put(z, 'p1', 'visor-shot', 1, 0); put(z, 'p1', 'arm-cannon', 2, 0); put(z, 'p1', 'prism-splitter', 5);
    put(z, 'p2', 'pulse-3', 4);
    const res = run(z, [['crimson-beam', 3]]);
    expect(res.events.some((e) => e.kind === 'fuse')).toBe(true);
    expect(res.events.some((e) => e.text.startsWith('Prism-Splitter splits ZENITH-RAY'))).toBe(true);
    expect(pw(res.state, 4)).toBe(5);
  });
  it('2 Prism-Splitters on one grid: each bends once per beam, so the beam ends', () => {
    const s = fresh('zenith');
    put(s, 'p1', 'prism-splitter', 2); put(s, 'p1', 'prism-splitter', 5);
    put(s, 'p2', 'pulse-2', 6); put(s, 'p2', 'prism-splitter', 8);
    const ev = run(s, [['visor-shot', 1]]).events;
    const splits = ev.filter((e) => e.text.startsWith('Prism-Splitter'));
    expect(splits.length).toBe(2);
    expect(splits.length).toBeLessThanOrEqual(3);
  });
  it("only its owner's Beams split", () => {
    const s = fresh('zenith');
    put(s, 'p2', 'prism-splitter', 2); put(s, 'p2', 'pulse-3', 8);
    const ev = run(s, [['visor-shot', 1]]).events;
    expect(ev.some((e) => e.text.startsWith('Prism-Splitter'))).toBe(false);
  });
});

describe('Ghost-Buffer', () => {
  it('ZENITH-05 bounce-charge loop: Capacitor-Belt comes back at cost 1 (never below), Charges stop at 3', () => {
    const s = fresh('zenith');
    put(s, 'p1', 'capacitor-belt', 1);
    let r = run(s, [['ghost-buffer', 4]]).state;
    const belt = r.players.p1.hand.find((c) => c.defId === 'capacitor-belt')!;
    expect(belt).toBeTruthy();
    expect(cardCost(r, belt)).toBe(1);
    expect(unitAt(r, 1)).toBeNull();
    r.players.p1.charge = 3; r.players.p1.bandwidth = 1;
    r = resolveTurn(r, { p1: [{ cardUid: belt.uid, tile: 1 }], p2: [] }).state;
    expect(r.players.p1.charge).toBe(3);
  });
  it('the bounced card costs 1 less next turn only', () => {
    const s = fresh();
    put(s, 'p1', 'pulse-3', 2);
    const r = run(s, [['ghost-buffer', 8]]).state;
    const c = r.players.p1.hand.find((x) => x.defId === 'pulse-3')!;
    expect(cardCost(r, c)).toBe(2);
    expect(cardCost({ turn: r.turn + 1 }, c)).toBe(3);
  });
  it('ignores Stasis and immovable Modules, and fizzles on a full hand', () => {
    const s = fresh();
    const lock = put(s, 'p1', 'pulse-3', 1); lock.stasisUntil = 5;
    put(s, 'p1', 'firewall-wall', 7);
    const r = run(s, [['ghost-buffer', 4]]).state;
    expect(unitAt(r, 1)?.defId).toBe('pulse-3');
    expect(unitAt(r, 7)?.defId).toBe('firewall-wall');

    const f = fresh();
    put(f, 'p1', 'pulse-3', 1);
    for (let i = 0; i < BOUNCE_HAND_LIMIT; i++) give(f, 'p1', 'pulse-1');
    const res = run(f, [['ghost-buffer', 4]]);
    expect(unitAt(res.state, 1)?.defId).toBe('pulse-3');
    expect(res.events.some((e) => e.text.includes('fizzles'))).toBe(true);
  });
});

describe('Dead-Packet', () => {
  it('jumps to an empty mirrored tile and stays there at -1 (never destroyed for low Power)', () => {
    const s = fresh();
    const r = run(s, [['dead-packet', 1]]).state;
    expect(unitAt(r, 1)).toBeNull();
    expect(unitAt(r, 9)?.defId).toBe('dead-packet');
    expect(pw(r, 9)).toBe(-1);
    const r2 = resolveTurn(r, { p1: [], p2: [] }).state;
    expect(unitAt(r2, 9)?.defId).toBe('dead-packet');
  });
  it('mirrored tile occupied: stays on the caster tile at 0', () => {
    const s = fresh();
    put(s, 'p2', 'pulse-1', 9);
    const r = run(s, [['dead-packet', 1]]).state;
    expect(unitAt(r, 1)?.defId).toBe('dead-packet');
    expect(pw(r, 1)).toBe(0);
  });
  it('mirrored tile frozen or held by a Stasis-locked Module: stays at 0; the centre has no mirror', () => {
    const s = fresh();
    s.tiles[9].lockedOnTurn = 2;
    const r = run(s, [['dead-packet', 1]]).state;
    expect(pw(r, 1)).toBe(0);
    const st = fresh();
    put(st, 'p2', 'pulse-2', 8).stasisUntil = 3;
    expect(pw(run(st, [['dead-packet', 2]]).state, 2)).toBe(0);
    const c = fresh();
    expect(pw(run(c, [['dead-packet', 5]]).state, 5)).toBe(0);
  });
});

describe('Idle-Dynamo', () => {
  it('+2 at the end of a turn with Bandwidth left, at most +4; spending it all gives nothing', () => {
    const s = fresh();
    s.players.p1.bandwidth = 3;
    let r = run(s, [['idle-dynamo', 1]]).state;
    expect(pw(r, 1)).toBe(3);
    r.players.p1.bandwidth = 0;
    r = resolveTurn(r, { p1: [], p2: [] }).state;
    expect(pw(r, 1)).toBe(3);
    for (let i = 0; i < 3; i++) { r.players.p1.bandwidth = 2; r = resolveTurn(r, { p1: [], p2: [] }).state; }
    expect(pw(r, 1)).toBe(5);
  });
  it('ZENITH-05: Idle-Dynamo and Visor Overcharge both read the same unspent Bandwidth', () => {
    const s = fresh('zenith');
    s.players.p1.bandwidth = 3;
    const r = run(s, [['idle-dynamo', 1]]).state;
    expect(pw(r, 1)).toBe(3);
    expect(r.players.p1.charge).toBe(1);
  });
});

describe('Phase-Shifter', () => {
  it('slides toward a friendly play in its row and gets +1, once per turn, at most +3', () => {
    const s = fresh();
    put(s, 'p1', 'phase-shifter', 1);
    let r = run(s, [['pulse-1', 3], ['pulse-2', 6]]).state;
    expect(unitAt(r, 2)?.defId).toBe('phase-shifter');
    expect(pw(r, 2)).toBe(3);
    r = run(r, [['pulse-1', 1]]).state; // blocked by its own neighbour? tile 1 is the play itself: no slide
    expect(pw(r, 2)).toBe(4);
    r = run(r, [['pulse-3', 9]]).state; // not its row
    expect(pw(r, 2)).toBe(4);
    r.tiles[3].unit = null; for (const u of Object.values(r.units)) if (u.tile === 3) delete r.units[u.uid];
    r = run(r, [['pulse-2', 3]]).state;
    r = run(r, [['pulse-1', 4]]).state;
    const ph = Object.values(r.units).find((u) => u.defId === 'phase-shifter')!;
    expect(power(r, ph)).toBe(5);
  });
  it('SALVAGE-04: an UNINSTALL in its row pulls it into the freed tile', () => {
    const s = fresh('salvage');
    put(s, 'p1', 'phase-shifter', 4); put(s, 'p1', 'pulse-1', 5);
    const r = run(s, [], [], { p1: 5 }).state;
    expect(unitAt(r, 5)?.defId).toBe('phase-shifter');
  });
  it('a Phase-Shifter in Stasis does nothing', () => {
    const s = fresh();
    put(s, 'p1', 'phase-shifter', 1).stasisUntil = 3;
    const r = run(s, [['pulse-1', 3]]).state;
    expect(unitAt(r, 1)?.defId).toBe('phase-shifter');
  });
});

describe('Scrap-Siphon and the Scrap Heap', () => {
  it('the Scrap Heap logs FLUSH and UNINSTALL in order', () => {
    let s = fresh('salvage');
    const c = give(s, 'p1', 'virus-bug');
    s = flushCard(s, 'p1', c);
    put(s, 'p1', 'pulse-1', 5);
    s = run(s, [], [], { p1: 5 }).state;
    expect(s.players.p1.scrapHeap!.map((x) => [x.defId, x.via])).toEqual([['virus-bug', 'flush'], ['pulse-1', 'uninstall']]);
  });
  it('copies the newest On-Reveal in the heap, skips Scrap-Siphon and Phase-Echo, once per match', () => {
    const s = fresh();
    s.players.p1.scrapHeap = [{ uid: 'a', defId: 'corner-node' }, { uid: 'b', defId: 'phase-echo' }, { uid: 'c', defId: 'scrap-siphon' }, { uid: 'd', defId: 'pulse-3' }];
    const res = run(s, [['scrap-siphon', 1]]);
    expect(res.events.some((e) => e.text === 'Scrap-Siphon copies Corner-Node')).toBe(true);
    expect(pw(res.state, 1)).toBe(4); // Corner-Node's +2 on a corner
    const again = run(res.state, [['scrap-siphon', 3]]);
    expect(again.events.some((e) => e.text.includes('already used'))).toBe(true);
    expect(pw(again.state, 3)).toBe(2);
  });
});

describe('Overclock-Decoy', () => {
  it('lands face-down: the Rival sees only a face-down Module', () => {
    const s = fresh();
    const res = run(s, [], [['overclock-decoy', 3]]);
    const place = res.events.find((e) => e.kind === 'place')!;
    expect(place.text).toBe('Rival plays a face-down Module on tile 3');
    expect(unitAt(res.state, 3)!.faceDown).toBe(true);
  });
  it('an enemy attack on its line springs it: -3 to the attacker, and the Decoy is spent', () => {
    const s = fresh('zenith');
    put(s, 'p2', 'pulse-2', 2);
    const d = put(s, 'p2', 'overclock-decoy', 3, 0); d.faceDown = true; d.trapUntil = 2;
    const res = run(s, [['visor-shot', 1]]);
    expect(res.events.some((e) => e.text === 'Overclock-Decoy springs!')).toBe(true);
    expect(unitAt(res.state, 3)).toBeNull();
    expect(unitAt(res.state, 1)).toBeNull(); // Visor-Shot 2 - 3 → destroyed
    expect(pw(res.state, 2)).toBe(3);
  });
  it('a hit aimed at the Decoy itself is cancelled', () => {
    const s = fresh('zenith');
    const d = put(s, 'p2', 'overclock-decoy', 7, 0); d.faceDown = true; d.trapUntil = 2;
    const res = run(s, [['crimson-beam', 1]]);
    expect(res.events.filter((e) => e.kind === 'debuff' && e.tiles[0] === 7 && e.text.startsWith('Crimson')).length).toBe(0);
    expect(pw(res.state, 1)).toBe(2);
  });
  it('unsprung, it flips at the Chain-Fuse step of the turn after it lands', () => {
    const s = fresh();
    let r = run(s, [['overclock-decoy', 3]]).state;
    expect(unitAt(r, 3)?.defId).toBe('overclock-decoy');
    const res = resolveTurn(r, { p1: [], p2: [] });
    r = res.state;
    expect(unitAt(r, 3)).toBeNull();
    expect(res.events.some((e) => e.text.startsWith('Overclock-Decoy flips'))).toBe(true);
  });
  it('STRIKER-01: a face-down Decoy still counts in a full line (Adrenaline Bus)', () => {
    const s = fresh('striker', 'aegis');
    put(s, 'p1', 'pulse-1', 1); put(s, 'p1', 'pulse-2', 2);
    const r = run(s, [['overclock-decoy', 3]]).state;
    expect(r.players.p1.busUsed).toBe(true);
  });
});

describe('Priority Crown and Clock-Anchor', () => {
  it('the crown goes to the higher board Power; ties and Turn 1 use a seeded coin', () => {
    const s = fresh();
    s.turn = 2;
    put(s, 'p2', 'pulse-3', 1); put(s, 'p1', 'pulse-1', 2);
    expect(crownHolder(s)).toBe('p2');
    const t1 = fresh();
    expect(crownHolder(t1)).toBe(crownHolder(fresh()));
    expect(t1.priority).toBe(crownHolder(t1));
  });
  it('the crown holder resolves first within a step; after the turn the crown is worked out again', () => {
    const s = fresh();
    s.turn = 2;
    put(s, 'p2', 'pulse-3', 7);
    s.priority = crownHolder(s);
    const res = run(s, [['packet-scout', 1]], [['packet-scout', 3]]);
    const order = res.events.filter((e) => e.text.includes('+1 draw')).map((e) => e.owner);
    expect(order).toEqual(['p2', 'p1']);
    expect(res.events.find((e) => e.kind === 'priority')?.owner).toBe('p2');
    expect(res.state.priority).toBe(crownHolder(res.state));
  });
  it('Visor-Shot (Quick) still goes first; one Clock-Anchor forces its owner second; two cancel out', () => {
    const s = fresh();
    s.turn = 2;
    put(s, 'p1', 'pulse-3', 7); s.priority = 'p1';
    put(s, 'p1', 'clock-anchor', 9);
    expect(firstToResolve(s)).toEqual({ first: 'p2', why: 'anchor' });
    put(s, 'p2', 'clock-anchor', 8);
    expect(firstToResolve(s)).toEqual({ first: 'p1', why: 'crown' });
    const q = fresh('zenith');
    q.turn = 2; q.priority = 'p2';
    const res = run(q, [['visor-shot', 4]], [['packet-scout', 3]]);
    const first = res.events.find((e) => e.text.includes('Visor-Shot') || e.text.includes('+1 draw'));
    expect(first?.owner).toBe('p1');
  });
  it('+2 when an enemy On-Reveal in its column resolves before yours, at most +4', () => {
    const s = fresh();
    s.turn = 2;
    put(s, 'p1', 'clock-anchor', 1);
    let r = run(s, [['packet-scout', 3]], [['packet-scout', 4]]).state;
    expect(pw(r, 1)).toBe(4);
    r = run(r, [['packet-scout', 6]], [['packet-scout', 7]]).state;
    expect(pw(r, 1)).toBe(6);
    r.tiles[7].unit = null; for (const u of Object.values(r.units)) if (u.tile === 7) delete r.units[u.uid];
    r = run(r, [], [['packet-scout', 7]]).state;
    expect(pw(r, 1)).toBe(6);
  });
});

describe('Shield-Capacitor', () => {
  it('shields adjacent friends; a break gives +1 Power here (no Charge pool) or +1 Charge (ZENITH-05)', () => {
    const s = fresh('striker', 'striker');
    put(s, 'p1', 'pulse-2', 4);
    let r = run(s, [['shield-capacitor', 5]]).state;
    expect(unitAt(r, 4)!.shield).toBe(1);
    r = run(r, [], [['arc-blade', 1]]).state;
    expect(pw(r, 4)).toBe(4);
    expect(unitAt(r, 4)!.shield).toBe(0);
    expect(pw(r, 5)).toBe(1 - 0 + 1);

    const z = fresh('zenith', 'striker');
    put(z, 'p1', 'pulse-2', 4);
    let rz = run(z, [['shield-capacitor', 5]]).state;
    rz.players.p1.charge = 0;
    rz = run(rz, [], [['arc-blade', 1]]).state;
    expect(rz.players.p1.charge).toBeGreaterThanOrEqual(1);
    expect(rz.players.p1.charge).toBeLessThanOrEqual(3);
  });
  it('at most 3 rewards a match; full Charges stay at 3', () => {
    const s = fresh('zenith');
    const cap = put(s, 'p1', 'shield-capacitor', 5);
    s.players.p1.capTriggers = 3; s.players.p1.charge = 1; s.players.p1.bandwidth = 0; // no Visor Overcharge bank
    const a = put(s, 'p1', 'pulse-2', 4); a.shield = 1;
    const r = run(s, [], [['arc-blade', 1]]).state;
    expect(r.players.p1.charge).toBe(1 + 0);
    expect(power(r, r.units[cap.uid])).toBe(1);
  });
  it('AEGIS-09: a Shield breaks before Hardened Kernel, so the Kernel is kept for later', () => {
    const s = fresh('aegis', 'striker');
    const a = put(s, 'p1', 'pulse-2', 4); a.shield = 1;
    const r = run(s, [], [['arc-blade', 1]]).state;
    expect(r.players.p1.kernelUsed ?? false).toBe(false);
    expect(pw(r, 4)).toBe(4);
  });
});

describe('Relay-Anchor', () => {
  it('+1 to adjacent friends; on the centre it cannot be debuffed or bounced', () => {
    const s = fresh('zenith');
    put(s, 'p1', 'relay-anchor', 5); put(s, 'p1', 'pulse-1', 4);
    expect(pw(s, 4)).toBe(3);
    put(s, 'p2', 'pulse-1', 6);
    const r = run(s, [], [['visor-shot', 3]]).state;
    expect(pw(r, 5)).toBe(1);
    const g = fresh();
    put(g, 'p1', 'relay-anchor', 5);
    const rg = run(g, [['ghost-buffer', 8]]).state;
    expect(unitAt(rg, 5)?.defId).toBe('relay-anchor');
  });
  it('destroyed: its tile becomes Overcharged (+1 to the next Module placed there)', () => {
    const s = fresh();
    s.turn = 2;
    put(s, 'p2', 'relay-anchor', 2);
    let r = run(s, [['arc-blade', 1]]).state;
    expect(unitAt(r, 2)).toBeNull();
    expect(r.tiles[2].state?.kind).toBe('overcharged');
    r = run(r, [['pulse-1', 2]]).state;
    expect(pw(r, 2)).toBe(3);
    expect(r.tiles[2].state).toBeUndefined();
  });
});

describe('Parity-Core', () => {
  it('your Modules tied for your highest Power get +2, in one pass', () => {
    const s = fresh();
    put(s, 'p1', 'pulse-2', 1); put(s, 'p1', 'pulse-2', 3); put(s, 'p1', 'pulse-1', 7);
    put(s, 'p1', 'parity-core', 9);
    expect([pw(s, 1), pw(s, 3), pw(s, 7), pw(s, 9)]).toEqual([6, 6, 2, 2]);
    const solo = fresh();
    put(solo, 'p1', 'parity-core', 9);
    expect(pw(solo, 9)).toBe(4);
  });
  it('enemy Modules never count, and it ends with the score total intact', () => {
    const s = fresh();
    put(s, 'p1', 'pulse-1', 1); put(s, 'p1', 'parity-core', 9); put(s, 'p2', 'pulse-3', 5);
    expect([pw(s, 1), pw(s, 9), pw(s, 5)]).toEqual([4, 4, 6]);
  });
});

describe('Corner-Node', () => {
  it('+2 on a corner, nothing elsewhere', () => {
    const s = fresh();
    const r = run(s, [['corner-node', 1], ['corner-node', 2]]).state;
    expect([pw(r, 1), pw(r, 2)]).toEqual([3, 1]);
  });
  it('all 4 corners with a Corner-Node: Cross-Grid Surge +1 to all, once per match', () => {
    const s = fresh();
    put(s, 'p1', 'pulse-1', 3); put(s, 'p1', 'pulse-1', 7); put(s, 'p1', 'pulse-1', 9); put(s, 'p1', 'pulse-2', 5);
    let r = run(s, [['corner-node', 1]]).state;
    expect([pw(r, 1), pw(r, 3), pw(r, 5)]).toEqual([4, 3, 5]);
    expect(r.players.p1.crossSurgeUsed).toBe(true);
    r = resolveTurn(r, { p1: [], p2: [] }).state;
    expect(pw(r, 3)).toBe(3);
  });
});

describe('Persistent tile states', () => {
  it('Crimson-Beam scorches its column: the next Module placed there gets -1, then the mark is gone', () => {
    const s = fresh('zenith');
    let r = run(s, [['crimson-beam', 1]]).state;
    expect(r.tiles[4].state?.kind).toBe('scorched');
    expect(r.tiles[7].state?.kind).toBe('scorched');
    r = run(r, [], [['pulse-2', 4]]).state;
    expect(pw(r, 4)).toBe(3);
    expect(r.tiles[4].state).toBeUndefined();
  });
  it('a mark lasts until the end of next turn, then expires', () => {
    const s = fresh('zenith');
    let r = run(s, [['crimson-beam', 1]]).state;
    r = resolveTurn(r, { p1: [], p2: [] }).state;
    expect(r.tiles[7].state).toBeUndefined();
    r = run(r, [['pulse-2', 7]]).state;
    expect(pw(r, 7)).toBe(4);
  });
  it('Capacitor-Belt overcharges an adjacent empty tile', () => {
    const s = fresh('zenith');
    const r = run(s, [['capacitor-belt', 5, 6]]).state;
    expect(r.tiles[6].state?.kind).toBe('overcharged');
    const r2 = run(r, [['pulse-1', 6]]).state;
    expect(pw(r2, 6)).toBe(3);
  });
  it('old replays (before v7) play without the Depth Engine', () => {
    const s = fresh('zenith', 'zenith', false);
    expect(s.depth).toBeUndefined();
    const r = run(s, [['crimson-beam', 1]]).state;
    expect(r.tiles[4].state).toBeUndefined();
    const log = newReplayLog(3, { rig: 'zenith', neutrals: PRESETS.zenith }, { rig: 'striker', neutrals: PRESETS.striker });
    expect(buildReplay({ ...log, v: 6 })[0].state.depth).toBeUndefined();
    expect(buildReplay(log)[0].state.depth).toBe(2);
  });
});

describe('no infinite loops', () => {
  it('every new Module resolves in a full random match without hanging', () => {
    const mk = (rig: RigId): string[] => NEW.slice(0, neutralSlots(rig));
    for (let seed = 1; seed <= 6; seed++) {
      let s = createMatch(seed, { rig: 'zenith', neutrals: mk('zenith') }, { rig: 'salvage', neutrals: mk('salvage') }, undefined, undefined, true);
      let guard = 0;
      while (s.phase !== 'ended' && guard++ < 10) {
        const plays = (p: PlayerId) => {
          const hand = s.players[p].hand.slice();
          let bw = s.players[p].bandwidth;
          const out: { cardUid: string; tile: TileId }[] = [];
          const free = ([1, 2, 3, 4, 5, 6, 7, 8, 9] as TileId[]).filter((t) => !s.tiles[t].unit && s.tiles[t].lockedOnTurn !== s.turn);
          for (const c of hand) {
            const cost = cardCost(s, c);
            const t = free.shift();
            if (t == null || cost > bw) continue;
            out.push({ cardUid: c.uid, tile: t }); bw -= cost;
          }
          return out;
        };
        const p1 = plays('p1');
        const taken = new Set(p1.map((x) => x.tile));
        const p2 = plays('p2').filter((x) => !taken.has(x.tile));
        const res = resolveTurn(s, { p1, p2 }, { frames: false });
        expect(res.events.length).toBeLessThan(400);
        s = res.state;
      }
      expect(s.phase).toBe('ended');
    }
  });
});

// Keeps the GameEvent import used for readers of the file.
export type _E = GameEvent;
