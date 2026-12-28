// ─── Battle status HUD: a panel of the frame's face that changes with the fight ───
import { memo } from 'react';
import type { RigId } from '../engine';

/** The seven panel states, in the order they are drawn on the art sheets. */
export const HUD_STATES = ['chaos', 'double', 'synchro', 'normal', 'critical', 'evil', 'panic'] as const;
export type HudState = (typeof HUD_STATES)[number];

/** Player-facing names for each state. */
export const HUD_NAME: Record<HudState, string> = {
  chaos: 'Overdrive', double: 'Twin Core', synchro: 'Sync Link', normal: 'Normal',
  critical: 'Critical', evil: 'Evil', panic: 'Panic',
};

const files = import.meta.glob('./assets/hud/*.webp', { eager: true, import: 'default' }) as Record<string, string>;
export const hudArt = (rig: RigId, s: HudState): string | undefined => files[`./assets/hud/${rig}-${s}.webp`];

export interface HudInput {
  /** Match result for this side, once the match is over. */
  result?: 'win' | 'lose' | 'draw';
  /** What the current battle step does to this side. */
  moment?: 'hit' | 'fuse';
  /** This side's Power minus the other side's. */
  lead: number;
  finalTurn: boolean;
  /** Stakes multiplier (2 or more once Overclock is accepted). */
  stakes: number;
}

/** Which panel to show. The result wins, then the moment on screen, then the standing in the match. */
export function hudState({ result, moment, lead, finalTurn, stakes }: HudInput): HudState {
  if (result) return result === 'win' ? 'evil' : result === 'lose' ? 'panic' : 'normal';
  if (moment === 'hit') return 'critical';
  if (moment === 'fuse') return 'synchro';
  if (finalTurn && Math.abs(lead) <= 3) return 'chaos';
  if (lead <= -5) return 'panic';
  if (lead >= 5) return 'evil';
  if (stakes >= 2) return 'double';
  return 'normal';
}

/** The panel itself. A change of state plays a short glitch-in; `act` pulses it while the bot's card acts. */
export const Hud = memo(function Hud({ rig, state, side, act, label }: { rig: RigId; state: HudState; side: 'p1' | 'p2'; act?: boolean; label: string }) {
  const src = hudArt(rig, state) ?? hudArt(rig, 'normal');
  return (
    <span className={`hud ${side} hud-${state} ${act ? 'act' : ''}`} role="img" aria-label={`${label}: ${HUD_NAME[state]}`}>
      {src && <img key={state} src={src} alt="" draggable={false} />}
      <i className="hud-tag" aria-hidden="true">{HUD_NAME[state]}</i>
    </span>
  );
});
