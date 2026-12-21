import { useId, type ReactNode } from 'react';
// ─── Your bot: an animated companion that reacts to the battle ───────────────
import type { RigId } from '../engine';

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
// Heroic mech proportions, metallic gradients lit from the upper left, thin dark
// keylines, glowing energy seams and a sharp visor read. Each piece is drawn for
// the viewer-left side and mirrored, so both halves always match.
const SUIT_HI = '#4b5175', SUIT_LO = '#11142b';

function rgb(hex: string) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
/** Blend a colour toward white (t>0) or black (t<0). */
function tint(hex: string, t: number) {
  const to = t > 0 ? 255 : 0, k = Math.abs(t);
  return '#' + rgb(hex).map((c) => Math.round(c + (to - c) * k).toString(16).padStart(2, '0')).join('');
}
/** Mirror an absolute-coordinate path (M/L/Q/C/Z only) across x = 80. */
function mir(d: string) {
  let i = 0;
  return d.replace(/-?\d*\.?\d+/g, (n) => (i++ % 2 === 0 ? String(+(160 - +n).toFixed(2)) : n));
}

interface Kit { u: string; A: string; AD: string; S: string; G: string; C: string; V: string; glow: string; E: string }
function kit(uid: string, color: string): Kit {
  const r = (k: string) => `url(#${uid}${k})`;
  return { u: uid, A: r('a'), AD: r('ad'), S: r('s'), G: r('g'), C: r('c'), V: r('v'), glow: `url(#${uid}f)`, E: tint(color, 0.55) };
}
function Defs({ uid, color }: { uid: string; color: string }) {
  const lin = (id: string, stops: [number, string][], x2 = 0.8, y2 = 1) => (
    <linearGradient id={uid + id} x1="0" y1="0" x2={x2} y2={y2}>
      {stops.map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)}
    </linearGradient>
  );
  return (
    <defs>
      {lin('a', [[0, tint(color, 0.5)], [0.28, tint(color, 0.12)], [0.62, color], [1, tint(color, -0.55)]])}
      {lin('ad', [[0, tint(color, 0.05)], [0.5, tint(color, -0.25)], [1, tint(color, -0.65)]])}
      {lin('s', [[0, SUIT_HI], [1, SUIT_LO]], 0.3)}
      {lin('g', [[0, '#fff6c4'], [0.35, '#ffcc3a'], [1, '#8a5200']])}
      {lin('c', [[0, '#ffffff'], [0.4, '#b9c4e6'], [1, '#4a5478']])}
      {lin('v', [[0, '#1d2c78'], [0.55, '#070b2a'], [1, '#0c1450']], 0, 1)}
      {lin('e', [[0, '#ffffff'], [0.3, tint(color, 0.6)], [1, tint(color, 0.1)]])}
      <filter id={uid + 'f'} x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="1.6" result="b" />
        <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>
  );
}

/** Keylined path. */
const P = ({ d, f, className }: { d: string; f: string; className?: string }) => <path className={`o ${className ?? ''}`} d={d} fill={f} />;
/** A left piece and its mirrored right twin (right side in the shade gradient). */
const Pair = ({ d, f, fr }: { d: string; f: string; fr?: string }) => <><P d={d} f={f} /><P d={mir(d)} f={fr ?? f} /></>;
/** Cool rim light on the shadow side, for a modern two-light look. */
const RIM = '#aaf6ff';
function Rim({ head = 'M92 6 Q98 10 98 22 L96 34' }: { head?: string }) {
  return (
    <g stroke={RIM} strokeWidth={1.5} fill="none" strokeLinecap="round" opacity=".85">
      <path d="M103.5 46 L101 61.5 L91 73" /><path d="M105 128.5 L108 139 L105 151" /><path d="M97 96 L95.5 112" /><path d={head} />
    </g>
  );
}
/** Glowing energy seam. */
const Seam = ({ d, k, w = 1.6 }: { d: string; k: Kit; w?: number }) => <path d={d} stroke={k.E} strokeWidth={w} fill="none" strokeLinecap="round" filter={k.glow} />;
/** Specular rim light. */
const Spec = ({ d, w = 1.4, o = 0.75 }: { d: string; w?: number; o?: number }) => <path d={d} stroke="#fff" strokeOpacity={o} strokeWidth={w} fill="none" strokeLinecap="round" />;

