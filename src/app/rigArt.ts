// ─── Bot frame portraits: one entry per Rig, shared by the game and the website ─
// The website builds its Frames section, leaderboard icons and frame tabs from this
// list and from RIGS, so a new Rig shows up on the site as soon as it is added here.
// TypeScript refuses to build until every Rig has both pictures.
import type { RigId } from '../engine';
// The art files kept their names from before STRIKER-01 and AEGIS-09 swapped looks:
// aegis-*.webp is STRIKER-01 (blade) and striker-*.webp is AEGIS-09 (beetle). Same mapping as Bot.tsx.
import strikerStand from './assets/aegis-stand.webp';
import strikerWin from './assets/aegis-win.webp';
import aegisStand from './assets/striker-stand.webp';
import aegisWin from './assets/striker-win.webp';
import chronoStand from './assets/chrono-stand.webp';
import chronoWin from './assets/chrono-win.webp';
// SALVAGE-04 is drawn in vector (Bot.tsx); these are static renders of it (rendered from the Bot component).
import salvageStand from './assets/salvage-stand.svg';
import salvageWin from './assets/salvage-win.svg';

export interface RigPortrait {
  /** At-rest pose: tabs, icons, leaderboard rows. */
  stand: string;
  /** Victory pose: the big picture on the website. */
  win: string;
}

export const RIG_PORTRAIT = {
  striker: { stand: strikerStand, win: strikerWin },
  aegis: { stand: aegisStand, win: aegisWin },
  chrono: { stand: chronoStand, win: chronoWin },
  salvage: { stand: salvageStand, win: salvageWin },
} satisfies Record<RigId, RigPortrait>;
