import { createRoot, hydrateRoot } from 'react-dom/client';
import './styles.css';
import { defaultGameId } from './data/game-registry';
import { sourceLocale } from './i18n/locales';
import { initialLocale, setLocale, translate } from './i18n/runtime';

const container = document.getElementById('root')!;
// The production build prerenders the start page into #root (scripts/prerender.ts).
// The development server serves the empty template, so it renders on the client.
const devRoot = import.meta.env.DEV ? createRoot(container) : null;
devRoot?.render(<main className="startup-error" role="status"><h1>Opening Route Six…</h1></main>);
// The prerendered page is English. Another language loads its text first and then renders on the client.
const locale = initialLocale();
const ready = locale === sourceLocale ? Promise.resolve() : setLocale(locale, [defaultGameId], { save: false });
Promise.all([import('./PlannerRoot'), ready]).then(async ([{ loadStartGame, PlannerRoot }]) => {
  const page = <PlannerRoot game={await loadStartGame()} />;
  if (devRoot) devRoot.render(page);
  else if (locale === sourceLocale) hydrateRoot(container, page);
  else { container.replaceChildren(); createRoot(container).render(page); }
}).catch(error => {
  console.error('Planner data failed:', error);
  devRoot?.unmount();
  container.replaceChildren();
  const t = translate();
  createRoot(container).render(<main className="startup-error" role="alert"><h1>{t('startup.dataFailed')}</h1><p>{String(error)}</p><button onClick={()=>window.location.reload()}>{t('common.reloadGuide')}</button></main>);
});
