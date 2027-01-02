// ─── Emblems: bold signature marks shown beside your name ────────────────────
// Each emblem is a white symbol struck on a colored badge with a dark rim, so it
// reads at 16 px next to a name and still looks good blown up in the Shop. The
// shop stores a short "look" key for each emblem (older saves used these glyphs),
// and anything unknown falls back to the glyph itself.
import type { ReactNode } from 'react';
import { RIG_LOOK } from './masteryRegistry';

interface Mark { a: string; b: string; body: ReactNode }

const W = '#fff';
const MARKS: Record<string, Mark> = {
  // Bolt: a split lightning strike through a broken ring.
  '⚡': { a: '#ffd23f', b: '#ff7a00', body: <><path d="M20 15 A20 20 0 0 1 50 18" stroke={W} strokeWidth="4" fill="none" strokeLinecap="round" /><path d="M44 49 A20 20 0 0 1 14 46" stroke={W} strokeWidth="4" fill="none" strokeLinecap="round" /><path d="M36 9 L19 35 H31 L26 55 L45 27 H33 Z" fill={W} /></> },
  // Crown: three-point crown with a gem row.
  '♛': { a: '#ffcf4a', b: '#b8741a', body: <><path d="M12 44 L9 20 L22 31 L32 13 L42 31 L55 20 L52 44 Z" fill={W} /><rect x="12" y="47" width="40" height="6" rx="2" fill={W} /><circle cx="32" cy="36" r="3.5" fill="#b8741a" /><circle cx="21" cy="39" r="2.5" fill="#b8741a" /><circle cx="43" cy="39" r="2.5" fill="#b8741a" /></> },
  // Hourglass: hourglass inside a clock-tick ring.
  '⧗': { a: '#c3a6ff', b: '#5a2fd1', body: <><circle cx="32" cy="32" r="23" stroke={W} strokeWidth="3" fill="none" strokeDasharray="3 6.03" /><path d="M21 13 H43 V17 L35 32 L43 47 V51 H21 V47 L29 32 L21 17 Z" fill={W} /><path d="M26 47 L32 39 L38 47 Z" fill="#5a2fd1" /></> },
  // Nova: four-point star burst with an orbit.
  '★': { a: '#5ff0ff', b: '#1f6fe0', body: <><ellipse cx="32" cy="32" rx="25" ry="9" stroke={W} strokeWidth="2.5" fill="none" transform="rotate(-25 32 32)" /><path d="M32 6 L37 27 L58 32 L37 37 L32 58 L27 37 L6 32 L27 27 Z" fill={W} /><circle cx="32" cy="32" r="4" fill="#1f6fe0" /></> },
  // Comet: blazing head with a swept triple tail.
  '☄': { a: '#ff9a5f', b: '#d1235a', body: <><circle cx="42" cy="22" r="10" fill={W} /><path d="M35 29 L9 55 M38 33 L18 56 M31 25 L8 45" stroke={W} strokeWidth="4.5" strokeLinecap="round" /></> },
  // Crossed blades over a shield point.
  '⚔': { a: '#ff5a6e', b: '#8a0f2a', body: <><path d="M12 10 L16 10 L50 44 L46 48 Z M52 10 L48 10 L14 44 L18 48 Z" fill={W} /><path d="M42 42 L50 50 M22 42 L14 50" stroke={W} strokeWidth="5" strokeLinecap="round" /><circle cx="51" cy="51" r="4" fill={W} /><circle cx="13" cy="51" r="4" fill={W} /></> },
  // Hex core: nested hexagons around a glowing core.
  '⬢': { a: '#3dffc5', b: '#0b8a6a', body: <><path d="M32 6 L54 19 V45 L32 58 L10 45 V19 Z" stroke={W} strokeWidth="4" fill="none" strokeLinejoin="round" /><path d="M32 18 L44 25 V39 L32 46 L20 39 V25 Z" fill={W} /><circle cx="32" cy="32" r="5" fill="#0b8a6a" /></> },
  // Gearheart: a gear with a heart cut through it.
  '⚙': { a: '#ffb74a', b: '#a14a00', body: <><path d="M29 6 h6 l1.5 6 a20 20 0 0 1 6 2.5 l5.3-3.3 4.2 4.2-3.3 5.3 a20 20 0 0 1 2.5 6 l6 1.5 v6 l-6 1.5 a20 20 0 0 1-2.5 6 l3.3 5.3-4.2 4.2-5.3-3.3 a20 20 0 0 1-6 2.5 L35 58 h-6 l-1.5-6 a20 20 0 0 1-6-2.5 l-5.3 3.3-4.2-4.2 3.3-5.3 a20 20 0 0 1-2.5-6 L6 35 v-6 l6-1.5 a20 20 0 0 1 2.5-6 l-3.3-5.3 4.2-4.2 5.3 3.3 a20 20 0 0 1 6-2.5 Z" fill={W} /><path d="M32 43 L21 32 A6 6 0 0 1 32 25 A6 6 0 0 1 43 32 Z" fill="#a14a00" /></> },
  // Z: a lightning-cut Z on a beam.
  'Ⓩ': { a: '#ff4f6d', b: '#7a0a1e', body: <><path d="M14 13 H50 V20 L26 44 H50 V51 H14 V44 L38 20 H14 Z" fill={W} /><path d="M6 32 H18 M46 32 H58" stroke={W} strokeWidth="3" strokeLinecap="round" /></> },
  // Scope: crosshair with range ticks.
  '⌖': { a: '#9aff5f', b: '#2f8a14', body: <><circle cx="32" cy="32" r="20" stroke={W} strokeWidth="4" fill="none" /><circle cx="32" cy="32" r="9" stroke={W} strokeWidth="3" fill="none" /><path d="M32 4 V18 M32 46 V60 M4 32 H18 M46 32 H60" stroke={W} strokeWidth="4" strokeLinecap="round" /><circle cx="32" cy="32" r="3" fill={W} /></> },
  // Visor: a single eye slit firing a beam.
  '◉': { a: '#ff5a5a', b: '#8a0a3a', body: <><path d="M6 32 Q32 10 58 32 Q32 54 6 32 Z" fill={W} /><circle cx="32" cy="32" r="9" fill="#8a0a3a" /><circle cx="32" cy="32" r="4" fill={W} /></> },
  // Scrap: wrench and hammer crossed.
  '⚒': { a: '#ff6ad5', b: '#6a1a8a', body: <><path d="M17 13 A9 9 0 0 0 13 25 L41 53 L47 47 L19 19 L24 14 Z" fill={W} /><path d="M38 10 H54 V18 H50 L22 50 L16 44 L44 18 H38 Z" fill={W} /></> },
  // Cadet: chevron wings around a diamond.
  '◈': { a: '#5fb8ff', b: '#1a3a9a', body: <><path d="M32 12 L44 28 L32 44 L20 28 Z" fill={W} /><path d="M4 22 L16 30 L28 50 L12 44 Z M60 22 L48 30 L36 50 L52 44 Z" fill={W} /></> },
  // Blademaster: a sword piercing a ring.
  '✠': { a: '#7ad7ff', b: '#1a4a9a', body: <><circle cx="32" cy="36" r="16" stroke={W} strokeWidth="4" fill="none" /><path d="M29 4 H35 L35 44 L32 52 L29 44 Z" fill={W} /><rect x="20" y="40" width="24" height="5" rx="2" fill={W} /><rect x="29" y="45" width="6" height="12" rx="2" fill={W} /></> },
  // Recycle: three chasing arrows.
  '♻': { a: '#5fffa0', b: '#0b6a3a', body: <><path d="M32 8 L42 24 L36 24 L36 26 A14 14 0 0 1 46 40 L52 37 L50 54 L35 47 L40 44 A9 9 0 0 0 31 33 L28 33 L28 24 L22 24 Z" fill={W} /><path d="M10 40 L18 26 L22 30 A14 14 0 0 0 24 48 L30 48 L30 56 L14 56 Z" fill={W} /></> },
};

