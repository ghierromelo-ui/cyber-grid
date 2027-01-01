// ─── Website media paths (files in public/media) ───
import type { RigId } from '../engine';

export const PLAY = './play/';
export const still = (n: string) => `./media/still-${n}.webp`;
/** A CSS url() that works from any page of the site. */
export const bg = (path: string) => `url("${new URL(path, document.baseURI).href}")`;
/** Each frame's wide banner art. A frame without one falls back to the arena clash still. */
export const RIG_BANNER: Partial<Record<RigId, string>> = {
  striker: './media/striker-banner.webp', aegis: './media/aegis-banner.webp', chrono: './media/chrono-banner.webp',
  salvage: './media/salvage-banner.webp', zenith: './media/zenith-banner.webp', torch: './media/torch-hero.webp',
  lobo: './media/lobo-banner.webp', crux: './media/crux-banner.webp',
};
export const bannerFor = (r: RigId) => RIG_BANNER[r] ?? still('clash');
/** Frames with more than one banner: their pages cycle through them. */
export const RIG_GALLERY: Partial<Record<RigId, string[]>> = { torch: ['./media/torch-hero.webp', './media/torch-punch.webp', './media/torch-eyes.webp'] };
