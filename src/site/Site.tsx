// ─── Cyber-Grid website: landing page, accounts and the way into the game ────
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { COLLECTIBLE, FUSES, RIGS, type RigId } from '../engine';
import { MODES } from '../app/modes';
import { TIERS, seasonAt, daysLeft } from '../app/ladder';
import {
  NEXT_KEY, accountsEnabled, onAuth, resetPassword, socialProviders, session as getSession, signIn, signInWith, signOut, signUp, topPlayers, updatePassword,
  type LeaderRow,
} from '../net/backend';
import { RIG_PORTRAIT } from '../app/rigArt';
import { Rules } from './Rules';
import { CardList } from './CardList';
import { CharacterPage, ROSTER, RosterGrid } from './Characters';
import { UpdateCard, UpdatePage, UpdatesIndex } from './Updates';
import { UPDATES } from './updates';
import { href, useRoute, type Route } from './router';
import { PLAY, bannerFor, bg, still } from './media';
import { itemById } from '../app/shop';
import { featuredWindow, type FeaturedWindow } from '../app/missions';
import { topPvp, type PvpRow } from '../net/pvp';
import { LOGO_EMBLEM, LOGO_FULL, LOGO_WORD } from '../app/brand';
import { portrait, banner, smallBanner } from './pics';

const cardArt = import.meta.glob('../app/assets/cards/*.webp', { eager: true, import: 'default' }) as Record<string, string>;
const art = (id: string) => cardArt[`../app/assets/cards/${id}.webp`];
const TRAILER = './media/trailer.mp4';
const TRAILER_SM = './media/trailer-sm.mp4';
const TRAILER_POSTER = './media/trailer-poster.webp';
const REVEAL = './media/zenith-reveal.mp4';
const REVEAL_SM = './media/zenith-reveal-sm.mp4';
const REVEAL_POSTER = './media/zenith-reveal-poster.webp';
/** Trailer stills: one per game mode. */
const MODE_STILL: Record<string, string> = { ladder: './media/torch-punch.webp', sandbox: still('aegis-charge'), breach: still('breach'), port: still('zenith-charge'), pvp: './media/crux-breaker.webp' };
/** Banner loops for the live-events strip. */
const EVENT_ART: Partial<Record<RigId, { loop: string; still: string }>> = {
  zenith: { loop: '', still: './media/zenith-banner.webp' },
  salvage: { loop: '', still: './media/salvage-banner.webp' },
  striker: { loop: '', still: './media/striker-banner.webp' },
  aegis: { loop: '', still: './media/aegis-banner.webp' },
  chrono: { loop: '', still: './media/chrono-banner.webp' },
  lobo: { loop: '', still: './media/lobo-banner.webp' },
  crux: { loop: '', still: './media/crux-banner.webp' },
};
const standArt = (id: RigId) => RIG_PORTRAIT[id]?.stand ?? RIG_PORTRAIT.striker.stand;

/** Signed-in state for the whole site. */
function useAccount() {
  const [s, setS] = useState<Session | null>(null);
  const [ready, setReady] = useState(!accountsEnabled);
  useEffect(() => {
    if (!accountsEnabled) return;
    void getSession().then((x) => { setS(x); setReady(true); });
    return onAuth(setS);
  }, []);
  return { session: s, ready, email: s?.user.email ?? null };
}

/** Reveal sections as they scroll in (respects reduced motion through CSS).
 *  Marks with a data attribute, which React never resets on re-render, and also
 *  watches for sections that appear later (such as the loaded leaderboard). */
function useReveal() {
  useEffect(() => {
    const show = (e: Element) => e.setAttribute('data-in', '');
    if (!('IntersectionObserver' in window)) {
      const all = () => document.querySelectorAll('.rv:not([data-in])').forEach(show);
      all(); const mo = new MutationObserver(all); mo.observe(document.body, { childList: true, subtree: true }); return () => mo.disconnect();
    }
    // Backup for fast scrolls: a block that jumped from below the screen to above it in one frame never intersects.
    const sweep = () => document.querySelectorAll('.rv:not([data-in])').forEach((e) => { if (e.getBoundingClientRect().top < innerHeight) show(e); });
    let raf = 0; const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; sweep(); }); };
    addEventListener('scroll', onScroll, { passive: true });
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } }), // Any part on screen counts: a tall block (the card list) can never show 12% of itself on a phone.
      { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    const seen = new WeakSet<Element>();
    const scan = () => document.querySelectorAll('.rv:not([data-in])').forEach((e) => { if (!seen.has(e)) { seen.add(e); io.observe(e); } });
    scan();
    const mo = new MutationObserver(scan); mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); removeEventListener('scroll', onScroll); };
  }, []);
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className={`s-logo ${small ? 'sm' : ''}`} role="img" aria-label="Cyber-Grid">
      <img className="s-logo-em" src={LOGO_EMBLEM} alt="" />
      <img className="s-logo-word" src={LOGO_WORD} alt="" />
    </span>
  );
}

