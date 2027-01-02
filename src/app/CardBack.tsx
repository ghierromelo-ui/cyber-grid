// ─── Card backs ──────────────────────────────────────────────────────────────
// The face-down side of a Module: seen on the Rival's hand, and on the grid when
// both players' cards land before they flip at the reveal. Every back is drawn
// in CSS (a pattern, a trim and the Cyber-Grid emblem as the medallion), so new
// backs are one line here plus a pattern, and they stay sharp at any size.
import type { CSSProperties } from 'react';
import type { RigId } from '../engine';
import { LOGO_EMBLEM } from './brand';
import { RIG_LOOK } from './masteryRegistry';

type Pattern = 'grid' | 'circuit' | 'chevron' | 'hive' | 'slash' | 'plate' | 'dial' | 'rays' | 'stars' | 'rift' | 'hazard';
export interface BackDef { name: string; c1: string; c2: string; trim: string; glow: string; pattern: Pattern }

export const DEFAULT_BACK = 'back-standard';
export const CARD_BACKS: Record<string, BackDef> = {
  'back-standard': { name: 'Standard Grid', c1: '#1a2ab8', c2: '#060a4a', trim: '#5ff0ff', glow: 'rgba(95,240,255,.35)', pattern: 'grid' },
  'back-circuit': { name: 'Gold Circuit', c1: '#0d4a55', c2: '#04161f', trim: '#ffd86b', glow: 'rgba(255,216,107,.45)', pattern: 'circuit' },
  'back-chevron': { name: 'Pulse Chevron', c1: '#0b5a4c', c2: '#03201d', trim: '#3dffc5', glow: 'rgba(61,255,197,.35)', pattern: 'chevron' },
  'back-hive': { name: 'Neon Hive', c1: '#6a1170', c2: '#1d0430', trim: '#ff5ea8', glow: 'rgba(255,94,168,.45)', pattern: 'hive' },
  'back-striker': { name: 'Blade Edge', c1: '#7a1024', c2: '#12163f', trim: '#e9eef9', glow: 'rgba(255,90,110,.45)', pattern: 'slash' },
  'back-aegis': { name: 'Shell Plate', c1: '#1458a8', c2: '#06173f', trim: '#7cc8ff', glow: 'rgba(124,200,255,.4)', pattern: 'plate' },
  'back-chrono': { name: 'Clockwork', c1: '#4c2a9a', c2: '#130a38', trim: '#c3a6ff', glow: 'rgba(195,166,255,.45)', pattern: 'dial' },
  'back-salvage': { name: 'Scrap Yard', c1: '#3a1a6e', c2: '#0b0626', trim: '#ff6ad5', glow: 'rgba(255,106,213,.4)', pattern: 'hazard' },
  'back-zenith': { name: 'Visor Flare', c1: '#5a0d1a', c2: '#0b0508', trim: '#ffb43d', glow: 'rgba(255,60,80,.45)', pattern: 'rays' },
  'back-lobo': { name: 'Moon Fang', c1: '#0b2a6e', c2: '#030716', trim: '#7ee8ff', glow: 'rgba(77,216,255,.5)', pattern: 'slash' },
  'back-crux': { name: 'Fault Line', c1: '#5a0c1c', c2: '#0c0609', trim: '#ff3b5c', glow: 'rgba(255,59,92,.5)', pattern: 'slash' },
  'back-torch': { name: 'Wildfire', c1: '#7a1208', c2: '#120304', trim: '#ff8a1f', glow: 'rgba(255,106,31,.5)', pattern: 'rays' },
  'back-ember': { name: 'Ember Core', c1: '#a8330c', c2: '#2a0604', trim: '#ffb347', glow: 'rgba(255,140,40,.4)', pattern: 'rays' },
  'back-signal': { name: 'Deep Signal', c1: '#10124a', c2: '#02020f', trim: '#e7d7ff', glow: 'rgba(200,180,255,.8)', pattern: 'stars' },
  'back-beam': { name: 'Beam Lattice', c1: '#4a0710', c2: '#060204', trim: '#ff3b4a', glow: 'rgba(255,59,74,.5)', pattern: 'grid' },
  'back-railgun': { name: 'Railgun Rings', c1: '#0d5a6e', c2: '#061a2a', trim: '#ff6ad5', glow: 'rgba(255,106,213,.5)', pattern: 'dial' },
  'back-blademaster': { name: 'Blademaster Back', c1: '#8a1020', c2: '#250409', trim: '#ffd86b', glow: 'rgba(255,216,107,.55)', pattern: 'slash' },
  'back-junkyard': { name: 'Junkyard Back', c1: '#6e3a12', c2: '#1a0d04', trim: '#3dffc5', glow: 'rgba(61,255,197,.4)', pattern: 'hazard' },
  'back-rift': { name: 'Rift Back', c1: '#3a0b6e', c2: '#0a0220', trim: '#c37bff', glow: 'rgba(195,123,255,.6)', pattern: 'rift' },
};
// Mastery card backs (level 12 of each frame's track).
for (const [rig, L] of Object.entries(RIG_LOOK)) if (L) CARD_BACKS[`back-m-${rig}`] = { name: `${L.name} Mastery back`, c1: L.b, c2: L.dark, trim: L.a, glow: `${L.a}88`, pattern: L.back };
/** Rival bots play their frame's own back. */
export const RIG_BACK: Partial<Record<RigId, string>> = { striker: 'back-striker', aegis: 'back-aegis', chrono: 'back-chrono', salvage: 'back-salvage', zenith: 'back-zenith', torch: 'back-torch', lobo: 'back-lobo', crux: 'back-crux' };

export function CardBack({ id, className = '' }: { id?: string; className?: string }) {
  const d = CARD_BACKS[id ?? ''] ?? CARD_BACKS[DEFAULT_BACK];
  const style = { '--c1': d.c1, '--c2': d.c2, '--trim': d.trim, '--glow': d.glow } as CSSProperties;
  return (
    <span className={`cback cb-${d.pattern} ${className}`} style={style} aria-hidden="true">
      <span className="cb-pat" />
      <span className="cb-medal"><img src={LOGO_EMBLEM} alt="" draggable={false} /></span>
    </span>
  );
}
