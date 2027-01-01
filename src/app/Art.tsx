// Original line-art glyphs for every Module, fuse and rig. Pure SVG, no assets.
import type { ReactElement } from 'react';
import type { RigId } from '../engine';
import { Bot } from './Bot';

// Illustrated card art supplied by the game's artist. Any Module or fuse
// without a picture falls back to its line glyph.
const ART = import.meta.glob('./assets/cards/*.webp', { eager: true, import: 'default' }) as Record<string, string>;
const CARD_ART: Record<string, string> = Object.fromEntries(Object.entries(ART).map(([k, v]) => [k.replace(/^.*\/|\.webp$/g, ''), v]));
export const hasCardArt = (id: string) => id in CARD_ART;

// Full card artwork (frame, title and pop-out effects drawn in), 3:4, in a large and a small size.
const FULL = import.meta.glob('./assets/cards-full/*.webp', { eager: true, import: 'default' }) as Record<string, string>;
const FULL_ART: Record<string, { lg: string; sm: string }> = {};
for (const [k, v] of Object.entries(FULL)) {
  const m = /\/([^/]+?)(\.sm)?\.webp$/.exec(k)!;
  (FULL_ART[m[1]] ??= { lg: v, sm: v })[m[2] ? 'sm' : 'lg'] = v;
}
export const hasFullArt = (id: string) => id in FULL_ART;
/** The full card picture; the browser picks the size it needs for the screen. */
export function FullPic({ id, sizes = '200px' }: { id: string; sizes?: string }) {
  const a = FULL_ART[id];
  return <img className={`fullpic id-${id}`} src={a.sm} srcSet={`${a.sm} 600w, ${a.lg} 1296w`} sizes={sizes} alt="" draggable={false} decoding="async" />;
}

const P = (d: string) => <path d={d} />;
const pulse = (n: number) => (
  <>
    <circle cx="9" cy="16" r="3" fill="currentColor" />
    {[0, 1, 2].slice(0, n).map((i) => <path key={i} d={`M${14 + i * 5} ${8 - i * 2} Q ${20 + i * 5} 16 ${14 + i * 5} ${24 + i * 2}`} />)}
  </>
);

