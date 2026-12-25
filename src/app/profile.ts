// ─── Operator profile + saving ────────────────────────────────────────────────
// Signed-in Claude viewers: one private document per person at
//   data/users/<their id>/profile   (private even from the page owner)
// Otherwise: a guest profile in this browser's localStorage.
// Phase 2 swaps this module for real accounts + a public Net-Hub profile.
import { useCallback, useEffect, useRef, useState } from 'react';
import { PRESETS, type ReplayLog, type RigId } from '../engine';
import type { CredLine, MatchSummary } from './economy';
import { applyMatch, type MissionState } from './missions';
import { looksOf, unlockedRigs, type EquipSlot, type Looks, type Wallet } from './shop';
import { paintById } from './paints';
import type { LadderState } from './ladder';
import type { Collection } from './kernel';
import type { BreachState, ModeId, PortSetup } from './modes';
import type { RigMastery } from './mastery';

export interface SavedLoadout { id: string; name: string; rig: RigId; neutrals: string[] }
export interface HistoryEntry {
  at: number; rig: RigId; rival: RigId; outcome: 'win' | 'loss' | 'draw'; reason: 'score' | 'disconnect';
  you: number; them: number; stakes: number; cred: number; fuses: number;
  /** How the Cred was earned (result screen + history). */
  credLines?: CredLine[];
  rewound?: boolean;
  /** Seed + moves to rebuild the match (kept for the most recent REPLAYS_KEPT matches). */
  replay?: ReplayLog;
  /** Battle Hub mode (unset on old entries: ranked). */
  mode?: ModeId;
  /** Clock-Shards won or lost (Pulse Ladder). */
  shards?: number;
}
export interface Stats { matches: number; wins: number; losses: number; draws: number; streak: number; bestStreak: number; fuses: number }
/** Match telemetry per Rig (local): win rate, Chain-Fuses, rewinds and time-effect usage. */
export interface RigStat { matches: number; wins: number; fuses: number; fuseMatches: number; rewinds: number; stasis: number; detonations: number }
export interface Profile {
  v: 1; handle: string; botName: string; botRig: RigId; cred: number; stats: Stats;
  /** About me: a short tagline and a longer bio, both optional. */
  tagline?: string; about?: string;
  /** Legacy (bots used to be recolourable). Kept so old saves still load. */
  botColor?: string;
  loadouts: SavedLoadout[]; active: string; history: HistoryEntry[]; tutorialDone: boolean; createdAt: number;
  /** Shop entitlements. Free Rigs are implicit; everything else is listed here. */
  owned?: Record<string, number>;
  equipped?: Partial<Record<EquipSlot, string>>;
  missions?: MissionState;
  rigStats?: Partial<Record<RigId, RigStat>>;
  /** Free paint per frame (a PAINTS id). Unset: the equipped Shop skin, if any. */
  paint?: Partial<Record<RigId, string>>;
  /** Pulse Ladder: rank, Clock-Shards, season and hidden MMR. */
  ladder?: LadderState;
  /** Flux-Dust: shared cosmetic upgrade material. */
  dust?: number;
  /** Per-Module finish tier, Sync-Bits, Forks and Mastery. */
  collection?: Collection;
  /** This week's Firewall Breach progress. */
  breach?: BreachState;
  /** Last Battle Hub mode picked, and the last Port Direct lobby. */
  mode?: ModeId;
  port?: PortSetup;
  /** Rig Mastery tracks: Telemetry XP, claimed levels, Live Damage Counter. */
  mastery?: Partial<Record<RigId, RigMastery>>;
  /** Cosmetics unlocked on Mastery tracks (titles, emotes, badges, paints, VFX, ...). */
  unlocks?: string[];
  /** What you show: title, badge, hit VFX, Chain-Fuse stinger, board trim (unlock ids). */
  wear?: { title?: string; badge?: string; hitFx?: string; stinger?: string; trim?: string };
  /** Universal Sync-Bits and Fork Reroll Coins. */
  ubits?: number; rerolls?: number;
  /** Extra deck slots from Mastery tracks. */
  slots?: number;
  /** Matches already settled (replay keys), so a reconnect can't pay twice. */
  settled?: string[];
}

