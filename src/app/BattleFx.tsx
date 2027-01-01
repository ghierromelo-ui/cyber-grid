// ─── Battle presentation: Chain-Fuse cinematic, passive cut-ins, live feed ───
import { FUSES, RIGS, fuseDef, type GameEvent, type PlayerId, type RigId } from '../engine';
import { CardPic } from './Art';
import loboUlt from './assets/lobo-ult.webp';
import torchUlt from './assets/torch-ult.webp';
import cruxUlt from './assets/crux-ult.webp';
import { Bot } from './Bot';
import { RIG_BANNER } from './Events';
import { RIVAL_COLOR } from './rigInfo';
import { RIG_PORTRAIT } from './rigArt';

/** How long each event stays on screen (ms): enough to read it. */
export const HOLD: Partial<Record<GameEvent['kind'], number>> = {
  step: 750, place: 1000, collide: 2700, buff: 2100, debuff: 2300, blocked: 2000, lock: 1600, disable: 1800,
  destroy: 2400, purge: 2000, info: 1400, stasis: 2000, timer: 1800, detonate: 3000, echo: 2200, passive: 3200, rewind: 4000, fuse: 4600,
  move: 2000, shield: 2000, tile: 1800, priority: 1800, bounce: 2000, reveal: 2400,
};

/** Ribbon colour per frame: a deep, saturated take on the frame's colour so white text reads on it. */
const CUT_COLOR: Record<RigId, string> = { striker: '#1f5cff', aegis: '#0aa3b5', chrono: '#6b2fe0', salvage: '#d81b7f', zenith: '#f08a00', torch: '#c00d12', lobo: '#0b4fd8', crux: '#c8102e' };
/** Ultimate poses shown in a frame's own Chain-Fuse cut-in. */
const ULT_ART: Partial<Record<string, string>> = { 'supernova-drive': torchUlt, 'phantom-wolf': loboUlt, 'fracture-breaker': cruxUlt };

/** A torn edge: points along a line with a fixed jitter, so the shape is the same every time. */
function torn(y0: number, y1: number, amp: number, seed: number): string {
  const pts: string[] = [];
  for (let i = 0; i <= 24; i++) {
    const x = (i / 24) * 1000;
    const j = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
    const n = (j - Math.floor(j) - 0.5) * amp;
    pts.push(`${x.toFixed(0)},${(y0 + (y1 - y0) * (i / 24) + n).toFixed(1)}`);
  }
  return pts.join(' ');
}
const TOP = torn(64, 18, 16, 1), BOT = torn(250, 196, 16, 2);
const shape = (top: string, bot: string) => `M${top.split(' ').join(' L')} L${bot.split(' ').reverse().join(' L')} Z`;
const RIBBON = shape(TOP, BOT);
const EDGE_T = shape(torn(52, 6, 18, 3), TOP), EDGE_B = shape(BOT, torn(262, 208, 18, 4));

/** Chain-Fuse cut-in: a torn ribbon in the frame's colour tears across the board with the bot, the fuse's
 *  name and a double "!!", then tears away. The board stays visible behind it. */
export function FuseCine({ ev, rig, skin, hold, onDone }: { ev: GameEvent; rig: RigId; skin?: string; hold?: number; onDone: () => void }) {
  const fd = ev.fuseId ? fuseDef(ev.fuseId) : FUSES.find((f) => ev.text.includes(f.name));
  if (!fd) return null;
  const mine = ev.owner === 'p1';
  const ult = ULT_ART[fd.id];
  const strip = RIG_BANNER[rig]?.strip;
  const style: Record<string, string> = { ['--cutc']: CUT_COLOR[rig] ?? '#c00d12' };
  if (hold) style['--hold'] = `${hold}ms`;
  return (
    <div className={`fcut ${ev.owner ?? ''}`} role="status" aria-label={ev.text} onClick={onDone} style={style}>
      <div className="fcut-band">
        <svg className="fcut-rib" viewBox="0 0 1000 270" preserveAspectRatio="none" aria-hidden="true">
          <defs><clipPath id="fcut-clip"><path d={RIBBON} /></clipPath></defs>
          <path d={RIBBON} transform="translate(10 12)" fill="#000" />
          <path d={EDGE_T} fill="#fff" stroke="#000" strokeWidth="5" />
          <path d={EDGE_B} fill="#fff" stroke="#000" strokeWidth="5" />
          <path d={RIBBON} fill="var(--cutc)" stroke="#000" strokeWidth="6" />
          {strip && <image href={strip} x="0" y="0" width="1000" height="270" preserveAspectRatio="xMidYMid slice" clipPath="url(#fcut-clip)" opacity=".28" style={{ mixBlendMode: 'luminosity' }} />}
        </svg>
        <img className="fcut-bot" src={ult ?? RIG_PORTRAIT[rig].win} alt="" aria-hidden="true" style={mine && skin ? { filter: `${skin} drop-shadow(6px 8px 0 #000)` } : undefined} />
        <div className="fcut-text">
          <small>{mine ? 'Chain-Fuse' : 'Rival Chain-Fuse'}</small>
          <b>{fd.name.split('').map((ch, i) => <span key={i} style={{ ['--i' as string]: i }}>{ch}</span>)}</b>
          <span className="fcut-row">
            <span className="fcut-pieces" aria-hidden="true">{fd.pieces.map((p) => <CardPic key={p} id={p} size={40} />)}</span>
            <em>{fd.power} Power</em>
          </span>
        </div>
        <svg className="fcut-bang" viewBox="0 0 220 300" aria-hidden="true">
          <g fill="#fff" stroke="#000" strokeWidth="14" strokeLinejoin="miter">
            <polygon points="40,8 118,34 64,196 22,184" /><polygon points="14,206 52,218 40,262 2,250" />
            <polygon points="150,60 214,104 118,232 84,208" /><polygon points="72,226 104,250 76,290 44,266" />
          </g>
        </svg>
      </div>
      <p className="fcut-desc">{fd.text}</p>
      <span className="fc-tap">Tap to continue</span>
    </div>
  );
}

