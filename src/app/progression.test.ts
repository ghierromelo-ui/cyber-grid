import { TUTORIAL_REWARD } from './profile';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { FUSES, MODULES, RIGS, createMatch, PRESETS, type MatchResult } from '../engine';
import moduleSchema from '../../schemas/module.schema.json';
import fuseSchema from '../../schemas/fuse.schema.json';
import rigSchema from '../../schemas/rig.schema.json';
import queueSchema from '../../schemas/timing-queue.schema.json';
import itemSchema from '../../schemas/shop-item.schema.json';
import walletSchema from '../../schemas/wallet.schema.json';
import { credFor, dustFor, shardsFor } from './economy';
import { EVENTS, FEATURED_EVENTS, WEEKLY_EVENTS, activeEvent, activeMissions, applyMatch, claim, featuredDaysLeft, featuredEvent, featuredWindow, isOffMeta, masteryBoost, setPvpAvailable, weekKey } from './missions';
import { CATALOG, DEAL_OFF, dailyDeals, priceOf, entitlement, itemById, ownsRig, shopReduce, unlockedRigs, type Wallet } from './shop';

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
  it('the schema rejects real-money prices, unpriced Rigs and orphan event items', () => {
    expect(check(itemSchema, { ...itemById('rig-chrono')!, price: { cred: 600, premium: 99 } })).not.toBeNull();
    expect(check(itemSchema, { ...itemById('rig-chrono')!, price: null })).not.toBeNull();
    expect(check(itemSchema, { ...itemById('foil-gold')!, price: null })).not.toBeNull();
  });
  it('queue entries and wallets conform', () => {
    expect(check(queueSchema, { id: 'q1', kind: 'mine', owner: 'p1', tile: 5, unit: 'u1', ticks: 2, power: 4 })).toBeNull();
    expect(check(walletSchema, { cred: 10, owned: { 'foil-gold': 1 }, equipped: { foil: 'foil-gold' } })).toBeNull();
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
  it('free to play: every item can be earned with Cred or from an event; nothing is money-only', () => {
    for (const i of CATALOG) {
      if (i.price) { expect(i.price.cred).toBeGreaterThan(0); expect(Object.keys(i.price)).toEqual(['cred']); }
      else { expect(i.source).toBe('event'); expect(i.event === 'tutorial' ? i.id === TUTORIAL_REWARD.item : EVENTS.some((e) => e.id === i.event && e.tiers.some((t) => t.item === i.id))).toBe(true); }
    }
    for (const i of CATALOG.filter((x) => x.category === 'rig')) expect(i.price?.cred).toBeGreaterThan(0);
  });
  it('no real-money prices, and currencies or upgrade materials are never sold', () => {
    expect(JSON.stringify(CATALOG)).not.toMatch(/usd|sku|store/i);
    expect(CATALOG.some((i) => /cred|shard|bit|dust|kernel/i.test(i.id))).toBe(false);
  });
  it('daily deals: three Cred items a day, the same for everyone, never a Rig', () => {
    const d = new Date(2026, 11, 26);
    const deals = dailyDeals(d);
    expect(deals).toHaveLength(3);
    expect(dailyDeals(new Date(2026, 11, 26, 23))).toEqual(deals);
    for (const i of deals) {
      expect(i.category).not.toBe('rig');
      expect(priceOf(i, d)).toBeLessThan(i.price!.cred);
      expect(priceOf(i, d)).toBeGreaterThanOrEqual(Math.floor(i.price!.cred * (1 - DEAL_OFF)) - 5);
      expect(priceOf(i)).toBe(i.price!.cred);
    }
    const w = { cred: 1000, owned: {}, equipped: {} };
    const open = deals.find((i) => !i.requires)!;
    expect(shopReduce(w, { type: 'buy', id: open.id, now: d }).wallet.cred).toBe(1000 - priceOf(open, d));
  });
  it('every event reward exists and is event-only', () => {
    for (const e of EVENTS) for (const t of e.tiers) if (t.item) expect(itemById(t.item)?.source).toBe('event');
  });
  it('no shop item touches match rules', () => {
    const cats = new Set(CATALOG.map((i) => i.category));
    expect([...cats].every((c) => ['rig', 'skin', 'foil', 'cardback', 'board', 'audio', 'profile', 'convenience'].includes(c))).toBe(true);
  });
});

