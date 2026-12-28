import { fuseDef, hiddenFrom, inStasis, isFuseId, isIndestructible, isQuick, isUndebuffable, moduleDef, power, printedPower, unitName, type MatchState, type Unit } from '../engine';
import { CardBack, DEFAULT_BACK } from './CardBack';
import { CardPic, FullPic, Glyph, hasCardArt, hasFullArt } from './Art';
import { TickNum } from './TickNum';

export function CardFace({ defId, className = '' }: { defId: string; className?: string }) {
  const d = moduleDef(defId);
  if (hasFullArt(defId)) return (
    <>
      <span className={`art full ${className}`}><FullPic id={defId} sizes="(max-width: 600px) 120px, 180px" /></span>
      <span className="cost" aria-label={`Cost ${d.cost}`}>{d.cost}</span>
      {d.fusePiece && <span className="chain" title="Chain-Fuse piece"><Glyph id="i-chain" size={14} /></span>}
      <span className="cname sr-only">{d.name}</span>
      <span className="pow" aria-label={`Power ${d.power}`}>{d.power}</span>
    </>
  );
  return (
    <>
      <span className="cost" aria-label={`Cost ${d.cost}`}>{d.cost}</span>
      {d.fusePiece && <span className="chain" title="Chain-Fuse piece"><Glyph id="i-chain" size={14} /></span>}
      <span className={`art ${hasCardArt(defId) ? 'pic' : ''} ${className}`}><CardPic id={defId} size={30} /></span>
      <span className="cname">{d.name}</span>
      <span className="pow" aria-label={`Power ${d.power}`}>{d.power}</span>
    </>
  );
}

/** The screen always shows its own player as p1: a face-down Rival card (Overclock-Decoy) shows only its back. */
export function UnitFace({ s, u, hold, back }: { s: MatchState; u: Unit; hold?: number; back?: string }) {
  if (hiddenFrom(u, 'p1')) {
    return (
      <>
        <span className="uglyph facedown-u"><CardBack id={back ?? DEFAULT_BACK} className="tiny" /></span>
        <span className="uname">Face-down</span>
        <span className="upow">?</span>
      </>
    );
  }
  const p = hold ?? power(s, u);
  const base = printedPower(u);
  const shielded = isIndestructible(s, u) || isUndebuffable(s, u);
  const disabled = u.ongoingDisabled;
  const stasis = inStasis(s, u);
  // Afterimages are drawn on their tile by the board (they are not cards), so only a card's own timer shows here.
  const timer = (s.queue ?? []).find((q) => q.unit === u.uid);
  const quick = u.kind === 'module' && isQuick(s, u);
  return (
    <>
      <span className={`uglyph ${hasCardArt(u.defId) ? 'pic' : ''}`}><CardPic id={u.defId} size={26} /></span>
      <span className="uname">{unitName(u)}</span>
      <span className={`upow ${p > base ? 'up' : p < base ? 'down' : ''}`}><TickNum v={Math.max(0, p)} /></span>
      <span className="badges">
        {shielded && <span title="Protected"><Glyph id="i-shield" size={14} /></span>}
        {disabled && <span title="Ongoing effect disabled"><Glyph id="i-off" size={14} /></span>}
        {stasis && <span className="b-stasis" title={`Stasis until the end of turn ${u.stasisUntil}`}><Glyph id="i-stasis" size={14} /></span>}
        {(u.echoed || u.echoOf) && <span className="b-echo" title={u.echoOf ? `Echo of ${moduleDef(u.echoOf).name}` : 'Echoed: cannot Chain-Fuse'}><Glyph id="i-echo" size={14} /></span>}
        {quick && <span className="b-quick" title="Quick: its On-Reveal goes first"><Glyph id="i-quick" size={14} /></span>}
        {!!u.shield && <span className="b-shieldcap" title={`${u.shield} Shield${u.shield > 1 ? 's' : ''}: blocks the next enemy debuff or Stasis`}>⛨{u.shield > 1 ? u.shield : ''}</span>}
        {u.faceDown && <span className="b-trap" title="Face-down to the Rival: an armed trap">◐</span>}
      </span>
      {timer && <span className={`timer-badge ${timer.ticks <= 1 ? 'hot' : ''}`} title={`${timer.kind === 'mine' ? 'Detonates' : 'Afterimage strikes'} in ${timer.ticks} tick${timer.ticks > 1 ? 's' : ''}`}>⧗{timer.ticks}</span>}
      {u.kind === 'fuse' && <span className="fusetag">FUSE</span>}
    </>
  );
}

export function describeDef(defId: string) {
  if (isFuseId(defId)) {
    const f = fuseDef(defId);
    return { name: f.name, cost: null as number | null, power: f.power, text: f.text, extra: `Fuse of ${f.pieces.map((x) => moduleDef(x).name).join(' + ')}` };
  }
  const d = moduleDef(defId);
  const timing = d.timing === 'quick' ? 'Quick' : d.timing === 'delayed' ? 'Delayed' : '';
  return { name: d.name, cost: d.cost as number | null, power: d.power, text: d.text, extra: [d.fusePiece ? 'Chain-Fuse piece' : '', timing].filter(Boolean).join(' · ') };
}
