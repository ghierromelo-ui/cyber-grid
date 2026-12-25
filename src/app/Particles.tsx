// ─── Particle bursts driven by a JSON emitter config (assets/cosmetics/particles) ──
// DOM particles animated by CSS custom properties: cheap, no canvas per tile,
// and deterministic for a given seed (replays look the same every time).
import type { CSSProperties } from 'react';
import type { SparkConfig } from './cosmetics';

/** Small seeded PRNG (mulberry32). */
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const lerp = (r: [number, number], t: number) => r[0] + (r[1] - r[0]) * t;

/** Jagged lightning arc from the centre outwards, as an SVG polyline in a 100×100 box. */
function arcPoints(rand: () => number, angle: number) {
  const pts: string[] = ['50,50'];
  const len = 34 + rand() * 14;
  for (let i = 1; i <= 5; i++) {
    const d = (len * i) / 5, j = (rand() - 0.5) * 12;
    const x = 50 + Math.cos(angle) * d - Math.sin(angle) * j, y = 50 + Math.sin(angle) * d + Math.cos(angle) * j;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

export function SparkBurst({ cfg, seed, className = '' }: { cfg: SparkConfig; seed: number; className?: string }) {
  const rand = rng(seed);
  const sparks = Array.from({ length: cfg.sparks }, (_, i) => {
    const a = ((rand() * cfg.spreadDeg - cfg.spreadDeg / 2) * Math.PI) / 180;
    const v = lerp(cfg.speed, rand()), t = cfg.lifeMs / 1000;
    // Ballistic end point: v·t outwards plus gravity drop ½·g·t².
    const dx = Math.cos(a) * v * t, dy = Math.sin(a) * v * t + 0.5 * cfg.gravity * t * t;
    const style = {
      '--dx': `${dx.toFixed(1)}px`, '--dy': `${dy.toFixed(1)}px`, '--s': `${lerp(cfg.size, rand()).toFixed(1)}px`,
      '--c': cfg.colors[i % cfg.colors.length], '--life': `${cfg.lifeMs}ms`, '--d': `${Math.round(rand() * 90)}ms`,
    } as CSSProperties;
    return <i key={i} className="spk" style={style} />;
  });
  const arcs = Array.from({ length: cfg.arcs }, (_, i) => arcPoints(rand, ((i / cfg.arcs) * 360 + rand() * 50) * (Math.PI / 180)));
  return (
    <span className={`sparkburst ${className}`} aria-hidden="true" style={{ ['--life' as string]: `${cfg.lifeMs}ms` }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        {arcs.map((p, i) => (
          <g key={i} style={{ animationDelay: `${i * 70}ms` }} className="sarc">
            <polyline points={p} stroke={cfg.arcGlow} strokeWidth={5} opacity={0.45} />
            <polyline points={p} stroke={cfg.arcColor} strokeWidth={2.2} />
            <polyline points={p} stroke="#fff" strokeWidth={0.8} />
          </g>
        ))}
      </svg>
      {sparks}
    </span>
  );
}
