// ─── Free paint jobs for every bot frame (no Cred needed) ────────────────────
// A paint is a colour filter over the frame's art. Shop skins are premium looks;
// paints are free and always available, so colour is never Shop-only.
import type { RigId } from '../engine';
export interface Paint {
  id: string; name: string; filter: string; swatch: string;
  /** Mastery paints: the unlock id that grants it, the frames it fits, and an optional aura overlay. */
  unlock?: string; rigs?: RigId[]; aura?: string; level?: number;
}

export const PAINTS: Paint[] = [
  { id: 'stock', name: 'Factory', filter: '', swatch: 'conic-gradient(#5ff0ff,#ffe14d,#5ff0ff)' },
  { id: 'azure', name: 'Azure', filter: 'hue-rotate(-30deg) saturate(1.2)', swatch: '#3d8bff' },
  { id: 'violet', name: 'Violet', filter: 'hue-rotate(60deg) saturate(1.15)', swatch: '#9a5cff' },
  { id: 'toxic', name: 'Toxic', filter: 'hue-rotate(-95deg) saturate(1.35)', swatch: '#7dff3d' },
  { id: 'sunset', name: 'Sunset', filter: 'hue-rotate(110deg) saturate(1.2)', swatch: '#ff7a3d' },
  { id: 'rose', name: 'Rose', filter: 'hue-rotate(140deg) saturate(.9) brightness(1.08)', swatch: '#ff6fae' },
  { id: 'steel', name: 'Steel', filter: 'grayscale(.85) brightness(1.08) contrast(1.1)', swatch: '#b8c2d6' },
  { id: 'shadow', name: 'Shadow', filter: 'brightness(.72) contrast(1.3) saturate(.8)', swatch: '#2a2f4a' },
  // Rig Mastery rewards (STRIKER-01)
  { id: 'solar-flare-amber', name: 'Solar Flare Amber', unlock: 'paint.solar-flare-amber', rigs: ['striker'], level: 10,
    filter: 'sepia(.35) saturate(1.7) hue-rotate(-12deg) brightness(1.06) drop-shadow(0 0 6px rgba(255,170,40,.75))', swatch: 'radial-gradient(circle,#ffd25a,#ff8a1f)' },
  { id: 'obsidian-valkyrie', name: 'Obsidian Valkyrie', unlock: 'paint.obsidian-valkyrie', rigs: ['striker'], level: 20,
    filter: 'grayscale(.5) sepia(.45) saturate(1.5) brightness(.6) contrast(1.55) drop-shadow(0 0 3px #ff2a4a)', swatch: 'linear-gradient(135deg,#111 50%,#d4a93a 50% 80%,#ff2a4a 80%)' },
  { id: 'ascendant-solar-prime', name: 'Ascendant Solar-Prime', unlock: 'paint.ascendant-solar-prime', rigs: ['striker'], level: 30, aura: 'solar-prime',
    filter: 'sepia(.3) saturate(1.25) brightness(1.15) contrast(1.05) drop-shadow(0 0 8px rgba(255,216,107,.9))', swatch: 'conic-gradient(#fff,#ffd86b,#fff,#ffd86b,#fff)' },
];
export const paintById = (id: string | undefined) => PAINTS.find((p) => p.id === id);
