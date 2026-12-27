import { useId } from 'react';
// ─── Your bot: an animated companion that reacts to the battle ───────────────
import type { RigId } from '../engine';
import strikerArt from './assets/striker.webp';
import strikerStand from './assets/striker-stand.webp';
import strikerWin from './assets/striker-win.webp';
import strikerLose from './assets/striker-lose.webp';
import aegisArt from './assets/aegis.webp';
import aegisStand from './assets/aegis-stand.webp';
import aegisWin from './assets/aegis-win.webp';
import aegisLose from './assets/aegis-lose.webp';
import chronoMain from './assets/chrono-main.webp';
import chronoStand from './assets/chrono-stand.webp';
import chronoFight from './assets/chrono-fight.webp';
import chronoWin from './assets/chrono-win.webp';
import chronoLose from './assets/chrono-lose.webp';
import { RIG_COLOR } from './rigInfo';
import { useRemapped } from './remap';
import { SOLAR_PRIME, VISORS } from './cosmetics';

export type Mood = 'idle' | 'think' | 'happy' | 'hype' | 'hurt' | 'worried' | 'win' | 'lose';

const LINES: Record<Mood, string[]> = {
  idle: ['Grid is open. Your call, Operator.', 'Systems green. Ready.', 'Let us build some Power.'],
  think: ['Ooh, where is that going?', 'Calculating angles…', 'Good tile, I think.'],
  happy: ['Nice! Power up!', 'That tile is ours.', 'Looking good out there.'],
  hype: ['Shredded them!', 'That is our combo!', 'Full Overdrive!'],
  hurt: ['Ow! They hit us.', 'Debuffed! Stay sharp.', 'Ugh, that stung.'],
  worried: ['We are behind… plan big.', 'Need a comeback.', 'Their grid is heating up.'],
  win: ['VICTORY! Great run, Operator!', 'We did it!'],
  lose: ['We will get them next time.', 'Rebooting… rematch?'],
};

export function botLine(mood: Mood, seed: number) {
  const l = LINES[mood];
  return l[Math.abs(seed) % l.length];
}


// ─── Art kit ─────────────────────────────────────────────────────────────────
// Every rig uses the player's own illustrations. Live SVG layers on top carry
// the bot colour (aura, energy, glow) and the signature-move effects.
function rgb(hex: string) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
/** Blend a colour toward white (t>0) or black (t<0). */
function tint(hex: string, t: number) {
  const to = t > 0 ? 255 : 0, k = Math.abs(t);
  return '#' + rgb(hex).map((c) => Math.round(c + (to - c) * k).toString(16).padStart(2, '0')).join('');
}
interface Kit { u: string; glow: string; E: string }
const kit = (uid: string, color: string): Kit => ({ u: uid, glow: `url(#${uid}f)`, E: tint(color, 0.55) });
function Defs({ uid, color }: { uid: string; color: string }) {
  return (
    <defs>
      <radialGradient id={uid + 'r'}><stop offset="0" stopColor={color} stopOpacity=".38" /><stop offset=".6" stopColor={color} stopOpacity=".12" /><stop offset="1" stopColor={color} stopOpacity="0" /></radialGradient>
      <radialGradient id={uid + 'w'}><stop offset="0" stopColor="#fff" stopOpacity="1" /><stop offset=".35" stopColor={tint(color, 0.7)} stopOpacity=".7" /><stop offset="1" stopColor={color} stopOpacity="0" /></radialGradient>
      <filter id={uid + 'f'} x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="1.6" result="b" />
        <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>
  );
}

