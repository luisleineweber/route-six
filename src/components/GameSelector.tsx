import { useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { gameCatalogue, gameGroups, isGameReady } from '../data/game-catalogue';
import { GameLogo } from './GameLogo';
import { LoadingMark } from './Loading';
import { useDetailsMenu } from './use-details-menu';

function fitDropdown(details: HTMLDetailsElement | null) {
  if (!details?.open) return;
  const dropdown = details.querySelector<HTMLElement>('.game-dropdown');
  if (dropdown) dropdown.style.setProperty('--game-menu-height', `${Math.max(0, window.innerHeight - dropdown.getBoundingClientRect().top - 16)}px`);
}

export function GameSelector({ gameId, loadingGameId, onChange }: { gameId: string; loadingGameId: string | null; onChange: (id: string) => void }) {
  const details = useRef<HTMLDetailsElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const selected = gameCatalogue.find(game => game.id === gameId)!;
  useEffect(() => {
    const resize = () => fitDropdown(details.current);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const { close, ...dismiss } = useDetailsMenu(details);
  return <details className={`game-selector${loadingGameId ? ' is-loading' : ''}`} ref={details} onToggle={event => {
    if (!event.currentTarget.open) return;
    fitDropdown(event.currentTarget);
    const group = list.current?.querySelector<HTMLElement>(`#generation-${selected.generation}`);
    if (list.current && group) {
      const padding = parseFloat(getComputedStyle(list.current).paddingBlockStart);
      list.current.scrollTop += group.getBoundingClientRect().top - list.current.getBoundingClientRect().top - padding;
    }
  }} {...dismiss}>
    <summary title="Change game">
      <GameLogo gameId={gameId} />
      <span className="selected-game">{selected.name}<span className="sr-only">. {loadingGameId ? 'Loading game…' : 'Change game'}</span></span>
      {loadingGameId ? <LoadingMark size="sm" /> : <ChevronDown size={16} className="chevron" aria-hidden="true" />}
    </summary>
    <div className="game-dropdown" role="region" aria-label="Choose a game">
      <div className="game-list" ref={list}>
        {gameGroups.map(group => <section className="game-generation" key={group.generation} aria-labelledby={`generation-${group.generation}`}>
          <h2 id={`generation-${group.generation}`}>Generation {group.generation}</h2>
          <div className="game-options">{group.games.map(game => <button key={game.id} type="button" className="game-option"
            disabled={!isGameReady(game.id)} title={game.name} aria-label={game.name} aria-describedby={!isGameReady(game.id) ? `${game.id}-planned` : undefined}
            aria-pressed={game.id === gameId} onClick={() => { onChange(game.id); close(); }}>
            <GameLogo gameId={game.id} lazy />
            {!isGameReady(game.id) && <span className="game-option-note" id={`${game.id}-planned`}>Planned</span>}
          </button>)}</div>
        </section>)}
      </div>
    </div>
  </details>;
}
