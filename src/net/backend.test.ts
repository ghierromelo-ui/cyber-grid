import { describe, expect, it } from 'vitest';
import { accountsEnabled, leaderRow, session, topPlayers } from './backend';

describe('website backend without Supabase keys', () => {
  it('stays off and answers safely', async () => {
    expect(accountsEnabled).toBe(false);
    expect(await session()).toBeNull();
    expect(await topPlayers()).toEqual([]);
  });
});

describe('leaderboard row', () => {
  const base = { handle: '  Neo ', botRig: 'aegis', stats: { matches: 10, wins: 7 }, ladder: { rank: 12, mmr: 1123.6 } };
  it('keeps only public fields, inside the database ranges', () => {
    expect(leaderRow('u1', base)).toEqual({ user_id: 'u1', handle: 'Neo', bot_rig: 'aegis', rank: 12, mmr: 1124, wins: 7, matches: 10 });
    const wild = leaderRow('u1', { ...base, handle: 'x'.repeat(40), stats: { matches: 3, wins: 9 }, ladder: { rank: 140, mmr: -5 } })!;
    expect(wild.handle).toHaveLength(24);
    expect([wild.rank, wild.mmr, wild.wins]).toEqual([100, 0, 3]);
  });
  it('skips profiles with no handle or an unknown frame', () => {
    expect(leaderRow('u1', { ...base, handle: '' })).toBeNull();
    expect(leaderRow('u1', { ...base, botRig: 'nope' })).toBeNull();
  });
});
