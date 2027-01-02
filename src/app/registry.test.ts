// Rewards Registry, wallet, Fork rerolls, the guaranteed God-Fork and persistence.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BADGES, CRESTS, EMOTES, HIT_FX, MASTERS, TITLES, TOGGLES, TRIM_SRC, VISORS, assetJson } from './cosmetics';
import { FINISHES, FORK_FINISHES, forkPool, grantFork, reroll, resolveGodFork, upgrade, fork, type Purse } from './kernel';
import { REWARDS, addXp, claim, claimAll, pendingLevels, rewardById, trackFor } from './mastery';
import { PAINTS } from './paints';
import { applyPreset, savePreset } from './presets';
import { DEFAULT_MODULE_SLOTS, looksFor, migrateProfile, moduleSlotsOf, newProfile, type Profile } from './profile';
import { PALETTES, remapPixel } from './remap';

const ROOT = resolve(__dirname);
const css = readFileSync(resolve(ROOT, 'styles.css'), 'utf8');
const audioSrc = readFileSync(resolve(ROOT, 'audio.ts'), 'utf8');
const striker = trackFor('striker')!;
/** STRIKER-01's hand-made rewards (the other frames' tracks come from the registry; see masteryRegistry.test.ts). */
const STRIKER_REWARDS = REWARDS.filter((r) => r.id.startsWith('striker.'));
const fresh = () => newProfile('Neo', 'Volt', 'striker');
const atLevel = (lv: number) => addXp(fresh(), 'striker', striker.levels[lv - 1].xpRequired).profile;
const roundTrip = (p: Profile): Profile => migrateProfile(JSON.parse(JSON.stringify(p)));

describe('Rewards Registry', () => {
  it('covers all 30 STRIKER-01 rewards with the full metadata', () => {
    expect(STRIKER_REWARDS).toHaveLength(30);
    for (const l of striker.levels) expect(rewardById(l.rewardId), l.rewardId).toBeDefined();
    for (const r of STRIKER_REWARDS) {
      expect(r.name).toBeTruthy();
      expect(typeof r.isAnimated).toBe('boolean');
      expect([null, 'STRIKER-01']).toContain(r.rigRestriction);
    }
    expect(rewardById('striker.master-chassis')).toMatchObject({ category: 'RIG_MASTER_SKIN', rigRestriction: 'STRIKER-01', isAnimated: true, rarity: 'legendary' });
    expect(rewardById('striker.bits-100')).toMatchObject({ category: 'CURRENCY', rigRestriction: null });
  });
  it('every assetRef resolves to a real file, CSS class, audio cue or wallet field', () => {
    const wallet = ['syncBitsUniversal', 'fluxDust', 'forkRerollCoins'];
    for (const r of STRIKER_REWARDS) {
      const [kind, ref] = [r.assetRef.slice(0, r.assetRef.indexOf(':')), r.assetRef.slice(r.assetRef.indexOf(':') + 1)];
      if (kind === 'asset') expect(existsSync(resolve(ROOT, 'assets', ref)), r.assetRef).toBe(true);
      else if (kind === 'css') expect(css.includes(`.${ref}`) || ref.startsWith('ptitle-') || ref.startsWith('fk-'), r.assetRef).toBe(true);
      else if (kind === 'sfx') expect(audioSrc).toContain(`'${ref}'`);
      else if (kind === 'currency') expect(wallet).toContain(ref);
      else throw new Error(`Unknown assetRef kind: ${r.assetRef}`);
    }
  });
  it('every unlock has something to render and an equip slot', () => {
    const forkUnlocks = FORK_FINISHES.flatMap((f) => (f.unlock ? [f.unlock] : []));
    const palettes = PAINTS.flatMap((p) => (p.unlock ? [p.unlock] : []));
    const known = new Set([...Object.keys(TITLES), ...Object.keys(BADGES), ...Object.keys(CRESTS), ...EMOTES.map((e) => e.id), ...Object.keys(VISORS),
      ...Object.keys(MASTERS), ...Object.keys(TOGGLES), ...forkUnlocks, ...palettes, 'feature.boot-log.striker']);
    for (const r of STRIKER_REWARDS) for (const g of r.grants) if (g.kind === 'unlock') expect(known.has(g.id), g.id).toBe(true);
    expect(EMOTES.filter((e) => e.pack > 0).map((e) => e.name)).toEqual(['Blade Salute', 'Overclock Grin', 'Static Sweat', 'Chain-Fuse Hype', 'Calculated', 'Redline Alarm', 'Limit Break Aura', 'GG Cross-Slash']);
    expect(EMOTES.filter((e) => e.animated && e.pack > 0).map((e) => e.pack)).toEqual([3, 3]);
    expect(HIT_FX['hitfx.crimson-arcs'].cards).toEqual(['pulse-1', 'pulse-2', 'pulse-3', 'edge-blade']);
    expect(TRIM_SRC['trim.striker-bus']).toBeTruthy();
    expect(Object.keys(VISORS['visor.solar-flare-amber'].masks).sort()).toEqual(['battle', 'lose', 'stand', 'win']);
    expect(assetJson('asset:cosmetics/rigs/ascendant-solar-prime.json')).toMatchObject({ finisher: { turn: 5 } });
  });
  it('palette remap shaders recolour colour families and keep skin and line art', () => {
    const val = PALETTES['obsidian-valkyrie'].rules;
    const [r, g, b] = remapPixel(40, 60, 140, val); // navy armour → matte black
    expect(Math.max(r, g, b)).toBeLessThan(70);
    const [cr, cg, cb] = remapPixel(90, 230, 255, val); // cyan energy → crimson
    expect(cr).toBeGreaterThan(cg + 80); expect(cr).toBeGreaterThan(cb + 40);
    expect(remapPixel(240, 200, 170, val)).toEqual([240, 200, 170]); // skin unchanged
    expect(remapPixel(10, 10, 12, val)).toEqual([10, 10, 12]); // ink lines unchanged
    const [gr, gg, gb] = remapPixel(230, 180, 40, PALETTES['ascendant-solar-prime'].rules); // gold stays gold
    expect(gr).toBeGreaterThan(gb + 100); expect(gg).toBeGreaterThan(gb);
  });
});