// ── Visor eyes (centred on x = 80: left eye at 72, right at 88) ──
function Eyes({ mood, k }: { mood: Mood; k: Kit }) {
  const both = (d: string) => <><path d={d} /><path d={mir(d)} /></>;
  const strokes = (d: string, w = 2.2) => <g fill="none" stroke={k.E} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">{both(d)}</g>;
  let e: ReactNode;
  switch (mood) {
    case 'happy': case 'win': e = strokes('M67 24 Q72 18.5 77 24'); break;
    case 'hype': e = <g fill={k.E}>{both('M65 19 L78 22 L77 25.6 L66 24.6 Z')}</g>; break;
    case 'hurt': e = strokes('M67 19.5 L77 25 M77 19.5 L67 25', 2); break;
    case 'worried': e = <g fill={k.E}>{both('M66 22.5 L77 20.4 L76.4 24.2 L67 25 Z')}</g>; break;
    case 'lose': e = <g opacity=".55">{strokes('M67 23.6 L77 24.4', 1.8)}</g>; break;
    case 'think': e = <g fill={k.E}><path d="M66 20 L77 21.6 L76.4 25 L67 24.2 Z" /><path d="M83 22.6 L94 21.4 L93.4 23.6 L83.6 24.4 Z" /></g>; break;
    default: e = <g className="blink" fill={k.E}>{both('M66 20 L77 21.6 L76.4 25 L67 24.2 Z')}</g>;
  }
  return <g className="eyes" filter={k.glow}>{e}<g fill="#fff" opacity=".9">{mood !== 'happy' && mood !== 'win' && mood !== 'hurt' && mood !== 'lose' && both('M70 21.6 L74 22.2 L73.6 23.4 L70.4 23.1 Z')}</g></g>;
}

