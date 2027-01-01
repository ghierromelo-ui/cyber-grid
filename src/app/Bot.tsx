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
import chronoStand from './assets/chrono-stand.webp';
import chronoFight from './assets/chrono-fight.webp';
import chronoWin from './assets/chrono-win.webp';
import chronoLose from './assets/chrono-lose.webp';
import salvageStand from './assets/salvage-stand.webp';
import salvageFight from './assets/salvage-fight.webp';
import salvageWin from './assets/salvage-win.webp';
import salvageLose from './assets/salvage-lose.webp';
import zenithStand from './assets/zenith-stand.webp';
import zenithFight from './assets/zenith-fight.webp';
import zenithWin from './assets/zenith-win.webp';
import zenithLose from './assets/zenith-lose.webp';
import torchStand from './assets/torch-stand.webp';
import torchFight from './assets/torch-fight.webp';
import torchWin from './assets/torch-win.webp';
import torchLose from './assets/torch-lose.webp';
import loboStand from './assets/lobo-stand.webp';
import loboFight from './assets/lobo-fight.webp';
import loboWin from './assets/lobo-win.webp';
import loboLose from './assets/lobo-lose.webp';
import cruxStand from './assets/crux-stand.webp';
import cruxFight from './assets/crux-fight.webp';
import cruxWin from './assets/crux-win.webp';
import cruxLose from './assets/crux-lose.webp';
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


// ── CHRONO-07: the player's own character art ──
// Horned time-hacker in a long coat, casting holo-glyphs. Faces right as drawn.
// Four illustrations: stand, battle (palm thrust), victory and defeat.
// Measured point in the viewBox: the glowing palm in the battle pose (110, 31).
const CHRONO_BOX = { x: 14, y: -12, width: 132, height: 176 };
function Chrono({ k, color, pose }: { k: Kit; color: string; pose: Pose }) {
  return (
    <>
      <ellipse className="aura" cx={80} cy={92} rx={70} ry={64} fill={`url(#${k.u}r)`} />
      {pose === 'lose' && <image className="art defeat" href={chronoLose} {...CHRONO_BOX} />}
      {pose === 'win' && <image className="art victory" href={chronoWin} {...CHRONO_BOX} />}
      {pose === 'stand' && <image className="art stand" href={chronoStand} {...CHRONO_BOX} />}
      <g className="battlepose">
        <image className="art" href={chronoFight} {...CHRONO_BOX} />
        <circle className="compassglow" cx={110} cy={31} r={9} fill="none" stroke={k.E} strokeWidth={1.6} filter={k.glow} />
      </g>
      {pose === 'stand' && <ellipse className="swapflash" cx={80} cy={80} rx={80} ry={90} fill={`url(#${k.u}w)`} />}
      {/* signature move: Epoch Fracture, a time ring bursting from the palm */}
      <g className="warpfx" aria-hidden="true">
        <circle className="wring" cx={110} cy={31} r={14} fill="none" stroke={k.E} strokeWidth={3} filter={k.glow} />
        <circle className="wring w2" cx={110} cy={31} r={14} fill="none" stroke="#fff" strokeWidth={1.5} />
        <path className="wcrack" d="M110 31 L124 18 L134 22 L148 8 M110 31 L128 40 L140 38 L156 50 M110 31 L118 50 L116 64" stroke="#fff" strokeWidth={2} fill="none" filter={k.glow} />
        <path className="wcrack" d="M110 31 L102 14 L96 8" stroke={tint(color, 0.4)} strokeWidth={2} fill="none" filter={k.glow} />
      </g>
    </>
  );
}