describe('Currencies', () => {
  const purse = (o: Partial<Purse> = {}): Purse => ({ dust: 0, ubits: 0, rerolls: 0, collection: {}, ...o });
  it('upgrades spend the Module’s own Sync-Bits first, then universal ones, plus Flux-Dust', () => {
    const p = purse({ dust: 500, ubits: 30, collection: { 'edge-blade': { tier: 0, bits: 3 } } });
    const cost = FINISHES[1];
    const r = upgrade(p, 'edge-blade');
    expect(r.ok).toBe(true);
    expect(r.purse.collection['edge-blade']).toMatchObject({ tier: 1, bits: 0 });
    expect(r.purse.ubits).toBe(30 - (cost.bits - 3));
    expect(r.purse.dust).toBe(500 - cost.dust);
  });
  it('refuses without enough and changes nothing', () => {
    const p = purse({ dust: 10, ubits: 100, collection: { 'edge-blade': { tier: 0, bits: 0 } } });
    const r = upgrade(p, 'edge-blade');
    expect(r.ok).toBe(false);
    expect(r.purse).toBe(p);
    const q = purse({ dust: 999, ubits: 1, collection: { 'edge-blade': { tier: 0, bits: 0 } } });
    expect(upgrade(q, 'edge-blade').ok).toBe(false);
  });
  it('rewards pay into the named wallet fields; slots raise preset capacity', () => {
    let p = atLevel(7);
    for (const l of [2, 4, 6, 7]) p = claim(p, 'striker', l).profile;
    expect(p).toMatchObject({ syncBitsUniversal: 100, forkRerollCoins: 1, fluxDust: 150, customModuleSlots: DEFAULT_MODULE_SLOTS + 1 });
  });
});

