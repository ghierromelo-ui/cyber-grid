import { describe, expect, it } from 'vitest';
import { RIGS, type RigId } from '../engine';
import { RIG_PORTRAIT } from './rigArt';
import { RIG_COLOR, RIG_INFO } from './rigInfo';

// The website lists every Rig in RIGS on its own; these are the pieces it needs for each one.
describe('every Rig can appear on the website', () => {
  for (const id of Object.keys(RIGS) as RigId[]) {
    it(id, () => {
      expect(RIG_PORTRAIT[id]?.stand, 'stand picture').toBeTruthy();
      expect(RIG_PORTRAIT[id]?.win, 'victory picture').toBeTruthy();
      expect(RIG_INFO[id]?.bio, 'bio').toBeTruthy();
      expect(RIG_INFO[id]?.ratings.length, 'ratings').toBeGreaterThan(0);
      expect(RIG_COLOR[id], 'colour').toMatch(/^#/);
    });
  }
});
