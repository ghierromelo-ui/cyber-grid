// ─── Balance simulation ───────────────────────────────────────────────────────
//   npm run balance                 → 10,080 meta + 7,200 random matches over all cores, writes docs/balance-report.md
//   npm run balance -- --quick      → 1,440 matches (fast check while tuning)
//
// Two populations, every non-mirror Rig pairing, both seats:
//  • Archetype: each Rig's recommended deck, AI vs AI (the sampling planner, with
//    Overclock raises and answers), i.e. the "meta".
//  • Random: random legal decks (copy caps respected) played with random legal plans.
// A Rig passes when its win rate (draws count half) sits inside the band.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fuseKey, watchStatus } from '../src/app/fuseWatch';
import { cpus } from 'node:os';
import {
  aiAcceptsOverclock, aiFlush, aiWantsOverclock, answerOverclock, canFlush, canOverclock, canUninstall, chooseTurn, createMatch, flushCard, uninstallCost, unitsOf, fuseDef, isLocked, moduleDef, MODULES,
  neutralSlots, overclock, PRESETS, resolveTurn, RIGS, TILES, validateLoadout,
  type Loadout, type MatchState, type Play, type PlayerId, type RigId, type TileId,
} from '../src/engine';

/** Meta (archetype) is the gate. Random play is a sanity floor: no Rig unplayable on raw card quality. */
const BAND = { archetype: [47, 53], random: [35, 65] } as const;
const RIG_IDS = Object.keys(RIGS) as RigId[];
const ONLY = process.argv.find((x) => x.startsWith('--only='))?.slice(7) as RigId | undefined;
/** --only=<rig>: just that Rig's matchups (quick tuning). */
const PAIRS: [RigId, RigId][] = RIG_IDS.flatMap((a) => RIG_IDS.filter((b) => b !== a).map((b) => [a, b] as [RigId, RigId])).filter((x) => !ONLY || x.includes(ONLY));

// Small deterministic RNG for deck/plan choices (separate from the match RNG).
function rng(seed: number) {
  let t = seed >>> 0;
  return (n: number) => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), t | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61); return Math.floor((((r ^ (r >>> 14)) >>> 0) / 4294967296) * n); };
}

function randomLoadout(rig: RigId, roll: (n: number) => number): Loadout {
  const pool = MODULES.filter((m) => m.rig === null && !m.token);
  for (;;) {
    const picks: string[] = [];
    while (picks.length < neutralSlots(rig)) {
      const m = pool[roll(pool.length)];
      if (picks.filter((x) => x === m.id).length < m.copyCap) picks.push(m.id);
    }
    const l = { rig, neutrals: picks };
    if (!validateLoadout(l)) return l;
  }
}

function randomPlan(s: MatchState, p: PlayerId, roll: (n: number) => number, purge: TileId | null): Play[] {
  const hand = s.players[p].hand.slice();
  const open = TILES.filter((t) => (t === purge || !s.tiles[t].unit) && !isLocked(s, t));
  let bw = s.players[p].bandwidth - (purge != null ? uninstallCost(s, p) : 0);
  const plan: Play[] = [];
  for (let i = hand.length - 1; i > 0; i--) { const j = roll(i + 1); [hand[i], hand[j]] = [hand[j], hand[i]]; }
  for (const c of hand) {
    const cost = moduleDef(c.defId).cost;
    if (cost > bw || !open.length || roll(10) < 2) continue;
    plan.push({ cardUid: c.uid, tile: open.splice(roll(open.length), 1)[0] });
    bw -= cost;
  }
  return plan;
}

interface Row { mode: 'archetype' | 'random'; r1: RigId; r2: RigId; winner: 'p1' | 'p2' | 'draw'; margin: number; stakes: number;
  fuses: [number, number]; rewinds: [number, number]; stasis: [number, number]; detonations: [number, number]; fused: [string[], string[]];
  flush: [number, number]; uninstall: [number, number]; scrap: [number, number] }

