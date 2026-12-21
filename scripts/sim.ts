// Headless AI-vs-AI balance simulator:  npm run sim -- 400
import { chooseMoves, createMatch, PRESETS, resolveTurn, TILES, type RigId } from '../src/engine';

const N = Number(process.argv[2] ?? 300);
const pairs: [RigId, RigId][] = [['striker', 'aegis'], ['aegis', 'striker'], ['striker', 'striker'], ['aegis', 'aegis']];
let fuses = 0, fullAtT5 = 0, openAtT5 = 0, collisions = 0, matches = 0;
const wins: Record<string, number> = { striker: 0, aegis: 0, draw: 0 };
const margins: number[] = [];
for (let i = 0; i < N; i++) {
  const [r1, r2] = pairs[i % pairs.length];
  let s = createMatch(1000 + i, { rig: r1, neutrals: PRESETS[r1] }, { rig: r2, neutrals: PRESETS[r2] });
  while (s.phase !== 'ended') {
    if (s.turn === 5) {
      const open = TILES.filter((t) => !s.tiles[t].unit).length;
      openAtT5 += open;
      if (open === 0) fullAtT5++;
    }
    const res = resolveTurn(s, { p1: chooseMoves(s, 'p1', { samples: 60 }), p2: chooseMoves(s, 'p2', { samples: 60 }) }, { frames: false });
    fuses += res.events.filter((e) => e.kind === 'fuse').length;
    collisions += res.events.filter((e) => e.kind === 'collide').length;
    s = res.state;
  }
  matches++;
  const r = s.result!;
  if (r1 !== r2) wins[r.winner === 'draw' ? 'draw' : r.winner === 'p1' ? r1 : r2]++;
  margins.push(Math.abs(r.scores.p1 - r.scores.p2));
}
const mixed = wins.striker + wins.aegis + wins.draw;
console.log(`matches: ${matches}`);
console.log(`STRIKER vs AEGIS (${mixed} games): striker ${wins.striker}, aegis ${wins.aegis}, draw ${wins.draw}`);
console.log(`fuses per match: ${(fuses / matches).toFixed(2)}`);
console.log(`collisions per match: ${(collisions / matches).toFixed(2)}`);
console.log(`board full at start of T5: ${((fullAtT5 / matches) * 100).toFixed(0)}%, avg open tiles at T5: ${(openAtT5 / matches).toFixed(2)}`);
margins.sort((a, b) => a - b);
console.log(`median final margin: ${margins[Math.floor(margins.length / 2)]}`);
