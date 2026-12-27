// ─── Tutorial coach: dims the screen except one spotlighted thing, with a short bubble next to it ───
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TUTORIAL_LESSONS, TUTORIAL_STEPS, moduleDef, type TutorialFocus, type TutorialStep } from '../engine';

/** CSS selectors for each focus target on the match screen. */
function selectorsFor(f: TutorialFocus): string[] {
  if (f.startsWith('tiles:')) return f.slice(6).split(',').map((t) => `.board [data-tile="${t}"]`);
  if (f.startsWith('card:')) return [`.hand .card[data-def="${f.slice(5)}"]`];
  if (f.startsWith('cost:')) return [`.hand .card[data-def="${f.slice(5)}"] .cost`];
  if (f.startsWith('power:')) return [`.hand .card[data-def="${f.slice(6)}"] .pow`];
  return ({
    board: ['.board'], score: ['.scoreboard'], turns: ['.turnbar .turn', '.turnbar .pips'], hand: ['.hand'],
    bandwidth: ['.bworb'], lock: ['#lock'], flushbtn: ['#bcv-flush'], uninstallbtn: ['#bcv-place'], overclock: ['#overclock'], stakes: ['.turnbar .stakes'],
  } as Record<string, string[]>)[f] ?? [];
}

interface Box { x: number; y: number; w: number; h: number }
function measure(f?: TutorialFocus): Box | null {
  if (!f) return null;
  const rs = selectorsFor(f).flatMap((s) => [...document.querySelectorAll(s)].slice(0, 1)).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
  if (!rs.length) return null;
  const pad = f.startsWith('cost:') || f.startsWith('power:') ? 5 : 7;
  const x = Math.min(...rs.map((r) => r.left)) - pad, y = Math.min(...rs.map((r) => r.top)) - pad;
  return { x, y, w: Math.max(...rs.map((r) => r.right)) + pad - x, h: Math.max(...rs.map((r) => r.bottom)) + pad - y };
}
const same = (a: Box | null, b: Box | null) => !!a && !!b && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1;

/** What the player has to do now, in a few words. */
function actionLine(st: TutorialStep) {
  const name = st.card ? moduleDef(st.card).name : '';
  switch (st.do) {
    case 'select': return `👆 Tap ${name}`;
    case 'place': return `👆 Tap tile ${st.tile}`;
    case 'overclock': return '👆 Press Overclock';
    case 'lock': return '👆 Press Lock in';
    case 'open': return `👆 Tap ${name}`;
    case 'flush': return '👆 Press FLUSH';
    case 'open-tile': return `👆 Tap your card on tile ${st.tile}`;
    case 'uninstall': return '👆 Press UNINSTALL';
    default: return null;
  }
}

export function TutorialCoach({ step, idx, scores, waiting = false, onNext, onSkip }: {
  step: TutorialStep; idx: number; waiting?: boolean; scores: { you: number; rival: number }; onNext: () => void; onSkip: () => void;
}) {
  const [box, setBox] = useState<Box | null>(null);
  const [vp, setVp] = useState({ w: innerWidth, h: innerHeight });
  const bubble = useRef<HTMLDivElement>(null);
  const [bh, setBh] = useState(150);
  // Follow the target: cards deal in and the layout settles, so re-measure every frame while shown.
  useEffect(() => {
    let raf = 0, last: Box | null = null;
    const tick = () => {
      const b = measure(step.focus);
      if (!same(b, last)) { last = b; setBox(b); }
      if (innerWidth !== vp.w || innerHeight !== vp.h) setVp({ w: innerWidth, h: innerHeight });
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [step, vp.w, vp.h]);
  useLayoutEffect(() => { if (bubble.current) setBh(bubble.current.offsetHeight); });
  const next = TUTORIAL_STEPS[idx + 1];
  const lessonDone = TUTORIAL_STEPS.slice(0, idx).filter((s) => s.lesson === step.lesson).length;
  const lessonLen = TUTORIAL_STEPS.filter((s) => s.lesson === step.lesson).length;

  // Bubble goes on the side of the spotlight with more room, centred on it; with no target, in the middle.
  const W = Math.min(360, vp.w - 24);
  const gap = 16;
  let top: number, left: number, arrow: 'up' | 'down' | null = null, ax = 0;
  if (box) {
    const below = vp.h - (box.y + box.h), above = box.y;
    const putBelow = below >= bh + gap || below > above;
    top = putBelow ? Math.min(box.y + box.h + gap, vp.h - bh - 8) : Math.max(8, box.y - gap - bh);
    arrow = putBelow ? 'up' : 'down';
    left = Math.min(Math.max(12, box.x + box.w / 2 - W / 2), vp.w - W - 12);
    ax = Math.min(Math.max(22, box.x + box.w / 2 - left), W - 22);
  } else { top = Math.max(8, vp.h / 2 - bh / 2); left = (vp.w - W) / 2; }
  const text = step.text.replace('{you}', String(scores.you)).replace('{rival}', String(scores.rival));
  const act = waiting ? '⏳ The Rival is deciding…' : actionLine(step);

  return (
    <div className={`tutlayer ${step.do === 'next' ? 'reading' : 'doing'}`} aria-live="polite">
      {box
        ? <div className="tut-spot" key={idx} style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />
        : <div className="tut-dim" />}
      <div ref={bubble} className={`tut-bubble ${arrow ?? ''}`} role="dialog" aria-labelledby="tut-title" style={{ top, left, width: W, ['--ax' as string]: `${ax}px` }} key={`b${idx}`}>
        <div className="tut-top">
          <span className="tut-lesson">Lesson {step.lesson + 1}/{TUTORIAL_LESSONS.length} · {TUTORIAL_LESSONS[step.lesson]}</span>
          <button className="linkbtn tut-skip" id="tut-skip" onClick={onSkip}>Skip</button>
        </div>
        <span className="tut-bar" aria-hidden="true">{Array.from({ length: lessonLen }, (_, i) => <i key={i} className={i < lessonDone ? 'done' : i === lessonDone ? 'now' : ''} />)}</span>
        <h2 id="tut-title">{step.title}</h2>
        <p>{text}</p>
        {act
          ? <span className="tut-act" id="tut-act-hint">{act}</span>
          : <button className="primary tut-next" id="coach-next" onClick={onNext} autoFocus>{next && next.lesson !== step.lesson ? 'Next lesson' : 'Next'}</button>}
      </div>
    </div>
  );
}