export const walletOf = (p: Profile): Wallet => ({ cred: p.cred, owned: p.owned ?? {}, equipped: p.equipped ?? {} });
export const withWallet = (p: Profile, w: Wallet): Profile => ({ ...p, cred: w.cred, owned: w.owned, equipped: w.equipped });
export const rigsOf = (p: Profile) => unlockedRigs(walletOf(p));
/** Everything cosmetic for a frame: a free paint wins over the equipped Shop skin. */
export function looksFor(p: Profile, rig: RigId): Looks {
  const l = looksOf(walletOf(p), rig);
  const pt = paintById(p.paint?.[rig]);
  // A Mastery paint only counts while it is unlocked and fits this frame.
  const paint = pt && (!pt.unlock || (p.unlocks?.includes(pt.unlock) && (!pt.rigs || pt.rigs.includes(rig)))) ? pt : undefined;
  const w = p.wear ?? {};
  const base = paint ? { ...l, skin: paint.filter || undefined, aura: paint.aura } : l;
  return { ...base, title: w.title, badge: w.badge, hitFx: w.hitFx, stinger: w.stinger, trim: w.trim };
}
export const maxLoadouts = (p: Profile) => MAX_LOADOUTS + (p.owned?.['deck-slot'] ?? 0) + (p.slots ?? 0);

export const MAX_LOADOUTS = 5;
export const TAGLINE_MAX = 60;
export const ABOUT_MAX = 280;
export const REPLAYS_KEPT = 10;

const uid = () => Math.random().toString(36).slice(2, 9);

export function newProfile(handle: string, botName: string, rig: RigId, tagline = ''): Profile {
  const a: SavedLoadout = { id: uid(), name: 'Striker starter', rig: 'striker', neutrals: PRESETS.striker };
  const b: SavedLoadout = { id: uid(), name: 'Aegis starter', rig: 'aegis', neutrals: PRESETS.aegis };
  let cred = 100;
  try { const old = localStorage.getItem('cybergrid.cred'); if (old) cred = Number(JSON.parse(old)) || 100; } catch { /* no storage */ }
  return {
    v: 1, handle, botName, botRig: rig, tagline, about: '', cred,
    stats: { matches: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0, fuses: 0 },
    loadouts: [a, b], active: rig === 'striker' ? a.id : b.id, history: [], tutorialDone: false, createdAt: Date.now(),
  };
}

export const newLoadoutId = uid;

/** countMissions: false for Port Direct practice, which never advances missions. */
export function recordMatch(p: Profile, h: HistoryEntry, sum?: MatchSummary, now = new Date(), countMissions = true): Profile {
  const st = { ...p.stats, matches: p.stats.matches + 1, fuses: p.stats.fuses + h.fuses };
  if (h.outcome === 'win') { st.wins++; st.streak = Math.max(1, st.streak + 1); }
  else if (h.outcome === 'loss') { st.losses++; st.streak = Math.min(-1, st.streak - 1); }
  else { st.draws++; st.streak = 0; }
  st.bestStreak = Math.max(st.bestStreak, st.streak);
  const history = [h, ...p.history].slice(0, 30).map((x, i) => (i < REPLAYS_KEPT || !x.replay ? x : { ...x, replay: undefined }));
  const rigStats = { ...(p.rigStats ?? {}) };
  if (sum) {
    const r = rigStats[sum.rig] ?? { matches: 0, wins: 0, fuses: 0, fuseMatches: 0, rewinds: 0, stasis: 0, detonations: 0 };
    rigStats[sum.rig] = {
      matches: r.matches + 1, wins: r.wins + (sum.won ? 1 : 0), fuses: r.fuses + sum.fuses, fuseMatches: r.fuseMatches + (sum.fuses ? 1 : 0),
      rewinds: r.rewinds + (sum.rewound ? 1 : 0), stasis: r.stasis + sum.stasis, detonations: r.detonations + sum.detonations,
    };
  }
  const missions = sum && countMissions ? applyMatch(p.missions, sum, now, rigsOf(p)) : p.missions;
  return { ...p, cred: Math.max(0, p.cred + h.cred), stats: st, rigStats, missions, history: JSON.parse(JSON.stringify(history)) };
}