// ── STRIKER-01: the player's own character art, brought to life ──
// Both illustrations are mirrored so STRIKER faces into the fight. Live layers
// on top carry the bot colour (aura, energy) and the signature cannon shot.
// Measured point in the mirrored viewBox: drill tip (159.7, 87.3), cannon
// pointing about 27 degrees below horizontal.
const MIRROR = 'translate(160 0) scale(-1 1)';
function GunnerFrame({ k, color, pose }: { k: Kit; color: string; pose: Pose }) {
  return (
    <>
      <ellipse className="aura" cx={84} cy={92} rx={74} ry={62} fill={`url(#${k.u}r)`} />
      {pose === 'lose' && <g transform={MIRROR}><image className="art defeat" href={strikerLose} x={-6} y={5.7} width={172} height={172} /></g>}
      {pose === 'win' && <g transform={MIRROR}><image className="art victory" href={strikerWin} x={-6} y={-3} width={172} height={172} /></g>}
      {pose === 'stand' && <g transform={MIRROR}><image className="art stand" href={strikerStand} x={-6} y={-3} width={172} height={172} /></g>}
      <g className="battlepose">
        <g transform={MIRROR}><image className="art" href={strikerArt} x={-6} y={-3} width={172} height={172} /></g>
      </g>
      {pose === 'stand' && <ellipse className="swapflash" cx={84} cy={84} rx={86} ry={90} fill={`url(#${k.u}w)`} />}
      <g transform="translate(-3.3 43.3) rotate(27 163 44)">
      <g className="battlepose">
      <g className="crackle" fill="none" stroke={tint(color, 0.45)} strokeWidth={1.4} strokeLinejoin="round" filter={k.glow}>
        <path d="M150 36 L155 40 L153 44 L159 47" />
        <path d="M152 52 L157 49 L156 54 L162 53" />
      </g>
      </g>
      <g className="flash" style={{ transformOrigin: '163px 44px' }}>
        <path d="M163 33 L167 40 L178 38 L170 45 L176 55 L164 49 L153 56 L158 46 L150 40 L160 40 Z" fill="#fff6c4" stroke={k.E} strokeWidth={2} filter={k.glow} />
      </g>
      <g className="shot">
        <path d="M150 41 L176 38 L176 50 Z" fill={k.E} opacity=".5" filter={k.glow} />
        <ellipse cx={182} cy={44} rx={15} ry={7.5} fill={k.E} stroke="#fff" strokeWidth={2} filter={k.glow} />
        <ellipse cx={184} cy={44} rx={7} ry={3.2} fill="#fff" />
      </g>
      </g>
    </>
  );
}

// ── AEGIS-09: the player's own character art, brought to life ──
// Facing right as drawn. Measured points in the viewBox: blade hilt (71.2, 77.5),
// blade tip (139.1, 102.5). The draw move ignites the blade: a flash at the hilt,
// an energy surge racing to the tip, a lunge and a slash arc.
const HILT = 'M71.2 77.5 L139.1 102.5';
/** A visor shader: the pose's art redrawn inside the visor mask with a tint, a glow and a moving flare. */
function VisorLayer({ k, id, pose, src }: { k: Kit; id: string; pose: string; src: string }) {
  const v = VISORS[id], ps = v?.def.poses[pose], mask = v?.masks[pose];
  if (!ps || !mask) return null;
  const m = `${k.u}vm${pose}`, f = `${k.u}vf`, fl = `${k.u}vl`;
  const box = { x: ps.x, y: ps.y, width: ps.width, height: ps.height };
  return (
    <g className="visor" aria-hidden="true">
      <defs>
        <mask id={m} maskUnits="userSpaceOnUse" {...box}><image href={mask} {...box} preserveAspectRatio="none" /></mask>
        <filter id={f} x="-20%" y="-20%" width="140%" height="140%">
          <feColorMatrix type="matrix" values={v.def.tint.matrix.join(' ')} />
          <feGaussianBlur stdDeviation=".6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <linearGradient id={fl} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset=".35" stopColor={v.def.flare.color} stopOpacity="0" /><stop offset=".5" stopColor={v.def.flare.color} stopOpacity=".95" /><stop offset=".65" stopColor={v.def.flare.color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <ellipse className="visor-glow" cx={ps.center[0]} cy={ps.center[1]} rx={13} ry={7} fill={v.def.glow} />
      <g mask={`url(#${m})`}>
        <image href={src} {...box} filter={`url(#${f})`} />
        <rect className="visor-flare" x={ps.center[0] - 30} y={ps.center[1] - 12} width={30} height={24} fill={`url(#${fl})`}
          style={{ animationDuration: `${v.def.flare.period}s` }} />
      </g>
    </g>
  );
}

