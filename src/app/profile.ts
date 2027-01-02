// ─── Operator profile + saving ────────────────────────────────────────────────
// Signed-in Claude viewers: one private document per person at
//   data/users/<their id>/profile   (private even from the page owner)
// Otherwise: a guest profile in this browser's localStorage.
// Phase 2 swaps this module for real accounts + a public Net-Hub profile.
import { useCallback, useEffect, useRef, useState } from 'react';
import { PRESETS, normalizeNeutrals, type ReplayLog, type RigId } from '../engine';
import type { CredLine, MatchSummary } from './economy';
import { applyMatch, type MissionDef, type MissionState } from './missions';
import { looksOf, unlockedRigs, type EquipSlot, type Looks, type Wallet } from './shop';
import { paintById } from './paints';
import { masterSkin, visorFits } from './cosmetics';
import type { LadderState } from './ladder';
import type { Collection } from './kernel';
import type { BreachState, ModeId, PortSetup } from './modes';
import { accountsEnabled, profileDoc, sb, session, signOut, SITE_SIGNIN, type CloudDoc } from '../net/backend';
import type { RigMastery } from './mastery';

/** Equip slots for Mastery cosmetics. */
export interface Wear {
  title?: string; badge?: string; crest?: string; hitFx?: string; stinger?: string; trim?: string;
  /** Per-Rig layers: visor shader and master chassis skin (the palette is the Rig's paint). */
  rig?: Partial<Record<RigId, RigWear>>;
}
/** What you wear on one frame. Registry Module VFX, passive stinger and Chain-Fuse finisher are per frame. */
export interface RigWear {
  visor?: string; master?: string; /** Hide the Live Damage Counter on Play. */ hideCounter?: boolean;
  vfx?: string; stinger?: string; finisher?: string;
}
/** A Module look preset: the card frame (foil) and the look each Module shows. */
export interface LookPreset { id: string; name: string; foil?: string; looks: Record<string, string> }
export const DEFAULT_MODULE_SLOTS = 1;
export const moduleSlotsOf = (p: Profile) => p.customModuleSlots ?? DEFAULT_MODULE_SLOTS;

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
  loadouts: SavedLoadout[]; active: string; history: HistoryEntry[]; tutorialDone: boolean; /** The one-time tutorial reward was paid. */ tutorialReward?: boolean; createdAt: number;
  /** Shop entitlements. Free Rigs are implicit; everything else is listed here. */
  owned?: Record<string, number>;
  equipped?: Partial<Record<EquipSlot, string>>;
  missions?: MissionState;
  rigStats?: Partial<Record<RigId, RigStat>>;
  /** Free paint per frame (a PAINTS id). Unset: the equipped Shop skin, if any. */
  paint?: Partial<Record<RigId, string>>;
  /** Pulse Ladder: rank, Clock-Shards, season and hidden MMR. */
  ladder?: LadderState;
  /** Flux-Dust: visual refinement currency (with Sync-Bits) that raises Kernel Level. */
  fluxDust?: number;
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
  /** Highest Mastery level per Rig the player has been told about (in-game notifications). */
  seenMastery?: Partial<Record<RigId, number>>;
  /** Fuse watch: matches each Rig's fused card landed in, and how many it won (both seats). */
  fuseStats?: import('./fuseWatch').FuseStats;
  /** Equipped cosmetics (unlock ids). Unset slots show nothing. */
  wear?: Wear;
  /** Wild Sync-Bits: spendable on any Module's upgrade or Fork. */
  syncBitsUniversal?: number;
  /** Reroll the finish or the flare of any Forked look. */
  forkRerollCoins?: number;
  /** Capacity for Module look presets (default 1). */
  customModuleSlots?: number;
  /** Saved Module look presets: card frame + each Module's finish/flare. */
  lookPresets?: LookPreset[];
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
  const has = (id?: string) => !!id && !!p.unlocks?.includes(id);
  // A Mastery palette only counts while it is unlocked and fits this frame.
  const paint = pt && (!pt.unlock || (has(pt.unlock) && (!pt.rigs || pt.rigs.includes(rig)))) ? pt : undefined;
  const w = p.wear ?? {};
  const rw = w.rig?.[rig] ?? {};
  const master = has(rw.master) ? masterSkin(rw.master!) : undefined;
  const base = paint ? { ...l, skin: paint.filter || undefined, palette: paint.palette } : l;
  return {
    ...base,
    // The master chassis replaces the palette and adds its aura.
    ...(master ? { skin: undefined, palette: master.palette, aura: master.aura, finisher: master.finisher } : {}),
    visor: has(rw.visor) && visorFits(rw.visor!, rig) ? rw.visor : undefined,
    title: w.title, badge: w.badge, crest: w.crest, stinger: w.stinger, trim: w.trim,
    // A frame's own Module VFX wins over the shared one; stinger and finisher are per frame.
    hitFx: has(rw.vfx) ? rw.vfx : w.hitFx,
    passiveSfx: has(rw.stinger) ? rw.stinger : undefined,
    ultFx: has(rw.finisher) ? rw.finisher : undefined,
  };
}
export const maxLoadouts = (p: Profile) => MAX_LOADOUTS + (p.owned?.['deck-slot'] ?? 0);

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
export function recordMatch(p: Profile, h: HistoryEntry, sum?: MatchSummary, now = new Date(), countMissions: boolean | ((m: MissionDef) => boolean) = true): Profile {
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
  const missions = sum && countMissions ? applyMatch(p.missions, sum, now, rigsOf(p), typeof countMissions === 'function' ? countMissions : undefined) : p.missions;
  return { ...p, cred: Math.max(0, p.cred + h.cred), stats: st, rigStats, missions, history: JSON.parse(JSON.stringify(history)) };
}