describe('Fork Reroll Coins', () => {
  const ctx = { seed: 42, unlocks: ['fork.halftone-crimson'] };
  const forked = () => {
    const p: Purse = { dust: 1000, ubits: 0, rerolls: 2, collection: { 'pulse-3': { tier: 5, bits: 100 } } };
    const f = fork(p, 'pulse-3', ctx);
    expect(f.ok).toBe(true);
    return { purse: f.purse, key: f.key! };
  };
  it('a finish reroll keeps the flare; a flare reroll keeps the finish; each costs one coin', () => {
    const { purse, key } = forked();
    const [fin, fl] = key.split(':');
    const a = reroll(purse, 'pulse-3', ctx, 'finish');
    expect(a.ok).toBe(true);
    const [fin2, fl2] = a.key!.split(':');
    expect(fl2).toBe(fl); expect(fin2).not.toBe(fin);
    expect(a.purse.rerolls).toBe(1);
    expect(a.purse.collection['pulse-3'].forks).toEqual([a.key]);
    const b = reroll(a.purse, 'pulse-3', ctx, 'flare');
    expect(b.ok).toBe(true);
    expect(b.key!.split(':')[0]).toBe(fin2); expect(b.key!.split(':')[1]).not.toBe(fl2);
    expect(b.purse.rerolls).toBe(0);
    expect(forkPool(ctx)).toContain(b.key);
  });
  it('is deterministic, needs a coin, and never rolls a look the Module owns', () => {
    const { purse } = forked();
    expect(reroll(purse, 'pulse-3', ctx, 'finish').key).toBe(reroll(purse, 'pulse-3', ctx, 'finish').key);
    const broke = { ...purse, rerolls: 0 };
    const r = reroll(broke, 'pulse-3', ctx, 'flare');
    expect(r.ok).toBe(false); expect(r.purse).toBe(broke);
    expect(reroll(purse, 'edge-blade', ctx).ok).toBe(false); // not Forked
    for (let i = 0; i < 20; i++) {
      const x = reroll({ ...purse, rerolls: 1 }, 'pulse-3', { ...ctx, seed: i }, i % 2 ? 'flare' : 'finish');
      if (x.ok) expect(new Set(x.purse.collection['pulse-3'].forks).size).toBe(x.purse.collection['pulse-3'].forks!.length);
    }
  });
  it('Halftone Crimson joins the Fork pool only once unlocked; Prism-Foil never rolls', () => {
    expect(forkPool({ seed: 1 }).some((k) => k.startsWith('halftone-crimson:'))).toBe(false);
    expect(forkPool(ctx).some((k) => k.startsWith('halftone-crimson:'))).toBe(true);
    expect(forkPool(ctx).some((k) => k.includes('prism-foil') || k.includes('gold-lightning'))).toBe(false);
  });
});

describe('Guaranteed God-Fork (Prismatic Overdrive Pack)', () => {
  const KEY = 'prism-foil:gold-lightning', CARDS = ['edge-blade', 'pulse-3'];
  it('resolves deterministically from what you own', () => {
    expect(resolveGodFork({}, KEY, CARDS)).toEqual({ kind: 'choose', cards: CARDS });
    expect(resolveGodFork({}, KEY, CARDS, 'pulse-3')).toEqual({ kind: 'fork', card: 'pulse-3' });
    const one = grantFork({}, 'edge-blade', KEY);
    expect(resolveGodFork(one, KEY, CARDS)).toEqual({ kind: 'fork', card: 'pulse-3' });
    expect(resolveGodFork(one, KEY, CARDS, 'edge-blade')).toEqual({ kind: 'fork', card: 'pulse-3' });
    expect(resolveGodFork(grantFork(one, 'pulse-3', KEY), KEY, CARDS)).toEqual({ kind: 'fallback' });
  });
  it('grants once, auto-picks the only unowned Module, and pays the fallback when both own it', () => {
    const p27 = atLevel(27);
    // Edge-Blade already has the look: the pack goes to Pulse-3 with no choice, so Claim All includes it.
    const pre = { ...p27, collection: grantFork({}, 'edge-blade', KEY) };
    const all = claimAll(pre, 'striker');
    expect(pendingLevels(all.profile, 'striker')).toEqual([]);
    expect(all.profile.collection!['pulse-3'].forks).toEqual([KEY]);
    expect(claim(all.profile, 'striker', 27).ok).toBe(false); // no double grant
    // Both own it: fallback currency instead.
    const both = { ...p27, collection: grantFork(grantFork({}, 'edge-blade', KEY), 'pulse-3', KEY) };
    const r = claim(both, 'striker', 27);
    expect(r.ok).toBe(true);
    expect(r.profile.fluxDust).toBe(300); expect(r.profile.forkRerollCoins).toBe(3);
    expect(r.profile.collection).toEqual(both.collection);
    const again = claim(r.profile, 'striker', 27);
    expect(again.ok).toBe(false); expect(again.profile.fluxDust).toBe(300);
  });
});