function play(mode: Row['mode'], r1: RigId, r2: RigId, seed: number): Row {
  const roll = rng(seed * 7919 + 13);
  const l1 = mode === 'archetype' ? { rig: r1, neutrals: PRESETS[r1] } : randomLoadout(r1, roll);
  const l2 = mode === 'archetype' ? { rig: r2, neutrals: PRESETS[r2] } : randomLoadout(r2, roll);
  let s = createMatch(seed, l1, l2);
  while (s.phase !== 'ended') {
    if (mode === 'archetype') {
      for (const p of ['p1', 'p2'] as PlayerId[]) {
        if (s.phase === 'planning' && canOverclock(s, p) && aiWantsOverclock(s, p, seed + s.turn)) {
          s = overclock(s, p);
          s = answerOverclock(s, aiAcceptsOverclock(s, p === 'p1' ? 'p2' : 'p1'));
        }
      }
      if (s.phase === 'ended') break;
      for (const p of ['p1', 'p2'] as PlayerId[]) { const f = aiFlush(s, p); if (f) s = flushCard(s, p, f); }
      const a1 = chooseTurn(s, 'p1', { samples: SAMPLES, seed: seed * 31 + s.turn }), a2 = chooseTurn(s, 'p2', { samples: SAMPLES, seed: seed * 37 + s.turn });
      s = resolveTurn(s, { p1: a1.plays, p2: a2.plays }, { frames: false, purge: { p1: a1.purge, p2: a2.purge } }).state;
    } else {
      // Random play: a 1-in-4 FLUSH of a random card and a 1-in-6 UNINSTALL of a random own Module, when legal.
      const purge: Record<PlayerId, TileId | null> = { p1: null, p2: null };
      for (const p of ['p1', 'p2'] as PlayerId[]) {
        const h = s.players[p].hand;
        if (h.length && roll(4) === 0) { const c = h[roll(h.length)]; if (!canFlush(s, p, c.uid)) s = flushCard(s, p, c.uid); }
        const mine = unitsOf(s, p).filter((u) => !canUninstall(s, p, u.tile));
        if (mine.length && roll(6) === 0) { const u = mine[roll(mine.length)]; if (uninstallCost(s, p) <= s.players[p].bandwidth) purge[p] = u.tile; }
      }
      s = resolveTurn(s, { p1: randomPlan(s, 'p1', roll, purge.p1), p2: randomPlan(s, 'p2', roll, purge.p2) }, { frames: false, purge }).state;
    }
  }
  const r = s.result!, t = s.telemetry!;
  const pair = (x: Record<PlayerId, number>): [number, number] => [x.p1, x.p2];
  return { mode, r1, r2, winner: r.winner, margin: Math.abs(r.scores.p1 - r.scores.p2), stakes: r.stakes,
    fuses: pair(t.fuses), rewinds: pair(t.rewinds), stasis: pair(t.stasis), detonations: pair(t.detonations), fused: [[...new Set(t.fused?.p1 ?? [])], [...new Set(t.fused?.p2 ?? [])]],
    flush: pair(t.flush ?? { p1: 0, p2: 0 }), uninstall: pair(t.uninstall ?? { p1: 0, p2: 0 }), scrap: pair(t.scrapConsumed ?? { p1: 0, p2: 0 }) };
}

/** The matches of one shard: an even slice of the full schedule. */
function schedule(perPair: { archetype: number; random: number }) {
  const jobs: { mode: Row['mode']; r1: RigId; r2: RigId; seed: number }[] = [];
  for (const mode of ['archetype', 'random'] as const) {
    for (const [r1, r2] of PAIRS) for (let i = 0; i < perPair[mode]; i++) jobs.push({ mode, r1, r2, seed: 10_000 + SEED * 7_777_777 + i * 101 + (mode === 'random' ? 5_000_000 : 0) });
  }
  return jobs;
}

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const flag = (name: string, d: number) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d);
const SAMPLES = flag('samples', 24);
const SEED = flag('seed', 0);
const perPair = quick ? { archetype: 60, random: 60 } : { archetype: flag('arch', 840), random: flag('random', 600) };
const shardArg = args.find((a) => a.startsWith('--shard='));