const res = (winner: 'p1' | 'p2' | 'draw', stakes = 1, reason: MatchResult['reason'] = 'score'): MatchResult =>
  ({ winner, reason, stakes, scores: { p1: 0, p2: 0 }, tiles: { p1: 0, p2: 0 } });

describe('Cred economy', () => {
  it('Cred is never lost; ranked wins pay by stakes plus a capped streak bonus', () => {
    expect(credFor(res('p1'), 'p1', 0).total).toBe(10 + 20);
    expect(credFor(res('p1', 4), 'p1', 3).total).toBe(10 + 35 + 15);
    expect(credFor(res('p1'), 'p1', 20).total).toBe(10 + 20 + 25);
    expect(credFor(res('p2'), 'p1', 0).total).toBe(10);
    expect(credFor(res('p2', 8), 'p1', 0).total).toBe(10);
    expect(credFor(res('p2', 1, 'disconnect'), 'p1', 0).total).toBe(0);
    expect(credFor(res('draw'), 'p1', 0).total).toBe(10);
  });
  it('Sandbox pays a flat win; Breach and Port Direct pay no match Cred', () => {
    expect(credFor(res('p1', 8), 'p1', 5, 'sandbox').total).toBe(10 + 20);
    expect(credFor(res('p1', 8), 'p1', 5, 'breach').total).toBe(0);
    expect(credFor(res('p1', 8), 'p1', 5, 'port').total).toBe(0);
  });
  it('Clock-Shards move only on the Ladder', () => {
    expect(shardsFor(res('p1', 4), 'p1', 'ladder')).toBe(4);
    expect(shardsFor(res('p2', 8), 'p1', 'ladder')).toBe(-8);
    expect(shardsFor(res('draw', 2), 'p1', 'ladder')).toBe(0);
    expect(shardsFor(res('p1', 4), 'p1', 'sandbox')).toBe(0);
    expect(dustFor(res('p1', 2), 'p1', 'ladder')).toBe(20);
    expect(dustFor(res('p1', 2), 'p1', 'port')).toBe(0);
  });
});