describe('Persistence', () => {
  it('old saves migrate to the new wallet fields, unlock ids and equip slots (and migration is idempotent)', () => {
    const old = { ...fresh(), dust: 70, ubits: 5, rerolls: 2, slots: 2, unlocks: ['paint.solar-flare-amber', 'paint.ascendant-solar-prime', 'badge.apex-striker', 'title.overdrive-cadet'],
      paint: { striker: 'ascendant-solar-prime' }, wear: { badge: 'badge.apex-striker' } } as unknown as Profile;
    const p = migrateProfile(old);
    expect(p).toMatchObject({ fluxDust: 70, syncBitsUniversal: 5, forkRerollCoins: 2, customModuleSlots: 3 });
    expect(p).not.toHaveProperty('dust');
    expect(p.unlocks).toEqual(['visor.solar-flare-amber', 'master.ascendant-solar-prime', 'crest.apex-striker', 'title.overdrive-cadet']);
    expect(p.wear).toEqual({ crest: 'crest.apex-striker', rig: { striker: { master: 'master.ascendant-solar-prime' } } });
    expect(p.paint?.striker).toBeUndefined();
    expect(migrateProfile(p)).toEqual(p);
  });
  it('equipped cosmetics and look presets survive a save and reload', () => {
    let p = claimAll(atLevel(30), 'striker').profile;
    // Claiming equips nothing; the player wears what they choose.
    expect(p.wear ?? {}).toEqual({});
    p = { ...p, paint: { striker: 'obsidian-valkyrie' }, wear: {
      title: 'title.overdrive-cadet', badge: 'badge.adrenaline-core', crest: 'crest.apex-striker', hitFx: 'hitfx.crimson-arcs', stinger: 'stinger.turbine-redline', trim: 'trim.striker-bus',
      rig: { striker: { visor: 'visor.solar-flare-amber', master: 'master.ascendant-solar-prime' } } } };
    const before = looksFor(p, 'striker');
    expect(before).toMatchObject({ palette: 'ascendant-solar-prime', aura: 'solar-prime', finisher: 'solar-prime', visor: 'visor.solar-flare-amber',
      title: 'title.overdrive-cadet', badge: 'badge.adrenaline-core', crest: 'crest.apex-striker', hitFx: 'hitfx.crimson-arcs', stinger: 'stinger.turbine-redline', trim: 'trim.striker-bus' });
    // Without the master chassis, the Obsidian Valkyrie palette shows.
    const noMaster = { ...p, wear: { ...p.wear, rig: { striker: { visor: 'visor.solar-flare-amber' } } } };
    expect(looksFor(noMaster, 'striker').palette).toBe('obsidian-valkyrie');
    expect(looksFor(roundTrip(p), 'striker')).toEqual(before);

    p = { ...p, collection: grantFork(grantFork({}, 'edge-blade', 'ink:sparks'), 'edge-blade', 'noir:frost'), owned: { ...p.owned, 'foil-gold': 1 }, equipped: { foil: 'foil-gold' } };
    const s = savePreset(p, 'Crimson run');
    expect(s.ok).toBe(true);
    const saved = roundTrip(s.profile);
    expect(saved.lookPresets).toEqual(s.profile.lookPresets);
    // Change the look, then apply the preset after a reload.
    const changed = { ...saved, collection: { ...saved.collection, 'edge-blade': { ...saved.collection!['edge-blade'], show: 'ink:sparks' } }, equipped: {} };
    const a = applyPreset(changed, saved.lookPresets![0].id);
    expect(a.ok).toBe(true);
    expect(a.profile.collection!['edge-blade'].show).toBe('noir:frost');
    expect(a.profile.equipped?.foil).toBe('foil-gold');
  });
  it('preset slots cap saves; a preset never grants a look you no longer own', () => {
    let p: Profile = { ...fresh(), collection: grantFork({}, 'pulse-1', 'ink:sparks') };
    expect(moduleSlotsOf(p)).toBe(DEFAULT_MODULE_SLOTS);
    const a = savePreset(p, 'One'); expect(a.ok).toBe(true); p = a.profile;
    const b = savePreset(p, 'Two'); expect(b.ok).toBe(false);
    const id = p.lookPresets![0].id;
    expect(savePreset(p, 'One v2', id).ok).toBe(true); // overwrite is always allowed
    p = { ...p, customModuleSlots: 2 };
    expect(savePreset(p, 'Two').ok).toBe(true);
    // The Fork was rerolled away: the preset skips it.
    const lost = { ...p, collection: { 'pulse-1': { tier: 5, bits: 0, forks: ['glitch:static'], show: 'glitch:static' } } };
    const r = applyPreset(lost, id);
    expect(r.skipped).toBe(1);
    expect(r.profile.collection!['pulse-1'].show).toBe('glitch:static');
  });
});
