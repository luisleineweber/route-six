import { createRoot, hydrateRoot } from 'react-dom/client';
import { loadStartGame } from './load-start-game';
import './styles.css';

import { resolveStartupGameId } from './features/planner/local-teams';
import { defaultGameId } from './data/game-registry';

const gameId = resolveStartupGameId();
const container = document.getElementById('root')!;
// The production build prerenders the start page into #root (scripts/prerender.ts).
// The development server serves the empty template, so it renders on the client.
const devRoot = import.meta.env.DEV || gameId !== defaultGameId ? createRoot(container) : null;
devRoot?.render(<main className="startup-error" role="status"><h1>Opening Route Six…</h1></main>);
Promise.all([import('./PlannerRoot'), loadStartGame(gameId)]).then(([{ PlannerRoot }, game]) => {
  const page = <PlannerRoot game={game} />;
  if (devRoot) devRoot.render(page);
  else hydrateRoot(container, page);
}).catch(error => {
  console.error('Planner data failed:', error);
  devRoot?.unmount();
  container.replaceChildren();
  createRoot(container).render(<main className="startup-error" role="alert"><h1>The guide could not load its data.</h1><p>{String(error)}</p><button onClick={()=>window.location.reload()}>Reload guide</button></main>);
});