// ── Shared chassis ──
function Legs({ k }: { k: Kit }) {
  return (
    <g className="legs">
      <Pair d="M66 92 L79 95 L74 124 L60 122 Z" f={k.S} />
      <Pair d="M64 96 L77 98 L74.5 114 L62.5 112 Z" f={k.A} fr={k.AD} />
      <Pair d="M55 128 L73 130 L72 146 L69 152 L55 152 L52 139 Z" f={k.A} fr={k.AD} />
      <Pair d="M57 117 L71 119 L74 128 L65 134 L56 128 Z" f={k.C} />
      <Pair d="M50 150 L71 150 L76 160 L42 160 Q43 154 50 150 Z" f={k.AD} />
      <Pair d="M42 160 Q43 154 50 152 L55 160 Z" f={k.C} />
      <Seam k={k} d="M59.5 134 L62 147" /><Seam k={k} d={mir('M59.5 134 L62 147')} />
      <Spec d="M56 129.5 L71.5 131.2" /><Spec d="M65 97.5 L76 99" />
    </g>
  );
}
function Torso({ k, rig }: { k: Kit; rig: RigId }) {
  return (
    <g className="torso">
      <P d="M74 32 L86 32 L86 44 L74 44 Z" f={k.S} />
      <P d="M68 70 L92 70 L94 92 L66 92 Z" f={k.S} />
      <path d="M68 70 L92 70 L93 79 L67 79 Z" fill="#000" opacity=".35" />
      <path d="M71 76 H89 M71 82 H89" stroke="#070a24" strokeWidth={1.2} opacity=".7" />
      {rig === 'aegis' && <Pair d="M59 90 L77 93 L75 112 L57 107 Z" f={k.A} fr={k.AD} />}
      <P d="M62 87 L98 87 L96 98 L86 100 L80 108 L74 100 L64 98 Z" f={k.A} />
      <path d="M80 87 L98 87 L96 98 L86 100 L80 108 Z" fill="#000" opacity=".2" />
      <path d="M65 98 L95 98 L93 105 L67 105 Z" fill="#000" opacity=".3" />
      <P d="M63 88.5 L97 88.5 L96.6 92 L63.4 92 Z" f={k.G} />
      <P d="M56 44 L104 44 L101 62 L90 74 L70 74 L59 62 Z" f={k.A} />
      <path d="M80 44 L104 44 L101 62 L90 74 L80 74 Z" fill="#000" opacity=".22" />
      <P d="M66 41 L94 41 L90 47.5 L70 47.5 Z" f={k.S} />
      <Seam k={k} d="M62 50 L71 63 L76 70" /><Seam k={k} d={mir('M62 50 L71 63 L76 70')} />
      <Spec d="M58 45.5 L79 45.5" />
      <g className="core">
        {rig === 'striker'
          ? <P d="M80 51 L86.5 54.8 L86.5 62.2 L80 66 L73.5 62.2 L73.5 54.8 Z" f={k.C} />
          : <P d="M80 50 L87 58.5 L80 67 L73 58.5 Z" f={k.G} />}
        <path d={rig === 'striker' ? 'M80 53.5 L84 56 L84 61 L80 63.5 L76 61 L76 56 Z' : 'M80 53.5 L84 58.5 L80 63.5 L76 58.5 Z'} fill={k.E} filter={k.glow} />
        <circle cx={80} cy={58.5} r={1.8} fill="#fff" />
      </g>
    </g>
  );
}
/** Upper arm, elbow and pauldron for one side (left coords; mirrored when `right`). */
function Shoulder({ k, right, rig }: { k: Kit; right?: boolean; rig: RigId }) {
  const m = (d: string) => (right ? mir(d) : d);
  const f = right ? k.AD : k.A;
  return (
    <>
      <P d={m('M45 56 L57 56 L56 80 L46 80 Z')} f={k.S} />
      <P d={m('M43.5 77 L58.5 77 L58.5 84 L43.5 84 Z')} f={k.C} />
      {rig === 'striker' ? (
        <>
          <P d={m('M35 52 Q36 38 52 38 L65 43 L63 58 L50 65 L37 63 Z')} f={f} />
          <P d={m('M37 63 L50 65 L63 58 L62 61.5 L50 68.5 L37.5 66.5 Z')} f={k.G} />
          <Seam k={k} d={m('M41 52 L55 45')} />
          <Spec d={m('M38 48 Q41 40.5 52 40')} />
        </>
      ) : (
        <>
          <P d={m('M37 44 L60 40 L64 52 L40 58 Z')} f={f} />
          <P d={m('M36 53 L62 49 L63 59 L39 66 Z')} f={f} />
          <P d={m('M37 63 L62 56 L62 60 L38 67.5 Z')} f={k.G} />
          <Spec d={m('M39 45 L59 41.5')} />
        </>
      )}
    </>
  );
}
function Gauntlet({ k, right }: { k: Kit; right?: boolean }) {
  const m = (d: string) => (right ? mir(d) : d);
  return (
    <>
      <P d={m('M41 82 L59 80 L60 100 L56 104 L44 104 L40 96 Z')} f={right ? k.AD : k.A} />
      <Seam k={k} d={m('M45 86 L46 99')} />
      <Spec d={m('M42 83 L58 81.2')} />
      <P d={m('M43 103 L57 103 L58 112 Q50 116 42 112 Z')} f={k.S} />
      <P d={m('M43 104.5 L57 104.5 L57.2 108 L42.8 108 Z')} f={k.C} />
    </>
  );
}

