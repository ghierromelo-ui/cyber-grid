// ─── Cyber-Grid accounts: Supabase sign-in, cloud saves and the leaderboard ──
// Shared by the website (sign-up / sign-in) and the game at /play/ (saves).
// Configured at build time with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
// (see docs/website.md). Without them every call is a no-op and the game
// keeps guest saves on the device.
import type { Session, SupabaseClient } from '@supabase/supabase-js';

const SB_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
export const accountsEnabled = Boolean(SB_URL && KEY);

let client: Promise<SupabaseClient | null> | null = null;
/** The Supabase client, loaded on first use (null when accounts are off). */
export function sb(): Promise<SupabaseClient | null> {
  // The test is written on the raw build constant so builds without accounts drop the library.
  client ??= import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
    ? import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(SB_URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'cybergrid.auth' } }))
    : Promise.resolve(null);
  return client;
}

export async function session(): Promise<Session | null> {
  const c = await sb();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  return data.session;
}

export function onAuth(cb: (s: Session | null) => void): () => void {
  let off = () => {};
  void sb().then((c) => { if (c) off = c.auth.onAuthStateChange((_e, s) => cb(s)).data.subscription.unsubscribe; });
  return () => off();
}

/** Where the site lives relative to the game, for "sign in" links from /play/. */
export const SITE_SIGNIN = '../?signin=1&next=play';
/** Set on the site when a player came from the game to sign in, so they go back to it after. */
export const NEXT_KEY = 'cybergrid.next';
const here = () => `${location.origin}${location.pathname.replace(/play\/?(index\.html)?$/, '')}`;

export type AuthResult = { ok: true; confirm?: boolean } | { ok: false; error: string };
const fail = (e: unknown): AuthResult => ({ ok: false, error: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e) });

export async function signUp(email: string, password: string): Promise<AuthResult> {
  const c = await sb(); if (!c) return { ok: false, error: 'Accounts are not set up on this site yet.' };
  const { data, error } = await c.auth.signUp({ email, password, options: { emailRedirectTo: here() } });
  if (error) return fail(error);
  return { ok: true, confirm: !data.session }; // no session yet: email confirmation is on
}
export async function signIn(email: string, password: string): Promise<AuthResult> {
  const c = await sb(); if (!c) return { ok: false, error: 'Accounts are not set up on this site yet.' };
  const { error } = await c.auth.signInWithPassword({ email, password });
  return error ? fail(error) : { ok: true };
}
export async function signInWith(provider: 'google' | 'discord' | 'apple'): Promise<AuthResult> {
  const c = await sb(); if (!c) return { ok: false, error: 'Accounts are not set up on this site yet.' };
  const { error } = await c.auth.signInWithOAuth({ provider, options: { redirectTo: here() } });
  return error ? fail(error) : { ok: true };
}
/** Social sign-ins switched on in the Supabase project, so the site only offers working buttons. */
export async function socialProviders(): Promise<{ google: boolean; discord: boolean }> {
  const none = { google: false, discord: false };
  if (!accountsEnabled) return none;
  try {
    const r = await fetch(`${SB_URL}/auth/v1/settings`, { headers: { apikey: KEY } });
    if (!r.ok) return none;
    const ext = ((await r.json()) as { external?: Record<string, boolean> }).external ?? {};
    return { google: !!ext.google, discord: !!ext.discord };
  } catch { return none; }
}
export async function resetPassword(email: string): Promise<AuthResult> {
  const c = await sb(); if (!c) return { ok: false, error: 'Accounts are not set up on this site yet.' };
  const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: `${here()}?reset=1` });
  return error ? fail(error) : { ok: true };
}
export async function updatePassword(password: string): Promise<AuthResult> {
  const c = await sb(); if (!c) return { ok: false, error: 'Accounts are not set up on this site yet.' };
  const { error } = await c.auth.updateUser({ password });
  return error ? fail(error) : { ok: true };
}
export async function signOut() { const c = await sb(); await c?.auth.signOut(); }

// ── Cloud save: one row per player in `profiles` (row-level security: own row only) ──
type Snap = { exists: boolean; data(): unknown; metadata?: { fromCache?: boolean } };
export interface CloudDoc { set(v: unknown): Promise<void>; delete(): Promise<void>; onSnapshot(cb: (s: Snap) => void, err?: (e: unknown) => void): () => void }

/** A profile document with the same shape as the Claude artifact database's. */
export function profileDoc(c: SupabaseClient, userId: string): CloudDoc {
  return {
    async set(v) {
      const { error } = await c.from('profiles').upsert({ user_id: userId, data: v, updated_at: new Date().toISOString() });
      if (error) throw error;
      void pushLeaderboard(c, userId, v as LeaderProfile);
    },
    async delete() {
      const { error } = await c.from('profiles').delete().eq('user_id', userId);
      if (error) throw error;
      await c.from('leaderboard').delete().eq('user_id', userId);
    },
    onSnapshot(cb, err) {
      let live = true;
      void c.from('profiles').select('data').eq('user_id', userId).maybeSingle().then(({ data, error }) => {
        if (!live) return;
        if (error) return err?.(error);
        cb({ exists: !!data, data: () => data?.data, metadata: { fromCache: false } });
      });
      return () => { live = false; };
    },
  };
}

// ── Leaderboard: public name, frame and ladder standing (no email, no profile data) ──
interface LeaderProfile { handle: string; botRig: string; stats: { matches: number; wins: number }; ladder?: { rank: number; mmr: number } }
export interface LeaderRow { handle: string; bot_rig: 'striker' | 'aegis' | 'chrono'; rank: number; mmr: number; wins: number; matches: number }

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : lo)));
/** The public row for a profile, kept inside the ranges the database accepts (see supabase/schema.sql). */
export function leaderRow(userId: string, p: LeaderProfile) {
  const handle = p?.handle?.trim().slice(0, 24);
  if (!handle || !['striker', 'aegis', 'chrono'].includes(p.botRig)) return null;
  const matches = clamp(p.stats?.matches ?? 0, 0, 1e9);
  return { user_id: userId, handle, bot_rig: p.botRig, rank: clamp(p.ladder?.rank ?? 1, 1, 100), mmr: clamp(p.ladder?.mmr ?? 1000, 0, 5000),
    wins: clamp(p.stats?.wins ?? 0, 0, matches), matches };
}

let lastBoard = '';
async function pushLeaderboard(c: SupabaseClient, userId: string, p: LeaderProfile) {
  const row = leaderRow(userId, p);
  if (!row) return;
  const key = JSON.stringify(row);
  if (key === lastBoard) return; // nothing new to show
  lastBoard = key;
  await c.from('leaderboard').upsert({ ...row, updated_at: new Date().toISOString() });
}

/** Top players by ladder rank, then MMR. Empty when accounts are off or the table is unreachable. */
export async function topPlayers(limit = 10): Promise<LeaderRow[]> {
  const c = await sb();
  if (!c) return [];
  const { data, error } = await c.from('leaderboard').select('handle,bot_rig,rank,mmr,wins,matches').gt('matches', 0)
    .order('rank', { ascending: false }).order('mmr', { ascending: false }).limit(limit);
  return error || !data ? [] : (data as LeaderRow[]);
}
