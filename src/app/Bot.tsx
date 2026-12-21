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
import { RIG_COLOR } from './rigInfo';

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
// Both rigs use the player's own illustrations. Live SVG layers on top carry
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
function Striker({ k, color, pose }: { k: Kit; color: string; pose: Pose }) {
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
function Aegis({ k, color, pose }: { k: Kit; color: string; pose: Pose }) {
  return (
    <>
      <ellipse className="aura" cx={78} cy={92} rx={66} ry={66} fill={`url(#${k.u}r)`} />
      {/* Standing pose (blade off), aligned to the battle pose: same height, feet and head line. */}
      {pose === 'lose' && <image className="art defeat" href={aegisLose} x={14.2} y={0.3} width={131.5} height={175.3} />}
      {pose === 'win' && <image className="art victory" href={aegisWin} x={10} y={-6.5} width={142.4} height={170} />}
      {pose === 'stand' && <image className="art stand" href={aegisStand} x={12.7} y={-10.9} width={132.2} height={176.3} />}
      <g className="battlepose">
      <image className="art" href={aegisArt} x={13.1} y={-9.7} width={131.5} height={175.3} />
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


// ── CHRONO-07: original vector design (time-control tactician) ──
// A clock-ring halo, hourglass core and clock-hand spear. Placeholder until
// illustrated art is supplied; poses follow the same battle/stand/win/lose set.
function Chrono({ k, color, pose }: { k: Kit; color: string; pose: Pose }) {
  const u = k.u;
  const steel = `url(#${u}cs)`, dark = `url(#${u}cd)`, E = k.E;
  const ticks = Array.from({ length: 12 }, (_, i) => i * 30);
  const down = pose === 'lose';
  return (
    <>
      <defs>
        <linearGradient id={u + 'cs'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e9ecff" /><stop offset=".45" stopColor="#8d94c9" /><stop offset="1" stopColor="#3a3f73" /></linearGradient>
        <linearGradient id={u + 'cd'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3b2f78" /><stop offset="1" stopColor="#140f33" /></linearGradient>
        <linearGradient id={u + 'cg'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor={color} /></linearGradient>
      </defs>
      <g className={`chrono ${down ? 'c-down' : ''}`} transform={down ? 'translate(0 18) rotate(-6 80 120)' : undefined}>
        {/* clock-ring halo */}
        <g className="cring" style={{ transformOrigin: '80px 52px' }} opacity={down ? 0.35 : 1}>
          <circle cx="80" cy="52" r="46" fill="none" stroke={color} strokeOpacity=".35" strokeWidth="1.5" />
          <circle cx="80" cy="52" r="40" fill="none" stroke={E} strokeWidth="2.5" strokeDasharray="5 9" filter={k.glow} />
          {ticks.map((a) => <rect key={a} x="79" y="3" width="2" height={a % 90 ? 5 : 9} fill={E} transform={`rotate(${a} 80 52)`} />)}
        </g>
        {/* time-ribbon cape */}
        <path className="cape" d="M58 64 Q40 110 30 150 L52 140 L58 152 L70 112 Z" fill={dark} stroke="#7d6bd8" strokeWidth="1.2" />
        <path className="cape c2" d="M102 64 Q120 110 132 150 L110 141 L104 153 L92 112 Z" fill={dark} stroke="#7d6bd8" strokeWidth="1.2" />
        {/* legs */}
        <path d="M66 112 L60 150 L70 156 L76 116 Z" fill={steel} stroke="#1b1840" strokeWidth="1.5" />
        <path d="M94 112 L100 150 L90 156 L84 116 Z" fill={steel} stroke="#1b1840" strokeWidth="1.5" />
        <path d="M58 150 H74 L72 158 H56 Z M86 150 H102 L104 158 H88 Z" fill={dark} stroke="#1b1840" strokeWidth="1.2" />
        <path d="M66 130 L73 132 M94 130 L87 132" stroke={E} strokeWidth="2" filter={k.glow} />
        {/* waist + torso */}
        <path d="M64 104 H96 L92 118 H68 Z" fill={dark} stroke="#1b1840" strokeWidth="1.5" />
        <path d="M56 66 Q80 58 104 66 L98 106 H62 Z" fill={steel} stroke="#1b1840" strokeWidth="1.8" />
        <path d="M62 70 Q80 64 98 70 L95 100 H65 Z" fill={dark} />
        {/* hourglass core */}
        <g className="core" filter={k.glow}>
          <path d="M72 72 H88 L82 85 L88 98 H72 L78 85 Z" fill="none" stroke={E} strokeWidth="2.2" strokeLinejoin="round" />
          <path className="sand top" d="M74.5 74 H85.5 L80 82 Z" fill={`url(#${u}cg)`} />
          <path className="sand bot" d="M75 96 H85 L80 90 Z" fill={`url(#${u}cg)`} />
          <line className="stream" x1="80" y1="82" x2="80" y2="92" stroke="#fff" strokeWidth="1.2" />
        </g>
        {/* shoulders with gear notches */}
        <path d="M44 62 Q48 52 60 54 L64 70 Q54 76 46 72 Z" fill={steel} stroke="#1b1840" strokeWidth="1.6" />
        <path d="M116 62 Q112 52 100 54 L96 70 Q106 76 114 72 Z" fill={steel} stroke="#1b1840" strokeWidth="1.6" />
        <path d="M47 60 L52 58 M50 66 L55 64 M113 60 L108 58 M110 66 L105 64" stroke={E} strokeWidth="1.6" filter={k.glow} />
        {/* off arm */}
        <path d="M48 72 L42 96 L50 100 L56 76 Z" fill={steel} stroke="#1b1840" strokeWidth="1.4" />
        <circle cx="45" cy="100" r="4.5" fill={dark} stroke={E} strokeWidth="1.4" />
        {/* spear arm + clock-hand spear */}
        <g className={`spear ${pose === 'win' ? 'raised' : ''}`} style={{ transformOrigin: '112px 74px' }}>
          <path d="M112 72 L120 94 L113 98 L106 76 Z" fill={steel} stroke="#1b1840" strokeWidth="1.4" />
          <line x1="117" y1="146" x2="125" y2="22" stroke="#c9ccef" strokeWidth="3" strokeLinecap="round" />
          <path d="M125 8 L131 26 L125 22 L119 26 Z" fill={E} stroke="#fff" strokeWidth="1" filter={k.glow} />
          <circle cx="124" cy="40" r="5" fill="none" stroke={E} strokeWidth="1.8" />
          <circle cx="118" cy="97" r="4.5" fill={dark} stroke={E} strokeWidth="1.4" />
        </g>
        {/* head: helmet, visor, hourglass horns */}
        <g className="chead">
          <path d="M66 36 Q80 26 94 36 L96 52 Q80 62 64 52 Z" fill={steel} stroke="#1b1840" strokeWidth="1.8" />
          <path d="M66 32 L60 18 L70 28 Z M94 32 L100 18 L90 28 Z" fill={steel} stroke="#1b1840" strokeWidth="1.2" />
          <path d="M70 44 H90 L87 49 H73 Z" fill="#0b0920" />
          <path className="visor" d="M71 45.5 H89 L87 47.8 H73 Z" fill={E} filter={k.glow} />
          <path d="M80 30 V38" stroke={E} strokeWidth="1.8" filter={k.glow} />
        </g>
      </g>
      {/* signature move: time fracture */}
      <g className="warpfx" aria-hidden="true">
        <circle className="wring" cx="80" cy="70" r="20" fill="none" stroke={E} strokeWidth="3" filter={k.glow} />
        <circle className="wring w2" cx="80" cy="70" r="20" fill="none" stroke="#fff" strokeWidth="1.5" />
        <path className="wcrack" d="M80 70 L96 58 L104 62 L118 48 M80 70 L70 86 L58 88 L48 102 M80 70 L100 84 L112 82" stroke="#fff" strokeWidth="2" fill="none" filter={k.glow} />
      </g>
    </>
  );
}

export type BotAction = 'fire' | 'draw' | 'warp' | null;
/** 'stand' shows a rig's at-rest art where one exists (AEGIS: blade off); the draw move swaps to battle pose. */
export type Pose = 'battle' | 'stand' | 'win' | 'lose';

export function Bot({ rig, color: c, mood, size = 120, flip = false, label, action = null, pose = 'battle', skin }: { rig: RigId; color?: string; mood: Mood; size?: number; flip?: boolean; label?: string; action?: BotAction; pose?: Pose; skin?: string }) {
  const color = c ?? RIG_COLOR[rig];
  const uid = 'b' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const k = kit(uid, color);
  const up = mood === 'win' || mood === 'hype';
  return (
    <svg className={`bot r-${rig} m-${mood} ${flip ? 'flip' : ''} ${action ? `act-${action}` : ''} pose-${pose}`} viewBox="0 -6 160 170" width={size} height={(size * 170) / 160} role="img" aria-label={label ?? `Bot is ${mood}`} style={skin ? { filter: skin } : undefined}>
      <Defs uid={uid} color={color} />
      <ellipse className="bshadow" cx="80" cy="160" rx="46" ry="5" fill="#02041c" opacity=".55" />
      <g className="bbody">
        {rig === 'striker' ? <Striker k={k} color={color} pose={pose} /> : rig === 'aegis' ? <Aegis k={k} color={color} pose={pose} /> : <Chrono k={k} color={color} pose={pose} />}
      </g>
      {up && (
        <g className="sparks" fill={k.E} filter={k.glow}><path d="M10 30 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" /><path d="M146 14 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5z" /></g>
      )}
      {mood === 'think' && <g className="dots" fill={k.E} filter={k.glow}><circle cx="122" cy="24" r="2.5" /><circle cx="131" cy="15" r="3.2" /><circle cx="142" cy="5" r="4" /></g>}
    </svg>
  );
}
