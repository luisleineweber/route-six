import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { CircleAlert, Eye, Undo2 } from 'lucide-react';
import { pokemonIdentity } from './data/dataset';
import { gameCatalogue } from './data/game-catalogue';
import { gameLoadMessage, loadCatalogue, loadGame } from './data/game-loader';
import type { GameData } from './domain/types';
import { AppHeader, type PlannerPage } from './components/AppHeader';
import { AppFooter } from './components/AppFooter';
import { GameContext } from './features/planner/GameContext';
import { PlannerSettings } from './features/planner/PlannerSettings';
import { createInitialState, plannerReducer } from './features/planner/state';
import { createGameSelection } from './features/planner/game-selection';
import { useProgressAccess } from './features/planner/use-progress-access';
import { useSavedPlan } from './features/planner/use-saved-plan';
import { CopyPlanLinkButton } from './features/planner/CopyPlanLinkButton';
import { TeamEditor } from './features/team/TeamEditor';
import { focusTeamSlot } from './features/team/focus-team-slot';
import { slotIssues } from './features/team/slot-issues';
import { checkTeam } from './domain/team/check-team';
import { progressCheckpointOptions } from './features/planner/progress-checkpoints';
import { PhoneDisclosure } from './components/PhoneDisclosure';
import { TeamBar } from './features/team/TeamBar';
import { TeamTimeline } from './features/team/TeamTimeline';
import { TeamWarnings } from './features/team/TeamWarnings';
import { SwapTeamDialog } from './features/team/SwapTeamDialog';
import { TypeAnalysis } from './features/team/TypeAnalysis';
import { PokemonSearch } from './features/progress/PokemonSearch';
import { AcquisitionDetails } from './components/AcquisitionDetails';
import { ExportTeamButton } from './features/export/ExportTeamButton';
import { GameLoadingNotice } from './components/GameLoadingNotice';
import { LoadingNote } from './components/Loading';

