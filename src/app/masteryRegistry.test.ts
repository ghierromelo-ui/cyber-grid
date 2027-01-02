import { describe, expect, it } from 'vitest';
import { FUSES, MODULES, RIGS, type RigId } from '../engine';
import { CARD_BACKS } from './CardBack';
import { CRESTS, EMOTES, HIT_FX, TITLES } from './cosmetics';
import { addXp, claim, claimAll, matchXp, pendingLevels, rewardById, trackFor } from './mastery';
import {
  COSMETIC_ITEM_REGISTRY, DORMANT_BLUEPRINTS, PERMANENT_MASTERY_TRACKS, RIG_LOOK, calculateMatchMasteryXp, getCumulativeXpForLevel, getLevelFromXp, itemsOfType,
} from './masteryRegistry';
import { looksFor, newProfile, walletOf, withWallet } from './profile';
import { CATALOG, MASTERY_ITEMS, dailyDeals, entitlement, itemById, shopReduce } from './shop';

const LIVE: RigId[] = ['aegis', 'chrono', 'salvage', 'zenith', 'torch', 'lobo', 'crux'];
const fresh = () => newProfile('Neo', 'Volt', 'crux');
const MILESTONES = [1, 3, 5, 7, 10, 12, 15, 18, 20, 23, 25, 28, 30];

