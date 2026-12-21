import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { FUSES, MODULES, RIGS, createMatch, PRESETS, type MatchResult } from '../engine';
import moduleSchema from '../../schemas/module.schema.json';
import fuseSchema from '../../schemas/fuse.schema.json';
import rigSchema from '../../schemas/rig.schema.json';
import queueSchema from '../../schemas/timing-queue.schema.json';
import itemSchema from '../../schemas/shop-item.schema.json';
import walletSchema from '../../schemas/wallet.schema.json';
import { credFor } from './economy';
import { activeMissions, applyMatch, claim, isOffMeta, weekKey } from './missions';
import { CATALOG, entitlement, itemById, ownsRig, shopReduce, unlockedRigs, type Wallet } from './shop';

const ajv = new Ajv2020({ allErrors: true });
const check = (schema: object, data: unknown) => {
  const v = ajv.compile(schema);
  const ok = v(data);
  return ok ? null : ajv.errorsText(v.errors);
};

describe('schemas', () => {
  it('all content and the catalog conform', () => {
    for (const m of MODULES) expect(check(moduleSchema, m), m.id).toBeNull();
    for (const f of FUSES) expect(check(fuseSchema, f), f.id).toBeNull();
    for (const r of Object.values(RIGS)) expect(check(rigSchema, r), r.id).toBeNull();
    for (const i of CATALOG) expect(check(itemSchema, i), i.id).toBeNull();
  });
  it('a premium-priced Rig is rejected by the schema', () => {
    expect(check(itemSchema, { ...itemById('rig-chrono')!, price: { cred: 600, premium: 99 } })).not.toBeNull();
  });
  it('queue entries and wallets conform', () => {
    expect(check(queueSchema, { id: 'q1', kind: 'mine', owner: 'p1', tile: 5, unit: 'u1', ticks: 2, power: 4 })).toBeNull();
    expect(check(walletSchema, { cred: 10, premium: 0, owned: { 'foil-gold': 1 }, equipped: { foil: 'foil-gold' } })).toBeNull();
  });
  it('every fuse piece and signature exists; signatures + slots make 12 cards', () => {
    const ids = new Set(MODULES.map((m) => m.id));
    for (const f of FUSES) f.pieces.forEach((p) => expect(ids.has(p)).toBe(true));
    for (const r of Object.values(RIGS)) {
      expect(r.signature.length + PRESETS[r.id].length).toBe(12);
      expect(createMatch(1, { rig: r.id, neutrals: PRESETS[r.id] }, { rig: 'striker', neutrals: PRESETS.striker })).toBeTruthy();
    }
  });
});

describe('non-pay-to-win guarantees', () => {
  it('every item can be bought with Cred; Rigs are Cred-only', () => {
    for (const i of CATALOG) expect(i.price.cred).toBeGreaterThan(0);
    for (const i of CATALOG.filter((x) => x.category === 'rig')) expect(i.price.premium).toBeUndefined();
  });
  it('no shop item touches match rules', () => {
    const cats = new Set(CATALOG.map((i) => i.category));
    expect([...cats].every((c) => ['rig', 'skin', 'foil', 'board', 'audio', 'profile', 'convenience'].includes(c))).toBe(true);
  });
});

const res = (winner: 'p1' | 'p2' | 'draw', stakes = 1, reason: MatchResult['reason'] = 'score'): MatchResult =>
  ({ winner, reason, stakes, scores: { p1: 0, p2: 0 }, tiles: { p1: 0, p2: 0 } });

describe('Cred economy', () => {
  it('wins pay by stakes plus a capped streak bonus; 1x losses cost nothing', () => {
    expect(credFor(res('p1'), 'p1', 0).total).toBe(10 + 20);
    expect(credFor(res('p1', 4), 'p1', 3).total).toBe(10 + 80 + 15);
    expect(credFor(res('p1'), 'p1', 20).total).toBe(10 + 20 + 25);
    expect(credFor(res('p2'), 'p1', 0).total).toBe(10);
    expect(credFor(res('p2', 4), 'p1', 0).total).toBe(10 - 30);
    expect(credFor(res('p2', 1, 'disconnect'), 'p1', 0).total).toBe(0);
    expect(credFor(res('draw'), 'p1', 0).total).toBe(10);
  });
});

