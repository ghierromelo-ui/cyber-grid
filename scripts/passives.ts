// ─── Passive audit ────────────────────────────────────────────────────────────
//   npm run passives            → writes docs/passive-audit.md
//   npm run passives -- --n=100 → quicker run
//
// For every Rig, against both other Rigs, in both seats (the bot rival is never a
// mirror), AI vs AI with recommended decks:
//  • Trigger rate: how often each passive clause actually did something.
//  • Impact: the win-rate change when that one clause is switched off, on the
//    same seeds. A clause that never fires or moves nothing is dead text.
//  • Rig stats: how often the hand limit stops a draw, and whether CHRONO-07's
//    Bandwidth floor is spent.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import {
  aiAcceptsOverclock, aiWantsOverclock, answerOverclock, canOverclock, chooseMoves, createMatch, moduleDef, overclock,
  PASSIVE_CLAUSES, powerBreakdown, PRESETS, resolveTurn, RIGS, setPassiveClause, unitsOf,
  type PassiveClause, type PlayerId, type RigId,
} from '../src/engine';

const RIG_IDS = Object.keys(RIGS) as RigId[];
const args = process.argv.slice(2);
const flag = (name: string, d: number) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d);
const N = flag('n', 300); // matches per ordered pairing and condition
const SAMPLES = flag('samples', 16);

interface Row {
  cond: string; r1: RigId; r2: RigId; seed: number; winner: 'p1' | 'p2' | 'draw';
  passive: [Record<string, number>, Record<string, number>];
  boost: [number, number]; // Adrenaline final-turn Power at the final scan
  refundTurn: [number, number]; // turn of STRIKER's first fuse (0: none)
  rewoundWon: boolean; floorSpent: [number, number];
  /** Measured frame stats per side: final Power, synergy Power, debuff Power dealt, Modules lost, debuff Power taken. */
  m: [Metrics, Metrics];
}
interface Metrics { power: number; synergy: number; dealt: number; lost: number; taken: number }

function play(cond: string, r1: RigId, r2: RigId, seed: number): Row {
  for (const r of RIG_IDS) for (const c of PASSIVE_CLAUSES[r]) setPassiveClause(`${r}.${c}` as PassiveClause, `${r}.${c}` !== cond);
  let s = createMatch(seed, { rig: r1, neutrals: PRESETS[r1] }, { rig: r2, neutrals: PRESETS[r2] });
  const refundTurn: [number, number] = [0, 0], floorSpent: [number, number] = [0, 0];
  const m: [Metrics, Metrics] = [{ power: 0, synergy: 0, dealt: 0, lost: 0, taken: 0 }, { power: 0, synergy: 0, dealt: 0, lost: 0, taken: 0 }];
  while (s.phase !== 'ended') {
    for (const p of ['p1', 'p2'] as PlayerId[]) {
      if (s.phase === 'planning' && canOverclock(s, p) && aiWantsOverclock(s, p, seed + s.turn)) {
        s = overclock(s, p);
        s = answerOverclock(s, aiAcceptsOverclock(s, p === 'p1' ? 'p2' : 'p1'));
      }
    }
    if (s.phase === 'ended') break;
    const plans = { p1: chooseMoves(s, 'p1', { samples: SAMPLES, seed: seed * 31 + s.turn }), p2: chooseMoves(s, 'p2', { samples: SAMPLES, seed: seed * 37 + s.turn }) };
    (['p1', 'p2'] as PlayerId[]).forEach((p, i) => {
      const ps = s.players[p];
      const spent = plans[p].reduce((a, pl) => a + moduleDef(ps.hand.find((c) => c.uid === pl.cardUid)!.defId).cost, 0);
      if (ps.bandwidth > s.turn && spent > s.turn - 0 && RIGS[ps.rig].baseBandwidth > s.turn) floorSpent[i]++;
    });
    const turn = s.turn;
    const res = resolveTurn(s, plans, { frames: false });
    for (const e of res.events) {
      if (!e.owner) continue;
      const i = e.owner === 'p1' ? 0 : 1;
      if (e.text.startsWith('Adrenaline Bus')) refundTurn[i] = turn;
      if (e.kind === 'debuff') { const n = Math.abs(Number(/(-\d+)$/.exec(e.text)?.[1] ?? 0)); m[i].taken += n; m[1 - i].dealt += n; }
      if (e.kind === 'stasis') m[1 - i].dealt += 1;
      if (e.kind === 'lock') m[i].dealt += 1; // Cryo freeze: owner is the freezer
      if (e.kind === 'destroy') m[i].lost += 1;
    }
    s = res.state;
  }
  // Power-based clauses are derived at read time: count what they add at the final scan.
  const boost: [number, number] = [0, 0];
  const derived: Record<string, string> = { 'Adrenaline Bus': 'striker.finalBoost', 'Temporal Buffer': 'chrono.timeLink', 'Hardened Kernel': 'aegis.intact' };
  const tp0 = s.telemetry!.passive ?? { p1: {}, p2: {} };
  (['p1', 'p2'] as PlayerId[]).forEach((p, i) => {
    m[i].power = s.result!.scores[p];
    for (const u of unitsOf(s, p)) for (const l of powerBreakdown(s, u).lines) {
      if (l.amount > 0 && !l.label.startsWith('Base') && !u.permMods.some((pm) => pm.source === l.label)) m[i].synergy += l.amount;
      if (l.amount < 0 && l.label.startsWith('Glitch-Mine')) { m[1 - i].dealt += -l.amount; m[i].taken += -l.amount; }
      if (derived[l.label]) boost[i] += l.amount; // the engine counts the trigger itself
    }
  });
  s.telemetry!.passive = tp0;
  const r = s.result!;
  const tp = s.telemetry!.passive ?? { p1: {}, p2: {} };
  return { cond, r1, r2, seed, winner: r.winner, passive: [tp.p1, tp.p2], boost, refundTurn, rewoundWon: !!r.rewound && r.winner === r.rewound, floorSpent, m };
}