/** Passive and rewind callouts: the bot slides in with the passive's name and what it did. */
export function CutIn({ ev, rig, skin, hold, onDone }: { ev: GameEvent; rig: RigId; skin?: string; hold?: number; onDone: () => void }) {
  const mine = ev.owner === 'p1';
  const name = ev.kind === 'rewind' ? RIGS[rig].passiveName : ev.text.split(':')[0];
  const action = RIG_BANNER[rig]?.action;
  return (
    <div className={`cutin ${ev.kind} ${ev.owner ?? ''} ${action ? 'has-action' : ''}`} role="status" onClick={onDone} style={hold ? { ['--hold' as string]: `${hold}ms` } : undefined}>
      {action && <img className="ci-action" src={action} alt="" aria-hidden="true" />}
      <span className="ci-bot"><Bot rig={rig} color={mine ? undefined : RIVAL_COLOR} skin={mine ? skin : undefined} mood="hype" size={120} flip={!mine} /></span>
      <div className="ci-text">
        <small>{mine ? 'Your passive' : 'Rival passive'} · {RIGS[rig].name}</small>
        <b>{name}</b>
        <p>{ev.detail ?? ev.text}</p>
        <em className="ci-tap">Tap to continue</em>
      </div>
    </div>
  );
}

export interface FeedTurn { turn: number; events: GameEvent[]; score?: Record<PlayerId, number> }
const PHASE: Record<string, string> = { Reveal: 'Placement', 'On-Reveal': 'On-Reveal effects', 'Chain-Fuse!': 'Chain-Fuses', Timers: 'Timers', 'Final scan': 'Final scan' };
const ICON: Partial<Record<GameEvent['kind'], string>> = {
  place: '▣', collide: '⚔', buff: '▲', debuff: '▼', blocked: '⛨', lock: '❄', disable: '⏻', fuse: '✦', destroy: '✖',
  info: 'ⓘ', purge: '♻', stasis: '⧖', timer: '⧗', detonate: '✸', echo: '↺', rewind: '↺', passive: '★',
  move: '⇄', shield: '⛨', tile: '▦', priority: '♛', bounce: '↩', reveal: '◐',
};

/** Turn-by-turn log in plain sentences, newest turn first. */
export function Feed({ turns, live }: { turns: FeedTurn[]; live?: boolean }) {
  if (!turns.length) return <p className="dim">Both players lock in, then everything reveals at once. Each move and its result is written out here.</p>;
  return (
    <div className="feed">
      {turns.slice().reverse().map((ft, k) => (
        <section key={ft.turn} className={`ft ${k === 0 && live ? 'live' : ''}`}>
          <h3>Turn {ft.turn}{ft.score && <span className="ft-score"><i className="p1">You {ft.score.p1}</i><i className="p2">Rival {ft.score.p2}</i></span>}</h3>
          <ol>
            {ft.events.map((e, i) => e.kind === 'step'
              ? (PHASE[e.text] && e.text !== 'Reveal' ? <li key={i} className="ph">{PHASE[e.text]}</li> : null)
              : <li key={i} className={`${e.kind} ${e.owner ?? 'n'}`}><span className="fi" aria-hidden="true">{ICON[e.kind] ?? '•'}</span><span>{e.detail ?? e.text}</span></li>)}
          </ol>
        </section>
      ))}
    </div>
  );
}
