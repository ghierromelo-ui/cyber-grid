// ─── Battle presentation: Chain-Fuse cinematic, passive cut-ins, live feed ───
import { FUSES, RIGS, fuseDef, moduleDef, type GameEvent, type PlayerId, type RigId } from '../engine';
import { CardPic } from './Art';
import torchUlt from './assets/torch-ult.webp';
import { Bot } from './Bot';
import { RIG_BANNER } from './Events';
import { RIVAL_COLOR, SIG_ACTION } from './rigInfo';

/** How long each event stays on screen (ms): enough to read it. */
export const HOLD: Partial<Record<GameEvent['kind'], number>> = {
  step: 750, place: 1000, collide: 2700, buff: 2100, debuff: 2300, blocked: 2000, lock: 1600, disable: 1800,
  destroy: 2400, purge: 2000, info: 1400, stasis: 2000, timer: 1800, detonate: 3000, echo: 2200, passive: 3200, rewind: 4000, fuse: 4600,
  move: 2000, shield: 2000, tile: 1800, priority: 1800, bounce: 2000, reveal: 2400,
};

/** Full-screen Chain-Fuse: the three pieces fly together, flash, and the fuse slams in. */
export function FuseCine({ ev, rig, skin, hold, onDone }: { ev: GameEvent; rig: RigId; skin?: string; hold?: number; onDone: () => void }) {
  const fd = ev.fuseId ? fuseDef(ev.fuseId) : FUSES.find((f) => ev.text.includes(f.name));
  if (!fd) return null;
  const mine = ev.owner === 'p1';
  return (
    <div className={`fusecine ${ev.owner ?? ''}`} role="status" aria-label={ev.text} onClick={onDone} style={hold ? { ['--hold' as string]: `${hold}ms` } : undefined}>
      <div className="fc-bg" />
      <div className="fc-rays" />
      {/* SUPERNOVA-DRIVE: TORCH-23's ultimate pose erupts behind the fuse */}
      {fd.id === 'supernova-drive' && <img className={`fc-ult ${mine ? '' : 'flip'}`} src={torchUlt} alt="" aria-hidden="true" />}
      {/* ...after its eyes flash across the screen */}
      {fd.id === 'supernova-drive' && RIG_BANNER.torch?.strip && <img className={`fc-eyes ${mine ? '' : 'flip'}`} src={RIG_BANNER.torch.strip} alt="" aria-hidden="true" />}
      <div className="fc-pieces" aria-hidden="true">
        {fd.pieces.map((p, i) => (
          <span key={p} className={`fc-piece k${i}`}><CardPic id={p} size={64} /><b>{moduleDef(p).name}</b></span>
        ))}
      </div>
      <div className="fc-flash" />
      <div className="fc-ring" /><div className="fc-ring r2" />
      <div className="fc-core" aria-hidden="true"><CardPic id={fd.id} size={140} /></div>
      <div className="fc-title">
        <small>{mine ? 'Chain-Fuse' : 'Rival Chain-Fuse'}</small>
        <b>{fd.name.split('').map((ch, i) => <span key={i} style={{ ['--i' as string]: i }}>{ch}</span>)}</b>
        <em>{fd.power} Power</em>
        <p>{fd.text}</p>
      </div>
      <div className="fc-bot" aria-hidden="true">
        <Bot rig={rig} color={mine ? undefined : RIVAL_COLOR} skin={mine ? skin : undefined} mood="hype" size={170} flip={!mine} action={SIG_ACTION[rig]} />
      </div>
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
