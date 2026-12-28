import { createRoot } from 'react-dom/client';
import { App, type Saved } from './app/App';
import './app/styles.css';
import './app/arena.css';

type Hot = { ready?: (fn: (d: Partial<Saved>) => void) => void; data?: Partial<Saved> };
const hot = (globalThis as unknown as { claude?: { hot?: Hot } }).claude?.hot;

// Loading screen (play/index.html): keep the spinning logo up for at least one
// full turn so it never just flickers, then fade it out over the game.
const BOOT_MIN_MS = 1800;
function hideBoot() {
  const el = document.getElementById('boot');
  if (!el) return;
  setTimeout(() => {
    el.classList.add('done');
    setTimeout(() => el.remove(), 500);
  }, Math.max(0, BOOT_MIN_MS - performance.now()));
}

function start(saved: Partial<Saved> = {}) {
  createRoot(document.getElementById('root')!).render(<App saved={saved ?? {}} />);
  requestAnimationFrame(hideBoot);
}
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