// ── Auth modal: sign in, create account, forgot / reset password ──
type AuthView = 'signin' | 'signup' | 'forgot' | 'reset';
function AuthModal({ view: v0, onClose }: { view: AuthView; onClose: () => void }) {
  const [view, setView] = useState<AuthView>(v0);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const [fromGame] = useState(() => { try { return !!localStorage.getItem(NEXT_KEY); } catch { return false; } });
  const [social, setSocial] = useState({ google: false, discord: false });
  useEffect(() => { void socialProviders().then(setSocial); }, []);
  useEffect(() => { first.current?.focus(); const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose, view]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    const r = view === 'signin' ? await signIn(email, pw)
      : view === 'signup' ? await signUp(email, pw)
      : view === 'forgot' ? await resetPassword(email)
      : await updatePassword(pw);
    setBusy(false);
    if (!r.ok) return setMsg({ kind: 'err', text: r.error });
    if (view === 'signup' && r.confirm) return setMsg({ kind: 'ok', text: `Almost there: we sent a confirmation link to ${email}. Open it to finish creating your account.` });
    if (view === 'forgot') return setMsg({ kind: 'ok', text: `If ${email} has an account, a reset link is on its way.` });
    if (view === 'reset') { setMsg({ kind: 'ok', text: 'Password updated. You are signed in.' }); setTimeout(onClose, 1200); return; }
    onClose();
  };
  const oauth = async (p: 'google' | 'discord') => { setMsg(null); const r = await signInWith(p); if (!r.ok) setMsg({ kind: 'err', text: r.error }); };
  const title = { signin: 'Welcome back, Operator', signup: 'Create your account', forgot: 'Reset your password', reset: 'Choose a new password' }[view];

  return (
    <div className="s-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={onClose}>
      <div className="s-sheet" onClick={(e) => e.stopPropagation()}>
        <button className="s-x" id="auth-close" aria-label="Close" onClick={onClose}>✕</button>
        <Logo small />
        <h2 id="auth-title">{title}</h2>
        {fromGame && (view === 'signin' || view === 'signup') && <p className="s-dim s-fromgame">Your guest progress on this device moves to this account, then you go straight back to the game.</p>}
        {!accountsEnabled ? (
          <>
            <p className="s-dim">Accounts are switching on soon. You can play right now as a guest: your progress saves on this device and moves to your account the first time you sign in.</p>
            <a className="s-btn primary wide" href={PLAY}>Play free as a guest</a>
          </>
        ) : (
          <>
            {(view === 'signin' || view === 'signup') && (social.google || social.discord) && (
              <>
                <div className="s-oauth">
                  {social.google && <button type="button" className="s-btn ghost wide" id="auth-google" onClick={() => oauth('google')}><GoogleMark /> Continue with Google</button>}
                  {social.discord && <button type="button" className="s-btn ghost wide" id="auth-discord" onClick={() => oauth('discord')}><DiscordMark /> Continue with Discord</button>}
                </div>
                <div className="s-or"><span>or with email</span></div>
              </>
            )}
            <form onSubmit={submit} className="s-form">
              {view !== 'reset' && (
                <label>Email<input ref={first} id="auth-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              )}
              {view !== 'forgot' && (
                <label>{view === 'reset' ? 'New password' : 'Password'}
                  <input ref={view === 'reset' ? first : undefined} id="auth-password" type="password" minLength={8} required autoComplete={view === 'signin' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} />
                  {view !== 'signin' && <small className="s-dim">At least 8 characters.</small>}
                </label>
              )}
              {msg && <p className={`s-msg ${msg.kind}`} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}</p>}
              <button className="s-btn primary wide" id="auth-submit" disabled={busy}>
                {busy ? 'One moment…' : { signin: 'Sign in', signup: 'Create account', forgot: 'Send reset link', reset: 'Save password' }[view]}
              </button>
            </form>
            <p className="s-switch">
              {view === 'signin' && <>New here? <button className="s-link" id="auth-to-signup" onClick={() => { setView('signup'); setMsg(null); }}>Create an account</button> · <button className="s-link" onClick={() => { setView('forgot'); setMsg(null); }}>Forgot password?</button></>}
              {view === 'signup' && <>Have an account? <button className="s-link" id="auth-to-signin" onClick={() => { setView('signin'); setMsg(null); }}>Sign in</button></>}
              {view === 'forgot' && <button className="s-link" onClick={() => { setView('signin'); setMsg(null); }}>Back to sign in</button>}
            </p>
            {view === 'signup' && <p className="s-fine">Free forever. We only use your email to sign you in and recover your account. Already played as a guest on this device? Your progress comes with you.</p>}
          </>
        )}
      </div>
    </div>
  );
}
const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
);
const DiscordMark = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#8c9eff" d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1A19.9 19.9 0 0 0 6.2 21l1.3-2.1a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.8 19.8 0 0 0 6.1-3c.5-5.2-.9-9.7-3.6-13.7zM8.3 15.3c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4zm7.4 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4z" /></svg>
);

