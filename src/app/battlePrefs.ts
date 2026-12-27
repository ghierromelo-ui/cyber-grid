// ─── Battle preferences: playback speed and turn recaps ─────────────────────
// Saved in this browser, shared by the in-match menu and Profile › Settings.
import { useSyncExternalStore } from 'react';

/** 'step' plays one step and waits for a tap: nothing moves on until you are ready. */
export type Speed = 'slow' | 'normal' | 'fast' | 'step';
export interface BattlePrefs { speed: Speed; recaps: boolean }
export const SPEED_NAME: Record<Speed, string> = { slow: 'Slow', normal: 'Normal', fast: 'Fast', step: 'Tap to advance' };
export const SPEEDS: Speed[] = ['step', 'slow', 'normal', 'fast'];

const KEY = 'cybergrid.battle';
const OLD_SPEED_KEY = 'cybergrid.speed';
const isSpeed = (v: unknown): v is Speed => v === 'slow' || v === 'normal' || v === 'fast' || v === 'step';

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