const CONDS = ['baseline', ...RIG_IDS.flatMap((r) => PASSIVE_CLAUSES[r].map((c) => `${r}.${c}`))];
function schedule() {
  const jobs: { cond: string; r1: RigId; r2: RigId; seed: number }[] = [];
  for (const cond of CONDS) {
    const owner = cond === 'baseline' ? null : (cond.split('.')[0] as RigId);
    for (const r1 of RIG_IDS) for (const r2 of RIG_IDS) {
      if (r1 === r2 || (owner && r1 !== owner && r2 !== owner)) continue;
      for (let i = 0; i < N; i++) jobs.push({ cond, r1, r2, seed: 50_000 + i * 131 });
    }
  }
  return jobs;
}

const shardArg = args.find((a) => a.startsWith('--shard='));
if (shardArg) {
  const [i, k] = shardArg.slice(8).split('/').map(Number);
  process.stdout.write(JSON.stringify(schedule().filter((_, j) => j % k === i).map((j) => play(j.cond, j.r1, j.r2, j.seed))));
} else {
  const k = Math.max(1, cpus().length), t0 = Date.now();
  const parts = await Promise.all(Array.from({ length: k }, (_, i) => new Promise<Row[]>((res, rej) => {
    const ch = spawn(process.execPath, ['node_modules/vite-node/vite-node.mjs', 'scripts/passives.ts', `--shard=${i}/${k}`, ...args.filter((a) => !a.startsWith('--shard'))], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    ch.stdout.on('data', (d) => (out += d));
    ch.on('close', (code) => (code === 0 ? res(JSON.parse(out)) : rej(new Error(`shard ${i} exited ${code}`))));
  })));
  const text = report(parts.flat(), (Date.now() - t0) / 1000);
  console.log(text);
  if (!args.some((a) => /^--(n|samples)=/.test(a))) { mkdirSync('docs', { recursive: true }); writeFileSync('docs/passive-audit.md', text + '\n'); }
}

function report(rows: Row[], secs: number) {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  /** Per-Rig sides: every (row, side) where that Rig played. */
  const sides = (cond: string, rig: RigId) => rows.filter((r) => r.cond === cond).flatMap((r) =>
    ([0, 1] as const).filter((i) => (i ? r.r2 : r.r1) === rig).map((i) => ({ r, i, win: r.winner === 'draw' ? 0.5 : (r.winner === 'p1') === (i === 0) ? 1 : 0 })));
  const wr = (xs: { win: number }[]) => xs.reduce((a, x) => a + x.win, 0) / Math.max(1, xs.length);
  const L: string[] = ['# Cyber-Grid passive audit', '',
    `${rows.length.toLocaleString('en')} AI-vs-AI matches in ${secs.toFixed(0)}s with recommended decks, every non-mirror pairing, both seats. ` +
    'Fires: share of that Rig\'s matches where the clause did something. Impact: win-rate drop when only that clause is switched off (same seeds).', ''];
  // Frame ratings, measured: average per match for each Rig (baseline condition).
  L.push('## Frame ratings (measured)', '', 'Averages per match. Power: final Grid Power. Defense: Modules lost and debuff Power taken (lower is better). Control: debuff Power and Stasis dealt. Combo: Power from links, auras and passives at the final scan.', '',
    '| Rig | Final Power | Modules lost | Debuff taken | Debuff dealt | Synergy Power |', '|---|---|---|---|---|---|');
  for (const rig of RIG_IDS) {
    const xs = sides('baseline', rig), avg = (f: (q: Metrics) => number) => (xs.reduce((a, x) => a + f(x.r.m[x.i]), 0) / Math.max(1, xs.length)).toFixed(2);
    L.push(`| ${RIGS[rig].name} | ${avg((q) => q.power)} | ${avg((q) => q.lost)} | ${avg((q) => q.taken)} | ${avg((q) => q.dealt)} | ${avg((q) => q.synergy)} |`);
  }
  L.push('');
  for (const rig of RIG_IDS) {
    const base = sides('baseline', rig), b = wr(base);
    L.push(`## ${RIGS[rig].name} · ${RIGS[rig].passiveName}`, '', `Baseline win rate ${pct(b)} over ${base.length} matches.`, '',
      '| Clause | Fires | Times / match | Win rate without it | Impact |', '|---|---|---|---|---|');
    for (const c of PASSIVE_CLAUSES[rig]) {
      const key = `${rig}.${c}`;
      const fired = base.filter((x) => (x.r.passive[x.i][key] ?? 0) > 0).length / Math.max(1, base.length);
      const times = base.reduce((a, x) => a + (x.r.passive[x.i][key] ?? 0), 0) / Math.max(1, base.length);
      const w = wr(sides(key, rig));
      L.push(`| ${c} | ${pct(fired)} | ${times.toFixed(2)} | ${pct(w)} | ${((b - w) * 100 >= 0 ? '+' : '')}${((b - w) * 100).toFixed(1)} pts |`);
    }
    const hl = base.filter((x) => (x.r.passive[x.i]['stat.handLimit'] ?? 0) > 0).length / Math.max(1, base.length);
    L.push('', `Hand limit (global safety rule): stops a draw in ${pct(hl)} of matches. Opening hand ${RIGS[rig].openingHand}.`);
    if (rig === 'striker') {
      const withFuse = base.filter((x) => x.r.refundTurn[x.i] > 0);
      const late = withFuse.filter((x) => x.r.refundTurn[x.i] >= 5).length;
      const boosted = base.filter((x) => x.r.boost[x.i] > 0);
      L.push(`Refund turn: ${['1', '2', '3', '4'].map((tt) => `Turn ${tt}: ${pct(withFuse.filter((x) => x.r.refundTurn[x.i] === Number(tt)).length / Math.max(1, base.length))}`).join(', ')}${late ? ` (final turn: ${late})` : ''}.`,
        `Final-turn boost: in ${pct(boosted.length / Math.max(1, base.length))} of matches, avg +${(boosted.reduce((a, x) => a + x.r.boost[x.i], 0) / Math.max(1, boosted.length)).toFixed(1)} Power when it applies.`);
    }
    if (rig === 'chrono') {
      const rw = base.filter((x) => (x.r.passive[x.i]['chrono.rewind'] ?? 0) > 0);
      const turned = rw.filter((x) => x.r.rewoundWon).length;
      const floor = base.filter((x) => x.r.floorSpent[x.i] > 0).length;
      const tl = base.filter((x) => x.r.boost[x.i] > 0);
      L.push(`Time-link Power at the final scan: in ${pct(tl.length / Math.max(1, base.length))} of matches, avg +${(tl.reduce((a, x) => a + x.r.boost[x.i], 0) / Math.max(1, tl.length)).toFixed(1)}.`,
        `Rewinds that turned a loss into a win: ${turned} of ${rw.length}.`, `Bandwidth floor ${RIGS[rig].baseBandwidth} spent above the turn number: ${pct(floor / Math.max(1, base.length))} of matches.`);
    }
    L.push('');
  }
  return L.join('\n');
}