/** Mastery sigils (level 1 of each frame's track), in that frame's colours. */
const SIGIL: Record<string, ReactNode> = {
  // Aegis: a kite shield with a hex core.
  aegis: <><path d="M32 6 L54 13 V31 C54 45 44 54 32 59 C20 54 10 45 10 31 V13 Z" fill={W} /><path d="M32 20 L41 25 V36 L32 41 L23 36 V25 Z" fill="#06173f" /><circle cx="32" cy="30.5" r="3.5" fill={W} /></>,
  // Chrono: a dial with two hands and tick marks.
  chrono: <><circle cx="32" cy="32" r="24" stroke={W} strokeWidth="4" fill="none" /><path d="M32 12 V17 M32 47 V52 M12 32 H17 M47 32 H52" stroke={W} strokeWidth="4" strokeLinecap="round" /><path d="M32 32 L32 19 M32 32 L42 38" stroke={W} strokeWidth="5" strokeLinecap="round" /><circle cx="32" cy="32" r="4" fill={W} /></>,
  // Salvage: a three-prong crusher claw.
  salvage: <><rect x="26" y="6" width="12" height="14" rx="2" fill={W} /><path d="M32 20 L32 30 M32 30 L14 40 L12 56 M32 30 L50 40 L52 56 M32 30 L32 58" stroke={W} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" /></>,
  // Zenith: a visor slit with a Z-core.
  zenith: <><path d="M6 26 Q32 14 58 26 L54 38 Q32 30 10 38 Z" fill={W} /><path d="M22 42 H42 V46 L29 54 H42 V58 H22 V54 L35 46 H22 Z" fill={W} /><circle cx="32" cy="28" r="4" fill="#0b0508" /></>,
  // Torch: a furnace flame.
  torch: <><path d="M32 4 C40 16 50 22 48 38 C47 50 40 58 32 58 C24 58 16 51 16 40 C16 30 22 26 24 18 C28 24 28 28 30 30 C32 22 30 12 32 4 Z" fill={W} /><path d="M32 34 C36 40 40 44 38 50 C37 54 34 56 32 56 C28 56 26 52 27 48 C28 44 31 42 32 34 Z" fill="#d1235a" /></>,
  // Lobo: a wolf head with four sensor eyes.
  lobo: <><path d="M12 8 L24 22 H40 L52 8 L50 34 L32 58 L14 34 Z" fill={W} /><circle cx="24" cy="32" r="3" fill="#030716" /><circle cx="40" cy="32" r="3" fill="#030716" /><circle cx="27" cy="40" r="2.2" fill="#030716" /><circle cx="37" cy="40" r="2.2" fill="#030716" /></>,
  // Crux: a shield split by a fault line.
  crux: <><path d="M32 6 L54 14 V32 C54 46 44 54 32 59 C20 54 10 46 10 32 V14 Z" fill={W} /><path d="M34 8 L28 24 L36 30 L26 44 L32 58" stroke="#0c0609" strokeWidth="4" fill="none" strokeLinejoin="round" /></>,
  // Ante: a dealer's hex chip.
  ante: <><path d="M32 6 L54 19 V45 L32 58 L10 45 V19 Z" fill={W} /><path d="M32 16 L46 24 V40 L32 48 L18 40 V24 Z" fill="#1a0424" /><path d="M32 22 L38 32 L32 42 L26 32 Z" fill={W} /></>,
};
for (const [rig, L] of Object.entries(RIG_LOOK)) if (L && SIGIL[rig]) MARKS[`sig-${rig}`] = { a: L.a, b: L.b, body: SIGIL[rig] };

/** An emblem badge. `look` is the emblem's key (its old glyph). */
export function Emblem({ look, big, size }: { look?: string; big?: boolean; size?: number }): ReactNode {
  if (!look) return null;
  const m = MARKS[look];
  const s = size ?? (big ? 96 : undefined);
  if (!m) return <span className={`emblem ${big ? 'big' : ''}`} aria-hidden="true">{look}</span>;
  const id = `em${look.startsWith('sig-') ? look : look.codePointAt(0)}`;
  return (
    <span className={`emblem em-svg ${big ? 'big' : ''}`} aria-hidden="true" style={s ? { width: s, height: s } : undefined}>
      <svg viewBox="0 0 64 64" width="100%" height="100%">
        <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={m.a} /><stop offset="1" stopColor={m.b} /></linearGradient></defs>
        <circle cx="32" cy="32" r="31" fill="#14142a" />
        <circle cx="32" cy="32" r="28" fill={`url(#${id})`} />
        <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.5" />
        <g transform="translate(6.4 6.4) scale(.8)" style={{ filter: 'drop-shadow(0 2px 0 rgba(0,0,0,.35))' }}>{m.body}</g>
      </svg>
    </span>
  );
}
