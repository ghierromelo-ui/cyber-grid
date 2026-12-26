import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { PRESETS, answerOverclock, createMatch, moduleDef, newReplayLog, overclock } from '../engine';
import cfgJson from './data/rig_mastery_config.json';
import regJson from './data/rewards_registry.json';
import cfgSchema from '../../schemas/rig-mastery.schema.json';
import regSchema from '../../schemas/rewards-registry.schema.json';
import {
  REWARDS, TRACKS, addXp, claim, claimAll, collectionXp, levelOf, masteryOf, matchXp, overclockTurnWins, pendingLevels, rewardById, trackFor,
} from './mastery';
import { DEFAULT_MODULE_SLOTS, maxLoadouts, moduleSlotsOf, newProfile } from './profile';
import { settleMatch } from './settle';

const ajv = new Ajv2020({ allErrors: true });
const striker = trackFor('striker')!;
const fresh = () => newProfile('Neo', 'Volt', 'striker');
const xpFor = (level: number) => striker.levels[level - 1].xpRequired;

describe('Rig Mastery config', () => {
  it('config and registry match their JSON schemas', () => {
    expect(ajv.validate(cfgSchema, cfgJson), JSON.stringify(ajv.errors)).toBe(true);
    expect(ajv.validate(regSchema, regJson), JSON.stringify(ajv.errors)).toBe(true);
  });
  it('STRIKER-01: 30 levels in order, rising XP, every reward in the registry with a matching type', () => {
    expect(striker.rigId).toBe('STRIKER-01');
    expect(striker.levels.map((l) => l.level)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    for (let i = 1; i < 30; i++) expect(striker.levels[i].xpRequired).toBeGreaterThan(striker.levels[i - 1].xpRequired);
    const CAT: Record<string, string> = { EMOTE_PACK: 'EMOTE', RIG_SHADER: 'RIG_VISOR', RIG_SKIN: 'RIG_PALETTE', MASTER_CHASSIS: 'RIG_MASTER_SKIN' };
    for (const l of striker.levels) {
      const cat = rewardById(l.rewardId)?.category;
      // Lv29's crest is a BADGE-type level whose reward is the CREST category.
      expect(cat === (CAT[l.rewardType] ?? l.rewardType) || (l.rewardType === 'BADGE' && cat === 'CREST')).toBe(true);
    }
    expect(new Set(REWARDS.map((r) => r.id)).size).toBe(REWARDS.length);
    expect(TRACKS.every((t) => t.rig)).toBe(true);
  });
  it('seeds the exact reward table', () => {
    const at = (n: number) => rewardById(striker.levels[n - 1].rewardId)!;
    const types = striker.levels.map((l) => l.rewardType);
    expect(types).toEqual(['BADGE', 'CURRENCY', 'TITLE', 'CURRENCY', 'EMOTE_PACK', 'CUSTOM_SLOT', 'CURRENCY', 'BADGE', 'CURRENCY', 'RIG_SHADER',
      'CURRENCY', 'HIT_VFX', 'TITLE', 'CURRENCY', 'EMOTE_PACK', 'CUSTOM_SLOT', 'CURRENCY', 'AUDIO_STINGER', 'CURRENCY', 'RIG_SKIN',
      'CURRENCY', 'FORK_FINISH', 'TITLE', 'CURRENCY', 'EMOTE_PACK', 'BOARD_TRIM', 'GUARANTEED_FORK', 'CUSTOM_SLOT', 'BADGE', 'MASTER_CHASSIS']);
    expect(at(2).grants).toEqual([{ kind: 'currency', currency: 'syncBitsUniversal', amount: 100 }]);
    expect(at(14).grants).toEqual([{ kind: 'currency', currency: 'forkRerollCoins', amount: 2 }]);
    expect(at(17).grants).toEqual([{ kind: 'currency', currency: 'fluxDust', amount: 250 }]);
    expect(at(28).grants).toEqual([{ kind: 'slot', amount: 1 }, { kind: 'currency', currency: 'forkRerollCoins', amount: 3 }]);
    expect(at(29).grants.map((g) => (g.kind === 'unlock' ? g.id : ''))).toEqual(['crest.apex-striker', 'title.unstoppable-bus']);
    expect(at(1).name).toBe('Striker Boot-Log');
    expect(at(30).name).toContain('Ascendant Solar-Prime');
    expect(striker.levels.every((l) => l.isClaimable)).toBe(true);
  });
  it('rewards are cosmetic or upgrade fuel only: no Cred, Power, cards or Rigs', () => {
    for (const r of REWARDS) for (const g of r.grants) {
      expect(['currency', 'unlock', 'slot', 'godFork']).toContain(g.kind);
      if (g.kind === 'currency') expect(['syncBitsUniversal', 'fluxDust', 'forkRerollCoins']).toContain(g.currency);
    }
  });
});

describe('XP and claims', () => {
  it('nothing is granted until the player claims it, Level 1 included', () => {
    const r = addXp(fresh(), 'striker', xpFor(3));
    expect([r.from, r.to]).toEqual([0, 3]);
    expect(r.auto).toEqual([]);
    expect(r.profile.unlocks ?? []).not.toContain('feature.boot-log.striker');
    expect(pendingLevels(r.profile, 'striker').map((l) => l.level)).toEqual([1, 2, 3]);
    expect(claim(r.profile, 'striker', 1).profile.unlocks).toContain('feature.boot-log.striker');
  });
  it('claims are idempotent and need the level', () => {
    let p = addXp(fresh(), 'striker', xpFor(2)).profile;
    expect(claim(p, 'striker', 3).ok).toBe(false);
    const a = claim(p, 'striker', 2);
    expect(a.ok).toBe(true);
    p = a.profile;
    expect(p.syncBitsUniversal).toBe(100);
    const b = claim(p, 'striker', 2);
    expect(b.ok).toBe(false);
    expect(b.profile.syncBitsUniversal).toBe(100);
    expect(claimAll(p, 'striker').rewards.map((r) => r.id)).toEqual(['striker.boot-log']);
  });
  it('Claim All grants everything reached except the guaranteed Fork, which needs a card choice', () => {
    const base = fresh();
    let p = addXp(base, 'striker', xpFor(30)).profile;
    const all = claimAll(p, 'striker');
    p = all.profile;
    expect(all.rewards).toHaveLength(29);
    expect(pendingLevels(p, 'striker').map((l) => l.level)).toEqual([27]);
    expect(p.syncBitsUniversal).toBe(100 + 150 + 200);
    expect(p.fluxDust).toBe(150 + 250);
    expect(p.forkRerollCoins).toBe(1 + 1 + 2 + 2 + 2 + 3);
    expect(moduleSlotsOf(p)).toBe(DEFAULT_MODULE_SLOTS + 3);
    expect(maxLoadouts(p)).toBe(maxLoadouts(base));
    expect(p.wear).toMatchObject({ title: 'title.overdrive-cadet', badge: 'badge.adrenaline-core', crest: 'crest.apex-striker', trim: 'trim.striker-bus',
      rig: { striker: { visor: 'visor.solar-flare-amber', master: 'master.ascendant-solar-prime' } } });
    expect(p.unlocks).toEqual(expect.arrayContaining(['master.ascendant-solar-prime', 'palette.obsidian-valkyrie', 'fork.halftone-crimson', 'trim.striker-bus', 'emote.gg-cross-slash']));
    expect(claim(p, 'striker', 27).ok).toBe(false);
    expect(claim(p, 'striker', 27, 'giga-core').ok).toBe(false);
    const g = claim(p, 'striker', 27, 'pulse-3');
    expect(g.ok).toBe(true);
    expect(g.profile.collection!['pulse-3']).toMatchObject({ forks: ['prism-foil:gold-lightning'], show: 'prism-foil:gold-lightning' });
    expect(masteryOf(g.profile, 'striker').claimed).toHaveLength(30);
  });
  it('match XP: completion, win, streak and surges, weighted by mode', () => {
    const x = { won: true, finished: true, streakBefore: 2, fuses: 1, passive: { 'striker.refund': 1, 'striker.finalBoost': 2 }, ocTurns: 1 };
    const ladder = matchXp(striker, { ...x, mode: 'ladder' });
    expect(ladder.total).toBe(100 + 60 + 20 + 40 + 3 * 15 + 30);
    expect(matchXp(striker, { ...x, mode: 'breach' }).total).toBe(ladder.total);
    expect(matchXp(striker, { ...x, mode: 'sandbox' }).total).toBe(Math.round(ladder.total / 2));
    expect(matchXp(striker, { ...x, mode: 'port' }).total).toBe(0);
    expect(matchXp(striker, { ...x, mode: 'ladder', finished: false, won: false, fuses: 0, passive: {}, ocTurns: 0 }).total).toBe(0);
  });
  it('Overclocked-turn surge needs an accepted Overclock, a Blade/Pulse play and the lead after the scan', () => {
    const L = { rig: 'striker' as const, neutrals: PRESETS.striker }, A = { rig: 'aegis' as const, neutrals: PRESETS.aegis };
    let seed = 1, card = '';
    for (; seed < 200; seed++) {
      const c = createMatch(seed, L, A).players.p1.hand.find((h) => moduleDef(h.defId).cost === 1 && ['blade', 'pulse'].some((t) => (moduleDef(h.defId).tags as string[]).includes(t)));
      if (c) { card = c.uid; break; }
    }
    expect(card).not.toBe('');
    const plain = newReplayLog(seed, L, A);
    plain.actions.push({ t: 'turn', p1: [{ cardUid: card, tile: 5 }], p2: [] });
    expect(overclockTurnWins(plain, ['blade', 'pulse'])).toBe(0);
    const oc = newReplayLog(seed, L, A);
    oc.actions.push({ t: 'oc', p: 'p1' }, { t: 'ans', a: true }, { t: 'turn', p1: [{ cardUid: card, tile: 5 }], p2: [] });
    expect(answerOverclock(overclock(createMatch(seed, L, A), 'p1'), true).stakes).toBe(2);
    expect(overclockTurnWins(oc, ['blade', 'pulse'])).toBe(1);
    expect(overclockTurnWins(oc, ['shield'])).toBe(0);
  });
  it('collection surge: tagged Modules in a STRIKER-01 deck only', () => {
    const p = fresh();
    expect(collectionXp(p, 'edge-blade', 'upgrade')).toEqual([{ rig: 'striker', xp: 25 }]);
    expect(collectionXp(p, 'edge-blade', 'fork')).toEqual([{ rig: 'striker', xp: 60 }]);
    expect(collectionXp(p, 'barrier-bit', 'upgrade')).toEqual([]);
    expect(collectionXp(p, 'giga-core', 'upgrade')).toEqual([]);
  });
  it('settling the same match twice pays once (reconnect-safe), and feeds the damage counter', () => {
    const p = fresh(); const l = p.loadouts[0];
    const log = newReplayLog(5, l, { rig: 'aegis', neutrals: PRESETS.aegis });
    log.actions.push({ t: 'turn', p1: [], p2: [] });
    const x = { mode: 'ladder' as const, result: { winner: 'p1' as const, reason: 'score' as const, stakes: 2, scores: { p1: 31, p2: 20 }, tiles: { p1: 5, p2: 4 } }, loadout: l, rival: 'aegis' as const, rivalRating: 1000, fuses: 0, log };
    const a = settleMatch(p, x);
    expect(a.report.mastery?.xp).toBeGreaterThan(0);
    expect(masteryOf(a.profile, 'striker').damage).toEqual({ total: 31, best: 31, matches: 1 });
    const b = settleMatch(a.profile, x);
    expect(b.profile).toBe(a.profile);
    expect(b.profile.cred).toBe(a.profile.cred);
    expect(levelOf(striker, masteryOf(a.profile, 'striker').xp)).toBe(a.report.mastery?.to);
  });
});