function BladeFrame({ k, color, pose, palette, visor }: { k: Kit; color: string; pose: Pose; palette?: string; visor?: string }) {
  const lose = useRemapped(aegisLose, palette), win = useRemapped(aegisWin, palette);
  const stand = useRemapped(aegisStand, palette), art = useRemapped(aegisArt, palette);
  return (
    <>
      <ellipse className="aura" cx={78} cy={92} rx={66} ry={66} fill={`url(#${k.u}r)`} />
      {/* Standing pose (blade off), aligned to the battle pose: same height, feet and head line. */}
      {pose === 'lose' && <g className="art defeat"><image href={lose} x={14.2} y={0.3} width={131.5} height={175.3} />{visor && <VisorLayer k={k} id={visor} pose="lose" src={aegisLose} />}</g>}
      {pose === 'win' && <g className="art victory"><image href={win} x={10} y={-6.5} width={142.4} height={170} />{visor && <VisorLayer k={k} id={visor} pose="win" src={aegisWin} />}</g>}
      {pose === 'stand' && <g className="art stand"><image href={stand} x={12.7} y={-10.9} width={132.2} height={176.3} />{visor && <VisorLayer k={k} id={visor} pose="stand" src={aegisStand} />}</g>}
      <g className="battlepose">
      <g className="art"><image href={art} x={13.1} y={-9.7} width={131.5} height={175.3} />{visor && <VisorLayer k={k} id={visor} pose="battle" src={aegisArt} />}</g>
      <g className="bladefx" filter={k.glow} fill="none" strokeLinecap="round">
        <path className="edge" d={HILT} stroke={tint(color, 0.35)} strokeWidth={2.2} />
        <path className="surge" d={HILT} stroke="#fff" strokeWidth={4.5} pathLength={100} />
      </g>
      </g>
      {pose === 'stand' && <ellipse className="swapflash" cx={74} cy={74} rx={80} ry={92} fill={`url(#${k.u}w)`} />}
      <g className="drawflash" style={{ transformOrigin: '71.2px 77.5px' }}>
        <path d="M71.2 64.8 L75 73.8 L85.5 77.5 L75 81.3 L71.2 90.8 L67.5 81.3 L56.5 77.5 L67.5 73.8 Z" fill="#fff" stroke={k.E} strokeWidth={2} filter={k.glow} />
      </g>
      <path className="slash" d="M146 18 Q182 92 118 160" stroke="#fff" strokeWidth={6} fill="none" strokeLinecap="round" filter={k.glow} />
      <path className="slash s2" d="M146 18 Q182 92 118 160" stroke={k.E} strokeWidth={12} fill="none" strokeLinecap="round" opacity=".5" filter={k.glow} />
    </>
  );
}


// ── CHRONO-07: the player's own character art, brought to life ──
// Faces right as drawn. Five illustrations: main (back view, used for the Home
// hero and the shop), profile stand, battle stance, victory and defeat.
// Measured point in the viewBox: the spinning compass in the battle pose (141, 62).
function Chrono({ k, color, pose }: { k: Kit; color: string; pose: Pose }) {
  return (
    <>
      <ellipse className="aura" cx={80} cy={92} rx={70} ry={64} fill={`url(#${k.u}r)`} />
      {pose === 'lose' && <image className="art defeat" href={chronoLose} x={21.7} y={3.1} width={115.2} height={172.8} />}
      {pose === 'win' && <image className="art victory" href={chronoWin} x={19.1} y={-9.8} width={115.2} height={172.8} />}
      {pose === 'stand' && <image className="art stand" href={chronoStand} x={19.1} y={-9.8} width={115.2} height={172.8} />}
      {pose === 'hero' && <image className="art stand" href={chronoMain} x={22.9} y={-7.2} width={112.8} height={169.2} />}
      <g className="battlepose">
        <image className="art" href={chronoFight} x={-39.3} y={17.9} width={220.5} height={147} />
        <circle className="compassglow" cx={141} cy={62} r={9} fill="none" stroke={k.E} strokeWidth={1.6} filter={k.glow} />
      </g>
      {(pose === 'stand' || pose === 'hero') && <ellipse className="swapflash" cx={80} cy={80} rx={80} ry={90} fill={`url(#${k.u}w)`} />}
      {/* signature move: Epoch Fracture, a time ring bursting from the compass */}
      <g className="warpfx" aria-hidden="true">
        <circle className="wring" cx={141} cy={62} r={14} fill="none" stroke={k.E} strokeWidth={3} filter={k.glow} />
        <circle className="wring w2" cx={141} cy={62} r={14} fill="none" stroke="#fff" strokeWidth={1.5} />
        <path className="wcrack" d="M141 62 L128 48 L120 52 L106 38 M141 62 L126 76 L114 74 L102 88 M141 62 L152 80 L150 94" stroke="#fff" strokeWidth={2} fill="none" filter={k.glow} />
        <path className="wcrack" d="M141 62 L150 44 L158 40" stroke={tint(color, 0.4)} strokeWidth={2} fill="none" filter={k.glow} />
      </g>
    </>
  );
}