const G: Record<string, ReactElement> = {
  // SALVAGE-04
  'garbage-collect': <>{P('M8 9 H24 M13 9 V6 H19 V9 M10 9 L11.5 27 H20.5 L22 9')}{P('M14 14 V22 M18 14 V22')}</>,
  'hot-patch': <>{P('M6 13 L13 6 L26 19 L19 26 Z')}{P('M14 14 L18 18 M18 14 L14 18')}</>,
  'corrupt-cache': <>{P('M5 7 H27 V25 H5 Z')}{P('M5 14 H13 L15 11 L18 18 L20 14 H27')}{P('M9 21 H12 M20 21 H23')}</>,
  'recycle-core': <>{P('M16 5 L22 15 M22 15 L24 10 M22 15 L17 14')}{P('M26 22 H14 M14 22 L17 26 M14 22 L17 18')}{P('M7 21 L12 11 M12 11 L7 12 M12 11 L13 16')}</>,
  'reroute-cache': <>{P('M4 10 H10 Q16 10 18 16 Q20 22 26 22 H28 M24 18 L28 22 L24 26')}{P('M4 22 H10 Q13 22 14.5 19 M18 13 Q20 10 26 10 H28 M24 6 L28 10 L24 14')}</>,
  'ghost-swap': <>{P('M9 26 V13 A7 7 0 0 1 23 13 V26 L20 23.5 L16 26 L12 23.5 Z')}{P('M12.5 14 H13 M19 14 H19.5')}{P('M5 7 L9 3 M5 7 L9 11 M5 7 H12')}</>,
  'dead-sector': <>{P('M6 6 H26 V26 H6 Z')}{P('M10 10 L22 22 M22 10 L10 22')}</>,
  'zero-waste': <><circle cx="16" cy="16" r="11" />{P('M16 8 L20 14 M20 14 L21 10 M20 14 L16 13.5 M22 21 H13 M13 21 L15 24 M13 21 L15 18 M10 18 L13 12 M13 12 L9.5 13 M13 12 L13.5 15.5')}</>,
  'edge-blade': <>{P('M7 25 L23 6 L26 9 L10 26 Z')}{P('M5 23 L11 29')}</>,
  'arc-blade': <>{P('M6 26 Q7 8 27 5 Q15 13 12 26 Z')}{P('M4 24 L10 30')}</>,
  'lance-blade': <>{P('M16 2 L21 12 H17.5 V30 H14.5 V12 H11 Z')}</>,
  'volt-node': <>{P('M19 2 L8 18 H15 L13 30 L25 13 H17.5 Z')}</>,
  'barrier-bit': <>{P('M16 3 L27 9.5 V22.5 L16 29 L5 22.5 V9.5 Z')}{P('M16 9 L21.5 12.2 V19.8 L16 23 L10.5 19.8 V12.2 Z')}</>,
  'cryo-spike': <>{P('M16 3 V29 M4.7 9.5 L27.3 22.5 M4.7 22.5 L27.3 9.5 M12 5 L16 9 L20 5 M12 27 L16 23 L20 27')}</>,
  'glitch-mine': <>{P('M5 5 H15 V15 H5 Z M17 17 H27 V27 H17 Z M19 5 H27 V11 M5 19 V27 H11')}</>,
  'data-drain': <>{P('M4 6 H28 L18.5 17 V27 L13.5 30 V17 Z')}{P('M10 10 H22')}</>,
  'pulse-1': pulse(1), 'pulse-2': pulse(2), 'pulse-3': pulse(3),
  'hydro-node': <>{P('M16 3 C16 3 6 15 6 20.5 A10 10 0 0 0 26 20.5 C26 15 16 3 16 3 Z')}{P('M11 20 A5 5 0 0 0 16 25')}</>,
  'packet-scout': <>{P('M3 16 Q16 4 29 16 Q16 28 3 16 Z')}<circle cx="16" cy="16" r="4.5" /></>,
  'firewall-wall': <>{P('M4 6 H28 V26 H4 Z M4 12.7 H28 M4 19.3 H28 M12 6 V12.7 M22 6 V12.7 M8 12.7 V19.3 M18 12.7 V19.3 M12 19.3 V26 M22 19.3 V26')}</>,
  'virus-bug': <><circle cx="16" cy="17" r="7" />{P('M16 10 V6 M9 14 L4 11 M9 20 L4 23 M23 14 L28 11 M23 20 L28 23 M12 7 L13.5 10 M20 7 L18.5 10')}</>,
  'overclock-mod': <>{P('M5 22 A12 12 0 1 1 27 22')}{P('M16 20 L23 10')}<circle cx="16" cy="20" r="2" fill="currentColor" /></>,
  'emp-pulse': <>{P('M16 2 L18.5 12 L28 8 L20.5 15.5 L30 20 L19.5 20 L22 30 L16 22 L10 30 L12.5 20 L2 20 L11.5 15.5 L4 8 L13.5 12 Z')}</>,
  'mirror-node': <>{P('M15 4 V28 L4 28 Z')}{P('M17 4 V28 L28 28 Z')}</>,
  'laser-turret': <>{P('M6 28 H26 L23 20 H9 Z')}{P('M11 20 A5 5 0 0 1 21 20')}{P('M16 15 L29 4')}</>,
  'giga-core': <><circle cx="16" cy="16" r="9" /><circle cx="16" cy="16" r="4" fill="currentColor" />{P('M16 2 V6 M16 26 V30 M2 16 H6 M26 16 H30')}</>,
  'omni-blade': <>{P('M5 27 L25 4 L28 7 L8 29 Z')}{P('M27 27 L7 4 L4 7 L24 29 Z')}<circle cx="16" cy="16" r="3" fill="currentColor" /></>,
  'zero-kelvin': <>{P('M16 2 L28 9 V23 L16 30 L4 23 V9 Z')}{P('M16 8 V24 M9 12 L23 20 M9 20 L23 12')}</>,
  'i-shield': <>{P('M16 3 L27 7 V16 Q27 25 16 29 Q5 25 5 16 V7 Z')}</>,
  'i-chain': <>{P('M4 16 A6 6 0 0 1 10 10 H15 A6 6 0 0 1 15 22 H10 A6 6 0 0 1 4 16 Z M17 10 H22 A6 6 0 0 1 22 22 H17')}</>,
  'i-off': <>{P('M16 3 V15 M9 7.5 A11 11 0 1 0 23 7.5')}</>,
  'tick-lock': <><circle cx="16" cy="17" r="11" />{P('M16 10 V17 L21 20 M13 3 H19')}</>,
  'phase-echo': <><circle cx="12" cy="16" r="7" /><circle cx="20" cy="16" r="7" strokeDasharray="3 3" /></>,
  'hourglass-mine': <>{P('M8 4 H24 M8 28 H24 M10 4 Q10 13 16 16 Q22 13 22 4 M10 28 Q10 19 16 16 Q22 19 22 28')}{P('M13 25 H19')}</>,
  'haste-bus': <>{P('M3 11 H17 M3 16 H21 M3 21 H17')}{P('M19 8 L29 16 L19 24')}</>,
  'epoch-rewind': <>{P('M8 9 A10 10 0 1 1 6 18')}{P('M3 6 L8 9 L5 14')}{P('M16 10 V16 L12 19')}</>,
  'sync-relay': <><circle cx="7" cy="16" r="4" /><circle cx="25" cy="16" r="4" />{P('M11 13 Q16 8 21 13 M11 19 Q16 24 21 19')}</>,
  'flux-capacitor': <>{P('M16 4 V14 L6 24 M16 14 L26 24')}<circle cx="16" cy="14" r="3" fill="currentColor" />{P('M4 4 L9 6 M28 4 L23 6')}</>,
  'cadence-blade': <>{P('M7 25 L23 6 L26 9 L10 26 Z')}{P('M24 22 A4 4 0 1 0 28 26 M26 22 V24 H28')}</>,
  'paradox-edge': <>{P('M5 27 L21 6 L24 9 L8 29 Z')}{P('M11 27 L27 6 L30 9 L14 29 Z')}<circle cx="6" cy="8" r="3" /></>,
  'i-stasis': <><circle cx="16" cy="16" r="12" />{P('M16 9 V16 L21 19')}</>,
  'i-quick': <>{P('M19 2 L8 18 H15 L13 30 L25 13 H17.5 Z')}</>,
  'i-echo': <>{P('M8 9 A10 10 0 1 1 6 18 M3 6 L8 9 L5 14')}</>,
  'prism-splitter': <>{P('M16 4 L28 26 H4 Z')}{P('M2 15 H12 M17 18 L30 10 M17 20 L30 26')}</>,
  'ghost-buffer': <>{P('M9 28 V13 A7 7 0 0 1 23 13 V28 L20 25 L16 28 L12 25 Z')}{P('M26 6 A6 6 0 1 0 22 16 M26 2 V6 H22')}</>,
  'dead-packet': <>{P('M5 9 H27 V25 H5 Z')}{P('M9 13 L13 17 M13 13 L9 17 M19 13 L23 17 M23 13 L19 17 M10 22 H22')}</>,
  'idle-dynamo': <><circle cx="16" cy="16" r="11" />{P('M16 5 V9 M16 23 V27 M5 16 H9 M23 16 H27')}{P('M17 10 L12 17 H16 L15 22 L20 15 H16 Z')}</>,
  'phase-shifter': <>{P('M4 11 H20 L16 7 M20 11 L16 15')}{P('M28 21 H12 L16 17 M12 21 L16 25')}<circle cx="26" cy="11" r="2" fill="currentColor" /></>,
  'scrap-siphon': <>{P('M6 27 H26 L23 18 H9 Z')}{P('M16 18 V4 M12 8 L16 4 L20 8')}{P('M11 23 H21')}</>,
  'overclock-decoy': <>{P('M6 6 H26 V26 H6 Z')}{P('M12 13 A4 4 0 1 1 16 17 V20')}<circle cx="16" cy="23.5" r="1.2" fill="currentColor" /></>,
  'clock-anchor': <><circle cx="16" cy="9" r="5" />{P('M16 7 V9 L18 10')}{P('M16 14 V28 M8 22 A8 8 0 0 0 24 22 M11 18 H21')}</>,
  'shield-capacitor': <>{P('M16 3 L27 7 V15 C27 22 22 27 16 29 C10 27 5 22 5 15 V7 Z')}{P('M12 12 V20 M16 10 V22 M20 12 V20')}</>,
  'relay-anchor': <>{P('M16 3 V29 M3 16 H29')}<circle cx="16" cy="16" r="5" />{P('M16 3 L13 6 M16 3 L19 6 M29 16 L26 13 M29 16 L26 19')}</>,
  'parity-core': <>{P('M6 22 V12 M12 22 V8 M18 22 V8 M24 22 V14')}{P('M9 5 L12 2 L15 5 M15 5 L18 2 L21 5')}{P('M4 27 H28')}</>,
  'corner-node': <>{P('M4 11 V4 H11 M21 4 H28 V11 M28 21 V28 H21 M11 28 H4 V21')}<circle cx="16" cy="16" r="4" fill="currentColor" /></>,
  // TORCH-23 and the terrain neutrals
  'cinder-vent': <>{P('M6 28 H26 M9 28 V22 H23 V28')}{P('M16 4 C18 9 21 10 21 15 A5 5 0 0 1 11 15 C11 12 13 11 13.5 8 C14.5 10 15.5 10.5 16 11 C15.5 9 15.5 6 16 4 Z')}</>,
  'ember-cloak': <>{P('M8 6 Q16 3 24 6 L27 27 Q21 24 16 28 Q11 24 5 27 Z')}{P('M16 12 C17 15 19 16 19 19 A3 3 0 0 1 13 19 C13 17 14.5 16 16 12 Z')}</>,
  'flare-knuckle': <>{P('M8 14 H22 A3 3 0 0 1 25 17 V22 A6 6 0 0 1 19 28 H13 A5 5 0 0 1 8 23 Z M12 14 V10 M16 14 V9 M20 14 V10')}{P('M24 8 L29 4 M26 12 L31 11 M20 5 L22 1')}</>,
  'backdraft-valve': <><circle cx="16" cy="16" r="11" /><circle cx="16" cy="16" r="3" />{P('M16 5 V13 M16 19 V27 M5 16 H13 M19 16 H27')}</>,
  'slag-furnace': <>{P('M6 28 V12 L16 5 L26 12 V28 Z')}{P('M11 28 V19 A5 5 0 0 1 21 19 V28')}{P('M16 22 C17 24 18 24.5 18 26 A2 2 0 0 1 14 26 C14 25 15 24 16 22 Z')}</>,
  // LOBO-13
  'fang-tracer': <><circle cx="16" cy="16" r="10" />{P('M16 2 V9 M16 23 V30 M2 16 H9 M23 16 H30')}{P('M12 12 L14 19 L16 14 L18 19 L20 12')}</>,
  'volt-step': <>{P('M5 10 H19 L15 6 M27 22 H13 L17 26')}{P('M22 3 L18 11 H23 L19 18')}</>,
  'iai-sheath': <>{P('M5 27 L24 8 L27 5 L28 9 L25 11 Z')}{P('M9 23 L4 18 M12 26 L7 21')}{P('M20 4 H26 M28 12 V18')}</>,
  'static-cloak': <>{P('M9 5 Q16 2 23 5 L26 27 Q21 24 16 28 Q11 24 6 27 Z')}{P('M14 11 L18 15 L13 17 L18 22')}</>,
  'cross-fang': <>{P('M5 5 L27 27 M27 5 L5 27')}{P('M5 5 L5 11 M5 5 L11 5 M27 27 L27 21 M27 27 L21 27')}<circle cx="16" cy="16" r="3" fill="currentColor" /></>,
  // CRUX-08 and the v3 neutrals
  'scar-plate': <>{P('M8 5 H24 L26 17 L16 28 L6 17 Z')}{P('M12 10 L16 16 L14 20 M20 11 L17 15')}</>,
  'intercept-wall': <>{P('M6 6 H26 V26 H6 Z M6 16 H26 M16 6 V16 M11 16 V26 M21 16 V26')}{P('M2 12 L5 14 M2 20 L5 18')}</>,
  'glitch-fist': <>{P('M8 13 H21 A3 3 0 0 1 24 16 V21 A6 6 0 0 1 18 27 H13 A5 5 0 0 1 8 22 Z M12 13 V9 M16 13 V8 M20 13 V9')}{P('M25 5 H30 M26 9 H31 M24 1 H28')}</>,
  'spite-core': <><circle cx="16" cy="16" r="6" />{P('M16 10 L14 14 L18 17 L16 22')}{P('M3 16 H8 M24 16 H29 M3 12 V20 M29 12 V20')}</>,
  'rebound-pulse': <>{P('M16 4 V28 M10 10 L16 4 L22 10')}{P('M6 22 Q16 14 26 22 M9 27 Q16 21 23 27')}</>,
  'fracture-breaker': <>{P('M4 8 H28 V24 H4 Z')}{P('M10 8 L14 15 L11 19 L15 24 M21 8 L18 14 L22 18 L19 24')}{P('M1 16 H4 M28 16 H31')}</>,
  'fuse-catalyst': <>{P('M12 4 H20 M13 4 V12 L6 26 A2 2 0 0 0 8 28 H24 A2 2 0 0 0 26 26 L19 12 V4')}{P('M10 20 H22')}<circle cx="15" cy="24" r="1.5" fill="currentColor" /></>,
  'echo-mimic': <><circle cx="12" cy="16" r="7" />{P('M20 9 A7 7 0 0 1 20 23 M24 7 A10 10 0 0 1 24 25')}</>,
  'null-spike': <>{P('M16 3 L20 20 L16 29 L12 20 Z')}<circle cx="16" cy="12" r="9" />{P('M9.6 5.6 L22.4 18.4')}</>,
  'pulse-tuner': <>{P('M4 24 H28')}{P('M8 24 V18 M12 24 V12 M16 24 V6 M20 24 V14 M24 24 V20')}{P('M16 6 L13 3 M16 6 L19 3')}</>,
  'vector-relay': <>{P('M6 26 L26 6 M18 6 H26 V14')}<circle cx="6" cy="26" r="3" fill="currentColor" />{P('M6 6 H10 M22 26 H26')}</>,
  'medic-drone': <>{P('M13 6 H19 V13 H26 V19 H19 V26 H13 V19 H6 V13 H13 Z')}{P('M2 4 H8 M24 4 H30')}</>,
  'spike-capacitor': <>{P('M8 10 H24 V26 H8 Z')}{P('M8 10 L5 4 M16 10 V3 M24 10 L27 4 M8 26 L3 29 M24 26 L29 29')}{P('M13 15 V21 M19 15 V21')}</>,
  'overclock-siphon': <><circle cx="16" cy="18" r="10" />{P('M16 18 L21 12 M11 4 H21 M16 4 V8')}{P('M10 24 Q16 28 22 24')}</>,
  'phantom-wolf': <>{P('M6 27 L9 8 L14 14 H18 L23 8 L26 27 L16 22 Z')}{P('M12 18 L14 19 M20 18 L18 19')}{P('M2 30 L30 2')}</>,
  'supernova-drive': <><circle cx="16" cy="16" r="6" />{P('M16 2 V8 M16 24 V30 M2 16 H8 M24 16 H30 M6 6 L10 10 M22 22 L26 26 M26 6 L22 10 M10 22 L6 26')}</>,
  'cryo-scrubber': <>{P('M4 20 H28 M7 20 V26 H25 V20')}{P('M16 4 V16 M10.8 7 L21.2 13 M10.8 13 L21.2 7')}</>,
  'mirage-relay': <>{P('M4 11 H24 L20 7 M28 21 H8 L12 25')}{P('M6 28 Q11 26 16 28 Q21 30 26 28')}</>,
  'thermal-conduit': <>{P('M4 16 H10 L13 9 L19 23 L22 16 H28')}<circle cx="4" cy="16" r="2" fill="currentColor" /><circle cx="28" cy="16" r="2" fill="currentColor" /></>,
  'magnet-rail': <>{P('M8 4 V16 A8 8 0 0 0 24 16 V4 H19 V16 A3 3 0 0 1 13 16 V4 Z')}{P('M8 9 H13 M19 9 H24 M16 26 V30')}</>,
  'ash-harvester': <>{P('M6 26 Q16 22 26 26')}{P('M10 22 L12 12 M16 21 V9 M22 22 L20 12')}{P('M11 6 H11.5 M16 4 H16.5 M21 6 H21.5')}</>,
  'overload-vent': <>{P('M5 8 H27 V24 H5 Z M10 8 V24 M16 8 V24 M22 8 V24')}{P('M13 4 L16 1 L19 4 M8 28 L11 31 M24 28 L21 31')}</>,
  'rail-beam': <>{P('M3 11 H29 M3 16 H29 M3 21 H29')}{P('M24 6 L29 11 M24 26 L29 21')}<circle cx="6" cy="16" r="3" fill="currentColor" /></>,
};

export function Glyph({ id, size = 28 }: { id: string; size?: number }) {
  return (
    <svg className="glyph" viewBox="0 0 32 32" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {G[id] ?? <circle cx="16" cy="16" r="10" />}
    </svg>
  );
}

/** Rig portraits reuse the animated bots in their signature colours. */
export function RigArt({ rig }: { rig: RigId }) {
  return <span className="rigart"><Bot rig={rig} mood="idle" size={90} /></span>;
}

/** The card's illustration if it has one, else its glyph. */
export function CardPic({ id, size = 28 }: { id: string; size?: number }) {
  const src = CARD_ART[id];
  return src ? <img className={`cardpic id-${id}`} src={src} alt="" draggable={false} /> : <Glyph id={id} size={size} />;
}
