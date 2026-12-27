// ─── Numbers that count to their new value instead of jumping ────────────────
// In battle a Module's Power and the scores step one point at a time, after a
// short delay, so a hit or a boost can be followed: the tile is hit, then the
// card's Power counts down, then the score changes. Outside playback (or with
// reduced motion) numbers change at once.
import { createContext, useContext, useEffect, useRef, useState } from 'react';

export interface TickTiming { delay: number; span: number; paused?: boolean }
/** delay: ms before counting starts; span: ms the whole count takes. 0/0 = instant. */
export const TickCtx = createContext<TickTiming>({ delay: 0, span: 0 });

export function TickNum({ v, lag = 0, className, onTicking }: { v: number; lag?: number; className?: string; onTicking?: (on: boolean) => void }) {
  const { delay, span, paused } = useContext(TickCtx);
  const [shown, setShown] = useState(v);
  const [counting, setCounting] = useState(false);
  const shownRef = useRef(v);
  shownRef.current = shown;
  useEffect(() => {
    if (shownRef.current === v) return;
    if (!span || paused === undefined) { setShown(v); return; }
    if (paused) return;
    const steps = Math.abs(v - shownRef.current);
    const each = Math.max(70, Math.min(420, span / steps));
    let timer = 0;
    const step = () => {
      setShown((s) => { const n = s + Math.sign(v - s); if (n !== v) timer = window.setTimeout(step, each); else { setCounting(false); onTicking?.(false); } return n; });
    };
    timer = window.setTimeout(() => { setCounting(true); onTicking?.(true); step(); }, delay + lag);
    return () => { clearTimeout(timer); setCounting(false); onTicking?.(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, delay, span, paused, lag]);
  const busy = counting && shown !== v;
  return <span className={`ticknum ${busy ? 'ticking' : ''} ${className ?? ''}`} aria-label={String(v)}>{shown}</span>;
}
