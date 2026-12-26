// ─── Shared visual FX: animated cyberspace backdrop + sound toggles ──────────
import { useMemo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { audio, useAudioSettings } from './audio';

/** Layered animated backdrop: perspective data-floor, drifting motes, light beams. */
export function Backdrop({ level = 'menu' }: { level?: string }) {
  const motes = useMemo(() => Array.from({ length: 22 }, (_, i) => ({
    left: `${(i * 37) % 100}%`, delay: `${-((i * 1.7) % 9)}s`, dur: `${7 + ((i * 3) % 6)}s`, size: 2 + (i % 3) * 1.5,
  })), []);
  return (
    <div className={`backdrop lv-${level}`} aria-hidden="true">
      <div className="bd-sky" />
      <div className="bd-beams"><i /><i /><i /></div>
      <div className="bd-floor"><div className="bd-grid" /></div>
      <div className="bd-motes">{motes.map((m, i) => <i key={i} style={{ left: m.left, animationDelay: m.delay, animationDuration: m.dur, width: m.size, height: m.size }} />)}</div>
      <div className="bd-scan" />
      <div className="bd-vignette" />
    </div>
  );
}

const NOTE = <path d="M12 22V8l12-3v14M12 22a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-3a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />;
const SPEAKER = <path d="M5 12h5l7-6v20l-7-6H5Z" />;
const WAVES = <path d="M21 11a6 6 0 0 1 0 10M24.5 7.5a11 11 0 0 1 0 17" />;
const SLASH = <path d="M5 5l22 22" />;

export function SoundToggles({ compact = false }: { compact?: boolean }) {
  const s = useAudioSettings();
  const icon = (body: ReactNode) => (
    <svg viewBox="0 0 32 32" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{body}</svg>
  );
  return (
    <span className={`sound ${compact ? 'compact' : ''}`}>
      <button type="button" className={`iconbtn snd ${s.music ? 'on' : ''}`} id="music-toggle" aria-pressed={s.music}
        aria-label={s.music ? 'Music on' : 'Music off'} title="Music" onClick={() => { audio.unlock(); audio.setMusic(!s.music); }}>
        {icon(<>{NOTE}{!s.music && SLASH}</>)}
      </button>
      {!compact && (
        <button type="button" className={`iconbtn snd ${s.sfx ? 'on' : ''}`} id="sfx-toggle" aria-pressed={s.sfx}
          aria-label={s.sfx ? 'Sound effects on' : 'Sound effects off'} title="Sound effects" onClick={() => { audio.unlock(); audio.setSfx(!s.sfx); audio.sfx('tap'); }}>
          {icon(<>{SPEAKER}{s.sfx ? WAVES : SLASH}</>)}
        </button>
      )}
    </span>
  );
}

/** Segmented sub-navigation inside a tab. */
export function Seg<T extends string>({ id, value, set, items }: { id: string; value: T; set: (v: T) => void; items: { id: T; label: string; badge?: number }[] }) {
  return (
    <div className="seg" role="tablist" aria-label={id}>
      {items.map((i) => (
        <button key={i.id} type="button" role="tab" id={`${id}-${i.id}`} aria-selected={value === i.id} className={value === i.id ? 'on' : ''} onClick={() => { audio.sfx('tap'); set(i.id); }}>
          {i.label}{i.badge ? <span className="badge">{i.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Render full-screen layers at the page root, so no scrolling screen or sticky header can clip or cover them. */
export function Portal({ children }: { children: ReactNode }) {
  return typeof document === 'undefined' ? <>{children}</> : createPortal(children, document.body);
}
