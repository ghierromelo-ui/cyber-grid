// ─── Scene art: full-bleed backdrops for menus, tiles and showcases ──────────
// The same stills the website uses, bundled into the game so every tab can show
// real artwork behind its tiles.
import type { RigId } from '../engine';
import type { ModeId } from './modes';
import { RIG_BANNER } from './Events';
import clash from './assets/scenes/still-clash.webp';
import aegisCharge from './assets/scenes/still-aegis-charge.webp';
import breach from './assets/scenes/still-breach.webp';
import strikerDash from './assets/scenes/still-striker-dash.webp';
import zenithCharge from './assets/scenes/still-zenith-charge.webp';
import drill from './assets/scenes/still-drill.webp';

export const SCENE = { clash, aegisCharge, breach, strikerDash, zenithCharge, drill };

/** One scene per mode, for the mode tiles and mission rows. */
export const MODE_ART: Record<ModeId, string> = {
  ladder: clash, sandbox: aegisCharge, breach, port: strikerDash, pvp: zenithCharge,
};

/** A wide action scene for each Rig: its own banner when it has one, else a scene it stars in. */
export const rigScene = (rig: RigId): string =>
  rig === 'striker' ? strikerDash : rig === 'aegis' ? aegisCharge : rig === 'zenith' ? zenithCharge : RIG_BANNER[rig]?.still ?? clash;