describe('Mastery registry: tracks', () => {
  it('every frame but STRIKER-01 gets a permanent 30-level track; ANTE-21 waits for its frame', () => {
    expect(Object.keys(PERMANENT_MASTERY_TRACKS).sort()).toEqual([...LIVE].sort());
    expect(DORMANT_BLUEPRINTS).toEqual(['ANTE-21']);
    for (const rig of LIVE) {
      const t = PERMANENT_MASTERY_TRACKS[rig]!;
      expect(t).toMatchObject({ maxLevel: 30, isPermanent: true, expiresAt: null, rigId: RIGS[rig].name });
      expect(t.nodes.map((n) => n.level)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
      expect(t.nodes.filter((n) => n.rewardType !== 'CURRENCY').map((n) => n.level)).toEqual(MILESTONES);
      expect(t.nodes.find((n) => n.level === 30)).toMatchObject({ rewardType: 'PRESTIGE_BUNDLE' });
      expect(t.nodes.find((n) => n.level === 30)!.cosmeticIds).toHaveLength(3);
      // Filler: 50/25 to level 10, 100/50 to 20, 150/75 after.
      expect(t.nodes.find((n) => n.level === 2)).toMatchObject({ credAmount: 50, shardAmount: 25 });
      expect(t.nodes.find((n) => n.level === 11)).toMatchObject({ credAmount: 100, shardAmount: 50 });
      expect(t.nodes.find((n) => n.level === 29)).toMatchObject({ credAmount: 150, shardAmount: 75 });
      // The game uses the same track.
      const gt = trackFor(rig)!;
      expect(gt.model).toBe('registry');
      expect(gt.levels.map((l) => l.xpRequired)).toEqual(t.nodes.map((n) => n.xpRequiredTotal));
      for (const l of gt.levels) expect(rewardById(l.rewardId), l.rewardId).toBeDefined();
    }
    // STRIKER-01 keeps its hand-made track.
    expect(trackFor('striker')!.model).toBeUndefined();
  });
  it('15 permanent cosmetics per frame, never purchasable', () => {
    for (const rig of LIVE) {
      const items = Object.values(COSMETIC_ITEM_REGISTRY).filter((i) => i.rig === rig);
      expect(items).toHaveLength(15);
      for (const i of items) expect(i).toMatchObject({ shopPurchasable: false, isPermanent: true });
    }
  });
  it('the XP curve: fast early levels, level 30 takes real mastery', () => {
    expect(getCumulativeXpForLevel(0)).toBe(0);
    expect(getCumulativeXpForLevel(1)).toBe(100);
    expect(getCumulativeXpForLevel(15)).toBe(8360);
    expect(getCumulativeXpForLevel(30)).toBe(32435);
    for (let l = 1; l < 30; l++) expect(getCumulativeXpForLevel(l + 1)).toBeGreaterThan(getCumulativeXpForLevel(l));
    expect(getLevelFromXp(99)).toBe(0);
    expect(getLevelFromXp(100)).toBe(1);
    expect(getLevelFromXp(10_000_000)).toBe(30);
  });
  it('match XP: base, win or loss, Modules played (cap 10), Chain-Fuse and Overclock; instant concedes give 0', () => {
    expect(calculateMatchMasteryXp({ won: true, turnsPlayed: 6, modulesPlayed: 8, ultimateFused: true, overclockWon: true })).toBe(60 + 90 + 40 + 40 + 35);
    expect(calculateMatchMasteryXp({ won: false, turnsPlayed: 6, modulesPlayed: 20, ultimateFused: false, overclockWon: false })).toBe(60 + 30 + 50);
    expect(calculateMatchMasteryXp({ won: false, turnsPlayed: 2, modulesPlayed: 2, ultimateFused: false, overclockWon: false })).toBe(0);
    // Either three turns or three Modules is enough to count.
    expect(calculateMatchMasteryXp({ won: false, turnsPlayed: 2, modulesPlayed: 3, ultimateFused: false, overclockWon: false })).toBe(60 + 30 + 15);
    expect(calculateMatchMasteryXp({ won: false, turnsPlayed: 3, modulesPlayed: 0, ultimateFused: false, overclockWon: false })).toBe(90);
    // In the game: same numbers in ranked, half in Sandbox, none in custom lobbies.
    const t = trackFor('crux')!;
    const x = { won: true, finished: true, streakBefore: 0, fuses: 1, ocTurns: 0, turnsPlayed: 6, modulesPlayed: 8, overclockWon: false };
    expect(matchXp(t, { ...x, mode: 'ladder' }).total).toBe(60 + 90 + 40 + 40);
    expect(matchXp(t, { ...x, mode: 'sandbox' }).total).toBe(115);
    expect(matchXp(t, { ...x, mode: 'port' }).total).toBe(0);
  });
});

describe('Mastery registry: rewards', () => {
  it('claims pay Cred and Flux-Dust once, and unlock items without equipping them', () => {
    let p = addXp(fresh(), 'crux', getCumulativeXpForLevel(30)).profile;
    expect(pendingLevels(p, 'crux')).toHaveLength(30);
    const cred0 = p.cred, dust0 = p.fluxDust ?? 0;
    const r = claim(p, 'crux', 2);
    expect(r.ok).toBe(true);
    expect(r.profile.cred).toBe(cred0 + 50);
    expect(r.profile.fluxDust).toBe(dust0 + 25);
    expect(claim(r.profile, 'crux', 2).ok).toBe(false);
    p = claimAll(r.profile, 'crux').profile;
    expect(pendingLevels(p, 'crux')).toHaveLength(0);
    const fillers = PERMANENT_MASTERY_TRACKS.crux!.nodes.filter((n) => n.rewardType === 'CURRENCY');
    expect(p.cred).toBe(cred0 + fillers.reduce((a, n) => a + n.credAmount!, 0));
    // Nothing equipped for you.
    expect(p.wear ?? {}).toEqual({});
    expect(p.equipped ?? {}).toEqual({});
    // Every crux cosmetic is now yours: wallet items owned, the rest unlocked.
    for (const i of Object.values(COSMETIC_ITEM_REGISTRY).filter((x) => x.rig === 'crux')) {
      expect(!!p.owned?.[i.id] || !!p.unlocks?.includes(i.id), i.id).toBe(true);
    }
    // And you can wear them.
    const w = shopReduce(walletOf(p), { type: 'equip', id: 'cos_crux08_skin_prestige' });
    expect(w.ok).toBe(true);
    const worn = { ...withWallet(p, w.wallet), wear: { rig: { crux: { vfx: 'cos_crux08_vfx_mod', stinger: 'cos_crux08_sfx_stinger', finisher: 'cos_crux08_vfx_ult' } } } };
    expect(looksFor(worn, 'crux')).toMatchObject({ skin: RIG_LOOK.crux!.prestigeSkin, hitFx: 'cos_crux08_vfx_mod', passiveSfx: 'cos_crux08_sfx_stinger', ultFx: 'cos_crux08_vfx_ult' });
    // A frame's stinger and finisher stay on that frame.
    expect(looksFor(worn, 'lobo')).toMatchObject({ passiveSfx: undefined, ultFx: undefined });
  });
  it('Mastery items are never sold: not in the Shop, no price, buying fails', () => {
    expect(MASTERY_ITEMS.length).toBe(LIVE.length * 6); // emblem, 2 finishes, back, 2 skins
    for (const i of MASTERY_ITEMS) {
      expect(CATALOG.some((c) => c.id === i.id)).toBe(false);
      expect(i.price).toBeNull();
      expect(i.source).toBe('mastery');
      expect(itemById(i.id)).toBe(i);
      const rich = { cred: 1e9, owned: {}, equipped: {} };
      expect(entitlement(rich, i)).toBe('locked');
      expect(shopReduce(rich, { type: 'buy', id: i.id }).ok).toBe(false);
    }
    for (let d = 0; d < 60; d++) for (const deal of dailyDeals(new Date(2027, 0, 1 + d))) expect(deal.source).not.toBe('mastery');
  });
  it('rewards are cosmetic or Cred / Flux-Dust only', () => {
    for (const rig of LIVE) for (const l of trackFor(rig)!.levels) for (const g of rewardById(l.rewardId)!.grants) {
      expect(['currency', 'unlock', 'item']).toContain(g.kind);
      if (g.kind === 'currency') expect(['cred', 'fluxDust']).toContain(g.currency);
    }
  });
  it('every cosmetic has something to render, for the right frame and Module', () => {
    for (const rig of LIVE) {
      const L = RIG_LOOK[rig]!;
      expect(CARD_BACKS[`back-m-${rig}`]).toBeDefined();
      for (const i of itemsOfType('TITLE', rig)) expect(TITLES[i.id]).toBe(i.name);
      for (const i of itemsOfType('ANIMATED_CREST', rig)) expect(CRESTS[i.id].src).toMatch(/^data:image\/svg\+xml/);
      for (const i of itemsOfType('TACTICAL_EMOTE', rig)) expect(EMOTES.find((e) => e.id === i.id)?.src).toMatch(/^data:image\/svg\+xml/);
      const vfx = itemsOfType('MODULE_VFX_OVERRIDE', rig);
      expect(vfx).toHaveLength(1);
      expect(MODULES.find((m) => m.id === vfx[0].targetModuleId)?.rig).toBe(rig);
      expect(HIT_FX[vfx[0].id].cards).toEqual([vfx[0].targetModuleId]);
      const ult = itemsOfType('ULTIMATE_FINISHER_VFX', rig);
      expect(FUSES.find((f) => f.id === ult[0].targetModuleId)?.rig).toBe(rig);
      expect(L.stinger.notes.length).toBeGreaterThan(0);
      expect(L.finisher.length).toBeGreaterThan(0);
      for (const s of itemsOfType('RIG_SKIN', rig)) expect(itemById(s.id)?.slot).toBe(`skin:${rig}`);
    }
  });
});