describe('missions', () => {
  const now = new Date(2026, 11, 21);
  const sum = { rig: 'striker' as const, won: true, finished: true, stakes: 4, overclock: 2, fuses: 1, stasis: 0, detonations: 0, rewound: false, offMeta: true };
  it('10 dailies + 8 weeklies (plus one per mode), stable per date, never needing a locked Rig', () => {
    const a = activeMissions(now, ['striker', 'aegis']);
    expect(a.daily.filter((m) => !m.mode)).toHaveLength(10); expect(a.weekly.filter((m) => !m.mode)).toHaveLength(8);
    expect(new Set(a.daily.map((m) => m.id)).size).toBe(a.daily.length);
    expect(activeMissions(now, ['striker', 'aegis'])).toEqual(a);
    expect([...a.daily, ...a.weekly].some((m) => m.needsRig)).toBe(false);
    expect(weekKey(now)).toBe('2026-12-21'); // a Monday
  });
  it('new mission metrics: ladder and breach wins, margins, Grid Power, per-frame wins', () => {
    const big = { ...sum, mode: 'ladder' as const, power: 40, margin: 12 };
    const days = Array.from({ length: 40 }, (_, i) => new Date(2026, 11, 1 + i));
    const seen = new Set<string>();
    for (const d of days) { const st = applyMatch(undefined, big, d, ['striker', 'aegis']); for (const [id, n] of Object.entries(st.progress)) if (n > 0) seen.add(id); }
    for (const id of ['d-ladder-win', 'd-power', 'd-high', 'd-big', 'd-striker']) expect(seen.has(id)).toBe(true);
    expect(seen.has('d-aegis')).toBe(false);
    const st = applyMatch(undefined, { ...big, won: false, margin: -3 }, days[0], ['striker', 'aegis']);
    expect(Object.entries(st.progress).filter(([id, n]) => n > 0 && /ladder|big|striker/.test(id))).toEqual([]);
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
  it('mode missions: one per mode each day and week; Port Direct counts only toward Port Direct missions', () => {
    const modes = (l: { mode?: string }[]) => l.filter((m) => m.mode).map((m) => m.mode).sort();
    setPvpAvailable(false);
    const a = activeMissions(now, ['striker', 'aegis']);
    expect(modes(a.daily)).toEqual(['breach', 'ladder', 'port', 'sandbox']);
    expect(modes(a.weekly)).toEqual(['breach', 'ladder', 'port', 'sandbox']);
    setPvpAvailable(true);
    const b = activeMissions(now, ['striker', 'aegis']);
    expect(modes(b.daily)).toEqual(['breach', 'ladder', 'port', 'pvp', 'sandbox']);
    const pvpDaily = b.daily.find((m) => m.mode === 'pvp')!;
    expect(applyMatch(undefined, { ...sum, mode: 'pvp' }, now, ['striker', 'aegis']).progress[pvpDaily.id]).toBe(1);
    const port = b.daily.find((m) => m.mode === 'port')!;
    const st = applyMatch(undefined, { ...sum, mode: 'port' }, now, ['striker', 'aegis'], (m) => m.mode === 'port');
    expect(st.progress[port.id]).toBe(1);
    expect(Object.keys(st.progress).filter((id) => (st.progress[id] ?? 0) > 0)).toEqual(
      [...b.daily, ...b.weekly].filter((m) => m.mode === 'port').map((m) => m.id));
    setPvpAvailable(false);
  });
  it('off-meta needs 4 neutral cards no recommended deck runs', () => {
    expect(isOffMeta(PRESETS.striker)).toBe(false);
    expect(isOffMeta(['mirror-node', 'mirror-node', 'flux-capacitor', 'overclock-mod', 'pulse-1', 'pulse-1', 'pulse-2', 'pulse-2'])).toBe(true);
  });
});

describe('weekly and featured events', () => {
  const mondays = [0, 1, 2, 3, 4, 5].map((k) => new Date(2026, 11, 21 + 7 * k));
  const all = { rig: 'striker' as const, won: true, finished: true, stakes: 4, overclock: 2, fuses: 2, stasis: 0, detonations: 0, rewound: false, offMeta: true,
    power: 40, margin: 12, flushes: 3, uninstalls: 2 };
  it('one weekly event a week, rotating through all of them; tiers reset next week', () => {
    const ids = mondays.map((d) => activeEvent(d).id);
    expect(new Set(ids.slice(0, 5)).size).toBe(WEEKLY_EVENTS.length);
    expect(ids[5]).toBe(ids[0]);
    expect(activeEvent(new Date(2026, 11, 27)).id).toBe(ids[0]); // Sunday: same week
    const now = mondays[0], ev = activeEvent(now);
    let st = applyMatch(undefined, all, now, ['striker', 'aegis']);
    for (let i = 0; i < 16; i++) st = applyMatch(st, all, now, ['striker', 'aegis']);
    for (const t of ev.tiers) expect(st.progress[t.id], t.id).toBe(t.goal);
    const last = ev.tiers[ev.tiers.length - 1];
    const c = claim(st, last.id, now, ['striker', 'aegis']);
    expect(c.cred).toBe(last.reward);
    expect(c.item).toBe(last.item);
    expect(applyMatch(c.state, { ...all, won: false, finished: false, fuses: 0, flushes: 0, uninstalls: 0, power: 0 }, mondays[1], ['striker', 'aegis']).claimed).toHaveLength(0);
  });
  it('featured events run back to back from 27 Dec 2026: STRIKER-01 7 days, then ZENITH-05 and SALVAGE-04 14 days each', () => {
    const on = (m: number, d: number) => featuredWindow(new Date(2027 - (m === 11 ? 1 : 0), m, d, 15));
    expect(on(11, 27).ev.rig).toBe('striker');
    expect(on(11, 27).start.getDate()).toBe(27);
    expect(on(0, 2).ev.rig).toBe('striker'); // its last day
    expect(on(0, 3).ev.rig).toBe('zenith');
    expect(on(0, 16).ev.rig).toBe('zenith');
    expect(on(0, 17).ev.rig).toBe('salvage');
    expect(on(0, 30).ev.rig).toBe('salvage');
    expect(on(0, 31).ev.rig).toBe('striker'); // the 35-day cycle repeats, in step with the 5-week season
    expect(on(0, 31).key).not.toBe(on(11, 27).key);
    expect(featuredDaysLeft(on(11, 27), new Date(2026, 11, 27, 15))).toBe(7);
    expect(FEATURED_EVENTS.map((e) => e.tiers.length)).toEqual([6, 7, 7]);
  });
  it('featured tiers keep their progress for the whole event, across Monday resets', () => {
    const sun = new Date(2026, 11, 27, 12), mon = new Date(2026, 11, 28, 12);
    const st = applyMatch(undefined, { ...all, rig: 'striker' as const }, sun, ['striker', 'aegis']);
    expect(st.progress['f-str-1']).toBe(1);
    expect(applyMatch(st, { ...all, rig: 'striker' as const }, mon, ['striker', 'aegis']).progress['f-str-1']).toBe(2);
    // An old save without a featured key keeps the current event's progress.
    const legacy = { ...st, feat: undefined };
    expect(applyMatch(legacy, { ...all, won: false, finished: false, fuses: 0 }, sun, ['striker', 'aegis']).progress['f-str-1']).toBe(1);
  });
  it('featured tiers that need the Rig do not move until it is unlocked; the early ones pay toward it', () => {
    const zen = FEATURED_EVENTS.find((e) => e.rig === 'zenith')!;
    const day = new Date(2027, 0, 5, 12);
    expect(featuredEvent(day).id).toBe(zen.id);
    const asZenith = { ...all, rig: 'zenith' as const, rival: 'zenith' as const, chargeSpent: 4, fused: ['zenith-ray'] };
    const locked = applyMatch(undefined, asZenith, day, ['striker', 'aegis']);
    expect(locked.progress['f-zen-1']).toBe(1); // beat a ZENITH-05 rival: anyone can
    for (const t of zen.tiers.filter((x) => x.needsRig)) expect(locked.progress[t.id] ?? 0).toBe(0);
    const open = applyMatch(undefined, asZenith, day, ['striker', 'aegis', 'zenith']);
    expect(open.progress['f-zen-5']).toBe(4);
    expect(open.progress['f-zen-6']).toBe(1);
    const free = zen.tiers.filter((t) => !t.needsRig).reduce((a, t) => a + t.reward, 0);
    expect(free).toBeGreaterThanOrEqual(400);
  });
  it('STRIKER-01 Mastery XP is boosted only during Blade Mastery week', () => {
    const str = new Date(2026, 11, 29, 12), other = new Date(2027, 0, 5, 12);
    expect(masteryBoost(str, 'striker')).toBe(1.5);
    expect(masteryBoost(str, 'aegis')).toBe(1);
    expect(masteryBoost(other, 'striker')).toBe(1);
  });
  it('claiming dailies counts toward the "claim N dailies" weeklies', () => {
    const d = mondays.map((m) => ({ m, a: activeMissions(m, ['striker', 'aegis']) })).find((x) => x.a.weekly.some((w) => w.metric === 'dailiesClaimed'));
    if (!d) return;
    let st = applyMatch(undefined, all, d.m, ['striker', 'aegis']);
    for (let i = 0; i < 6; i++) st = applyMatch(st, all, d.m, ['striker', 'aegis']);
    const ready = d.a.daily.find((m) => (st.progress[m.id] ?? 0) >= m.goal)!;
    const w = d.a.weekly.find((x) => x.metric === 'dailiesClaimed')!;
    expect(claim(st, ready.id, d.m, ['striker', 'aegis']).state.progress[w.id]).toBe(1);
  });
  it('event items exist and are event-only', () => {
    for (const e of EVENTS) for (const t of e.tiers) if (t.item) expect(itemById(t.item)?.event, t.item).toBe(e.id);
  });
});

describe('shop entitlement state machine', () => {
  const w0: Wallet = { cred: 700, owned: {}, equipped: {} };
  it('CHRONO-07 unlocks with Cred; its skins are locked until then', () => {
    const skin = itemById('skin-chrono-ember')!;
    expect(ownsRig(w0, 'chrono')).toBe(false);
    expect(entitlement(w0, skin)).toBe('locked');
    expect(shopReduce(w0, { type: 'buy', id: skin.id }).ok).toBe(false);
    const a = shopReduce(w0, { type: 'buy', id: 'rig-chrono' });
    expect(a.ok).toBe(true);
    expect(a.wallet.cred).toBe(100);
    expect(unlockedRigs(a.wallet)).toEqual(['striker', 'aegis', 'chrono']);
    expect(entitlement(a.wallet, skin)).toBe('available');
    expect(shopReduce(a.wallet, { type: 'buy', id: skin.id }).error).toMatch(/more Cred/);
  });
  it('cosmetics: buy → owned (never auto-equipped), equip/unequip, no double buy', () => {
    const a = shopReduce(w0, { type: 'buy', id: 'foil-gold' }).wallet;
    expect(entitlement(a, itemById('foil-gold')!)).toBe('owned');
    expect(a.equipped.foil).toBeUndefined();
    const b = shopReduce(shopReduce(a, { type: 'equip', id: 'foil-gold' }).wallet, { type: 'buy', id: 'foil-obsidian' }).wallet;
    expect(b.equipped.foil).toBe('foil-gold'); // buying does not swap an equipped look
    const c = shopReduce(b, { type: 'equip', id: 'foil-obsidian' }).wallet;
    expect(c.equipped.foil).toBe('foil-obsidian');
    expect(entitlement(c, itemById('foil-gold')!)).toBe('owned');
    expect(shopReduce(c, { type: 'buy', id: 'foil-gold' }).ok).toBe(false);
    expect(shopReduce(c, { type: 'unequip', slot: 'foil' }).wallet.equipped.foil).toBeUndefined();
  });
  it('event rewards cannot be bought; a grant unlocks them, the player equips', () => {
    const banner = itemById('banner-rift')!;
    expect(entitlement(w0, banner)).toBe('locked');
    expect(shopReduce(w0, { type: 'buy', id: banner.id }).error).toMatch(/Event reward/);
    expect(shopReduce(w0, { type: 'equip', id: banner.id }).ok).toBe(false);
    const g = shopReduce(w0, { type: 'grant', id: banner.id }).wallet;
    expect(g.cred).toBe(700);
    expect(entitlement(g, banner)).toBe('owned');
    expect(shopReduce(g, { type: 'equip', id: banner.id }).wallet.equipped.banner).toBe(banner.id);
    expect(shopReduce(g, { type: 'grant', id: banner.id }).wallet.owned[banner.id]).toBe(1); // no duplicates
  });
  it('stackable deck slots stop at their cap', () => {
    let w: Wallet = { ...w0, cred: 1000 };
    for (let i = 0; i < 3; i++) w = shopReduce(w, { type: 'buy', id: 'deck-slot' }).wallet;
    expect(w.owned['deck-slot']).toBe(3);
    expect(shopReduce(w, { type: 'buy', id: 'deck-slot' }).ok).toBe(false);
  });
});
