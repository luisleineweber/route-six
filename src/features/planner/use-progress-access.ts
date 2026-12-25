import { useEffect, useMemo, useState } from 'react';
import { loadAvailabilitySummary, type AvailabilitySummary } from '../../data/availability-summary';
import type { GameData } from '../../domain/types';
import { useAvailability } from './use-availability';
import type { PlannerState } from './state';

type SummaryResult = { key: string; summary: AvailabilitySummary | null };

export function useProgressAccess(state: PlannerState, game: GameData, enabled: boolean, details: string | null) {
  const { gameId, milestoneId, respectLevelLimit, ownsExpansions } = state;
  const key = JSON.stringify([gameId, milestoneId, respectLevelLimit, ownsExpansions]);
  const [result, setResult] = useState<SummaryResult>();
  const selections = useMemo(() => [...new Set([...state.team, details].filter((id): id is string => !!id))].sort(),
    [state.team, details]);
  useEffect(() => {
    if (!enabled || !milestoneId) return;
    let active = true;
    loadAvailabilitySummary(game, { gameId, milestoneId, respectLevelLimit, ownsExpansions }).then(summary => {
      if (active) setResult({ key, summary });
    }, cause => {
      if (!active) return;
      console.error('Could not read the checkpoint summary. Calculating access locally.', cause);
      setResult({ key, summary: null });
    });
    return () => { active = false; };
  }, [enabled, game, gameId, milestoneId, respectLevelLimit, ownsExpansions, key]);

  const summary = enabled && result?.key === key ? result.summary : undefined;
  // A custom checkpoint or a failed asset needs the complete live catalogue. Otherwise the worker starts
  // before the first choice, so its proofs are usually ready when the player adds a Pokémon.
  const complete = summary === null;
  const live = useAvailability(state, game, enabled, complete ? undefined : selections);
  const needsLive = complete || selections.length > 0;
  const catalogue = summary ?? (complete ? live.snapshot : null);
  return { ...live, snapshot: needsLive ? live.snapshot : null, catalogue,
    loading: enabled && (!catalogue || (needsLive && live.loading)) };
}