// ── Link to storage ──
export type LinkMode = 'cloud' | 'guest';
export type LinkStatus = 'linking' | 'ready' | 'new' | 'error';

type DocRef = CloudDoc;
type Db = { doc(path: string): DocRef };
type User = { id(): Promise<string> };
type Use = (name: string) => Promise<unknown>;

const LOCAL_KEY = 'cybergrid.profile';

/** Old field and unlock names, from saves made before the Rewards Registry. */
type Legacy = Profile & { dust?: number; ubits?: number; rerolls?: number; slots?: number };
const RENAMED_UNLOCKS: Record<string, string> = {
  'paint.solar-flare-amber': 'visor.solar-flare-amber', 'paint.obsidian-valkyrie': 'palette.obsidian-valkyrie',
  'paint.ascendant-solar-prime': 'master.ascendant-solar-prime', 'badge.apex-striker': 'crest.apex-striker',
};
/** Bring any saved profile up to the current shape. Idempotent. */
export function migrateProfile(raw: Profile): Profile {
  const { dust, ubits, rerolls, slots, ...p } = raw as Legacy;
  const out: Profile = { ...p };
  if (dust !== undefined && out.fluxDust === undefined) out.fluxDust = dust;
  if (ubits !== undefined && out.syncBitsUniversal === undefined) out.syncBitsUniversal = ubits;
  if (rerolls !== undefined && out.forkRerollCoins === undefined) out.forkRerollCoins = rerolls;
  if (slots !== undefined && out.customModuleSlots === undefined) out.customModuleSlots = DEFAULT_MODULE_SLOTS + slots;
  if (out.unlocks?.some((u) => RENAMED_UNLOCKS[u])) out.unlocks = out.unlocks.map((u) => RENAMED_UNLOCKS[u] ?? u);
  if (out.wear?.badge === 'badge.apex-striker') { const { badge: _b, ...w } = out.wear; out.wear = { ...w, crest: 'crest.apex-striker' }; }
  // Visor and master skin used to be paints; move them to their own slots.
  for (const [rig, id] of Object.entries(out.paint ?? {}) as [RigId, string][]) {
    const slot = id === 'solar-flare-amber' ? 'visor' : id === 'ascendant-solar-prime' ? 'master' : null;
    if (!slot) continue;
    const paint = { ...out.paint }; delete paint[rig];
    const unlock = slot === 'visor' ? 'visor.solar-flare-amber' : 'master.ascendant-solar-prime';
    out.paint = paint;
    out.wear = { ...(out.wear ?? {}), rig: { ...(out.wear?.rig ?? {}), [rig]: { ...(out.wear?.rig?.[rig] ?? {}), [slot]: unlock } } };
  }
  // Unrestricted deckbuilding: one copy of each card. Older decks with doubles are cut and refilled from the preset.
  if (out.loadouts?.some((l) => new Set(l.neutrals).size !== l.neutrals.length)) {
    out.loadouts = out.loadouts.map((l) => ({ ...l, neutrals: normalizeNeutrals(l.rig, l.neutrals, PRESETS[l.rig]) }));
  }
  return out;
}
const readLocal = (): Profile | null => { try { const v = localStorage.getItem(LOCAL_KEY); return v ? migrateProfile(JSON.parse(v)) : null; } catch { return null; } };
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
  /** Which account system this copy of the game uses: the Claude artifact, the website, or none. */
  const [provider, setProvider] = useState<'claude' | 'site' | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  /** Guest progress was just copied to a new account. */
  const [moved, setMoved] = useState(false);
  const flushRef = useRef<() => Promise<void>>(async () => {});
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
      if (!use) {
        // On the website: a Cyber-Grid account (Supabase), else a guest save on this device.
        const ss = await withTimeout(session(), 8000);
        const c = ss ? await sb() : null;
        if (cancelled) return;
        setProvider(accountsEnabled ? 'site' : null);
        if (!ss || !c) return goGuest();
        setCloudAvailable(true); setAccount(ss.user.email ?? 'your account');
        setMode('cloud'); setStatus('linking');
        const doc = profileDoc(c, ss.user.id);
        ref.current = doc;
        unsub = doc.onSnapshot((snap) => {
          if (ref.current !== doc || writing.current) return;
          if (snap.exists) { setProfile(migrateProfile(snap.data() as Profile)); setStatus('ready'); return; }
          // First sign-in: bring this device's guest progress onto the account.
          const local = readLocal();
          if (local) { setProfile(local); setStatus('ready'); setMoved(true); queued.current = local; void flushRef.current(); }
          else { setProfile(null); setStatus('new'); }
        }, () => setStatus('error'));
        return;
      }
      setProvider('claude');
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
        if (snap.exists) { clearTimeout(timer); setProfile(migrateProfile(snap.data() as Profile)); setStatus('ready'); }
        else if (!snap.metadata?.fromCache) { clearTimeout(timer); setProfile(null); setStatus('new'); }
      }, () => { clearTimeout(timer); setStatus('error'); });
    })();
    return () => { cancelled = true; unsub?.(); };
  }, [goGuest, nonce]);

  /** Switch back from guest to the signed-in account. */
  const goCloud = useCallback(() => {
    if (provider === 'site' && mode === 'guest' && !account) { location.href = SITE_SIGNIN; return; }
    setStatus('linking'); setNonce((n) => n + 1);
  }, [provider, mode, account]);
  /** Website accounts: sign out and return to the start screen as a guest. */
  const logOut = useCallback(async () => { await signOut(); setAccount(null); setCloudAvailable(false); goGuest(); }, [goGuest]);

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
  flushRef.current = flush;

  /** Save a profile (or null to delete it). One write at a time; latest wins. */
  const save = useCallback((p: Profile | null) => {
    setProfile(p);
    setStatus(p ? 'ready' : 'new');
    if (mode === 'guest' || !ref.current) { writeLocal(p); return; }
    queued.current = p;
    void flush();
  }, [mode, flush]);

  const accountName = provider === 'site' ? 'Cyber-Grid account' : 'Claude account';
  return { mode, status, profile, save, saving, goGuest, goCloud, cloudAvailable, provider, account, accountName, moved, logOut };
}

/** Paid once, the first time a player finishes the tutorial (also on a replay if it was never paid). */
export const TUTORIAL_REWARD = { cred: 200, item: 'emblem-cadet' } as const;