// ── SALVAGE-04: the player's own character art ──
// Scarf-wrapped scavenger with a salvage arm-cannon. Drawn facing left; the files
// are mirrored so it faces right like the other bots. Four illustrations: stand,
// battle (cannon fired), victory and defeat. Muzzle in the battle pose: (146, 76).
const SALV_BOX = { x: 14, y: -12, width: 132, height: 176 };
function Salvage({ k, color, pose }: { k: Kit; color: string; pose: Pose }) {
  return (
    <>
      <ellipse className="aura" cx={80} cy={92} rx={70} ry={64} fill={`url(#${k.u}r)`} />
      {pose === 'lose' && <image className="art defeat" href={salvageLose} {...SALV_BOX} />}
      {pose === 'win' && <image className="art victory" href={salvageWin} {...SALV_BOX} />}
      {pose === 'stand' && <image className="art stand" href={salvageStand} {...SALV_BOX} />}
      <g className="battlepose">
        <image className="art" href={salvageFight} {...SALV_BOX} />
        <circle className="muzzleglow" cx={146} cy={76} r={6} fill="#fff" opacity={0.85} filter={k.glow} />
      </g>
      {pose === 'stand' && <ellipse className="swapflash" cx={80} cy={80} rx={80} ry={90} fill={`url(#${k.u}w)`} />}
      {/* signature move: Scrap Cannon, a recycled-data blast from the arm-cannon */}
      <g className="scrapfx" aria-hidden="true">
        <path className="sbeam" d="M146 76 H200" stroke={tint(color, 0.5)} strokeWidth={14} strokeLinecap="round" opacity={0.7} filter={k.glow} />
        <path className="sbeam core" d="M146 76 H200" stroke="#fff" strokeWidth={5} strokeLinecap="round" />
        <circle className="sring" cx={146} cy={76} r={10} fill="none" stroke={k.E} strokeWidth={3} filter={k.glow} />
        <circle className="sring s2" cx={146} cy={76} r={10} fill="none" stroke="#fff" strokeWidth={1.4} />
        <g className="sbits" fill="#9fb3d9" stroke="#0b0f1d" strokeWidth={0.6}>
          <rect x={150} y={66} width={5} height={4} transform="rotate(20 152 68)" />
          <rect x={156} y={84} width={4} height={4} transform="rotate(-25 158 86)" />
          <path d="M162 74 l5 -3 2 5 -5 2z" />
        </g>
      </g>
    </>
  );
}

// ── ZENITH-05: the player's own character art ──
// Visor-eyed gunner with a red-lit arm-cannon. Not mirrored, so the "Z" emblem
// reads the right way: the battle pose aims left. Muzzle (34, 38), visor (89, 18).
const ZEN_BOX = { x: 14, y: -12, width: 132, height: 176 };
function Zenith({ k, pose }: { k: Kit; pose: Pose }) {
  return (
    <>
      <ellipse className="aura" cx={80} cy={92} rx={70} ry={64} fill={`url(#${k.u}r)`} />
      {pose === 'lose' && <image className="art defeat" href={zenithLose} {...ZEN_BOX} />}
      {pose === 'win' && <image className="art victory" href={zenithWin} {...ZEN_BOX} />}
      {pose === 'stand' && <image className="art stand" href={zenithStand} {...ZEN_BOX} />}
      <g className="battlepose">
        <image className="art" href={zenithFight} {...ZEN_BOX} />
        <circle className="muzzleglow" cx={34} cy={38} r={7} fill="#fff" opacity={0.85} filter={k.glow} />
      </g>
      {pose === 'stand' && <ellipse className="swapflash" cx={80} cy={80} rx={80} ry={90} fill={`url(#${k.u}w)`} />}
      {/* signature move: Visor Burst, the visor flares and the cannon fires a red beam */}
      <g className="zenfx" aria-hidden="true">
        <ellipse className="zvisor" cx={89} cy={18} rx={13} ry={4} fill="#ff6b7a" filter={k.glow} />
        <path className="zbeam" d="M34 38 H-40" stroke="#ff2e4d" strokeWidth={16} strokeLinecap="round" opacity={0.75} filter={k.glow} />
        <path className="zbeam core" d="M34 38 H-40" stroke="#fff" strokeWidth={5} strokeLinecap="round" />
        <circle className="zring" cx={34} cy={38} r={10} fill="none" stroke="#ff2e4d" strokeWidth={3} filter={k.glow} />
        <circle className="zring z2" cx={34} cy={38} r={10} fill="none" stroke="#fff" strokeWidth={1.4} />
      </g>
    </>
  );
}

