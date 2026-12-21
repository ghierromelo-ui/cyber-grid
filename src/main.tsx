import { createRoot } from 'react-dom/client';
import { App, type Saved } from './app/App';
import './app/styles.css';

type Hot = { ready?: (fn: (d: Partial<Saved>) => void) => void; data?: Partial<Saved> };
const hot = (globalThis as unknown as { claude?: { hot?: Hot } }).claude?.hot;

function start(saved: Partial<Saved> = {}) {
  createRoot(document.getElementById('root')!).render(<App saved={saved ?? {}} />);
}
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
