// ─── Cyber-Grid website: landing page, accounts and the way into the game ────
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { COLLECTIBLE, FUSES, RIGS, type RigId } from '../engine';
import { RIG_INFO, RIG_COLOR } from '../app/rigInfo';
import { MODES } from '../app/modes';
import { TIERS, seasonAt, daysLeft } from '../app/ladder';
import {
  NEXT_KEY, accountsEnabled, onAuth, resetPassword, socialProviders, session as getSession, signIn, signInWith, signOut, signUp, topPlayers, updatePassword,
  type LeaderRow,
} from '../net/backend';
import { RIG_PORTRAIT } from '../app/rigArt';
import { Rules } from './Rules';
import { CardList } from './CardList';
import { FREE_RIGS, itemById } from '../app/shop';
import { featuredWindow, type FeaturedWindow } from '../app/missions';
import { topPvp, type PvpRow } from '../net/pvp';
import { LOGO_EMBLEM, LOGO_FULL, LOGO_WORD } from '../app/brand';

const cardArt = import.meta.glob('../app/assets/cards/*.webp', { eager: true, import: 'default' }) as Record<string, string>;
const art = (id: string) => cardArt[`../app/assets/cards/${id}.webp`];
const PLAY = './play/';
const TRAILER = './media/trailer.mp4';
const TRAILER_SM = './media/trailer-sm.mp4';
const TRAILER_POSTER = './media/trailer-poster.jpg';
const REVEAL = './media/zenith-reveal.mp4';
const REVEAL_SM = './media/zenith-reveal-sm.mp4';
const REVEAL_POSTER = './media/zenith-reveal-poster.jpg';
const still = (n: string) => `./media/still-${n}.webp`;
/** CSS background from inline style: give the browser a full address, since a relative one would be read against the stylesheet's folder. */
const bg = (path: string) => `url("${new URL(path, document.baseURI).href}")`;
/** Trailer stills: one per game mode, and an action shot behind a frame where the trailer has one.
 *  A frame without its own still gets the general battle shot. */
const MODE_STILL: Record<string, string> = { ladder: still('clash'), sandbox: still('aegis-charge'), breach: still('breach'), port: still('striker-dash'), pvp: still('clash') };
const RIG_SCENE: Partial<Record<RigId, string>> = { striker: still('striker-dash'), aegis: still('aegis-charge'), zenith: still('zenith-charge'), salvage: './media/salvage-banner.webp', chrono: './media/chrono-banner.webp', torch: './media/torch-hero.webp' };
/** Frames with several banners: the frame panel crossfades through them. */
const RIG_GALLERY: Partial<Record<RigId, string[]>> = { torch: ['./media/torch-hero.webp', './media/torch-punch.webp', './media/torch-eyes.webp'] };
/** Banner loops for the live-events strip. */
const EVENT_ART: Partial<Record<RigId, { loop: string; still: string }>> = {
  zenith: { loop: './media/zenith-banner-loop.mp4', still: './media/zenith-banner.webp' },
  salvage: { loop: './media/salvage-banner-loop.mp4', still: './media/salvage-banner.webp' },
  striker: { loop: '', still: './media/striker-banner.webp' },
};
const sceneFor = (id: RigId) => RIG_SCENE[id] ?? still('clash');
/** Every frame in the game, in the game's own order: new Rigs appear here by themselves. */
const RIG_ORDER = Object.keys(RIGS) as RigId[];
const unlockLabel = (id: RigId) => (FREE_RIGS.includes(id) ? 'Free' : 'Unlock with Cred');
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
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } }), // Any part on screen counts: a tall block (the card list) can never show 12% of itself on a phone.
      { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    const seen = new WeakSet<Element>();
    const scan = () => document.querySelectorAll('.rv:not([data-in])').forEach((e) => { if (!seen.has(e)) { seen.add(e); io.observe(e); } });
    scan();
    const mo = new MutationObserver(scan); mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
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
                : a && <img src={a.still} alt="" loading="lazy" />}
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

function Section({ id, kicker, title, lead, children, className = '' }: { id: string; kicker: string; title: ReactNode; lead?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={`s-sec ${className}`} aria-labelledby={`${id}-h`}>
      <div className="s-wrap">
        <header className="s-sec-head rv">
          <span className="s-kicker">{kicker}</span>
          <h2 id={`${id}-h`}>{title}</h2>
          {lead && <p className="s-lead">{lead}</p>}
        </header>
        {children}
      </div>
    </section>
  );
}