// ── TORCH-23: the player's own character art ──
// Fur-collared, caped fire knight. Mirrored so it faces right like the other bots.
// Battle pose: the right fist raised and burning at (112, 16).
const TORCH_BOX = { x: 14, y: -12, width: 132, height: 176 };
function Torch({ k, pose }: { k: Kit; pose: Pose }) {
  return (
    <>
      <ellipse className="aura" cx={80} cy={92} rx={70} ry={64} fill={`url(#${k.u}r)`} />
      {pose === 'lose' && <image className="art defeat" href={torchLose} {...TORCH_BOX} />}
      {pose === 'win' && <image className="art victory" href={torchWin} {...TORCH_BOX} />}
      {pose === 'stand' && <image className="art stand" href={torchStand} {...TORCH_BOX} />}
      <g className="battlepose">
        <image className="art" href={torchFight} {...TORCH_BOX} />
        <circle className="muzzleglow" cx={112} cy={16} r={7} fill="#ffd27a" opacity={0.8} filter={k.glow} />
      </g>
      {pose === 'stand' && <ellipse className="swapflash" cx={80} cy={80} rx={80} ry={90} fill={`url(#${k.u}w)`} />}
      {/* signature move: Flame Burst, the raised fist flares and hurls a fireball */}
      <g className="torchfx" aria-hidden="true">
        <circle className="tflare" cx={112} cy={16} r={16} fill="#ff8a1f" opacity={0.75} filter={k.glow} />
        <g className="tball">
          <circle cx={112} cy={16} r={11} fill="#ff5a1f" filter={k.glow} />
          <circle cx={112} cy={16} r={6} fill="#ffe7a3" />
        </g>
        <circle className="tring" cx={112} cy={16} r={10} fill="none" stroke="#ff6a1f" strokeWidth={3} filter={k.glow} />
        <circle className="tring t2" cx={112} cy={16} r={10} fill="none" stroke="#ffd27a" strokeWidth={1.4} />
        <g className="tembers" fill="#ffb347">
          <circle cx={120} cy={10} r={1.8} /><circle cx={104} cy={6} r={1.4} /><circle cx={126} cy={22} r={1.2} /><circle cx={108} cy={28} r={1.5} />
        </g>
      </g>
    </>
  );
}

// ── LOBO-13: the player's own character art ──
// Wolf-masked volt ronin in a storm cloak. Battle pose: drawing the katana, blade sweeping up to the right.
const LOBO_BOX = { x: 14, y: -12, width: 132, height: 176 };
function Lobo({ k, pose }: { k: Kit; pose: Pose }) {
  return (
    <>
      <ellipse className="aura" cx={80} cy={92} rx={70} ry={64} fill={`url(#${k.u}r)`} />
      {pose === 'lose' && <image className="art defeat" href={loboLose} {...LOBO_BOX} />}
      {pose === 'win' && <image className="art victory" href={loboWin} {...LOBO_BOX} />}
      {pose === 'stand' && <image className="art stand" href={loboStand} {...LOBO_BOX} />}
      <g className="battlepose">
        <image className="art" href={loboFight} {...LOBO_BOX} />
        <circle className="muzzleglow" cx={128} cy={52} r={6} fill="#bff4ff" opacity={0.8} filter={k.glow} />
      </g>
      {pose === 'stand' && <ellipse className="swapflash" cx={80} cy={80} rx={80} ry={90} fill={`url(#${k.u}w)`} />}
      {/* signature move: Iai Flash, one cyan cut across the frame, then the sparks */}
      <g className="lobofx" aria-hidden="true">
        <path className="lslash" d="M-6 128 Q70 70 160 18" pathLength={100} stroke="#4dd8ff" strokeWidth={13} strokeLinecap="round" fill="none" opacity={0.7} filter={k.glow} />
        <path className="lslash core" d="M-6 128 Q70 70 160 18" pathLength={100} stroke="#fff" strokeWidth={4} strokeLinecap="round" fill="none" />
        <g className="lsparks" fill="#bff4ff">
          <circle cx={40} cy={98} r={2} /><circle cx={92} cy={60} r={1.6} /><circle cx={128} cy={38} r={2.2} /><circle cx={70} cy={84} r={1.3} />
        </g>
      </g>
    </>
  );
}

