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
import salvageStand from './assets/salvage-stand.webp';
import salvageWin from './assets/salvage-win.webp';
import zenithStand from './assets/zenith-stand.webp';
import zenithWin from './assets/zenith-win.webp';
import torchStand from './assets/torch-stand.webp';
import torchWin from './assets/torch-win.webp';
import loboStand from './assets/lobo-stand.webp';
import loboWin from './assets/lobo-win.webp';
import cruxStand from './assets/crux-stand.webp';
import cruxWin from './assets/crux-win.webp';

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
  zenith: { stand: zenithStand, win: zenithWin },
  torch: { stand: torchStand, win: torchWin },
  lobo: { stand: loboStand, win: loboWin },
  crux: { stand: cruxStand, win: cruxWin },
} satisfies Record<RigId, RigPortrait>;