function Frames() {
  const [rig, setRig] = useState<RigId>(RIG_ORDER[0]);
  const r = RIGS[rig], info = RIG_INFO[rig];
  const scene = useScene(rig);
  return (
    <div className="s-frames rv" style={{ ['--rc' as string]: RIG_COLOR[rig] }}>
      <div className="s-frame-tabs" role="tablist" aria-label="Bot frames">
        {RIG_ORDER.map((id) => (
          <button key={id} role="tab" id={`frame-${id}`} aria-selected={rig === id} className={rig === id ? 'on' : ''} onClick={() => setRig(id)} style={{ ['--rc' as string]: RIG_COLOR[id] }}>
            <img src={standArt(id)} alt="" /><span><b>{RIGS[id].name}</b><small>{RIG_INFO[id].title}</small></span>
          </button>
        ))}
      </div>
      <div className="s-frame" role="tabpanel" aria-labelledby={`frame-${rig}`} key={rig} style={{ ['--scene' as string]: bg(scene) }}>
        <div className="s-frame-art"><span className="s-frame-glow" /><img src={RIG_PORTRAIT[rig].win} alt={`${r.name} in its victory pose`} loading="lazy" /></div>
        <div className="s-frame-info">
          <span className="s-chip">{unlockLabel(rig)} · {r.style}</span>
          <h3>{r.name}</h3>
          <p>{info.bio}</p>
          <div className="s-passive"><small>Passive · {r.passiveName}</small><p>{r.passiveText}</p></div>
          <div className="s-ratings">{info.ratings.map(([k, v]) => (
            <span key={k}><em>{k}</em><i><b style={{ width: `${v * 20}%` }} /></i></span>
          ))}</div>
          <p className="s-dim small">Signature move: <b>{info.move}</b>. Ratings measured from thousands of bot-vs-bot matches.</p>
        </div>
      </div>
    </div>
  );
}

/** The trailer as the top of the page: plays muted on a loop (browsers only allow silent autoplay),
 *  with a button to restart it with sound. Phones get a lighter copy; reduced-motion and data-saver
 *  visitors get the still and a play button instead. Pauses while scrolled out of view. */
function HeroVideo() {
  const v = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [stopped, setStopped] = useState(false); // autoplay not allowed or not wanted
  const [src] = useState(() => (matchMedia('(max-width: 600px), (max-height: 500px)').matches ? TRAILER_SM : TRAILER));
  useEffect(() => {
    const el = v.current; if (!el) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || conn?.saveData) { setStopped(true); return; }
    el.muted = true; el.defaultMuted = true;
    el.play().catch(() => setStopped(true));
    const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) el.pause(); else void el.play().catch(() => {}); }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const withSound = () => { const el = v.current; if (!el) return; el.muted = false; el.currentTime = 0; setMuted(false); setStopped(false); void el.play(); };
  const mute = () => { const el = v.current; if (!el) return; el.muted = true; setMuted(true); };
  return (
    <div className="s-hero-media">
      <video ref={v} id="hero-video" src={src} poster={TRAILER_POSTER} muted loop playsInline preload={stopped ? 'none' : 'auto'}
        aria-label="Cyber-Grid trailer" />
      <span className="s-hero-shade" aria-hidden="true" />
      {stopped && muted
        ? <button className="s-play s-hero-play" id="hero-play-video" onClick={withSound} aria-label="Play the trailer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg></button>
        : <button className={`s-sound ${muted ? '' : 'on'}`} id="hero-sound" onClick={muted ? withSound : mute} aria-pressed={!muted}>
            {muted
              ? <><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M17 9l4 6M21 9l-4 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>Play with sound</>
              : <><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>Mute</>}
          </button>}
    </div>
  );
}