// ── Hero demo board: a looping mini-match on the 3×3 grid ──
const DEMO: { tile: number; id: string; side: 'm' | 'p'; at: number }[] = [
  { tile: 7, id: 'pulse-1', side: 'm', at: 0 }, { tile: 1, id: 'hydro-node', side: 'p', at: 0 },
  { tile: 2, id: 'edge-blade', side: 'm', at: 1 }, { tile: 6, id: 'pulse-2', side: 'p', at: 1 },
  { tile: 8, id: 'lance-blade', side: 'm', at: 2 }, { tile: 3, id: 'glitch-mine', side: 'p', at: 2 },
  { tile: 5, id: 'arc-blade', side: 'm', at: 3 }, { tile: 4, id: 'pulse-3', side: 'p', at: 3 },
];
function DemoBoard() {
  const [step, setStep] = useState(0);
  useEffect(() => { const t = setInterval(() => setStep((s) => (s + 1) % 7), 1500); return () => clearInterval(t); }, []);
  const fused = step >= 4 && step < 6;
  const cleared = step >= 5 && step < 6;
  return (
    <div className={`s-demo ${fused ? 'fused' : ''}`} aria-hidden="true">
      <div className="s-demo-board">
        {Array.from({ length: 9 }, (_, i) => {
          const tile = i + 1;
          const c = DEMO.filter((d) => d.tile === tile && d.at <= step - 0 && step < 6).pop();
          const gone = fused && [2, 8].includes(tile) || cleared && [4, 6].includes(tile);
          const show = fused && tile === 5 ? { id: 'omni-blade', side: 'm' as const } : c && !gone ? c : null;
          return (
            <span key={tile} className={`s-cell ${show ? `has ${show.side}` : ''} ${fused && tile === 5 ? 'omni' : ''} ${fused && [4, 5, 6].includes(tile) ? 'row' : ''}`}>
              {show && <img src={art(show.id)} alt="" />}
            </span>
          );
        })}
      </div>
      <span className="s-demo-tag">{step < 4 ? `Turn ${step + 1} · deploy` : fused ? (cleared ? 'OMNI-BLADE clears the row' : 'CHAIN-FUSE!') : 'Reveal'}</span>
    </div>
  );
}

function LiveEvents() {
  const now = new Date();
  // The live event first, then the next two in schedule order, with their dates.
  const wins: FeaturedWindow[] = [featuredWindow(now)];
  while (wins.length < 3) wins.push(featuredWindow(wins[wins.length - 1].end));
  const fmt = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const last = (w: FeaturedWindow) => new Date(w.end.getTime() - 864e5);
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <div className="s-events">
      {wins.map((w, i) => {
        const e = w.ev, isLive = i === 0;
        const a = e.rig ? EVENT_ART[e.rig] : undefined;
        const prize = e.tiers[e.tiers.length - 1];
        return (
          <article key={w.key} className={`s-event rv ${isLive ? 'live' : ''} r-${e.rig}`}>
            <span className="s-event-art">
              {a?.loop && !reduce
                ? <video src={a.loop} poster={a.still} autoPlay muted loop playsInline preload="none" aria-hidden="true" />
                : a && <img {...banner(a.still, '(max-width: 900px) 100vw, 420px')} alt="" loading="lazy" />}
            </span>
            <span className="s-chip">{isLive ? `● Live now · until ${fmt(last(w))}` : `${fmt(w.start)} – ${fmt(last(w))}`}</span>
            <h3>{e.name}</h3>
            <p>{e.blurb}</p>
            <small className="s-dim">Six tiers · top prize, earned only here: <b>{prize?.item ? itemById(prize.item)?.name : 'exclusive look'}</b></small>
          </article>
        );
      })}
    </div>
  );
}


