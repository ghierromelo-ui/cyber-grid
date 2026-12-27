// ─── Payoffs: give every synergy its own moment ─────────────────────────────
// Ongoing effects (Volt-Node's aura, Lance-Blade's "enemy in column", Blade
// links, Hydro reactions…) are not engine events: a card's Power is simply
// recomputed. So when a card lands, its neighbours' boosts used to appear in
// the same instant, unexplained. This splits them out (UI only — the engine,
// replays and scores are untouched): after any step whose frame changes the
// Power of a card it does not name, or gives a card just placed more (or
// less) than its printed Power, a "payoff" step is inserted that shows those
// changes, why they happened and who they favour.
import { opponent, power, powerBreakdown, printedPower, unitName, type GameEvent, type MatchState, type PlayerId, type TileId } from '../engine';

export interface Payoff { tile: TileId; uid: string; owner: PlayerId; name: string; from: number; to: number; why: string }
export type PEvent = GameEvent & { payoff?: Payoff[]; beneficiary?: PlayerId };

const stateAt = (before: MatchState, f: NonNullable<GameEvent['frame']>): MatchState => ({ ...before, units: f.units, tiles: f.tiles });
const sgn = (n: number) => (n > 0 ? '+' : '−') + Math.abs(n);

/** What changed in a card's Power breakdown between two boards, in words. */
function reasons(prev: MatchState | null, next: MatchState, uid: string): string {
  const now = powerBreakdown(next, next.units[uid]).lines.filter((l) => !l.label.startsWith('Base'));
  const was = prev && prev.units[uid] ? powerBreakdown(prev, prev.units[uid]).lines.filter((l) => !l.label.startsWith('Base')) : [];
  const out: string[] = [];
  for (const l of now) { const o = was.find((w) => w.label === l.label); const d = l.amount - (o?.amount ?? 0); if (d) out.push(`${l.label} ${sgn(d)}`); }
  for (const w of was) if (!now.some((l) => l.label === w.label)) out.push(`${w.label} lost ${sgn(-w.amount)}`);
  return out.join(', ');
}

export function withPayoffs(before: MatchState, events: GameEvent[]): PEvent[] {
  const out: PEvent[] = [];
  let prev: MatchState = before;
  for (const ev of events) {
    out.push(ev);
    if (!ev.frame) continue;
    const next = stateAt(before, ev.frame);
    const changes: Payoff[] = [];
    for (const u of Object.values(next.units)) {
      if (u.tile == null) continue;
      const tile = u.tile as TileId;
      const old = prev.units[u.uid];
      const to = Math.max(0, power(next, u));
      let from: number;
      if (old && old.tile === u.tile) {
        if (ev.tiles.includes(tile) && ev.kind !== 'place') continue; // the event itself already shows this one
        from = Math.max(0, power(prev, old));
      } else if (!old && ev.kind === 'place' && ev.tiles.includes(tile)) {
        from = Math.max(0, printedPower(u)); // just landed: printed Power first, then its bonus
      } else continue;
      if (from === to) continue;
      // Permanent mods were already shown by their own event; only ongoing changes count here.
      const why = reasons(old ? prev : null, next, u.uid);
      if (!why) continue;
      changes.push({ tile, uid: u.uid, owner: u.owner, name: unitName(u), from, to, why });
    }
    prev = next;
    if (!changes.length) continue;
    // One payoff step per player it favours (yours first if the step was yours).
    const fav = (c: Payoff): PlayerId => (c.to > c.from ? c.owner : opponent(c.owner));
    const order: PlayerId[] = ev.owner === 'p2' ? ['p2', 'p1'] : ['p1', 'p2'];
    for (const who of order) {
      const list = changes.filter((c) => fav(c) === who);
      if (!list.length) continue;
      const total = list.reduce((a, c) => a + Math.abs(c.to - c.from), 0);
      const one = list.length === 1 ? list[0] : null;
      const whose = (c: Payoff) => (c.owner === 'p1' ? 'your' : "Rival's");
      out.push({
        kind: list.every((c) => c.to > c.from) ? 'buff' : 'debuff',
        text: one ? `Combo! ${one.name} ${sgn(one.to - one.from)}` : `Combo! ${sgn(total)} Power swing`,
        detail: (who === 'p1' ? 'Your combo: ' : "Rival's combo: ") + list.map((c) => `${whose(c)} ${c.name} ${c.from} → ${c.to} (${c.why})`).join('; ') + '.',
        tiles: list.map((c) => c.tile),
        owner: who,
        frame: ev.frame,
        payoff: list,
        beneficiary: who,
      });
    }
  }
  return out;
}
