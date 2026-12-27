// ─── Battle preferences: playback speed and turn recaps ─────────────────────
// Saved in this browser, shared by the in-match menu and Profile › Settings.
import { useSyncExternalStore } from 'react';

/** How long each action stays on screen: at least 10 s ('normal'), 15 s ('slow'), or until you tap ('step'). Tapping always moves on early. */
export type Speed = 'normal' | 'slow' | 'step';
export interface BattlePrefs { speed: Speed; recaps: boolean }
export const SPEED_NAME: Record<Speed, string> = { normal: '10 s per action', slow: '15 s per action', step: 'Wait for my tap' };
export const SPEEDS: Speed[] = ['normal', 'slow', 'step'];

const KEY = 'cybergrid.battle';
const OLD_SPEED_KEY = 'cybergrid.speed';
const isSpeed = (v: unknown): v is Speed => v === 'slow' || v === 'normal' || v === 'step';

function load(): BattlePrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const old = localStorage.getItem(OLD_SPEED_KEY);
    return { speed: isSpeed(v.speed) ? v.speed : isSpeed(old) ? old : 'normal', recaps: v.recaps !== false };
  } catch { return { speed: 'normal', recaps: true }; }
}

let prefs = load();
const subs = new Set<() => void>();
export const battlePrefs = () => prefs;
export function setBattlePrefs(patch: Partial<BattlePrefs>) {
  prefs = { ...prefs, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export function useBattlePrefs(): BattlePrefs {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, battlePrefs, battlePrefs);
}
