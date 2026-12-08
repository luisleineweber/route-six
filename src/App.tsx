import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { Undo2 } from 'lucide-react';
import { pokemonIdentity } from './data/dataset';
import { gameCatalogue } from './data/game-catalogue';
import { gameLoadMessage, loadGame } from './data/game-loader';
import type { GameData } from './domain/types';
import { AppHeader, type PlannerPage } from './components/AppHeader';
import { AppFooter } from './components/AppFooter';
import { GameContext } from './features/planner/GameContext';
import { PlannerSettings } from './features/planner/PlannerSettings';
import { createInitialState, plannerReducer } from './features/planner/state';
import { createGameSelection } from './features/planner/game-selection';
import { useAvailability } from './features/planner/use-availability';
import { TeamSlots } from './features/team/TeamSlots';
import { TeamBar } from './features/team/TeamBar';
import { TeamWarnings } from './features/team/TeamWarnings';
import { SwapTeamDialog } from './features/team/SwapTeamDialog';
import { TypeAnalysis } from './features/team/TypeAnalysis';
import { PokemonSearch } from './features/progress/PokemonSearch';
import { AcquisitionDetails } from './components/AcquisitionDetails';
import { ExportTeamButton } from './features/export/ExportTeamButton';
import { GameLoadingNotice } from './components/GameLoadingNotice';
import { LoadingNote } from './components/Loading';
import { activeLocale, loadGameCatalog, localizedGame, translate } from './i18n/runtime';
import { useI18n } from './i18n/use-i18n';

/** Loads a game and its text in the active language, so a game switch never shows another language. */
async function loadShownGame(gameId: string): ReturnType<typeof loadGame> {
  const result = await loadGame(gameId);
  if (!result.ok) return result;
  try { await loadGameCatalog(activeLocale(), gameId); }
  catch (error) { return { ok: false, error: { code: 'load-failed', gameId, message: error instanceof Error ? error.message : String(error) } }; }
  return result;
}

