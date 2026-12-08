import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadGame } from '../../data/game-loader';
import type { GameData } from '../../domain/types';
import type { PlannerPage } from '../../components/AppHeader';
import { isPlanLink, readStored, restorePlan, savePlan, writePlan, type Plan } from './saved-plan';
import type { PlannerState } from './state';

const storage = () => window.localStorage;
const saveFailedNotice = 'This browser did not save your plan. Copy a link to keep it.';

/** The plan without its page. A change of page is not an edit of the plan. */
const stateText = (state: PlannerState) => writePlan({ state, page: 'team' });

/** Removes a plan link from the address, but only while the address still shows that link. */
function removeLink(hash: string) {
  if (window.location.hash === hash) history.replaceState(history.state, '', window.location.pathname + window.location.search);
}

/**
 * Restores the plan from a plan link or the browser storage after the start
 * page hydrates, opens plan links that the player pastes into the running
 * page, and saves each change. The server render and the first client render
 * always show the start game, so hydration matches.
 *
 * Save rule:
 * - The page writes storage when the plan content (the plan without its page) differs from the
 *   baseline, or when a valid plan link opened. The baseline is the content that needs no save:
 *   the start plan, an opened saved plan, or the last saved plan.
 * - A change of page alone writes only while storage still holds the plan that this page wrote or
 *   opened, or still holds no plan when it held none. So a saved plan that failed to load or still loads, or a newer plan from another tab, stays.
 * - Edits are saved at once, also while a plan loads.
 *
 * Restore rules:
 * - Edits that the player makes while a plan loads win over that plan, also when they lead back to
 *   the plan from before the load. The page counts edits; it does not compare plan texts. A game
 *   switch counts once, when the player selects it (`noteEdit`); the state change when its game
 *   loaded is not a new edit (`noteApplied`).
 * - A plan link compares with the edits from its own start. Only the saved plan at start compares
 *   with the edits from the start.
 * - The result of a plan link is ignored when the address no longer shows that link, for example
 *   after Back. At start, the page then opens the saved plan at once.
 * - A restore notice does not hide the notice that the browser did not save the plan. The next
 *   successful save removes that notice.
 * - A plan link leaves the address when it is invalid, when edits of the player win, or when a save
 *   that the link or an edit after the link caused succeeds, whatever the result of the link was. So a reload
 *   never opens a link over a saved plan. A link whose game failed to load stays for a reload until
 *   the player edits the plan.
 * - A result that arrives after the address shows another plan link is ignored.
 */
export function useSavedPlan(state: PlannerState, page: PlannerPage, apply: (plan: Plan & { game: GameData }) => void, load = loadGame) {
  const [notice, setNotice] = useState<string | null>(null);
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
  // An opened link asks for one save, also when the content did not change.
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
          if (result.link === 'opened') {
            force.current = true; setSaveRequest(value => value + 1);
          } else {
            // The plan came from storage.
            owns.current = true; written.current = writePlan(result.plan);
          }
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
        if (result.notice || fallback) showNotice(result.notice);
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
    const content = stateText(state);
    const text = writePlan({ state, page });
    const edited = content !== baseline.current;
    if (!force.current && !edited) {
      if (!owns.current || text === written.current) return;
      // Another tab may have saved a newer plan. A change of page must not overwrite it.
      if (readStored(storage) !== written.current) { owns.current = false; return; }
    }
    const saved = savePlan(storage, { state, page });
    if (!saved.ok) {
      console.warn('The plan applies to this visit only. The browser did not save it.', saved.error);
      if (saveFailed.current) return;
      saveFailed.current = true;
      setNotice(saveFailedNotice);
      return;
    }
    if (saveFailed.current) {
      saveFailed.current = false;
      setNotice(current => current === saveFailedNotice ? null : current);
    }
    const link = addressLink.current;
    if (link !== null && (force.current || edits.current !== link.edits)) { removeLink(link.hash); addressLink.current = null; }
    baseline.current = content; written.current = text; owns.current = true; force.current = false;
  }, [state, page, saveRequest]);

  return {
    notice,
    dismissNotice: () => setNotice(null),
    /** Counts an edit that changes the state only later, such as a game switch. */
    noteEdit: () => { edits.current++; },
    /** The next change to this state was already counted with `noteEdit`. */
    noteApplied: (next: PlannerState) => { shownContent.current = stateText(next); },
  };
}