// ── CRUX-08: the player's own character art ──
// Silver-haired kinetic brawler behind a cracked tower shield. Battle pose: shield forward, crimson-charged fist thrown to the right.
const CRUX_BOX = { x: 14, y: -12, width: 132, height: 176 };
function Crux({ k, pose }: { k: Kit; pose: Pose }) {
  return (
    <>
      <ellipse className="aura" cx={80} cy={92} rx={70} ry={64} fill={`url(#${k.u}r)`} />
      {pose === 'lose' && <image className="art defeat" href={cruxLose} {...CRUX_BOX} />}
      {pose === 'win' && <image className="art victory" href={cruxWin} {...CRUX_BOX} />}
      {pose === 'stand' && <image className="art stand" href={cruxStand} {...CRUX_BOX} />}
      <g className="battlepose">
        <image className="art" href={cruxFight} {...CRUX_BOX} />
        <circle className="muzzleglow" cx={122} cy={58} r={6} fill="#ffc2cc" opacity={0.8} filter={k.glow} />
      </g>
      {pose === 'stand' && <ellipse className="swapflash" cx={80} cy={80} rx={80} ry={90} fill={`url(#${k.u}w)`} />}
      {/* signature move: Fracture Punch, a crimson shock ring off the fist and cracks racing out */}
      <g className="cruxfx" aria-hidden="true">
        <circle className="cring" cx={122} cy={58} r={20} stroke="#ff3b5c" strokeWidth={6} fill="none" filter={k.glow} />
        <circle className="cring core" cx={122} cy={58} r={20} stroke="#fff" strokeWidth={2} fill="none" />
        <path className="ccrack" d="M122 58 L140 40 L152 44 M122 58 L150 66 L160 60 M122 58 L132 84 L126 98 M122 58 L108 36" pathLength={100} stroke="#ff8a9c" strokeWidth={2.4} strokeLinecap="round" fill="none" filter={k.glow} />
      </g>
    </>
  );
}

export type BotAction = 'fire' | 'draw' | 'warp' | 'scrap' | 'beam' | 'flame' | 'iai' | 'smash' | null;
/** 'stand' shows a rig's at-rest art where one exists (STRIKER: blade off); the draw move swaps to battle pose. */
export type Pose = 'battle' | 'stand' | 'hero' | 'win' | 'lose';

export interface BotLook { skin?: string; palette?: string; visor?: string; aura?: string }
export function Bot({ rig, color: c, mood, size = 120, flip = false, label, action = null, pose = 'battle', skin, palette, visor, aura }: { rig: RigId; color?: string; mood: Mood; size?: number; flip?: boolean; label?: string; action?: BotAction; pose?: Pose } & BotLook) {
  const color = c ?? RIG_COLOR[rig];
  const uid = 'b' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const k = kit(uid, color);
  // 'hero' (the Home stage) shows each rig's battle art.
  const p: Pose = pose === 'hero' ? 'battle' : pose;
  const up = mood === 'win' || mood === 'hype';
  return (
    <svg className={`bot r-${rig} m-${mood} ${flip ? 'flip' : ''} ${action ? `act-${action}` : ''} pose-${p}`} viewBox="0 -6 160 170" width={size} height={(size * 170) / 160} role="img" aria-label={label ?? `Bot is ${mood}`} key={`${skin ?? ''}|${palette ?? ''}|${visor ?? ''}`} style={skin ? { filter: skin } : undefined}>
      <Defs uid={uid} color={color} />
      <ellipse className="bshadow" cx="80" cy="160" rx="46" ry="5" fill="#02041c" opacity=".55" />
      {aura === 'solar-prime' && <SolarAura uid={uid} />}
      <g className="bbody">
        {rig === 'striker' ? <BladeFrame k={k} color={color} pose={p} palette={palette} visor={visor} /> : rig === 'aegis' ? <GunnerFrame k={k} color={color} pose={p} /> : rig === 'chrono' ? <Chrono k={k} color={color} pose={p} /> : rig === 'zenith' ? <Zenith k={k} pose={p} /> : rig === 'torch' ? <Torch k={k} pose={p} /> : rig === 'lobo' ? <Lobo k={k} pose={p} /> : rig === 'crux' ? <Crux k={k} pose={p} /> : <Salvage k={k} color={color} pose={p} />}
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