// ── STRIKER-01: beetle-frame gunner ──
function Striker({ k, mood, up }: { k: Kit; mood: Mood; up: boolean }) {
  return (
    <>
      {/* elytra wing-shells */}
      <g className="wings">
        <P d="M64 46 Q38 34 26 56 Q20 82 36 102 L50 90 L57 62 Z" f={k.A} />
        <P d={mir('M64 46 Q38 34 26 56 Q20 82 36 102 L50 90 L57 62 Z')} f={k.AD} />
        <Seam k={k} d="M29 59 Q25 80 37 97" w={2} /><Seam k={k} d={mir('M29 59 Q25 80 37 97')} w={2} />
        <Spec d="M30 54 Q38 42 54 45" />
      </g>
      <Legs k={k} />
      <Torso k={k} rig="striker" />
      <g className={`arm al ${up ? 'up' : ''}`} style={{ transformOrigin: '52px 50px' }}>
        <Gauntlet k={k} />
        <Shoulder k={k} rig="striker" />
      </g>
      <g className={`arm ar cannon ${up ? 'up' : ''}`} style={{ transformOrigin: '108px 50px' }}>
        <P d="M98 78 L122 78 L124 112 L118 118 L104 118 L98 112 Z" f={k.AD} />
        <path d="M98 78 L108 78 L107 118 L104 118 L98 112 Z" fill="#fff" opacity=".14" />
        <P d="M97.5 85 L122.5 85 L122.8 90.5 L97.5 90.5 Z" f={k.G} />
        <P d="M98 103 L123.5 103 L123.8 108.5 L98.3 108.5 Z" f={k.G} />
        <Seam k={k} d="M103 93 L103.6 101" w={2} /><Seam k={k} d="M118 93 L118.6 101" w={2} />
        <ellipse className="o" cx={111} cy={118} rx={8} ry={3.4} fill="#070a24" />
        <ellipse className="muzzle" cx={111} cy={118} rx={4.4} ry={1.8} fill={k.E} filter={k.glow} />
        <g className="flash" style={{ transformOrigin: '111px 125px' }}>
          <path d="M111 114 L115 121 L126 119 L117 126 L123 136 L111 130 L99 136 L105 126 L96 119 L107 121 Z" fill="#fff6c4" stroke={k.E} strokeWidth={2} filter={k.glow} />
        </g>
        <Shoulder k={k} right rig="striker" />
        <P d="M108 38 L116 36 L118 42 L110 44 Z" f={k.C} />
      </g>
      <g className="bhead">
        <Pair d="M57.5 18 L64 13 L66.5 30 L60 32.5 Z" f={k.G} />
        <Pair d="M64 14 L54 3 L67 10 Z" f={k.G} />
        <P d="M62 22 Q62 4 80 3 Q98 4 98 22 L96 34 L88 40 L72 40 L64 34 Z" f={k.A} />
        <path d="M80 3 Q98 4 98 22 L96 34 L88 40 L80 40 Z" fill="#000" opacity=".2" />
        <P d="M74.5 13 C71.5 3 75 -4 84 -6 C80.5 -1 80.5 3 82 6.5 C86 2 92.5 -0.5 99 0.5 C93 5 89 10 86.5 14.5 Z" f={k.G} />
        <Spec d="M76 11 C74 4 77 -1.5 82 -3.8" w={1.2} />
        <P d="M65 16.5 L95 16.5 L93 27.5 L67 27.5 Z" f={k.V} />
        <Eyes mood={mood} k={k} />
        <path d="M67 17.6 L82 17.6 L80.5 19.2 L67.2 19.2 Z" fill="#fff" opacity=".28" />
        <P d="M69 28.5 L91 28.5 L88 37.5 L72 37.5 Z" f={k.C} />
        <path d="M74 31.5 H86 M75 34.5 H85" stroke="#2a3150" strokeWidth={1.3} />
        <Spec d="M64.5 14 Q68 6.5 78 5" />
        <Rim />
        {mood === 'hurt' && <path className="hurtflash" d="M62 22 Q62 4 80 3 Q98 4 98 22 L96 34 L88 40 L72 40 L64 34 Z" fill="#ff3f86" />}
      </g>
      <g className="shot">
        <path d="M128 47 L170 43 L170 51 Z" fill={k.E} opacity=".5" filter={k.glow} />
        <ellipse cx={176} cy={47} rx={15} ry={7.5} fill={k.E} stroke="#fff" strokeWidth={2} filter={k.glow} />
        <ellipse cx={178} cy={47} rx={7} ry={3.2} fill="#fff" />
      </g>
    </>
  );
}