describe('missions', () => {
  const now = new Date(2026, 11, 21);
  const sum = { rig: 'striker' as const, won: true, finished: true, stakes: 2, fuses: 1, stasis: 0, detonations: 0, rewound: false, offMeta: true };
  it('3 dailies + 2 weeklies, stable per date, never needing a locked Rig', () => {
    const a = activeMissions(now, ['striker', 'aegis']);
    expect(a.daily).toHaveLength(3); expect(a.weekly).toHaveLength(2);
    expect(activeMissions(now, ['striker', 'aegis'])).toEqual(a);
    expect([...a.daily, ...a.weekly].some((m) => m.needsRig)).toBe(false);
    expect(weekKey(now)).toBe('2026-12-21'); // a Monday
  });
  it('progress, claim once, reset next day', () => {
    let st = applyMatch(undefined, sum, now, ['striker', 'aegis']);
    const done = [...activeMissions(now, ['striker', 'aegis']).daily].find((m) => (st.progress[m.id] ?? 0) >= m.goal);
    if (done) {
      const c = claim(st, done.id, now, ['striker', 'aegis']);
      expect(c.cred).toBe(done.reward);
      expect(claim(c.state, done.id, now, ['striker', 'aegis']).cred).toBe(0);
      st = c.state;
    }
    const tomorrow = new Date(2026, 11, 22);
    const next = applyMatch(st, { ...sum, won: false, fuses: 0, offMeta: false, finished: false }, tomorrow, ['striker', 'aegis']);
    expect(next.claimed.filter((x) => x.startsWith('d-'))).toHaveLength(0);
  });
  it('off-meta needs 4 neutral cards no recommended deck runs', () => {
    expect(isOffMeta(PRESETS.striker)).toBe(false);
    expect(isOffMeta(['mirror-node', 'mirror-node', 'flux-capacitor', 'overclock-mod', 'pulse-1', 'pulse-1', 'pulse-2', 'pulse-2'])).toBe(true);
  });
});

describe('shop entitlement state machine', () => {
  const w0: Wallet = { cred: 700, premium: 0, owned: {}, equipped: {} };
  it('CHRONO-07 unlocks with Cred; its skins are locked until then', () => {
    const skin = itemById('skin-chrono-ember')!;
    expect(ownsRig(w0, 'chrono')).toBe(false);
    expect(entitlement(w0, skin)).toBe('locked');
    expect(shopReduce(w0, { type: 'buy', id: skin.id, currency: 'cred' }).ok).toBe(false);
    const a = shopReduce(w0, { type: 'buy', id: 'rig-chrono', currency: 'cred' });
    expect(a.ok).toBe(true);
    expect(a.wallet.cred).toBe(100);
    expect(unlockedRigs(a.wallet)).toEqual(['striker', 'aegis', 'chrono']);
    expect(entitlement(a.wallet, skin)).toBe('available');
    expect(shopReduce(a.wallet, { type: 'buy', id: skin.id, currency: 'cred' }).error).toMatch(/more Cred/);
  });
  it('cosmetics: buy → equipped (empty slot), equip/unequip, no double buy', () => {
    const a = shopReduce(w0, { type: 'buy', id: 'foil-gold', currency: 'cred' }).wallet;
    expect(entitlement(a, itemById('foil-gold')!)).toBe('equipped');
    const b = shopReduce(a, { type: 'buy', id: 'foil-obsidian', currency: 'cred' }).wallet;
    expect(b.equipped.foil).toBe('foil-gold'); // buying does not swap an equipped look
    const c = shopReduce(b, { type: 'equip', id: 'foil-obsidian' }).wallet;
    expect(c.equipped.foil).toBe('foil-obsidian');
    expect(entitlement(c, itemById('foil-gold')!)).toBe('owned');
    expect(shopReduce(c, { type: 'buy', id: 'foil-gold', currency: 'cred' }).ok).toBe(false);
    expect(shopReduce(c, { type: 'unequip', slot: 'foil' }).wallet.equipped.foil).toBeUndefined();
  });
  it('premium goes pending, then paid or failed; Cred-only items refuse premium', () => {
    const p = shopReduce(w0, { type: 'buy', id: 'foil-prism', currency: 'premium' });
    expect(p.startPremium).toBe('foil-prism');
    expect(entitlement(p.wallet, itemById('foil-prism')!)).toBe('pending');
    expect(shopReduce(p.wallet, { type: 'failed', id: 'foil-prism' }).wallet.pending).toBeNull();
    const paid = shopReduce(p.wallet, { type: 'paid', id: 'foil-prism' }).wallet;
    expect(paid.owned['foil-prism']).toBe(1);
    expect(paid.cred).toBe(700);
    expect(shopReduce(w0, { type: 'buy', id: 'rig-chrono', currency: 'premium' }).error).toMatch(/Cred only/);
  });
  it('stackable deck slots stop at their cap', () => {
    let w: Wallet = { ...w0, cred: 1000 };
    for (let i = 0; i < 3; i++) w = shopReduce(w, { type: 'buy', id: 'deck-slot', currency: 'cred' }).wallet;
    expect(w.owned['deck-slot']).toBe(3);
    expect(shopReduce(w, { type: 'buy', id: 'deck-slot', currency: 'cred' }).ok).toBe(false);
  });
});