/** The rotating key visual at the top of the home page: newest frame, newest update, the reveal, the season. */
function KeyVisual({ season }: { season: ReturnType<typeof seasonAt> }) {
  const u = UPDATES[0];
  const slides = [
    { key: 'crux', kicker: 'New frame', title: 'CRUX-08', sub: 'Takes the hit, stores it as Kinetic, then breaks the row across in one punch.', img: bannerFor('crux'), cta: 'Meet CRUX-08', to: href.character('crux'), rc: '#ff3b5c' },
    { key: 'lobo', kicker: 'Frame', title: 'LOBO-13', sub: 'Marks one Rival, waits with its blade sheathed, then cuts it down from across the grid.', img: bannerFor('lobo'), cta: 'Meet LOBO-13', to: href.character('lobo'), rc: '#4d9dff' },
    { key: 'torch', kicker: 'Frame', title: 'TORCH-23', sub: 'Ignite tiles, burn whatever stands on them, then cash the fires in.', img: bannerFor('torch'), cta: 'Meet TORCH-23', to: href.character('torch'), rc: '#ff6a1f' },
    { key: 'update', kicker: `Dev Update · v${u.version}`, tab: 'Patch notes', title: u.title, sub: u.summary, img: u.image ?? still('clash'), cta: 'Read the patch notes', to: href.update(u.id), rc: '#ffd84d' },
    { key: 'zenith', kicker: 'Reveal trailer', title: 'ZENITH-05', sub: 'Holds its fire to charge up, then burns whole rows and columns off the grid.', img: bannerFor('zenith'), cta: 'Meet ZENITH-05', to: href.character('zenith'), rc: '#ffb43d' },
    { key: 'season', kicker: `Season ${season.id} · ${daysLeft(season, new Date())}d left`, tab: season.name, title: 'Outthink. Outfuse. Overclock.', sub: 'Three-minute bot battles on a 3×3 grid. Free in your browser, no download.', img: still('clash'), cta: 'Play free now', to: PLAY, rc: '#3dffc5' },
  ];
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => setI((n) => (n + 1) % slides.length), 7000);
    return () => clearTimeout(t);
  }, [i, paused, slides.length]);
  const go = (n: number) => setI((n + slides.length) % slides.length);
  return (
    <section className="x-kv" aria-roledescription="carousel" aria-label="Featured" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {slides.map((s, n) => (
        <div key={s.key} className={`x-kv-slide ${n === i ? 'on' : ''}`} aria-hidden={n !== i} style={{ ['--rc' as string]: s.rc }}>
          <img {...banner(s.img)} alt="" loading={n ? 'lazy' : undefined} />
          <span className="x-kv-shade" />
          <div className="x-wrap x-kv-copy">
            <span className="x-kicker">{s.kicker}</span>
            <h1>{s.title}</h1>
            <p>{s.sub}</p>
            <div className="x-cta">
              <a className="s-btn primary xl" href={s.to} tabIndex={n === i ? 0 : -1} id={n === i ? 'kv-cta' : undefined}>{s.cta}</a>
              {s.to !== PLAY && <a className="s-btn ghost xl" href={PLAY} tabIndex={n === i ? 0 : -1}>Play free</a>}
            </div>
          </div>
        </div>
      ))}
      <button className="x-kv-arrow prev" aria-label="Previous slide" onClick={() => go(i - 1)}>‹</button>
      <button className="x-kv-arrow next" aria-label="Next slide" onClick={() => go(i + 1)}>›</button>
      <div className="x-kv-tabs x-wrap" style={{ ['--n' as string]: slides.length }}>
        {slides.map((s, n) => (
          <button key={s.key} className={n === i ? 'on' : ''} onClick={() => go(n)} aria-label={`Slide ${n + 1}: ${s.title}`} aria-current={n === i} style={{ ['--rc' as string]: s.rc }}>
            <span>{s.kicker}</span><b>{'tab' in s ? s.tab : s.title}</b><i key={`${i}-${paused}`} className={n === i && !paused ? 'run' : ''} />
          </button>
        ))}
      </div>
    </section>
  );
}

