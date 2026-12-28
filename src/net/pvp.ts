// ─── Live PvP over Supabase ───────────────────────────────────────────────────
// Matchmaking and the shared action log. Both players run the same engine from
// the match seed; every action goes through the server functions in
// supabase/pvp.sql, which hide a player's locked turn from the Rival until the
// Rival has locked theirs too, and settle the rating only when both players'
// engines report the same result.
import type { Loadout, PlayerId } from '../engine';
import { accountsEnabled, sb, session } from './backend';

export const pvpEnabled = accountsEnabled;
export type PvpKind = 'turn' | 'flush' | 'oc' | 'ans' | 'dc';
export interface PvpAction { seq: number; seat: PlayerId; turn: number; kind: PvpKind; payload: Record<string, unknown> }
export interface PvpMatch {
  id: string; code: string | null; status: 'waiting' | 'active' | 'done' | 'disputed' | 'abandoned'; ranked: boolean; seed: number;
  p1: string; p2: string | null; p1_name: string; p2_name: string | null; p1_loadout: Loadout; p2_loadout: Loadout | null;
  p1_rating: number; p2_rating: number | null; p1_seen: string; p2_seen: string | null;
  winner: PlayerId | 'draw' | null; delta: { p1: number; p2: number; p1_rating: number; p2_rating: number } | null;
}
export interface PvpRow { handle: string; rig: string; rating: number; wins: number; losses: number; draws: number; matches: number; best: number }

const lite = (l: Loadout): Loadout => ({ rig: l.rig, neutrals: [...l.neutrals] });
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const c = await sb();
  if (!c) throw new Error('PvP needs an account.');
  const { data, error } = await c.rpc(fn, args);
  if (error) throw new Error(error.message.replace(/^.*?:\s*/, ''));
  return data as T;
}
const real = (m: PvpMatch | null) => (m && m.id ? m : null);

/** The signed-in user's id, or null (guests can't play PvP). */
export async function pvpUser(): Promise<string | null> { return (await session())?.user.id ?? null; }
export const seatOf = (m: PvpMatch, uid: string): PlayerId => (m.p1 === uid ? 'p1' : 'p2');

export const findMatch = async (handle: string, l: Loadout) => real(await rpc<PvpMatch>('pvp_find', { p_handle: handle, p_loadout: lite(l) }));
export const cancelSearch = () => rpc<void>('pvp_cancel');
export const createChallenge = async (handle: string, l: Loadout) => real(await rpc<PvpMatch>('pvp_challenge', { p_handle: handle, p_loadout: lite(l) }));
export const joinChallenge = async (code: string, handle: string, l: Loadout) => real(await rpc<PvpMatch>('pvp_join', { p_code: code, p_handle: handle, p_loadout: lite(l) }));
export const currentMatch = async () => real(await rpc<PvpMatch>('pvp_current'));
export const act = (id: string, kind: PvpKind, turn: number, payload: Record<string, unknown> = {}) =>
  rpc<number | null>('pvp_act', { p_match: id, p_kind: kind, p_turn: turn, p_payload: payload });
export const ping = (id: string) => rpc<void>('pvp_ping', { p_match: id });
export const report = async (id: string, winner: PlayerId | 'draw', scores: Record<PlayerId, number>) =>
  real(await rpc<PvpMatch>('pvp_report', { p_match: id, p_winner: winner, p_scores: scores }));
export const claimForfeit = async (id: string) => real(await rpc<PvpMatch>('pvp_claim', { p_match: id }));

export async function getMatch(id: string): Promise<PvpMatch | null> {
  const c = await sb();
  if (!c) return null;
  const { data } = await c.from('pvp_matches').select('*').eq('id', id).maybeSingle();
  return (data as PvpMatch) ?? null;
}
/** Actions after `after` (seq), oldest first. The Rival's locked turn appears only once yours is in. */
export async function actionsSince(id: string, after: number): Promise<PvpAction[]> {
  const c = await sb();
  if (!c) return [];
  const { data, error } = await c.from('pvp_actions').select('seq,seat,turn,kind,payload').eq('match_id', id).gt('seq', after).order('seq');
  return error || !data ? [] : (data as PvpAction[]);
}
/** Every action visible so far (re-read after locking a turn: the Rival's earlier turn row only now becomes visible). */
export const allActions = (id: string) => actionsSince(id, 0);

/** PvP leaderboard: highest rating first. Empty when accounts are off or the table is unreachable. */
export async function topPvp(limit = 25): Promise<PvpRow[]> {
  const c = await sb();
  if (!c) return [];
  const { data, error } = await c.from('pvp_ratings').select('handle,rig,rating,wins,losses,draws,matches,best').gt('matches', 0)
    .order('rating', { ascending: false }).limit(limit);
  return error || !data ? [] : (data as PvpRow[]);
}
/** Your own PvP standing (null before your first rated match). */
export async function myPvp(): Promise<PvpRow | null> {
  const c = await sb(); const uid = await pvpUser();
  if (!c || !uid) return null;
  const { data } = await c.from('pvp_ratings').select('handle,rig,rating,wins,losses,draws,matches,best').eq('user_id', uid).maybeSingle();
  return (data as PvpRow) ?? null;
}
