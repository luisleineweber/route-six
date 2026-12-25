import { useCallback, useEffect, useRef, useState } from 'react';
import type { AvailabilityQuery, AvailabilitySnapshot, GameData } from '../../domain/types';
import type { PlannerState } from './state';

export type AvailabilityRequest = { id: number; query: AvailabilityQuery; game?: GameData; selections?: string[] };

export function useAvailability(state: PlannerState, game: GameData, enabled = true, selections?: string[]) {
  const worker = useRef<Worker | null>(null);
  const sequence = useRef(0);
  const workerGame = useRef<GameData | null>(null);
  const busy = useRef(false);
  const queued = useRef<(() => void) | null>(null);
  const [snapshot, setSnapshot] = useState<AvailabilitySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Each retry starts a new worker and sends the current query again.
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
    setAttempt(value => value + 1);
  }, []);
  useEffect(() => {
    if (!enabled || worker.current) return;
    let instance: Worker;
    try {
      instance = new Worker(new URL('./availability.worker.ts', import.meta.url), { type: 'module' });
    } catch (cause) {
      // The browser can refuse a worker, for example under a strict security policy.
      const message = cause instanceof Error ? cause.message : String(cause);
      console.error('Availability worker did not start:', message); setError(message || 'The access check could not start.');
      return;
    }
    worker.current = instance;
    workerGame.current = null;
    busy.current = false;
    instance.onmessage = event => {
      if (worker.current !== instance) return;
      busy.current = false;
      if (queued.current) {
        const send = queued.current;
        queued.current = null;
        send();
        return;
      }
      if (event.data.id !== sequence.current) return;
      if (event.data.error || !event.data.result.ok) {
        const message = event.data.error ?? JSON.stringify(event.data.result.error);
        console.error('Availability failed:', message); setError(message); return;
      }
      setError(null); setSnapshot(event.data.result.value);
    };
    instance.onerror = event => {
      if (worker.current !== instance) return;
      instance.terminate(); worker.current = null;
      console.error('Availability worker failed:', event.message); setError(event.message || 'The access check failed.');
    };
  }, [enabled, game, state.gameId, state.milestoneId, state.respectLevelLimit, state.ownsExpansions, attempt]);
  useEffect(() => () => {
    worker.current?.terminate();
    worker.current = null;
    workerGame.current = null;
    queued.current = null;
  }, [game]);
  useEffect(() => {
    const instance = worker.current;
    if (!enabled || state.milestoneId === null || !instance) return;
    sequence.current++;
    setError(null);
    const request: AvailabilityRequest = { id: sequence.current, selections, query: {
      gameId: state.gameId, milestoneId: state.milestoneId, respectLevelLimit: state.respectLevelLimit,
      ownsExpansions: state.ownsExpansions,
    } };
    const send = () => {
      if (workerGame.current !== game) request.game = game;
      instance.postMessage(request);
      workerGame.current = game;
      busy.current = true;
    };
    if (!busy.current) { send(); return; }
    // Collapse rapid changes while the worker is busy.
    queued.current = send;
    return () => { queued.current = null; };
  }, [enabled, game, state.gameId, state.milestoneId, state.respectLevelLimit, state.ownsExpansions, attempt, selections]);
  const loading = enabled && (!snapshot || snapshot.query.gameId !== state.gameId || snapshot.query.milestoneId !== state.milestoneId
    || snapshot.query.respectLevelLimit !== state.respectLevelLimit || (snapshot.query.ownsExpansions !== false) !== state.ownsExpansions
    || (selections ? selections.some(id => !snapshot.entries[id]) : game.profiles.some(profile => !snapshot.entries[profile.pokemonId])));
  return { snapshot: enabled && !loading ? snapshot : null, loading, error: enabled ? error : null, retry };
}