if (shardArg) {
  const [i, k] = shardArg.slice(8).split('/').map(Number);
  const rows = schedule(perPair).filter((_, j) => j % k === i).map((j) => play(j.mode, j.r1, j.r2, j.seed));
  process.stdout.write(JSON.stringify(rows));
} else {
  const k = Math.max(1, cpus().length);
  const t0 = Date.now();
  const parts = await Promise.all(Array.from({ length: k }, (_, i) => new Promise<Row[]>((res, rej) => {
    const ch = spawn(process.execPath, ['node_modules/vite-node/vite-node.mjs', 'scripts/balance.ts', `--shard=${i}/${k}`, ...args.filter((a) => !a.startsWith('--shard'))], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    ch.stdout.on('data', (d) => (out += d));
    ch.on('close', (code) => (code === 0 ? res(JSON.parse(out)) : rej(new Error(`shard ${i} exited ${code}`))));
  })));
  const rows = parts.flat();
  const report = summarise(rows, (Date.now() - t0) / 1000);
  console.log(report.text);
  if (!quick && !args.some((a) => /^--(samples|seed|arch|random|only)=/.test(a))) {
    mkdirSync('docs', { recursive: true });
    writeFileSync('docs/balance-report.md', report.text + '\n');
  }
  process.exit(report.ok ? 0 : 1);
}

function summarise(rows: Row[], secs: number) {
  const lines: string[] = [];
  let ok = true;
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  lines.push(`# Cyber-Grid balance report`, '', `${rows.length.toLocaleString('en')} matches in ${secs.toFixed(0)}s. Draws count as half a win. Mirror matches are excluded.`, '');
  for (const mode of ['archetype', 'random'] as const) {
    const rs = rows.filter((r) => r.mode === mode);
    const [lo, hi] = BAND[mode];
    lines.push(`## ${mode === 'archetype' ? 'Archetype meta (recommended decks, AI vs AI)' : 'Random decks, random legal play'}`, '', `${rs.length.toLocaleString('en')} matches. Target band: ${lo}-${hi}%.`, '');
    lines.push('| Rig | Win rate | Fuses / match | Fuse matches | Rewinds / match | Stasis / match | Detonations / match | FLUSH / match | UNINSTALL / match | Scrap Charges spent / match | Band |', '|---|---|---|---|---|---|---|---|---|---|---|');
    for (const rig of RIG_IDS) {
      let games = 0, score = 0, fuses = 0, fuseGames = 0, rewinds = 0, stasis = 0, det = 0, fl = 0, un = 0, sc = 0;
      for (const r of rs) {
        for (const [side, i] of [['p1', 0], ['p2', 1]] as const) {
          if ((side === 'p1' ? r.r1 : r.r2) !== rig) continue;
          games++;
          score += r.winner === side ? 1 : r.winner === 'draw' ? 0.5 : 0;
          fuses += r.fuses[i]; fuseGames += r.fuses[i] ? 1 : 0; rewinds += r.rewinds[i]; stasis += r.stasis[i]; det += r.detonations[i];
          fl += r.flush[i]; un += r.uninstall[i]; sc += r.scrap[i];
        }
      }
      const wr = score / games;
      const pass = wr * 100 >= lo && wr * 100 <= hi;
      ok &&= pass;
      lines.push(`| ${RIGS[rig].name} | ${pct(wr)} | ${(fuses / games).toFixed(2)} | ${pct(fuseGames / games)} | ${(rewinds / games).toFixed(2)} | ${(stasis / games).toFixed(2)} | ${(det / games).toFixed(2)} | ${(fl / games).toFixed(2)} | ${(un / games).toFixed(2)} | ${(sc / games).toFixed(2)} | ${pass ? 'pass' : 'OUT'} |`);
    }
    lines.push('', '| Matchup (row vs column) | ' + RIG_IDS.map((r) => RIGS[r].name).join(' | ') + ' |', '|---|' + RIG_IDS.map(() => '---').join('|') + '|');
    for (const a of RIG_IDS) {
      const cells = RIG_IDS.map((b) => {
        if (a === b) return '·';
        let g = 0, sc = 0;
        for (const r of rs) {
          if (r.r1 === a && r.r2 === b) { g++; sc += r.winner === 'p1' ? 1 : r.winner === 'draw' ? 0.5 : 0; }
          if (r.r2 === a && r.r1 === b) { g++; sc += r.winner === 'p2' ? 1 : r.winner === 'draw' ? 0.5 : 0; }
        }
        return pct(sc / g);
      });
      lines.push(`| ${RIGS[a].name} | ${cells.join(' | ')} |`);
    }
    const p1 = rs.reduce((x, r) => x + (r.winner === 'p1' ? 1 : r.winner === 'draw' ? 0.5 : 0), 0) / rs.length;
    const draws = rs.filter((r) => r.winner === 'draw').length / rs.length;
    const margins = rs.map((r) => r.margin).sort((x, y) => x - y);
    lines.push('', `Seat check: p1 wins ${pct(p1)}. Draws ${pct(draws)}. Median final margin ${margins[Math.floor(margins.length / 2)]} Power.`, '');
  }
  // Fuse watch: win rate of the matches each fused card lands in (recommended decks).
  const arch = rows.filter((r) => r.mode === 'archetype');
  const fs: Record<string, { n: number; won: number }> = {};
  for (const r of arch) [r.r1, r.r2].forEach((rig, i) => r.fused[i].forEach((f) => {
    const k = fuseKey(rig, f); fs[k] ??= { n: 0, won: 0 }; fs[k].n++; if (r.winner === (i ? 'p2' : 'p1')) fs[k].won++;
  }));
  lines.push('## Fuse watch (recommended decks)', '', 'Win rate of the matches each fused card lands in.', '', '| Rig | Fuse | Lands in | Win rate when landed |', '|---|---|---|---|');
  for (const [k, v] of Object.entries(fs).sort()) {
    const [rig, f] = k.split(':') as [RigId, string];
    const games = arch.filter((r) => r.r1 === rig || r.r2 === rig).length;
    lines.push(`| ${RIGS[rig].name} | ${fuseDef(f).name} | ${pct(v.n / games)} | ${pct(v.won / v.n)} |`);
  }
  for (const w of watchStatus(fs, 30)) { if (w.flag) ok = false; lines.push('', `Watch: ${RIGS[w.rig].name} ${fuseDef(w.fuse).name} wins ${w.rate === null ? 'n/a' : pct(w.rate)} when landed (${w.n} matches). Limit ${pct(w.limit)}: ${w.flag ? 'OVER, needs a look' : 'ok'}.`); }
  lines.push('');
  lines.push(ok ? 'Result: every Rig is inside its band.' : 'Result: at least one Rig is OUTSIDE its band, or a watched fuse is over its limit.');
  return { ok, text: lines.join('\n') };
}
