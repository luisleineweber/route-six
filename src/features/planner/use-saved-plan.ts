import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadGame } from '../../data/game-loader';
import type { GameData } from '../../domain/types';
import type { PlannerPage } from '../../components/AppHeader';
import { restorePlan, savePlan, writePlan, type Plan } from './saved-plan';
import type { PlannerState } from './state';

const storage = () => window.localStorage;

/**
 * Restores the plan from a plan link or the browser storage after the start
 * page hydrates, then saves each change. The server render and the first
 * client render always show the start game, so hydration matches.
 */
export function useSavedPlan(state: PlannerState, page: PlannerPage, apply: (plan: Plan & { game: GameData }) => void) {
  const [notice, setNotice] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const latest = useRef({ state, page, apply });
  useLayoutEffect(() => { latest.current = { state, page, apply }; });
  // The text in storage. A start without a plan does not overwrite a plan that only failed to load.
  // An opened plan link replaces the saved plan, so a later reload keeps it.
  const savedText = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void restorePlan({ hash: window.location.hash, storage, loadGame }).then(result => {
      if (!active) return;
      if (result.fromLink) history.replaceState(history.state, '', window.location.pathname + window.location.search);
      if (result.plan) latest.current.apply(result.plan);
      savedText.current = result.fromLink && result.plan ? null : writePlan(result.plan ?? latest.current);
      setNotice(result.notice);
      setRestored(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!restored) return;
    const text = writePlan({ state, page });
    if (text === savedText.current) return;
    savedText.current = text;
    const saved = savePlan(storage, { state, page });
    if (!saved.ok) console.warn('The plan applies to this visit only. The browser did not save it.', saved.error);
  }, [restored, state, page]);

  return { notice, dismissNotice: () => setNotice(null) };
}
