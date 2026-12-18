import { sharedData } from '../../data/dataset';
import type { AvailabilityRequest } from './use-availability';
import { getAvailability } from '../../domain/availability';
import type { AvailabilityQuery, AvailabilitySnapshot, GameData } from '../../domain/types';

const maxCachedSnapshots = 12;
const games = new Map<string, GameData>();
const snapshots = new Map<string, AvailabilitySnapshot>();

function queryKey(query: AvailabilityQuery): string {
  return JSON.stringify([query.gameId, query.milestoneId, query.respectLevelLimit, query.ownsExpansions !== false]);
}

function rememberSnapshot(key: string, snapshot: AvailabilitySnapshot): void {
  snapshots.delete(key);
  snapshots.set(key, snapshot);
  if (snapshots.size > maxCachedSnapshots) {
    const oldestKey = snapshots.keys().next().value;
    if (oldestKey !== undefined) snapshots.delete(oldestKey);
  }
}

self.onmessage = (event: MessageEvent<AvailabilityRequest>) => {
  try {
    const { id, query } = event.data;
    if (event.data.game) games.set(event.data.game.game.id, event.data.game);
    const game = games.get(query.gameId);
    if (!game) throw new Error(`Game data is missing for ${query.gameId}.`);
    const key = queryKey(query);
    const cached = snapshots.get(key);
    if (cached) {
      snapshots.delete(key);
      snapshots.set(key, cached);
      self.postMessage({ id, result: { ok: true, value: cached } });
      return;
    }

    const result = getAvailability({ ...sharedData, games: [game] }, query);
    if (result.ok) rememberSnapshot(key, result.value);
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id: event.data.id, error: error instanceof Error ? error.message : String(error) });
  }
};