// ── Link to storage ──
export type LinkMode = 'cloud' | 'guest';
export type LinkStatus = 'linking' | 'ready' | 'new' | 'error';

type Snap = { exists: boolean; data(): unknown; metadata?: { fromCache?: boolean } };
type DocRef = { set(v: unknown): Promise<void>; onSnapshot(cb: (s: Snap) => void, err?: (e: unknown) => void): () => void; delete(): Promise<void> };
type Db = { doc(path: string): DocRef };
type User = { id(): Promise<string> };
type Use = (name: string) => Promise<unknown>;

const LOCAL_KEY = 'cybergrid.profile';
const readLocal = (): Profile | null => { try { const v = localStorage.getItem(LOCAL_KEY); return v ? JSON.parse(v) : null; } catch { return null; } };
const writeLocal = (p: Profile | null) => { try { p ? localStorage.setItem(LOCAL_KEY, JSON.stringify(p)) : localStorage.removeItem(LOCAL_KEY); } catch { /* no storage */ } };
const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

export function useProfile() {
  const [mode, setMode] = useState<LinkMode>('guest');
  const [status, setStatus] = useState<LinkStatus>('linking');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);
  /** Whether a Claude account answered: then the start screen can offer it. */
  const [cloudAvailable, setCloudAvailable] = useState(false);
  const [nonce, setNonce] = useState(0);
  const ref = useRef<DocRef | null>(null);
  const writing = useRef(false);
  const queued = useRef<Profile | null | undefined>(undefined);

  const goGuest = useCallback(() => {
    ref.current = null;
    setMode('guest');
    const p = readLocal();
    setProfile(p);
    setStatus(p ? 'ready' : 'new');
  }, []);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      const use = (globalThis as unknown as { claude?: { use?: Use } }).claude?.use;
      if (!use) return goGuest();
      const db = (await withTimeout(use('db'), 9000)) as Db | null;
      const user = db ? ((await withTimeout(use('user'), 5000)) as User | null) : null;
      const id = user ? await withTimeout(user.id(), 5000) : null;
      if (cancelled) return;
      if (!db || !id) return goGuest(); // signed out, or capability unavailable
      setCloudAvailable(true);
      setMode('cloud');
      setStatus('linking');
      const doc = db.doc(`data/users/${id}/profile`);
      ref.current = doc;
      const timer = setTimeout(() => !cancelled && setStatus((s) => (s === 'linking' ? 'error' : s)), 10000);
      unsub = doc.onSnapshot((snap) => {
        if (ref.current !== doc) return; // switched to guest
        if (writing.current) return; // our own write is in flight; keep local state
        if (snap.exists) { clearTimeout(timer); setProfile(snap.data() as Profile); setStatus('ready'); }
        else if (!snap.metadata?.fromCache) { clearTimeout(timer); setProfile(null); setStatus('new'); }
      }, () => { clearTimeout(timer); setStatus('error'); });
    })();
    return () => { cancelled = true; unsub?.(); };
  }, [goGuest, nonce]);

  /** Switch back from guest to the signed-in account. */
  const goCloud = useCallback(() => { setStatus('linking'); setNonce((n) => n + 1); }, []);

  const flush = useCallback(async () => {
    if (writing.current || queued.current === undefined || !ref.current) return;
    writing.current = true; setSaving(true);
    while (queued.current !== undefined) {
      const next = queued.current;
      queued.current = undefined;
      try { if (next) await ref.current.set(next); else await ref.current.delete(); }
      catch { setStatus('error'); break; }
    }
    writing.current = false; setSaving(false);
  }, []);

  /** Save a profile (or null to delete it). One write at a time; latest wins. */
  const save = useCallback((p: Profile | null) => {
    setProfile(p);
    setStatus(p ? 'ready' : 'new');
    if (mode === 'guest' || !ref.current) { writeLocal(p); return; }
    queued.current = p;
    void flush();
  }, [mode, flush]);

  return { mode, status, profile, save, saving, goGuest, goCloud, cloudAvailable };
}
