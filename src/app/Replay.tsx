// ─── Replay viewer ────────────────────────────────────────────────────────────
// Rebuilds a logged match through the engine and lets the player scrub through
// it: every turn's lock-ins, each reveal event on the grid, Overclocks and the
// result. Tap any Module to see exactly why it has the Power it has.
import { useEffect, useMemo, useState } from 'react';
import { RIGS, TILES, buildReplay, lastTurn, powerBreakdown, scores, unitAt, type ReplayLog, type ReplayStep, type RigId, type TileId } from '../engine';
import { CardPic, Glyph } from './Art';
import { Bot, type Pose } from './Bot';
import { UnitFace, describeDef } from './CardView';
import { RIVAL_COLOR } from './rigInfo';

const DELAY: Record<ReplayStep['kind'], number> = { start: 1200, plays: 1700, event: 1000, end: 1500, stakes: 1500, result: 0 };

/** Save a replay as a small JSON file (seed + loadouts + moves). */
function exportReplay(log: ReplayLog) {
  const blob = new Blob([JSON.stringify(log, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `cyber-grid-replay-${log.seed}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function ReplayViewer({ log, myName, myRig, startAtEnd = false, canExport = false, onClose }: {
  log: ReplayLog; myName: string; myRig: RigId; startAtEnd?: boolean; canExport?: boolean; onClose: () => void;
}) {
  const steps = useMemo(() => { try { return buildReplay(log); } catch { return null; } }, [log]);
  const last = steps ? steps.length - 1 : 0;
  const [idx, setIdx] = useState(startAtEnd ? last : 0);
  const [playing, setPlaying] = useState(!startAtEnd);
  const [pick, setPick] = useState<TileId | null>(null);

  useEffect(() => {
    if (!playing || !steps) return;
    if (idx >= last) { setPlaying(false); return; }
    const id = setTimeout(() => setIdx((i) => Math.min(last, i + 1)), DELAY[steps[idx].kind]);
    return () => clearTimeout(id);
  }, [playing, idx, last, steps]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') { setPlaying(false); setIdx((i) => Math.min(last, i + 1)); }
      else if (e.key === 'ArrowLeft') { setPlaying(false); setIdx((i) => Math.max(0, i - 1)); }
      else if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [last, onClose]);

  if (!steps) {
    return (
      <div className="modal replay" role="dialog" aria-modal="true" aria-label="Match replay">
        <div className="sheet"><h2>Replay unavailable</h2><p>This match could not be rebuilt.</p>
          <div className="row"><button className="primary" onClick={onClose} autoFocus>Close</button></div></div>
      </div>
    );
  }

  const step = steps[idx];
  const view = step.state;
  const sc = scores(view);
  const ev = step.event;
  const final = steps[last].state.result;
  const atEnd = idx === last;
  const myPose: Pose = atEnd && final ? (final.winner === 'p1' ? 'win' : final.winner === 'p2' ? 'lose' : 'battle') : 'battle';
  const rivalPose: Pose = atEnd && final ? (final.winner === 'p2' ? 'win' : final.winner === 'p1' ? 'lose' : 'battle') : 'battle';
  const turnStart = (t: number) => steps.findIndex((s) => s.turn === t && (s.kind === 'plays' || (t === 1 && s.kind === 'start')));
  const go = (i: number) => { setPlaying(false); setPick(null); setIdx(Math.max(0, Math.min(last, i))); };
  const nextTurn = () => { const i = steps.findIndex((s, k) => k > idx && s.kind === 'plays'); go(i < 0 ? last : i); };
  const prevTurn = () => {
    const starts = steps.map((s, k) => (s.kind === 'plays' || s.kind === 'start' ? k : -1)).filter((k) => k >= 0 && k < idx);
    go(starts.length ? starts[starts.length - 1] : 0);
  };
  const picked = pick ? unitAt(view, pick) : null;
  const br = picked ? powerBreakdown(view, picked) : null;
  const pickedDef = picked ? describeDef(picked.defId) : null;
  const plays = step.plays;

  return (
    <div className="modal replay" role="dialog" aria-modal="true" aria-labelledby="rp-title">
      <div className="rp">
        <header className="rp-head">
          <h2 id="rp-title">Match replay</h2>
          {canExport && <button className="iconbtn" id="rp-export" onClick={() => exportReplay(log)} aria-label="Download replay" title="Download replay">⇩</button>}
          <button className="iconbtn" id="rp-close" onClick={onClose} aria-label="Close replay">✕</button>
        </header>

        <div className="rp-score">
          <div className="rp-side p1">
            <Bot key={`m${myPose}`} rig={myRig} mood={myPose === 'win' ? 'win' : myPose === 'lose' ? 'lose' : 'idle'} size={46} pose={myPose} />
            <span><b>{myName}</b><small>{RIGS[log.p1.rig].name}</small></span>
            <em className="score p1">{sc.p1}</em>
          </div>
          <div className="rp-mid"><span>Turn {Math.min(step.turn, lastTurn(step.state))}/{lastTurn(step.state)}</span><span className={`stakes s${view.stakes}`}>{view.stakes}x</span></div>
          <div className="rp-side p2">
            <em className="score p2">{sc.p2}</em>
            <span><b>Rival</b><small>{RIGS[log.p2.rig].name}</small></span>
            <Bot key={`r${rivalPose}`} rig={log.p2.rig} color={RIVAL_COLOR} mood={rivalPose === 'win' ? 'win' : rivalPose === 'lose' ? 'lose' : 'idle'} size={46} flip pose={rivalPose} />
          </div>
        </div>

        <div className="boardwrap rp-board">
          <div className="board" role="grid" aria-label="Replay grid">
            {TILES.map((t) => {
              const u = unitAt(view, t);
              const lit = ev?.tiles.includes(t);
              const locked = view.tiles[t].lockedOnTurn !== null;
              const queued = step.kind === 'plays' ? plays?.p1.find((x) => x.tile === t) ?? plays?.p2.find((x) => x.tile === t) : undefined;
              const qOwner = queued ? (plays?.p1.includes(queued) ? 'p1' : 'p2') : '';
              return (
                <button key={t} data-tile={t} onClick={() => setPick(u ? t : null)}
                  className={['tile', u ? `has ${u.owner}` : '', u?.kind === 'fuse' ? 'fused' : '', locked ? 'locked' : '', lit ? `lit ${ev?.kind}` : '',
                    pick === t ? 'inspected' : '', queued && !u ? `queued rq-${qOwner}` : ''].join(' ')}
                  aria-label={`Tile ${t}${u ? `: ${u.owner === 'p1' ? 'your' : 'rival'} ${describeDef(u.defId).name}` : locked ? ': frozen' : ': empty'}`}>
                  <span className="tnum">{t}</span>
                  {u && <span className="unit"><UnitFace s={view} u={u} /></span>}
                  {!u && queued && <span className="qcard"><CardPic id={queued.defId} size={26} /><span>{describeDef(queued.defId).name}</span></span>}
                  {!u && !queued && locked && <span className="ice"><Glyph id="cryo-spike" size={34} /></span>}
                  {lit && ev && <span className={`tfx ${ev.kind} ${ev.owner ?? ''}`} key={`fx${idx}`} aria-hidden="true"><i className="ring" /><i className="ring r2" /></span>}
                </button>
              );
            })}
          </div>
        </div>

        <p className={`rp-text ${step.kind} ${ev?.kind ?? ''} ${ev?.owner ?? ''}`} aria-live="polite">{ev?.detail ?? step.text}</p>

        {plays && (
          <div className="rp-plays">
            <span className="p1"><b>You</b>{plays.p1.length ? plays.p1.map((x, i) => <i key={i}>{describeDef(x.defId).name} → {x.tile}</i>) : <i className="dim">no plays</i>}</span>
            <span className="p2"><b>Rival</b>{plays.p2.length ? plays.p2.map((x, i) => <i key={i}>{describeDef(x.defId).name} → {x.tile}</i>) : <i className="dim">no plays</i>}</span>
          </div>
        )}

        {picked && pickedDef && br && (
          <div className="rp-inspect">
            <b>{pickedDef.name}</b><span className="dim"> · {picked.owner === 'p1' ? 'Yours' : 'Rival'} · power {br.total}</span>
            <div className="lines">{br.lines.map((l, i) => <span key={i} className={l.amount < 0 ? 'neg' : ''}>{i === 0 ? '' : l.amount >= 0 ? '+' : ''}{l.amount} {l.label}</span>)}</div>
          </div>
        )}

        <div className="rp-turns" role="group" aria-label="Jump to turn">
          {[1, 2, 3, 4, 5].map((t) => {
            const i = turnStart(t);
            return <button key={t} className={`chip ${step.turn === t && !atEnd ? 'on' : ''}`} disabled={i < 0} onClick={() => go(i)}>T{t}</button>;
          })}
          <button className={`chip ${atEnd ? 'on' : ''}`} onClick={() => go(last)}>End</button>
        </div>

        <input className="rp-scrub" type="range" min={0} max={last} value={idx} onChange={(e) => go(Number(e.target.value))} aria-label="Replay position" />

        <div className="rp-ctrl">
          <button className="iconbtn" onClick={prevTurn} aria-label="Previous turn">⏮</button>
          <button className="iconbtn" id="rp-back" onClick={() => go(idx - 1)} disabled={idx === 0} aria-label="Step back">◀</button>
          <button className="primary" id="rp-play" onClick={() => { if (atEnd) { setIdx(0); setPick(null); } setPlaying((p) => !p || atEnd); }}>
            {playing ? 'Pause' : atEnd ? 'Replay from start' : 'Play'}
          </button>
          <button className="iconbtn" id="rp-next" onClick={() => go(idx + 1)} disabled={atEnd} aria-label="Step forward">▶</button>
          <button className="iconbtn" onClick={nextTurn} aria-label="Next turn">⏭</button>
        </div>
        <p className="dim rp-hint">Step {idx + 1} of {last + 1}. Tap a Module to see its Power breakdown.</p>
      </div>
    </div>
  );
}
