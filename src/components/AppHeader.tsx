import { useLayoutEffect } from 'react';
import { Compass, Users } from 'lucide-react';
import { GameSelector } from './GameSelector';
import { RouteSixMark } from './RouteSixMark';
import { ThemeToggle } from './ThemeToggle';

export type PlannerPage = 'team' | 'progress';

declare global {
  interface Window { takePlannerPage?: () => PlannerPage | undefined }
}

const pages = [
  { id: 'team', name: 'Team Planner', description: 'Your six Pokémon and their types', Icon: Users },
  { id: 'progress', name: 'Progress Planner', description: 'Where and when to find your team', Icon: Compass },
] as const;

export function AppHeader({ gameId, loadingGameId, onGameChange, page, onPageChange }: {
  gameId: string;
  loadingGameId: string | null;
  onGameChange: (id: string) => void;
  page: PlannerPage;
  onPageChange: (page: PlannerPage) => void;
}) {
  useLayoutEffect(() => {
    const pending = window.takePlannerPage?.();
    if (pending) onPageChange(pending);
  }, [onPageChange]);

  return <header className="app-header">
    <div className="header-inner">
      <p className="brand">
        <RouteSixMark />
        <span className="brand-copy"><strong>Route Six</strong><span>Pokémon playthrough planner</span></span>
      </p>
      <GameSelector gameId={gameId} loadingGameId={loadingGameId} onChange={onGameChange} />
      <nav className="planner-nav" aria-label="Planner pages">
        {pages.map(({ id, name, description, Icon }) => <button type="button" key={id} data-planner-page={id}
          className={page === id ? 'selected' : ''}
          aria-current={page === id ? 'page' : undefined}
          title={description}
          onClick={() => onPageChange(id)}>
          <Icon size={18} aria-hidden="true" />{name}
        </button>)}
      </nav>
      <ThemeToggle />
    </div>
  </header>;
}