export default function App({ initialGame }: { initialGame: GameData }) {
  const [state,dispatch] = useReducer(plannerReducer,initialGame,createInitialState);
  // `sourceGame` holds the English source data for the access rules; `game` is the same game in the active language.
  const [sourceGame,setGame] = useState(initialGame);
  const { t } = useI18n();
  useEffect(() => { document.title = t('site.title'); }, [t]);
  const game = localizedGame(sourceGame);
  const [loadingGameId,setLoadingGameId] = useState<string|null>(null);
  const [gameError,setGameError] = useState<string|null>(null);
  const currentState = useRef(state);
  const currentGame = useRef(sourceGame);
  useLayoutEffect(() => { currentState.current = state; currentGame.current = sourceGame; }, [state, sourceGame]);
  const [canUndoGame,setCanUndoGame] = useState(false);
  const undoButton = useRef<HTMLButtonElement>(null);
  const [page,setPage] = useState<PlannerPage>('team');
  const [activeSlot,setActiveSlot] = useState<number|null>(null);
  const [details,setDetails] = useState<string|null>(null);
  const [swapping,setSwapping] = useState<string|null>(null);
  const [announcement,setAnnouncement] = useState('');
  const main = useRef<HTMLElement>(null);
  const teamSlots = useRef<HTMLDivElement>(null);
  const progressUnavailable = page === 'progress' && game.game.planner === null;
  const progressPage = page === 'progress' && !progressUnavailable;
  const {snapshot,loading,error} = useAvailability(state, sourceGame, progressPage);
  const gameOption = gameCatalogue.find(option => option.id === state.gameId)!;
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--game-hue', String(gameOption.accent.hue));
    root.setProperty('--game-chroma', String(gameOption.accent.chroma));
  }, [game, gameOption]);
  const team = state.team.filter((id):id is string=>id!==null);
  const [gameSelection] = useState(() => createGameSelection({
    getState: () => currentState.current,
    getGame: () => currentGame.current,
    loadGame: loadShownGame,
    onLoading: setLoadingGameId,
    onError: error => {
      if (!error) { setGameError(null); return; }
      const message = gameLoadMessage(error);
      console.error('Game data failed:', message); setGameError(message);
    },
    onChange: (next, nextState) => {
      currentGame.current = next; currentState.current = nextState;
      setGame(next);
      dispatch({type:'restore',state:nextState});
      setActiveSlot(null); setDetails(null); setSwapping(null);
      setAnnouncement(translate()('gameSelector.switched', { game: localizedGame(next).game.name }));
    },
    onUndoAvailable: available => {
      if (!available && undoButton.current === document.activeElement) document.querySelector<HTMLElement>('.game-selector > summary')?.focus();
      setCanUndoGame(available);
      if (available) setAnnouncement(translate()('gameSelector.undoAvailable', { game: localizedGame(currentGame.current).game.name }));
    },
  }));
  useEffect(() => () => gameSelection.dispose(), [gameSelection]);
  const choose = (slot:number) => {
    setActiveSlot(slot);
    document.getElementById('pokemon-search')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
    document.getElementById('pokemon-query')?.focus({preventScroll:true});
  };
  const add = (id:string) => {
    const slot = activeSlot??state.team.indexOf(null);
    if (slot<0) return;
    dispatch({type:'add',pokemonId:id,slot});
    setActiveSlot(null);
    setAnnouncement(t('teamBar.addedAnnouncement', { pokemon: pokemonIdentity(id).name, slot: slot+1 }));
  };
  // Both dialogs close in their own effects. Child effects run first, so this
  // effect moves focus after the dialogs closed and no longer make the page inert.
  const swappedSlot = useRef<number|null>(null);
  useEffect(() => {
    if (swappedSlot.current === null) return;
    teamSlots.current?.querySelector<HTMLElement>(`.team-slot:nth-child(${swappedSlot.current+1}) .card-link`)?.focus({preventScroll:true});
    swappedSlot.current = null;
  }, [state.team]);
  const swap = (slot:number) => {
    const id = swapping!;
    const replaced = state.team[slot]!;
    dispatch({type:'add',pokemonId:id,slot});
    swappedSlot.current = slot;
    setSwapping(null); setDetails(null);
    setAnnouncement(t('teamBar.replacedAnnouncement', { added: pokemonIdentity(id).name, replaced: pokemonIdentity(replaced).name, slot: slot+1 }));
  };
  const remove = (slot:number) => {
    dispatch({type:'remove',slot});
    if(activeSlot===slot)setActiveSlot(null);
    setAnnouncement(t('teamBar.removedAnnouncement', { slot: slot+1 }));
  };
  return <GameContext value={game}>
    <a className="skip-link" href="#main">{t('header.skipToPlanner')}</a>
    <AppHeader gameId={state.gameId} loadingGameId={loadingGameId} onGameChange={gameSelection.select} page={page} onPageChange={setPage} />
    {loadingGameId ? <GameLoadingNotice gameId={loadingGameId} /> : canUndoGame && <div className="game-change-notice" role="group" aria-label={t('gameSelector.gameChange')}>
      <p>{t('gameSelector.switched', { game: game.game.name })}</p>
      <button ref={undoButton} type="button" className="secondary-button" onClick={() => gameSelection.undo()}><Undo2 size={17} aria-hidden="true" />{t('common.undo')}</button>
    </div>}
    {!progressUnavailable && <TeamBar team={state.team} teamRef={teamSlots} activeSlot={activeSlot} onChoose={choose} onDetails={setDetails} onRemove={remove} />}
    <div className="app-shell" aria-busy={loadingGameId !== null}>
      {gameError && <div className="error-message" role="alert"><strong>{t('gameSelector.loadFailed')}</strong><p>{gameError}</p><p>{t('gameSelector.retry')}</p></div>}
      <main ref={main} id="main" tabIndex={-1}>
        <div className="section-heading planner-heading"><h1>{t(page === 'team' ? 'header.teamPlanner' : 'header.progressPlanner')}</h1>{!progressUnavailable && <ExportTeamButton key={page} state={state} progressPage={progressPage} snapshot={snapshot} />}</div>
        {progressPage && <PlannerSettings state={state} dispatch={dispatch} />}
        {progressUnavailable ? <section className="empty-results" aria-labelledby="progress-not-ready-title"><h2 id="progress-not-ready-title">{t('progress.notAvailable', { game: game.game.name })}</h2><p>{t('progress.teamStillAvailable')}</p><button className="secondary-button" onClick={()=>{setPage('team');main.current?.focus();}}>{t('header.teamPlanner')}</button></section> : <>
        {game.game.planner === null && <p className="field-hint" role="status">{t('progress.unavailableHint', { game: game.game.name })}</p>}
        {progressPage && error && <div className="error-message" role="alert"><strong>{t('progress.checkFailed')}</strong><p>{error}</p><button className="secondary-button" onClick={()=>window.location.reload()}>{t('common.reloadGuide')}</button></div>}
        <section className="team-section" aria-labelledby="team-title">
          <h2 id="team-title" className="sr-only">{t('teamBar.yourTeam')}</h2>
          <div ref={teamSlots}><TeamSlots team={state.team} snapshot={progressPage ? snapshot : null} progressPage={progressPage} activeSlot={activeSlot} onChoose={choose} onDetails={setDetails} onRemove={remove} /></div>
          {progressPage && (snapshot ? <TeamWarnings snapshot={snapshot} team={team} target={state.target} onDetails={setDetails} /> : <LoadingNote title={t('progress.checkingTeamAccess')} detail={state.respectLevelLimit ? t('progress.usingLevelLimits') : t('progress.withoutLevelLimit')} />)}
        </section>
        {page==='team' && <TypeAnalysis team={state.team} />}
        <PokemonSearch key={state.gameId} snapshot={snapshot} target={state.target} progressPage={page==='progress'} team={state.team} activeSlot={activeSlot} onAdd={add} onSwap={setSwapping} onDetails={setDetails} onCancel={()=>setActiveSlot(null)} />
        </>}
      </main>
    </div>
    <AppFooter />
    <div className="sr-only" role="status" aria-live="polite">{announcement}</div>
    <AcquisitionDetails onNavigate={setDetails} id={details} snapshot={snapshot} progressPage={progressPage} onClose={()=>setDetails(null)} onAdd={add} onSwap={setSwapping} canAdd={activeSlot!==null || state.team.includes(null)} />
    <SwapTeamDialog pokemonId={swapping} team={state.team} onSwap={swap} onClose={()=>setSwapping(null)} />
    {progressPage && loading && <span className="sr-only" aria-live="polite">{t('progress.checkingAvailability')}</span>}
  </GameContext>;
}
