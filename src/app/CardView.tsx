import { fuseDef, isFuseId, isIndestructible, isUndebuffable, moduleDef, power, printedPower, unitName, type MatchState, type Unit } from '../engine';
import { CardPic, Glyph, hasCardArt } from './Art';

export function CardFace({ defId, className = '' }: { defId: string; className?: string }) {
  const d = moduleDef(defId);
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

export function UnitFace({ s, u }: { s: MatchState; u: Unit }) {
  const p = power(s, u);
  const base = printedPower(u);
  const shielded = isIndestructible(s, u) || isUndebuffable(s, u);
  const disabled = u.ongoingDisabled;
  return (
    <>
      <span className={`uglyph ${hasCardArt(u.defId) ? 'pic' : ''}`}><CardPic id={u.defId} size={26} /></span>
      <span className="uname">{unitName(u)}</span>
      <span className={`upow ${p > base ? 'up' : p < base ? 'down' : ''}`}>{Math.max(0, p)}</span>
      <span className="badges">
        {shielded && <span title="Protected"><Glyph id="i-shield" size={14} /></span>}
        {disabled && <span title="Ongoing effect disabled"><Glyph id="i-off" size={14} /></span>}
      </span>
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
  return { name: d.name, cost: d.cost as number | null, power: d.power, text: d.text, extra: d.fusePiece ? 'Chain-Fuse piece' : '' };
}
