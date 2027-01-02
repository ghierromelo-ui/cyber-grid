// ─── Rig Mastery finishers: a full-screen overlay when your Chain-Fuse lands ──
// Built from shapes (drop, shatter, melt, lance, nova, slash, quake, barrage)
// in the frame's colours, so every frame's finisher is its own without new art.
import type { CSSProperties } from 'react';
import { fuseDef, type RigId } from '../engine';
import { RIG_LOOK, finisherFor } from './masteryRegistry';

/** The finisher overlay. `preview` plays it small and on a loop (Mastery track). */
export function UltFinisher({ rig, delay = 0, preview }: { rig: RigId; delay?: number; preview?: boolean }) {
  const L = RIG_LOOK[rig];
  const it = finisherFor(rig);
  if (!L || !it) return null;
  const style = { '--fa': L.a, '--fb': L.b, '--fd': `${delay}ms` } as CSSProperties;
  return (
    <div className={`ufin ${preview ? 'prev' : ''} ${L.finisher.map((f) => `uf-${f}`).join(' ')}`} style={style} aria-hidden="true">
      {L.finisher.includes('drop') && <i className="uf-drop" />}
      {L.finisher.includes('lance') && <i className="uf-lance" />}
      {(L.finisher.includes('slash') || L.finisher.includes('barrage')) && <><i className="uf-sl" /><i className="uf-sl s2" />{L.finisher.includes('barrage') && <i className="uf-sl s3" />}</>}
      {L.finisher.includes('nova') && <i className="uf-nova" />}
      {(L.finisher.includes('quake') || L.finisher.includes('shatter')) && <i className="uf-crack" />}
      {L.finisher.includes('melt') && <i className="uf-melt" />}
      <b>{fuseDef(it.targetModuleId!).name}</b>
      {!preview && <small>{it.name.replace(/ Finisher$/, '')}</small>}
    </div>
  );
}
