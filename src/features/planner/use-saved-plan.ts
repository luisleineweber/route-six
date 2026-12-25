import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadCatalogue } from '../../data/game-loader';
import type { GameData } from '../../domain/types';
import type { PlannerPage } from '../../components/AppHeader';
import { checkPlan, isPlanLink, readPlan, restorePlan, writePlan, type Plan } from './saved-plan';
import { createInitialState, type PlannerState } from './state';

import { activeTeam, readLibrary, saveTeam, teamsFor, type LocalTeam } from './local-teams';
const saveFailedNotice = 'This browser did not save your plan. Copy a link to keep it.';

/** The plan without its page. A change of page is not an edit of the plan. */
const stateText = (state: PlannerState) => writePlan({ state, page: 'team' });

/** Removes a plan link from the address, but only while the address still shows that link. */
function removeLink(hash: string) {
  if (window.location.hash === hash) history.replaceState(history.state, '', window.location.pathname + window.location.search);
}

// Preview edits stay in memory until the player explicitly saves a copy.
export function useSavedPlan(state: PlannerState, page: PlannerPage, apply: (plan: Plan & { game: GameData }) => void, load = loadCatalogue) {
  const [notice, setNotice] = useState<string | null>(null);
  const selected = useRef<LocalTeam | undefined>(undefined);
  const previewHash = useRef<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [teams, setTeams] = useState<LocalTeam[]>([]);
  function refresh(gameId: string) {
    const library = readLibrary();
    setTeams(library ? teamsFor(library, gameId) : []);
    if (!library) setNotice('Your saved plan could not be restored. Local data was left unchanged.');
  }
  useEffect(() => refresh(state.gameId), [state.gameId]);
  const latest = useRef({ state, page, apply });
  // Counts edits of the plan content. A plan that the page applies is not an edit.
  const edits = useRef(0);
  const shownContent = useRef<string | null>(null);
  useLayoutEffect(() => {
    latest.current = { state, page, apply };
    const content = stateText(state);
    if (shownContent.current !== null && content !== shownContent.current) edits.current++;
    shownContent.current = content;
  });
  // The plan content that needs no save. See the save rule.
  const baseline = useRef(stateText(state));
  // True while storage holds this page's plan; `written` is then its full text, or null for no plan.
  const owns = useRef(false);
  const written = useRef<string | null>(null);
  // An explicit copy or team selection needs a write even if its contents match.
  const force = useRef(false);
  const [saveRequest, setSaveRequest] = useState(0);
  // The plan link of the newest request and the edit count at its start. A successful save after a
  // later edit removes the link from the address.
  const addressLink = useRef<{ hash: string; edits: number } | null>(null);
  // Set from a failed save until the next successful save.
  const saveFailed = useRef(false);
  const showNotice = (text: string | null) => { if (!saveFailed.current) setNotice(text); };

  useEffect(() => {
    let request = 0;
    // Until the start restore ends, a new plan link takes over its fallback to the saved plan.
    let starting = true;
    // Requests with the fallback compare with the plan from before the start.
    const startEdits = edits.current;
    const startPage = latest.current.page;
    // The plan link of the newest request, while it loads.
    let loadingLink: string | null = null;
    const open = (fallback: boolean) => {
      const current = ++request;
      const hash = window.location.hash;
      loadingLink = isPlanLink(hash) ? hash : null;
      if (loadingLink) addressLink.current = { hash, edits: edits.current };
      const ownEdits = edits.current;
      const ownPage = latest.current.page;
      const library = readLibrary();
      const stored = library ? activeTeam(library) : undefined;
      // Validate a snapshot without deleting the original if validation fails.
      const storage = () => ({ getItem: () => stored?.text ?? null, setItem() {}, removeItem() {} });
      void restorePlan({ hash, storage, loadGame: load, fallback }).then(result => {
        if (current !== request) return;
        loadingLink = null;
        // The hashchange for a newer link opens it, or the player left the link.
        if (window.location.hash !== hash && (isPlanLink(hash) || isPlanLink(window.location.hash))) return;
        if (fallback) starting = false;
        const savedPlanAtStart = fallback && result.link !== 'opened';
        const editsBefore = savedPlanAtStart ? startEdits : ownEdits;
        const pageBefore = savedPlanAtStart ? startPage : ownPage;
        const pageNow = latest.current.page;
        const edited = edits.current !== editsBefore;
        if (result.plan && edited) {
          // The save rule already saved the edits.
          if (result.link !== 'none') removeLink(hash);
          showNotice('You changed the plan while it loaded. The planner kept your changes.');
          return;
        }
        if (result.plan) {
          // A change of page during the load stays.
          const plan = { ...result.plan, page: pageNow !== pageBefore ? pageNow : result.plan.page };
          baseline.current = stateText(plan.state);
          const shared = result.link === 'opened';
          previewHash.current = shared ? hash : null;
          setPreview(shared);
          selected.current = shared ? undefined : stored;
          owns.current = !shared;
          written.current = writePlan(result.plan);
          force.current = false;
          shownContent.current = baseline.current;
          latest.current.apply(plan);
          if (result.link === 'invalid') removeLink(hash);
          showNotice(result.notice);
          return;
        }
        if (result.link === 'invalid' || (result.link === 'load-failed' && edited)) removeLink(hash);
        // Without a plan to open, storage is free for this page's plan, unless a saved plan only failed to load.
        if (fallback && !result.storedKept && !owns.current) {
          // A page change from the load is saved now.
          owns.current = true; written.current = null;
          if (pageNow !== startPage) setSaveRequest(value => value + 1);
        }
        if (result.notice || (fallback && library)) showNotice(result.notice);
      });
    };
    open(true);
    // Other hashes, such as `#main` from the skip link, do not cancel the start restore, unless they
    // leave a start link that still loads. The saved plan then opens at once.
    const opened = () => {
      if (isPlanLink(window.location.hash)) open(starting);
      else if (starting && loadingLink !== null) open(true);
    };
    window.addEventListener('hashchange', opened);
    return () => { ++request; window.removeEventListener('hashchange', opened); };
  }, [load]);

  useEffect(() => {
    if (previewHash.current) return;
    const content = stateText(state);
    const text = writePlan({ state, page });
    const edited = content !== baseline.current;
    if (!force.current && !edited) {
      if (!owns.current || text === written.current) return;
      // Another tab may have saved a newer plan. A change of page must not overwrite it.
      const library = readLibrary();
      if (!library || (activeTeam(library)?.text ?? null) !== written.current) { owns.current = false; return; }
    }
    const saved = saveTeam({ state, page }, selected.current);
    if (!saved) {
      if (saveFailed.current) return;
      saveFailed.current = true;
      setNotice(saveFailedNotice);
      return;
    }
    selected.current = saved;
    refresh(state.gameId);
    if (saveFailed.current) {
      saveFailed.current = false;
      setNotice(current => current === saveFailedNotice ? null : current);
    }
    const link = addressLink.current;
    if (link !== null && (force.current || edits.current !== link.edits)) { removeLink(link.hash); addressLink.current = null; }
    baseline.current = content; written.current = text; owns.current = true; force.current = false;
  }, [state, page, saveRequest]);

  function leavePreview() {
    if (previewHash.current) removeLink(previewHash.current);
    previewHash.current = null;
    setPreview(false);
  }

  return {
    notice, preview, teams, selectedName: selected.current?.name ?? '',
    isPreview: () => previewHash.current !== null,
    saveCopy(name: string) {
      const copy = saveTeam({ state, page }, undefined, name);
      if (!copy) { setNotice(saveFailedNotice); return false; }
      edits.current++;
      selected.current = copy;
      baseline.current = stateText(state);
      written.current = copy.text;
      owns.current = true;
      saveFailed.current = false;
      setNotice(null);
      leavePreview();
      refresh(state.gameId);
      return true;
    },
    openTeam(team: LocalTeam, game: GameData) {
      const plan = readPlan(team.text);
      if (!plan || plan.state.gameId !== game.game.id || !checkPlan(plan, game)) {
        setNotice('This team does not match the selected game.');
        return;
      }
      edits.current++;
      leavePreview();
      selected.current = team;
      force.current = true;
      latest.current.apply({ ...plan, game });
      setSaveRequest(value => value + 1);
    },
    switchTeam(game: GameData, next: PlannerState) {
      const library = readLibrary();
      const team = library && teamsFor(library, next.gameId)[0];
      const plan = team && readPlan(team.text);
      if (previewHash.current) next = createInitialState(game);
      leavePreview();
      selected.current = undefined;
      if (!team || !plan) return next;
      if (!checkPlan(plan, game)) {
        setNotice('The stored team could not be opened. It was left unchanged.');
        return next;
      }
      selected.current = team;
      return plan.state;
    },
    dismissNotice: () => setNotice(null),
    /** Counts an edit that changes the state only later, such as a game switch. */
    noteEdit: () => { edits.current++; },
    /** The next change to this state was already counted with `noteEdit`. */
    noteApplied: (next: PlannerState) => { shownContent.current = stateText(next); },
  };
}