/** The newest frame's reveal trailer: still + play button until clicked, then plays with sound and controls. */
/** The newest frame: its banners crossfade in a wide showcase, with a way to meet it in the frames list. */
function TorchSpotlight() {
  const g = RIG_GALLERY.torch!;
  const [i, setI] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % g.length), 5200);
    return () => clearInterval(t);
  }, [g.length]);
  const meet = () => {
    document.getElementById('frame-torch')?.click();
    document.getElementById('frames')?.scrollIntoView({ behavior: 'smooth' });
  };
  return (
    <div className="s-spot rv">
      <div className="s-spot-media" aria-hidden="true">
        {g.map((src, n) => <img key={src} src={src} alt="" className={n === i ? 'on' : ''} loading={n ? 'lazy' : undefined} />)}
        <span className="s-spot-dots">{g.map((src, n) => <i key={src} className={n === i ? 'on' : ''} />)}</span>
      </div>
      <div className="s-reveal-cta">
        <button className="s-btn primary" id="spot-meet" onClick={meet}>Meet TORCH-23</button>
        <a className="s-btn ghost" href={PLAY}>Play free now</a>
      </div>
    </div>
  );
}

/** Crossfades a frame panel's backdrop when the frame has several banners. */
function useScene(rig: RigId) {
  const g = RIG_GALLERY[rig];
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (!g || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % g.length), 6000);
    return () => clearInterval(t);
  }, [rig, g]);
  return g ? g[i % g.length] : sceneFor(rig);
}