/** A trailer: still + play button until clicked, then plays with sound and controls. */
function VideoCard({ src, small, poster, label }: { src: string; small: string; poster: string; label: string }) {
  const v = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [file] = useState(() => (matchMedia('(max-width: 600px), (max-height: 500px)').matches ? small : src));
  const play = () => { const el = v.current; if (!el) return; setOn(true); el.muted = false; void el.play(); };
  return (
    <figure className="x-video rv">
      <div className={`s-reveal-media ${on ? 'on' : ''}`}>
        <video ref={v} src={file} poster={poster} preload="none" playsInline controls={on} aria-label={label} onEnded={() => setOn(false)} />
        {!on && <button className="s-play s-reveal-play" onClick={play} aria-label={`Play: ${label}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg></button>}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

/** Top band of every inner page: big slanted title over art. */
function PageHead({ kicker, title, img, children }: { kicker: string; title: ReactNode; img: string; children?: ReactNode }) {
  return (
    <header className="x-ph" style={{ ['--scene' as string]: bg(img), ['--scene-sm' as string]: bg(smallBanner(img)) }}>
      <div className="x-wrap">
        <span className="x-kicker">{kicker}</span>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
    </header>
  );
}

/** A home-page block with a heading on the left and a "see all" link on the right. */
function Block({ id, title, more, children, alt = false }: { id: string; title: string; more?: [string, string]; children: ReactNode; alt?: boolean }) {
  return (
    <section id={id} className={`x-band ${alt ? 'alt' : ''}`} aria-labelledby={`${id}-h`}>
      <div className="x-wrap">
        <div className="x-block-head rv">
          <h2 className="x-title" id={`${id}-h`}>{title}</h2>
          {more && <a className="x-more" href={more[0]}>{more[1]} →</a>}
        </div>
        {children}
      </div>
    </section>
  );
}

const STEPS = [
  { n: '01', t: 'Deploy in secret', d: 'Spend Bandwidth to place Modules on the shared 3×3 grid. Cost and Power are all you need to start.', img: 'pulse-3' },
  { n: '02', t: 'Reveal at once', d: 'Both sides flip together. Same tile? The pricier card wins it. Neighbours buff, debuff and destroy.', img: 'glitch-mine' },
  { n: '03', t: 'Chain-Fuse', d: 'Line up three pieces and they merge into one fused card. Most fuses form in a straight line or an L; SUPERNOVA-DRIVE needs a straight line.', img: 'omni-blade' },
  { n: '04', t: 'Overclock', d: 'Feeling it? Double the stakes. Your Rival must accept or abort. Most Power after six turns wins.', img: 'overclock-mod' },
];
function Steps() {
  return (
    <ol className="s-steps">
      {STEPS.map((s) => (
        <li key={s.n} className="s-step rv">
          <span className="s-step-art"><img src={art(s.img)} alt="" loading="lazy" /></span>
          <span className="s-step-n">{s.n}</span>
          <h3>{s.t}</h3>
          <p>{s.d}</p>
        </li>
      ))}
    </ol>
  );
}

function Modes() {
  return (
    <div className="x-modes">
      {MODES.map((m) => (
        <article key={m.id} className={`x-mode rv m-${m.id}`}>
          {MODE_STILL[m.id] && <img {...banner(MODE_STILL[m.id], '(max-width: 640px) 100vw, 320px')} alt="" loading="lazy" />}
          <span className="x-mode-in">
            <span className="x-kicker">{m.kicker}</span>
            <h3>{m.name}</h3>
            <p>{m.blurb}</p>
            <small>{m.rewards}</small>
          </span>
        </article>
      ))}
    </div>
  );
}

const EARN: [string, string][] = [
  ['Pulse Ladder rewards', 'Every rank from 2 to 100 pays out once per season. Tier starts unlock titles like Packet Sniffer and Kernel Breaker.'],
  ['Mastery pass', '30 free levels per frame: emotes, visors, palettes, titles and a master chassis. Claim them in the Shop.'],
  ['Ten dailies, eight weeklies', 'Ten fresh missions every day and eight every week, from FLUSH streaks to beating the newest frames.'],
  ['Featured events', 'Frames take turns in the spotlight, each with six tiers and exclusive banners, skins and emblems.'],
  ['No price tags in dollars', 'Skins, foils, arena themes and emblems, all bought with Cred you win in matches. Daily deals at 30% off.'],
];

/** Pulse Ladder or Live PvP standings. */
function Boards() {
  const [kind, setKind] = useState<'ladder' | 'pvp'>('ladder');
  return (
    <>
      <div className="s-tabs" role="tablist" aria-label="Leaderboard">
        <button role="tab" id="lb-ladder" aria-selected={kind === 'ladder'} className={kind === 'ladder' ? 'on' : ''} onClick={() => setKind('ladder')}>Pulse Ladder</button>
        <button role="tab" id="lb-pvp" aria-selected={kind === 'pvp'} className={kind === 'pvp' ? 'on' : ''} onClick={() => setKind('pvp')}>Live PvP</button>
      </div>
      {kind === 'ladder' ? <Leaderboard /> : <PvpLeaderboard />}
    </>
  );
}

function PvpLeaderboard() {
  const [rows, setRows] = useState<PvpRow[] | null>(null);
  useEffect(() => { void topPvp(10).then(setRows).catch(() => setRows([])); }, []);
  if (!rows) return <div className="s-board"><p className="s-dim">Loading the top PvP players…</p></div>;
  if (!rows.length) return (
    <div className="s-board empty">
      <span className="s-board-icon" aria-hidden="true">⚔️</span>
      <h3>No PvP champions yet</h3>
      <p className="s-dim">Sign in, pick Live PvP in the Battle Hub and win a Quick Match against a real player to take the first spot.</p>
      <a className="s-btn primary" href={PLAY}>Find a Rival</a>
    </div>
  );
  return (
    <ol className="s-board" id="pvp-leaderboard-list">
      {rows.map((r, i) => (
        <li key={i} className={i < 3 ? `top t${i + 1}` : ''}>
          <span className="s-pos">{i + 1}</span>
          <img {...portrait(standArt(r.rig as RigId), '40px')} alt="" />
          <span className="s-who"><b>{r.handle}</b><small>{RIGS[r.rig as RigId]?.name ?? ''}</small></span>
          <span className="s-rank"><b>{r.rating}</b><small>PvP Rating</small></span>
          <span className="s-wl">{r.wins}W · {r.losses}L</span>
        </li>
      ))}
    </ol>
  );
}

function Leaderboard() {
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  useEffect(() => { void topPlayers(10).then(setRows); }, []);
  const tierName = (rank: number) => TIERS.find((t) => rank >= t.from && rank <= t.to)?.name ?? '';
  if (!rows) return <div className="s-board rv"><p className="s-dim">Loading the top Operators…</p></div>;
  if (!rows.length) return (
    <div className="s-board empty rv">
      <span className="s-board-icon" aria-hidden="true">🏆</span>
      <h3>The board is wide open</h3>
      <p className="s-dim">Create an account and play a ranked match on the Pulse Ladder to take the first spot this season.</p>
      <a className="s-btn primary" href={PLAY}>Claim the top spot</a>
    </div>
  );
  return (
    <ol className="s-board rv" id="leaderboard-list">
      {rows.map((r, i) => (
        <li key={i} className={i < 3 ? `top t${i + 1}` : ''}>
          <span className="s-pos">{i + 1}</span>
          <img {...portrait(standArt(r.bot_rig), '40px')} alt="" />
          <span className="s-who"><b>{r.handle}</b><small>{RIGS[r.bot_rig]?.name ?? ''}</small></span>
          <span className="s-rank"><b>Rank {r.rank}</b><small>{tierName(r.rank)}</small></span>
          <span className="s-wl">{r.wins}W · {r.matches - r.wins}L</span>
        </li>
      ))}
    </ol>
  );
}

const FAQ: [string, string][] = [
  ['Is Cyber-Grid really free?', 'Yes. There are no real-money prices anywhere. Cred, cosmetics, frames and Mastery rewards are all earned by playing, and nothing you unlock changes Power or match rules.'],
  ['Do I need to download anything?', 'No. It runs in any modern browser on phone, tablet or computer. You can also add it to your home screen to launch it like an app.'],
  ['How long is a match?', 'Six turns, about three minutes. Both players plan in secret, then every card is revealed at once.'],
  ['Do I need an account?', 'No: you can play straight away as a guest and progress saves on that device. Create a free account to keep it safe and play on any device. Guest progress moves to your account the first time you sign in.'],
  ['Who am I playing against?', 'Your choice. Pulse Ladder and the other modes pit you against an AI Rival that adapts to your rank. Live PvP matches you with real players for PvP Rating, or lets you challenge a friend with a code.'],
  ['Is the game fair?', 'Every frame is tested in tens of thousands of bot-vs-bot matches and tuned so each one wins between 45% and 55% with its recommended deck.'],
];

export function Site() {
  const acct = useAccount();
  const [auth, setAuth] = useState<AuthView | null>(null);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [install, setInstall] = useState<(Event & { prompt: () => Promise<void> }) | null>(null);
  useReveal();
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    // Came from the game (guest → account): remember to send them back once signed in.
    if (q.get('next') === 'play') { try { localStorage.setItem(NEXT_KEY, String(Date.now())); } catch { /* no storage */ } }
    if (q.get('signin')) setAuth('signin');
    if (q.get('signup')) setAuth('signup');
    if (q.get('reset')) setAuth('reset');
    const s = () => setScrolled(scrollY > 24);
    addEventListener('scroll', s, { passive: true }); s();
    const bi = (e: Event) => { e.preventDefault(); setInstall(e as Event & { prompt: () => Promise<void> }); };
    addEventListener('beforeinstallprompt', bi);
    return () => { removeEventListener('scroll', s); removeEventListener('beforeinstallprompt', bi); };
  }, []);
  // Signed in after arriving from the game: back to the game, where the guest profile moves onto the account.
  useEffect(() => {
    if (!acct.session) return;
    let t = 0; try { t = Number(localStorage.getItem(NEXT_KEY) ?? 0); } catch { /* no storage */ }
    if (t && Date.now() - t < 2 * 60 * 60 * 1000) { try { localStorage.removeItem(NEXT_KEY); } catch { /* */ } location.href = PLAY; }
  }, [acct.session]);
  const season = seasonAt(new Date());
  const counts = { modules: COLLECTIBLE.length, fuses: FUSES.length };
  const route = useRoute();
  useEffect(() => { if (route.page === 'home') document.title = 'Cyber-Grid · Free tactical bot battles in your browser'; }, [route]);
  const nav: [string, string, Route['page'][]][] = [
    [href.updates, 'Dev Updates', ['updates', 'update']], [href.characters, 'Characters', ['characters', 'character']], [href.how, 'How to Play', ['how']],
    [href.cards, 'Cards', ['cards']], [href.modes, 'Modes', ['modes']], [href.ladder, 'Leaderboard', ['ladder']], [href.faq, 'FAQ', ['faq']],
  ];
  const titled = (t: string) => { document.title = `${t} · Cyber-Grid`; };

  const page = (() => {
    switch (route.page) {
      case 'character': return <CharacterPage key={route.rig} rig={route.rig} />;
      case 'update': return <UpdatePage key={route.id} id={route.id} />;
      case 'updates': return <><PageHead kicker="Dev Updates" title="Patch notes" img={still('drill')}>Every update, newest first: new frames, balance changes, features and fixes.</PageHead><UpdatesIndex /></>;
      case 'characters': titled('Characters'); return <><PageHead kicker={`${ROSTER.length} frames`} title="Characters" img={still('clash')}>Each frame has its own passive, signature Modules and Chain-Fuse. Pick one to see how it plays.</PageHead><div className="x-wrap x-pad"><RosterGrid /></div></>;
      case 'how': titled('How to Play'); return <>
        <PageHead kicker="How to play" title="Six turns. Zero waiting." img={still('striker-dash')}>You and the Rival move at the same time, so every turn is a read.</PageHead>
        <section className="x-band"><div className="x-wrap"><div className="s-how-demo rv"><DemoBoard /></div><Steps /></div></section>
        <section className="x-band alt"><div className="x-wrap"><h2 className="x-title rv">The rulebook</h2><Rules /></div></section>
      </>;
      case 'cards': titled('Cards'); return <><PageHead kicker="Card list" title={`${counts.modules} Modules. ${counts.fuses} fusions.`} img={still('aegis-charge')}>Every card in the game, grouped by frame. Filter by archetype or search.</PageHead><section className="x-band"><div className="x-wrap"><CardList /></div></section></>;
      case 'modes': titled('Game Modes'); return <>
        <PageHead kicker="Game modes" title="Climb, raid, experiment." img={still('breach')} />
        <section className="x-band"><div className="x-wrap"><Modes /></div></section>
        <section className="x-band alt"><div className="x-wrap"><h2 className="x-title rv">Live events</h2><p className="s-dim rv">A featured frame event is always running beside a weekly event, plus ten daily missions and eight weeklies.</p><LiveEvents /></div></section>
        <section className="x-band"><div className="x-wrap"><h2 className="x-title rv">Everything is earned</h2><p className="s-dim rv">No real-money prices, no loot boxes, no power for sale.</p><div className="s-earn">{EARN.map(([t, d]) => <div key={t} className="s-earn-i rv"><h3>{t}</h3><p>{d}</p></div>)}</div></div></section>
      </>;
      case 'ladder': titled('Leaderboard'); return <><PageHead kicker={`Season ${season.id} · ${season.name}`} title="Top Operators" img={still('clash')}>Pulse Ladder: ranked by rank, then rating. Live PvP: ranked by PvP Rating from real matches.</PageHead><section className="x-band"><div className="x-wrap"><Boards /></div></section></>;
      case 'faq': titled('FAQ'); return <><PageHead kicker="Questions" title="FAQ" img={still('drill')} /><section className="x-band"><div className="x-wrap"><div className="s-faq">{FAQ.map(([q, a]) => <details key={q} className="rv"><summary>{q}</summary><p>{a}</p></details>)}</div></div></section></>;
      default: return <>
        <KeyVisual season={season} />
        <Block id="news" title="Dev Updates" more={[href.updates, 'All updates']}>
          <ul className="x-news-row">{UPDATES.slice(0, 4).map((u) => <UpdateCard key={u.id} u={u} />)}</ul>
        </Block>
        <Block id="roster" title="Characters" more={[href.characters, 'All characters']} alt>
          <RosterGrid compact />
        </Block>
        <Block id="trailers" title="Trailers">
          <div className="x-videos">
            <VideoCard src={TRAILER} small={TRAILER_SM} poster={TRAILER_POSTER} label="Cyber-Grid · Launch trailer" />
            <VideoCard src={REVEAL} small={REVEAL_SM} poster={REVEAL_POSTER} label="ZENITH-05 · Reveal trailer" />
          </div>
        </Block>
        <Block id="how" title="How a match plays" more={[href.how, 'Full rules']} alt>
          <Steps />
        </Block>
        <Block id="modes" title="Game modes" more={[href.modes, 'Modes and events']}>
          <Modes />
        </Block>
        <Block id="events" title="Live events" alt>
          <LiveEvents />
        </Block>
        <section className="s-sec s-anywhere" aria-labelledby="anywhere-h">
          <div className="s-wrap s-any-in rv">
            <div>
              <span className="s-kicker">Play anywhere</span>
              <h2 id="anywhere-h">Phone, tablet, desktop. <span>Same save.</span></h2>
              <p className="s-lead">Portrait or landscape, it fits your screen. Sign in and your bot, decks and rank follow you to every device.</p>
              <div className="s-hero-cta">
                <a className="s-btn primary" href={PLAY}>Launch the game</a>
                {acct.email
                  ? <a className="s-btn ghost" href={PLAY}>Continue as {acct.email.split('@')[0]}</a>
                  : <button className="s-btn ghost" id="hero-signup" onClick={() => setAuth('signup')}>Create free account</button>}
                {install && <button className="s-btn ghost" id="install" onClick={() => void install.prompt().then(() => setInstall(null))}>Install the app</button>}
              </div>
            </div>
            <img src={RIG_PORTRAIT.striker.win} alt="" aria-hidden="true" loading="lazy" />
          </div>
        </section>
      </>;
    }
  })();

  return (
    <>
      <a className="s-skip" href="#main">Skip to content</a>
      <header className={`s-nav x-nav ${scrolled || route.page !== 'home' ? 'solid' : ''}`}>
        <div className="s-wrap s-nav-in">
          <a href={href.home} aria-label="Cyber-Grid home" id="nav-home"><Logo /></a>
          <nav aria-label="Main" className={menu ? 'open' : ''}>
            {nav.map(([h, l, pages]) => <a key={h} href={h} id={`nav-${pages[0]}`} className={pages.includes(route.page) ? 'on' : ''} aria-current={pages.includes(route.page) ? 'page' : undefined} onClick={() => setMenu(false)}>{l}</a>)}
            <div className="s-nav-acct">
              {acct.email
                ? <><span>Signed in as <b>{acct.email}</b></span><button className="s-link" id="menu-signout" onClick={() => { setMenu(false); void signOut(); }}>Sign out</button></>
                : <button className="s-btn ghost wide" id="menu-signin" onClick={() => { setMenu(false); setAuth('signin'); }}>Sign in or create account</button>}
            </div>
          </nav>
          <div className="s-nav-cta">
            {acct.email
              ? <><span className="s-me" title={acct.email}>{acct.email}</span><button className="s-link" id="nav-signout" onClick={() => void signOut()}>Sign out</button></>
              : <button className="s-btn ghost sm" id="nav-signin" onClick={() => setAuth('signin')}>Sign in</button>}
            <a className="s-btn primary sm" id="nav-play" href={PLAY}>Play free</a>
            <button className="s-burger" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}><i /><i /><i /></button>
          </div>
        </div>
      </header>

      <main id="main" className={`x-main p-${route.page}`}>{page}</main>

      <section className="s-final" aria-labelledby="final-h" style={{ ['--scene' as string]: bg(still('drill')) }}>
        <div className="s-wrap rv">
          <img className="s-final-logo" src={LOGO_FULL} alt="Cyber-Grid" loading="lazy" />
          <h2 id="final-h">Your Rival is <span>waiting.</span></h2>
          <p className="s-lead">One tap to start. Two minutes to learn. A season to master.</p>
          <a className="s-btn primary xl" href={PLAY}>Play free now</a>
        </div>
      </section>

      <footer className="s-foot x-foot">
        <div className="s-wrap">
          <div className="x-foot-cols">
            <div><Logo small /><p className="s-dim">A free tactical card battler. All characters and art are original. No real-money prices, ever.</p></div>
            <nav aria-label="Game"><b>Game</b><a href={PLAY}>Play free</a><a href={href.how}>How to Play</a><a href={href.modes}>Game modes</a><a href={href.ladder}>Leaderboard</a></nav>
            <nav aria-label="Characters"><b>Characters</b>{ROSTER.map((r) => <a key={r} href={href.character(r)}>{RIGS[r].name}</a>)}</nav>
            <nav aria-label="Info"><b>Info</b><a href={href.updates}>Dev Updates</a><a href={href.cards}>Card list</a><a href={href.faq}>FAQ</a></nav>
          </div>
          <small className="s-dim">© {new Date().getFullYear()} Cyber-Grid · Latest version {UPDATES[0].version}</small>
        </div>
      </footer>

      {auth && <AuthModal view={auth} onClose={() => { setAuth(null); if (location.search) history.replaceState(null, '', location.pathname + location.hash); }} />}
    </>
  );
}
