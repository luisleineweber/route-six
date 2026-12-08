import { Compass, Users } from 'lucide-react';
import { GameSelector } from './GameSelector';
import { RouteSixMark } from './RouteSixMark';
import { ThemeToggle } from './ThemeToggle';
import { LanguageSelector } from './LanguageSelector';
import { useI18n } from '../i18n/use-i18n';

export type PlannerPage = 'team' | 'progress';

const pages = [
  { id: 'team', Icon: Users },
  { id: 'progress', Icon: Compass },
] as const;

export function AppHeader({ gameId, loadingGameId, onGameChange, page, onPageChange }: {
  gameId: string;
  loadingGameId: string | null;
  onGameChange: (id: string) => void;
  page: PlannerPage;
  onPageChange: (page: PlannerPage) => void;
}) {
  const { t } = useI18n();
  return <header className="app-header">
    <div className="header-inner">
      <p className="brand">
        <RouteSixMark />
        <span className="brand-copy"><strong>Route Six</strong><span>{t('header.siteTagline')}</span></span>
      </p>
      <GameSelector gameId={gameId} loadingGameId={loadingGameId} onChange={onGameChange} />
      <nav className="planner-nav" aria-label={t('header.plannerPages')}>
        {pages.map(({ id, Icon }) => <button type="button" key={id}
          className={page === id ? 'selected' : ''}
          aria-current={page === id ? 'page' : undefined}
          onClick={() => onPageChange(id)}>
          <Icon size={21} aria-hidden="true" />
          <span className="planner-nav-copy"><span>{t(id === 'team' ? 'header.teamPlanner' : 'header.progressPlanner')}</span><span>{t(id === 'team' ? 'header.teamDescription' : 'header.progressDescription')}</span></span>
        </button>)}
      </nav>
      <div className="header-tools">
        <LanguageSelector gameIds={loadingGameId ? [gameId, loadingGameId] : [gameId]} />
        <ThemeToggle />
      </div>
    </div>
  </header>;
}