function Reveal() {
  const v = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [src] = useState(() => (matchMedia('(max-width: 600px), (max-height: 500px)').matches ? REVEAL_SM : REVEAL));
  const play = () => { const el = v.current; if (!el) return; setOn(true); el.muted = false; void el.play(); };
  const meet = () => {
    document.getElementById('frame-zenith')?.click();
    document.getElementById('frames')?.scrollIntoView({ behavior: 'smooth' });
  };
  return (
    <div className="s-reveal rv">
      <div className={`s-reveal-media ${on ? 'on' : ''}`}>
        <video ref={v} id="reveal-video" src={src} poster={REVEAL_POSTER} preload="none" playsInline controls={on}
          aria-label="ZENITH-05 reveal trailer" onEnded={() => setOn(false)} />
        {!on && <button className="s-play s-reveal-play" id="reveal-play" onClick={play} aria-label="Play the ZENITH-05 reveal trailer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg></button>}
      </div>
      <div className="s-reveal-cta">
        <button className="s-btn primary" id="reveal-meet" onClick={meet}>Meet ZENITH-05</button>
        <a className="s-btn ghost" href={PLAY}>Play free now</a>
      </div>
    </div>
  );
}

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
          <img src={standArt(r.rig as RigId)} alt="" />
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
          <img src={standArt(r.bot_rig)} alt="" />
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
  const nav = [['#events', 'Events'], ['#rules', 'How to play'], ['#frames', 'Frames'], ['#library', 'Cards'], ['#modes', 'Modes'], ['#ladder', 'Leaderboard'], ['#faq', 'FAQ']];

  return (
    <>
      <a className="s-skip" href="#main">Skip to content</a>
      <header className={`s-nav ${scrolled ? 'solid' : ''}`}>
        <div className="s-wrap s-nav-in">
          <a href="#top" aria-label="Cyber-Grid home"><Logo /></a>
          <nav aria-label="Main" className={menu ? 'open' : ''}>
            {nav.map(([h, l]) => <a key={h} href={h} onClick={() => setMenu(false)}>{l}</a>)}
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

      <main id="main">
        {/* Hero */}
        <section className="s-hero" id="top">
          <HeroVideo />
          <div className="s-wrap s-hero-in">
            <div className="s-hero-copy">
              <span className="s-season"><i /> Season {season.id} · {season.name} · {daysLeft(season, new Date())} days left</span>
              <h1>Outthink. Outfuse. <span>Overclock.</span></h1>
              <p className="s-hero-sub">Three-minute bot battles on a 3×3 grid. Deploy in secret, reveal at once, chain Modules into fusions and double the stakes when you smell victory. Free in your browser, no download.</p>
              <div className="s-hero-cta">
                <a className="s-btn primary xl" id="hero-play" href={PLAY}>Play free now</a>
                {acct.email
                  ? <a className="s-btn ghost xl" href={PLAY}>Continue as {acct.email.split('@')[0]}</a>
                  : <button className="s-btn ghost xl" id="hero-signup" onClick={() => setAuth('signup')}>Create free account</button>}
              </div>
              <ul className="s-proof">
                <li><b>3 min</b> matches</li><li><b>6</b> turns</li><li><b>{counts.modules}</b> Modules</li><li><b>100</b> ladder ranks</li><li><b>0</b> pay-to-win</li>
              </ul>
            </div>
          </div>
          <a className="s-scroll" href="#how" aria-label="Scroll to how to play"><i /></a>
        </section>

        {/* Newest frame */}
        <Section id="spotlight" kicker="New frame" title={<>TORCH-23 <span>sets the grid on fire.</span></>} lead="Ignite tiles, burn whatever stands on them, then cash the fires in. Unlock it free with Cred you earn in matches.">
          <TorchSpotlight />
        </Section>

        <Section id="reveal" kicker="Reveal trailer" title={<>A new challenger <span>has jacked in.</span></>} lead="ZENITH-05 holds its fire to charge up, then burns whole rows and columns off the grid. Watch the reveal.">
          <Reveal />
        </Section>

        {/* Live events */}
        <Section id="events" kicker="Live events" title={<>Something new <span>every week.</span></>}
          lead="A featured frame event is always running beside a weekly event, plus ten daily missions and eight weeklies. Finish the early tiers to earn Cred toward the new frames; the final tiers pay out looks you can only earn there.">
          <LiveEvents />
        </Section>

        {/* How to play */}
        <Section id="how" kicker="How a match plays" title={<>Six turns. <span>Zero waiting.</span></>} lead="You and the Rival move at the same time, so every turn is a read. Learn it in two minutes with the guided tutorial.">
          <div className="s-how-demo rv"><DemoBoard /></div>
          <ol className="s-steps">
            {[
              { n: '01', t: 'Deploy in secret', d: 'Spend Bandwidth to place Modules on the shared 3×3 grid. Cost and Power are all you need to start.', img: 'pulse-3' },
              { n: '02', t: 'Reveal at once', d: 'Both sides flip together. Same tile? The pricier card wins it. Neighbours buff, debuff and destroy.', img: 'glitch-mine' },
              { n: '03', t: 'Chain-Fuse', d: 'Line up three pieces and they merge into one fused card with a game-changing effect. Most fuses form in a straight line or an L; SUPERNOVA-DRIVE needs a straight line. Start a chain and your draws bring the missing pieces.', img: 'omni-blade' },
              { n: '04', t: 'Overclock', d: 'Feeling it? Double the stakes. Your Rival must accept or abort. Most Power after six turns wins.', img: 'overclock-mod' },
            ].map((s) => (
              <li key={s.n} className="s-step rv">
                <span className="s-step-art"><img src={art(s.img)} alt="" loading="lazy" /></span>
                <span className="s-step-n">{s.n}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* Rulebook */}
        <Section id="rules" kicker="How to play" title={<>The whole game. <span>One page.</span></>} lead="Everything you need, in short lines.">
          <Rules />
        </Section>

        {/* Frames */}
        <Section id="frames" kicker="Choose your frame" title={<>Pick your bot. <span>Play your way.</span></>} lead="Each frame has its own passive, signature Modules and Chain-Fuse, and new frames join the roster over time. Tap one to meet it.">
          <Frames />
        </Section>

        {/* Cards */}
        <Section id="cards" kicker="The collection" title={<>{counts.modules} Modules. <span>{counts.fuses} fusions.</span></>} lead="Upgrade your favourites with Sync-Bits through five finishes, from Plated to chrome-gold Prime. Looks only, never Power." className="s-cards-sec">
          <div className="s-fan rv" aria-hidden="true">
            {['edge-blade', 'cryo-spike', 'rail-beam', 'omni-blade', 'paradox-edge', 'zero-kelvin', 'hourglass-mine'].map((id, i) => (
              <span key={id} className="s-card" style={{ ['--i' as string]: i - 3 }}><img src={art(id)} alt="" loading="lazy" /></span>
            ))}
          </div>
        </Section>

        {/* Every card, by archetype */}
        <Section id="library" kicker="Card list" title={<>Every card. <span>Every archetype.</span></>} lead="All Modules and Chain-Fuses in the game, grouped by frame. Filter by archetype or search.">
          <CardList />
        </Section>

        {/* Modes */}
        <Section id="modes" kicker="Game modes" title={<>Climb, raid, <span>experiment.</span></>}>
          <div className="s-modes">
            {MODES.map((m) => (
              <article key={m.id} className={`s-mode rv m-${m.id}`}>
                {MODE_STILL[m.id] && <img className="s-mode-art" src={MODE_STILL[m.id]} alt="" loading="lazy" />}
                <span className="s-chip">{m.kicker}</span>
                <h3>{m.name}</h3>
                <p>{m.blurb}</p>
                <small className="s-dim">{m.rewards}</small>
              </article>
            ))}
          </div>
        </Section>

        {/* Progression promise */}
        <Section id="earn" kicker="Free to play, for real" title={<>Everything is <span>earned.</span></>} lead="No real-money prices, no loot boxes, no power for sale. Play, climb and collect.">
          <div className="s-earn">
            {[
              ['Pulse Ladder rewards', 'Every rank from 2 to 100 pays out once per season. Tier starts unlock titles like Packet Sniffer and Kernel Breaker.'],
              ['Mastery pass', '30 free levels per frame: emotes, visors, palettes, titles and a master chassis. Claim them in the Shop.'],
              ['Ten dailies, eight weeklies', 'Ten fresh missions every day and eight every week, from FLUSH streaks to beating the newest frames. Claim them all in one tap.'],
              ['Featured events', 'ZENITH-05, SALVAGE-04 and STRIKER-01 Blade Mastery take turns in the spotlight, each with six tiers and exclusive banners, skins and emblems.'],
              ['A shop with no price tags in dollars', 'Skins, foils, arena themes and emblems, all bought with Cred you win in matches. Daily deals at 30% off.'],
            ].map(([t, d]) => <div key={t} className="s-earn-i rv"><h3>{t}</h3><p>{d}</p></div>)}
          </div>
        </Section>

        {/* Leaderboard */}
        <Section id="ladder" kicker={`Season ${season.id} · ${season.name}`} title={<>Top <span>Operators</span></>} lead="Pulse Ladder: ranked by rank, then rating. Live PvP: ranked by PvP Rating from real head-to-head matches.">
          <Boards />
        </Section>

        {/* Play anywhere */}
        <section className="s-sec s-anywhere" aria-labelledby="anywhere-h">
          <div className="s-wrap s-any-in rv">
            <div>
              <span className="s-kicker">Play anywhere</span>
              <h2 id="anywhere-h">Phone, tablet, desktop. <span>Same save.</span></h2>
              <p className="s-lead">Portrait or landscape, it fits your screen. Sign in and your bot, decks and rank follow you to every device.</p>
              <div className="s-hero-cta">
                <a className="s-btn primary" href={PLAY}>Launch the game</a>
                {install && <button className="s-btn ghost" id="install" onClick={() => void install.prompt().then(() => setInstall(null))}>Install the app</button>}
              </div>
            </div>
            <img src={RIG_PORTRAIT.striker.win} alt="" aria-hidden="true" loading="lazy" />
          </div>
        </section>

        {/* FAQ */}
        <Section id="faq" kicker="Questions" title="FAQ">
          <div className="s-faq">
            {FAQ.map(([q, a]) => <details key={q} className="rv"><summary>{q}</summary><p>{a}</p></details>)}
          </div>
        </Section>

        <section className="s-final" aria-labelledby="final-h" style={{ ['--scene' as string]: bg(still('drill')) }}>
          <div className="s-wrap rv">
            <img className="s-final-logo" src={LOGO_FULL} alt="Cyber-Grid" loading="lazy" />
            <h2 id="final-h">Your Rival is <span>waiting.</span></h2>
            <p className="s-lead">One tap to start. Two minutes to learn. A season to master.</p>
            <a className="s-btn primary xl" href={PLAY}>Play free now</a>
          </div>
        </section>
      </main>

      <footer className="s-foot">
        <div className="s-wrap s-foot-in">
          <Logo small />
          <p className="s-dim">A free tactical card battler. All characters and art are original.</p>
          <nav aria-label="Footer">{nav.map(([h, l]) => <a key={h} href={h}>{l}</a>)}<a href={PLAY}>Play</a></nav>
          <small className="s-dim">© {new Date().getFullYear()} Cyber-Grid</small>
        </div>
      </footer>

      {auth && <AuthModal view={auth} onClose={() => { setAuth(null); if (location.search) history.replaceState(null, '', location.pathname + location.hash); }} />}
    </>
  );
}