// ── AEGIS-09: samurai blade-frame ──
function Aegis({ k, mood, up }: { k: Kit; mood: Mood; up: boolean }) {
  return (
    <>
      <g className="scarf">
        <P d="M71 9 Q44 6 34 30 Q24 56 30 98 Q38 72 46 58 Q46 78 42 102 Q58 72 60 48 Q62 28 77 17 Z" f={k.A} />
        <Seam k={k} d="M60 48 Q58 72 42 102" w={1.8} />
        <Seam k={k} d="M46 58 Q38 72 30 98" w={1.4} />
      </g>
      <Legs k={k} />
      <Torso k={k} rig="aegis" />
      <g className={`arm al ${up ? 'up' : ''}`} style={{ transformOrigin: '52px 50px' }}>
        <Gauntlet k={k} />
        <Shoulder k={k} rig="aegis" />
      </g>
      <g className={`arm ar swordarm ${up ? 'up' : ''}`} style={{ transformOrigin: '108px 50px' }}>
        <g className="blade" style={{ transformOrigin: '112px 104px' }}>
          <path d="M107 104 L117 102 L160 152 Q156 159 149 157 Z" fill={`url(#${k.u}e)`} opacity=".95" filter={k.glow} />
          <path d="M112.5 105 L153 153" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" />
        </g>
        <Gauntlet k={k} right />
        <P d="M103 100 L121 100 L121.4 106 L103.4 106 Z" f={k.G} />
        <g className="drawflash" style={{ transformOrigin: '112px 104px' }}>
          <path d="M112 90 L116 100 L128 104 L116 108 L112 120 L108 108 L96 104 L108 100 Z" fill="#fff" stroke={k.E} strokeWidth={2} filter={k.glow} />
        </g>
        <Shoulder k={k} right rig="aegis" />
      </g>
      <g className="bhead">
        <Pair d="M63.5 15 L42 3 L50 15 L62.5 27 Z" f={k.C} />
        <P d="M62 22 Q62 4 80 3 Q98 4 98 22 L97 30 L93 36 L67 36 L63 30 Z" f={k.A} />
        <path d="M80 3 Q98 4 98 22 L97 30 L93 36 L80 36 Z" fill="#000" opacity=".2" />
        <P d="M56 1 Q80 22 104 1 Q80 13 56 1 Z" f={k.G} />
        <P d="M80 4 L84 10 L80 16 L76 10 Z" f={k.E} />
        <P d="M64 16.5 L96 16.5 L94 26.5 L66 26.5 Z" f={k.V} />
        <Eyes mood={mood} k={k} />
        <path d="M66 17.6 L82 17.6 L80.5 19.2 L66.2 19.2 Z" fill="#fff" opacity=".28" />
        <P d="M68 27.5 L92 27.5 L89 36.5 L80 40 L71 36.5 Z" f={k.C} />
        <path d="M80 30 V38 M73 30 L75 35 M87 30 L85 35" stroke="#2a3150" strokeWidth={1.2} />
        <Spec d="M64.5 14 Q68 6.5 78 5" />
        <Rim head="M92 6 Q98 10 98 22 L97 30" />
        {mood === 'hurt' && <path className="hurtflash" d="M62 22 Q62 4 80 3 Q98 4 98 22 L97 30 L93 36 L67 36 L63 30 Z" fill="#ff3f86" />}
      </g>
      <path className="slash" d="M150 14 Q180 80 124 146" stroke="#fff" strokeWidth={6} fill="none" strokeLinecap="round" filter={k.glow} />
    </>
  );
}

export type BotAction = 'fire' | 'draw' | null;

export function Bot({ rig, color, mood, size = 120, flip = false, label, action = null }: { rig: RigId; color: string; mood: Mood; size?: number; flip?: boolean; label?: string; action?: BotAction }) {
  const uid = 'b' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const k = kit(uid, color);
  const up = mood === 'win' || mood === 'hype';
  return (
    <svg className={`bot r-${rig} m-${mood} ${flip ? 'flip' : ''} ${action ? `act-${action}` : ''}`} viewBox="0 -6 160 170" width={size} height={(size * 170) / 160} role="img" aria-label={label ?? `Bot is ${mood}`}>
      <Defs uid={uid} color={color} />
      <ellipse className="bshadow" cx="80" cy="160" rx="46" ry="5" fill="#02041c" opacity=".55" />
      <g className="bbody">
        {rig === 'striker' ? <Striker k={k} mood={mood} up={up} /> : <Aegis k={k} mood={mood} up={up} />}
      </g>
      {up && (
        <g className="sparks" fill={k.E} filter={k.glow}><path d="M10 30 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" /><path d="M146 14 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5z" /></g>
      )}
      {mood === 'think' && <g className="dots" fill={k.E} filter={k.glow}><circle cx="122" cy="24" r="2.5" /><circle cx="131" cy="15" r="3.2" /><circle cx="142" cy="5" r="4" /></g>}
    </svg>
  );
}