// ── SALVAGE-04: a vector scavenger frame (no illustration) ──
// Squat recycler on tracks, a scrap hopper on its back and a magnet-crane arm.
// Faces right. Magnet face in the battle pose: (146, 92).
function Salvage({ k, color, pose }: { k: Kit; color: string; pose: Pose }) {
  const lose = pose === 'lose', win = pose === 'win', rest = pose === 'stand';
  const m = `url(#${k.u}m)`, d = `url(#${k.u}d)`;
  // Crane arm angle around the shoulder (104, 84): forward in battle, raised to cheer, down when beaten or at rest.
  const arm = win ? -62 : lose ? 52 : rest ? 28 : 0;
  return (
    <>
      <defs>
        <linearGradient id={k.u + 'm'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c9d3e6" /><stop offset=".45" stopColor="#6f7c96" /><stop offset="1" stopColor="#2b3247" /></linearGradient>
        <linearGradient id={k.u + 'd'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3a4360" /><stop offset="1" stopColor="#141a2c" /></linearGradient>
      </defs>
      <ellipse className="aura" cx={80} cy={96} rx={70} ry={62} fill={`url(#${k.u}r)`} />
      <g className={`art salv ${lose ? 'defeat' : win ? 'victory' : rest ? 'stand' : ''}`} transform={lose ? 'rotate(6 80 150)' : undefined}>
        {/* scrap hopper on its back, overflowing with salvage */}
        <g className="hopper">
          <path d="M30 58 L62 54 L64 96 L34 100 Z" fill={d} stroke="#0b0f1d" strokeWidth={1.5} />
          <path d="M30 58 L62 54 L62 60 L31 64 Z" fill={m} />
          <path className="scrap" d="M36 56 l4 -9 6 5 4 -8 5 9 5 -6 1 7" fill="none" stroke="#8d98b2" strokeWidth={2.4} strokeLinejoin="round" />
          <rect x={44} y={44} width={7} height={5} rx={1} fill={k.E} opacity={0.75} transform="rotate(-18 47 46)" filter={k.glow} />
          {[66, 76, 86].map((y) => <rect key={y} x={36} y={y} width={22} height={3} rx={1} fill="#0b0f1d" opacity={0.55} />)}
        </g>
        {/* tracks */}
        <g className="tracks">
          <rect x={36} y={130} width={90} height={26} rx={13} fill="#151b2d" stroke="#0b0f1d" strokeWidth={2} />
          <rect x={40} y={134} width={82} height={18} rx={9} fill="none" stroke="#56617c" strokeWidth={2} strokeDasharray="4 3" className="treads" />
          {[50, 68, 86, 104, 116].map((x) => <circle key={x} cx={x} cy={143} r={x === 50 || x === 116 ? 7 : 5} fill={m} stroke="#0b0f1d" strokeWidth={1.2} />)}
        </g>
        {/* chassis */}
        <path d="M48 82 L112 78 L118 132 L42 134 Z" fill={m} stroke="#0b0f1d" strokeWidth={2} />
        <path d="M54 92 L106 89 L110 124 L50 126 Z" fill={d} />
        <path d="M50 128 L114 126" stroke="#f2c84b" strokeWidth={4} strokeDasharray="6 5" opacity={0.85} />
        {/* recycle emblem: three chasing arrows */}
        <g className="emblem" transform="translate(80 107)" fill="none" stroke={k.E} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" filter={k.glow}>
          {[0, 120, 240].map((a) => <g key={a} transform={`rotate(${a})`}><path d="M-6 -9 A11 11 0 0 1 7 -8" /><path d="M4 -11.5 L7.6 -7.8 L3 -6" /></g>)}
        </g>
        {/* small claw arm, back side */}
        <g className="clawarm" transform={`rotate(${lose ? 30 : win ? -20 : 10} 52 90)`}>
          <rect x={30} y={88} width={24} height={8} rx={4} fill={m} stroke="#0b0f1d" strokeWidth={1.2} />
          <path d="M30 88 l-7 -5 M30 96 l-7 5" stroke="#8d98b2" strokeWidth={3} strokeLinecap="round" />
        </g>
        {/* head */}
        <g className="bhead" transform={lose ? 'rotate(16 80 66) translate(0 6)' : undefined}>
          <path d="M84 46 L86 30" stroke="#56617c" strokeWidth={2} />
          <circle cx={86} cy={29} r={3} fill={k.E} filter={k.glow} className="beacon" />
          <rect x={58} y={44} width={48} height={34} rx={9} fill={m} stroke="#0b0f1d" strokeWidth={2} />
          <rect x={64} y={53} width={40} height={13} rx={6} fill="#060a18" />
          <rect className="visor" x={67} y={56} width={34} height={7} rx={3.5} fill={k.E} opacity={lose ? 0.35 : 1} filter={k.glow} />
          {win && <path d="M70 70 Q84 77 98 70" fill="none" stroke={k.E} strokeWidth={2} filter={k.glow} />}
          <rect x={54} y={58} width={6} height={12} rx={2} fill={d} />
        </g>
        {/* magnet-crane arm (signature: Magnet Purge) */}
        <g className="magnetarm" transform={`rotate(${arm} 104 84)`}>
          <circle cx={104} cy={84} r={9} fill={m} stroke="#0b0f1d" strokeWidth={2} />
          <rect x={104} y={79} width={30} height={10} rx={4} fill={m} stroke="#0b0f1d" strokeWidth={1.5} />
          <path d="M108 84 H130" stroke="#0b0f1d" strokeWidth={1} strokeDasharray="3 3" />
          {/* U magnet */}
          <path d="M134 74 H146 A10 10 0 0 1 146 110 H134 V101 H146 A1 1 0 0 0 146 83 H134 Z" fill="#c84b5a" stroke="#0b0f1d" strokeWidth={1.5} />
          <rect x={130} y={74} width={6} height={9} fill="#d9e2f2" stroke="#0b0f1d" strokeWidth={1} />
          <rect x={130} y={101} width={6} height={9} fill="#d9e2f2" stroke="#0b0f1d" strokeWidth={1} />
          <g className="magfield" fill="none" stroke={k.E} strokeWidth={1.8} filter={k.glow}>
            <path d="M126 78 q-8 14 0 28" /><path d="M120 74 q-12 18 0 36" opacity={0.6} />
          </g>
          <g className="pulled" fill="#8d98b2" stroke="#0b0f1d" strokeWidth={0.8}>
            <rect x={110} y={66} width={6} height={4} transform="rotate(20 113 68)" />
            <rect x={112} y={110} width={5} height={5} transform="rotate(-25 114 112)" />
            <path d="M106 94 l5 -3 2 5 -5 2z" />
          </g>
        </g>
      </g>
      {(pose === 'stand' || pose === 'hero') && <ellipse className="swapflash" cx={80} cy={90} rx={78} ry={84} fill={`url(#${k.u}w)`} />}
      {win && <g fill={k.E} filter={k.glow} opacity={0.9}><circle cx={128} cy={22} r={2.4} /><circle cx={140} cy={34} r={1.8} /><circle cx={118} cy={12} r={1.6} /></g>}
      {/* signature move: Magnet Purge, a tractor pulse that rips scrap off the grid */}
      <g className="magfx" aria-hidden="true">
        <circle className="mring" cx={148} cy={92} r={10} fill="none" stroke={k.E} strokeWidth={3} filter={k.glow} />
        <circle className="mring m2" cx={148} cy={92} r={10} fill="none" stroke="#fff" strokeWidth={1.4} />
        <path className="mbeam" d="M150 92 H160" stroke={tint(color, 0.5)} strokeWidth={6} strokeLinecap="round" filter={k.glow} />
      </g>
    </>
  );
}

export type BotAction = 'fire' | 'draw' | 'warp' | 'magnet' | null;
/** 'stand' shows a rig's at-rest art where one exists (STRIKER: blade off); the draw move swaps to battle pose. */
export type Pose = 'battle' | 'stand' | 'hero' | 'win' | 'lose';

export interface BotLook { skin?: string; palette?: string; visor?: string; aura?: string }
export function Bot({ rig, color: c, mood, size = 120, flip = false, label, action = null, pose = 'battle', skin, palette, visor, aura }: { rig: RigId; color?: string; mood: Mood; size?: number; flip?: boolean; label?: string; action?: BotAction; pose?: Pose } & BotLook) {
  const color = c ?? RIG_COLOR[rig];
  const uid = 'b' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const k = kit(uid, color);
  // 'hero' is CHRONO's main illustration; the other rigs show their battle art there.
  const p: Pose = pose === 'hero' && rig !== 'chrono' ? 'battle' : pose;
  const up = mood === 'win' || mood === 'hype';
  return (
    <svg className={`bot r-${rig} m-${mood} ${flip ? 'flip' : ''} ${action ? `act-${action}` : ''} pose-${p === 'hero' ? 'stand pose-hero' : p}`} viewBox="0 -6 160 170" width={size} height={(size * 170) / 160} role="img" aria-label={label ?? `Bot is ${mood}`} key={`${skin ?? ''}|${palette ?? ''}|${visor ?? ''}`} style={skin ? { filter: skin } : undefined}>
      <Defs uid={uid} color={color} />
      <ellipse className="bshadow" cx="80" cy="160" rx="46" ry="5" fill="#02041c" opacity=".55" />
      {aura === 'solar-prime' && <SolarAura uid={uid} />}
      <g className="bbody">
        {rig === 'striker' ? <BladeFrame k={k} color={color} pose={p} palette={palette} visor={visor} /> : rig === 'aegis' ? <GunnerFrame k={k} color={color} pose={p} /> : rig === 'chrono' ? <Chrono k={k} color={color} pose={p} /> : <Salvage k={k} color={color} pose={p} />}
      </g>
      {up && (
        <g className="sparks" fill={k.E} filter={k.glow}><path d="M10 30 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" /><path d="M146 14 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5z" /></g>
      )}
      {mood === 'think' && <g className="dots" fill={k.E} filter={k.glow}><circle cx="122" cy="24" r="2.5" /><circle cx="131" cy="15" r="3.2" /><circle cx="142" cy="5" r="4" /></g>}
    </svg>
  );
}

/** Master Chassis aura: fanned gold-white energy-feather wings and a plasma plume, drawn behind the frame. */
const W = SOLAR_PRIME.wings;
const FEATHERS = Array.from({ length: W.feathers }, (_, i) => {
  const ang = W.baseDeg + i * W.spreadDeg, len = W.length - i * 6, rad = (ang * Math.PI) / 180;
  return { ang, len, cx: 76 + Math.cos(rad) * len * 0.52, cy: 64 + Math.sin(rad) * len * 0.52, ry: 5.2 - i * 0.45 };
});
function SolarAura({ uid }: { uid: string }) {
  const wing = (
    <>
      {FEATHERS.map((f, i) => (
        <g key={i} className="fth" style={{ animationDelay: `${i * 0.12}s` }}>
          <ellipse cx={f.cx} cy={f.cy} rx={f.len / 2} ry={f.ry} transform={`rotate(${f.ang} ${f.cx} ${f.cy})`} fill={`url(#${uid}wg)`} />
          <ellipse cx={f.cx} cy={f.cy} rx={f.len / 2 - 2} ry={0.8} transform={`rotate(${f.ang} ${f.cx} ${f.cy})`} fill="#fff" opacity=".9" />
        </g>
      ))}
    </>
  );
  return (
    <g className="aura-solar" aria-hidden="true">
      <defs>
        <radialGradient id={`${uid}wg`} cx=".9" cy=".5" r="1">
          <stop offset="0" stopColor={W.colors[0]} stopOpacity=".95" /><stop offset=".45" stopColor={W.colors[1]} stopOpacity=".85" /><stop offset="1" stopColor={W.colors[2]} stopOpacity=".05" />
        </radialGradient>
        <radialGradient id={`${uid}pl`} cx=".5" cy=".2" r=".8">
          <stop offset="0" stopColor={SOLAR_PRIME.plume.colors[0]} /><stop offset=".35" stopColor={SOLAR_PRIME.plume.colors[1]} /><stop offset=".8" stopColor={SOLAR_PRIME.plume.colors[2]} stopOpacity=".4" /><stop offset="1" stopColor="#ff4d00" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="aw l">{wing}</g>
      <g className="aw r" transform="translate(160 0) scale(-1 1)">{wing}</g>
      <ellipse className="plume" cx="80" cy="118" rx="16" ry="40" fill={`url(#${uid}pl)`} />
      <ellipse className="plume p2" cx="80" cy="112" rx="9" ry="30" fill={`url(#${uid}pl)`} />
    </g>
  );
}
