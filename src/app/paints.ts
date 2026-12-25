// ─── Free paint jobs for every bot frame (no Cred needed) ────────────────────
// A paint is a colour filter over the frame's art. Shop skins are premium looks;
// paints are free and always available, so colour is never Shop-only.
import type { RigId } from '../engine';
export interface Paint {
  id: string; name: string; filter: string; swatch: string;
  /** Mastery palettes: the unlock id that grants it and the frames it fits. */
  unlock?: string; rigs?: RigId[]; level?: number;
  /** A palette remap (assets/cosmetics/palettes) instead of a CSS filter. */
  palette?: string;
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
  { id: 'obsidian-valkyrie', name: 'Obsidian Valkyrie', unlock: 'palette.obsidian-valkyrie', rigs: ['striker'], level: 20, filter: '',
    palette: 'obsidian-valkyrie', swatch: 'linear-gradient(135deg,#111 50%,#d4a93a 50% 80%,#ff2a4a 80%)' },
];
export const paintById = (id: string | undefined) => PAINTS.find((p) => p.id === id);