export default function App({ initialGame }: { initialGame: GameData }) {
  const [state,dispatch] = useReducer(plannerReducer,initialGame,createInitialState);
  const [game,setGame] = useState(initialGame);
  const [loadingGameId,setLoadingGameId] = useState<string|null>(null);
  const [gameError,setGameError] = useState<string|null>(null);
  const currentState = useRef(state);
  const currentGame = useRef(game);
  useLayoutEffect(() => { currentState.current = state; currentGame.current = game; }, [state, game]);
  const [canUndoGame,setCanUndoGame] = useState(false);
  const switchedFromPreview = useRef(false);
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
  const needsProgress = progressPage && 'catalogueOnly' in game;
  const [progressAttempt, setProgressAttempt] = useState(0);
  const [progressError, setProgressError] = useState<string | null>(null);
  useEffect(() => {
    if (!needsProgress) return;
    let active = true;
    setProgressError(null);
    void loadGame(game.game.id).then(result => {
      if (!active) return;
      if (result.ok) setGame(result.value);
      else setProgressError(gameLoadMessage(result.error));
    });
    return () => { active = false; };
  }, [needsProgress, game, progressAttempt]);
  const access = useProgressAccess(state, game, progressPage && !needsProgress, details);
  const { snapshot, catalogue, loading } = access;
  const error = needsProgress ? progressError : access.error;
  const retry = needsProgress ? () => setProgressAttempt(value => value + 1) : access.retry;
  const gameOption = gameCatalogue.find(option => option.id === state.gameId)!;
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--game-hue', String(gameOption.accent.hue));
    root.setProperty('--game-chroma', String(gameOption.accent.chroma));
  }, [game, gameOption]);
  const team = useMemo(() => state.team.filter((id):id is string=>id!==null), [state.team]);
  const teamCheck = useMemo(() => snapshot && checkTeam(snapshot, team, state.target), [snapshot, team, state.target]);
  const issues = useMemo(() => slotIssues(state.team, teamCheck?.warnings ?? []), [state.team, teamCheck]);
  const [gameSelection] = useState(() => createGameSelection({
    getState: () => currentState.current,
    getGame: () => currentGame.current,
    loadGame: loadCatalogue,
    onLoading: setLoadingGameId,
    onError: error => {
      if (!error) { setGameError(null); return; }
      const message = gameLoadMessage(error);
      console.error('Game data failed:', message); setGameError(message);
    },
    onChange: (next, nextState) => {
      // The switch or undo counted as an edit when the player chose it.
      switchedFromPreview.current = planNotice.isPreview();
      nextState = planNotice.switchTeam(next, nextState);
      planNotice.noteApplied(nextState);
      currentGame.current = next; currentState.current = nextState;
      setGame(next);
      dispatch({type:'restore',state:nextState});
      setActiveSlot(null); setDetails(null); setSwapping(null);
      setAnnouncement(`Switched to ${next.game.name}.`);
    },
    onUndoAvailable: available => {
      if (available && switchedFromPreview.current) { setCanUndoGame(false); return; }
      if (!available && undoButton.current === document.activeElement) document.querySelector<HTMLElement>('.game-selector > summary')?.focus();
      setCanUndoGame(available);
      if (available) setAnnouncement(`Switched to ${currentGame.current.game.name}. Undo is available for five seconds.`);
    },
  }));
  useEffect(() => () => gameSelection.dispose(), [gameSelection]);
  const planNotice = useSavedPlan(state, page, plan => {
    // The plan replaces the game. Only a switch from before the restore can still load here, because
    // a switch that starts during the restore counts as an edit and keeps the plan from applying.
    gameSelection.cancel();
    currentGame.current = plan.game; currentState.current = plan.state;
    setGame(plan.game);
    dispatch({type:'restore',state:plan.state});
    setPage(plan.page);
    // Open details and slots belong to the previous plan, as in a game change.
    setActiveSlot(null); setDetails(null); setSwapping(null);
  });
  const selectGame = (gameId:string) => {
    if (gameId !== currentState.current.gameId) planNotice.noteEdit();
    void gameSelection.select(gameId);
  };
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
    setAnnouncement(`${pokemonIdentity(id).name} added to slot ${slot+1}.`);
  };
  // Both dialogs close in their own effects. Child effects run first, so this
  // effect moves focus after the dialogs closed and no longer make the page inert.
  const swappedSlot = useRef<number|null>(null);
  useEffect(() => {
    if (swappedSlot.current === null) return;
    focusTeamSlot(main.current, swappedSlot.current);
    swappedSlot.current = null;
  }, [state.team]);
  const swap = (slot:number) => {
    const id = swapping!;
    const replaced = state.team[slot]!;
    dispatch({type:'add',pokemonId:id,slot});
    swappedSlot.current = slot;
    setSwapping(null); setDetails(null);
    setAnnouncement(`${pokemonIdentity(id).name} replaced ${pokemonIdentity(replaced).name} in slot ${slot+1}.`);
  };
  const remove = (slot:number) => {
    dispatch({type:'remove',slot});
    if(activeSlot===slot)setActiveSlot(null);
    setAnnouncement(`Slot ${slot+1} is now empty.`);
  };
  const settingsSummary = [progressCheckpointOptions(game).find(point => point.id === state.milestoneId)?.title,
    state.target === 'whole-game' ? 'Whole game' : 'At this point', state.respectLevelLimit ? 'Level limits' : 'No level limits'].filter(Boolean).join(' · ');
  const library = <form className={`team-library${planNotice.preview ? ' preview' : ''}`} key={state.gameId + String(planNotice.preview)} onSubmit={event => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get('name') ?? '').trim();
    if (planNotice.saveCopy(name || (planNotice.preview ? 'Shared team' : 'My team'))) form.reset();
  }}>
    {planNotice.preview && <p className="preview-note"><Eye size={18} aria-hidden="true" /><span><strong>Shared team preview.</strong> Your own teams stay unchanged until you save this one.</span></p>}
    {planNotice.teams.length > 0 && <label className="library-choice"><span>Saved teams</span><select value={planNotice.selectedName}
      onChange={event => {
        const team = planNotice.teams.find(item => item.name === event.target.value);
        if (team) planNotice.openTeam(team, game);
      }}>
      {!planNotice.selectedName && <option value="" disabled>Choose a team</option>}
      {planNotice.teams.map(item => <option key={item.name}>{item.name}</option>)}
    </select></label>}
    <div className="library-save"><input name="name" aria-label="Team name" placeholder={planNotice.preview ? 'Shared team' : 'Name for the copy'} maxLength={60} autoComplete="off" />
      <button type="submit" className={`${planNotice.preview ? 'primary-button' : 'secondary-button'} save-team-copy`}>{planNotice.preview ? 'Save as my team' : 'Save a copy'}</button></div>
  </form>;
  return <GameContext value={game}>
    <a className="skip-link" href="#main">Skip to planner</a>
    <AppHeader gameId={state.gameId} loadingGameId={loadingGameId} onGameChange={selectGame} page={page} onPageChange={setPage} />
    {loadingGameId ? <GameLoadingNotice gameId={loadingGameId} /> : canUndoGame && <div className="game-change-notice" role="group" aria-label="Game change">
      <p>Switched to <strong>{game.game.name}</strong>.</p>
      <button ref={undoButton} type="button" className="secondary-button" onClick={() => { planNotice.noteEdit(); gameSelection.undo(); }}><Undo2 size={17} aria-hidden="true" />Undo</button>
    </div>}
    {!progressUnavailable && <TeamBar team={state.team} teamRef={teamSlots} activeSlot={activeSlot} onChoose={choose} onDetails={setDetails} onRemove={remove} />}
    <div className="app-shell" aria-busy={loadingGameId !== null}>
      {planNotice.notice && <div className="plan-notice" role="status"><CircleAlert size={18} aria-hidden="true" /><p>{planNotice.notice}</p><button type="button" className="secondary-button" onClick={planNotice.dismissNotice}>Dismiss</button></div>}
      {gameError && <div className="error-message" role="alert"><strong>The selected game could not load.</strong><p>{gameError}</p><p>Select the game again to retry.</p></div>}
      <main ref={main} id="main" tabIndex={-1}>
        <div className="section-heading planner-heading"><h1>{page === 'team' ? 'Team Planner' : 'Progress Planner'}</h1>
          {/* An empty team has nothing to export. Its link still carries the Progress settings. */}
          {(team.length > 0 || page === 'progress') && <div className="planner-actions"><CopyPlanLinkButton state={state} page={page} />{!progressUnavailable && team.length > 0 && <ExportTeamButton key={page} state={state} progressPage={progressPage} snapshot={snapshot} />}</div>}</div>
        {planNotice.preview ? library : (team.length > 0 || planNotice.teams.length > 1)
          && <PhoneDisclosure label="Saved teams" summary={`Saved as: ${planNotice.selectedName || 'not saved yet'}`}>{library}</PhoneDisclosure>}
        {progressPage && <PhoneDisclosure label="Planner settings" summary={settingsSummary}><PlannerSettings state={state} dispatch={dispatch} /></PhoneDisclosure>}
        {progressUnavailable ? <section className="empty-results" aria-labelledby="progress-not-ready-title"><h2 id="progress-not-ready-title">Progress Planner is not available for {game.game.name} yet.</h2><p>You can still build a team and check its types.</p><button className="secondary-button" onClick={()=>{setPage('team');main.current?.focus();}}>Open Team Planner</button></section> : <>
        {game.game.planner === null && <p className="field-hint" role="status">You can still use the Team Planner for {game.game.name}. Progress planning is not available yet.</p>}
        {progressPage && error && <div className="error-message" role="alert"><strong>The guide could not check access.</strong><p>{error}</p><button type="button" className="secondary-button" onClick={retry}>Check again</button></div>}
        <TeamEditor team={state.team} teamRef={teamSlots} issues={issues} snapshot={progressPage ? snapshot : null} progressPage={progressPage} activeSlot={activeSlot} onChoose={choose} onDetails={setDetails} onRemove={remove}>
          {progressPage && team.length > 0 && (snapshot && teamCheck ? <TeamWarnings snapshot={snapshot} check={teamCheck} team={team} target={state.target} onDetails={setDetails} /> : <LoadingNote title="Checking team access…" detail={state.respectLevelLimit ? 'Using the level limit for each team member.' : 'Checking without the level limit.'} />)}
        </TeamEditor>
        {progressPage && !error && <TeamTimeline snapshot={snapshot} team={state.team} onDetails={setDetails} />}
        {page==='team' && team.length > 0 && <TypeAnalysis team={state.team} />}
        <PokemonSearch key={state.gameId} snapshot={catalogue} target={state.target} progressPage={page==='progress'} team={state.team} activeSlot={activeSlot} onAdd={add} onSwap={setSwapping} onDetails={setDetails} onCancel={()=>setActiveSlot(null)} />
        </>}
      </main>
    </div>
    <AppFooter />
    <div className="sr-only" role="status" aria-live="polite">{announcement}</div>
    <AcquisitionDetails onNavigate={setDetails} id={details} snapshot={snapshot} progressPage={progressPage} onClose={()=>setDetails(null)} onAdd={add} onSwap={setSwapping} canAdd={activeSlot!==null || state.team.includes(null)} />
    <SwapTeamDialog pokemonId={swapping} team={state.team} onSwap={swap} onClose={()=>setSwapping(null)} />
    {progressPage && loading && <span className="sr-only" aria-live="polite">Checking Pokémon availability.</span>}
  </GameContext>;
}
