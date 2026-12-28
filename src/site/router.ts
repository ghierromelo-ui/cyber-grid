// ─── Website pages: hash routes, so GitHub Pages serves every page from one index.html ───
import { useEffect, useState } from 'react';
import { RIGS, type RigId } from '../engine';
import { updateById } from './updates';

export type Route =
  | { page: 'home' } | { page: 'characters' } | { page: 'character'; rig: RigId }
  | { page: 'updates' } | { page: 'update'; id: string }
  | { page: 'how' } | { page: 'cards' } | { page: 'modes' } | { page: 'ladder' } | { page: 'faq' };

/** Links from before the site had pages land on the matching page. */
const LEGACY: Record<string, Route> = {
  '#rules': { page: 'how' }, '#how': { page: 'how' }, '#frames': { page: 'characters' }, '#spotlight': { page: 'character', rig: 'torch' },
  '#reveal': { page: 'character', rig: 'zenith' }, '#library': { page: 'cards' }, '#cards': { page: 'cards' }, '#modes': { page: 'modes' },
  '#events': { page: 'modes' }, '#earn': { page: 'modes' }, '#ladder': { page: 'ladder' }, '#faq': { page: 'faq' }, '#top': { page: 'home' },
};

export function parse(hash: string): Route | null {
  if (!hash || hash === '#' || hash === '#/') return { page: 'home' };
  if (LEGACY[hash]) return LEGACY[hash];
  if (!hash.startsWith('#/')) return null; // an in-page anchor such as #main
  const [a, b] = hash.slice(2).split('/');
  if (a === 'characters' && b && b in RIGS) return { page: 'character', rig: b as RigId };
  if (a === 'characters') return { page: 'characters' };
  if (a === 'updates' && b && updateById(b)) return { page: 'update', id: b };
  if (a === 'updates') return { page: 'updates' };
  if (a === 'how-to-play') return { page: 'how' };
  if (a === 'cards' || a === 'modes' || a === 'faq') return { page: a };
  if (a === 'leaderboard') return { page: 'ladder' };
  return { page: 'home' };
}

export const href = {
  home: '#/', characters: '#/characters', character: (r: RigId) => `#/characters/${r}`,
  updates: '#/updates', update: (id: string) => `#/updates/${id}`,
  how: '#/how-to-play', cards: '#/cards', modes: '#/modes', ladder: '#/leaderboard', faq: '#/faq',
};

export function useRoute(): Route {
  const [r, setR] = useState<Route>(() => parse(location.hash) ?? { page: 'home' });
  useEffect(() => {
    const on = () => {
      const n = parse(location.hash);
      if (!n) return; // in-page anchor: let the browser scroll
      setR(n);
      scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}
