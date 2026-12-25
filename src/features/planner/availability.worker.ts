import { sharedData } from '../../data/dataset';
import { selectionDetails } from './selection-details';
import type { AvailabilityRequest } from './use-availability';
import { getAvailability } from '../../domain/availability';
import type { AvailabilityQuery, AvailabilitySnapshot, GameData } from '../../domain/types';

let game: GameData | undefined;
let last: { key: string; snapshot: AvailabilitySnapshot } | undefined;

function queryKey(query: AvailabilityQuery): string {
  return JSON.stringify([query.gameId, query.milestoneId, query.respectLevelLimit, query.ownsExpansions !== false]);
}

self.onmessage = (event: MessageEvent<AvailabilityRequest>) => {
  try {
    const { id, query, selections } = event.data;
    if (event.data.game) { game = event.data.game; last = undefined; }
    if (!game || game.game.id !== query.gameId) throw new Error(`Game data is missing for ${query.gameId}.`);
    const current = game;
    const respond = (snapshot: AvailabilitySnapshot) => self.postMessage({
      id, result: { ok: true, value: selections ? selectionDetails(current, snapshot, selections) : snapshot },
    });
    const key = queryKey(query);
    if (last?.key === key) {
      respond(last.snapshot);
      return;
    }
    last = undefined;
    const result = getAvailability({ ...sharedData, games: [game] }, query);
    if (result.ok) {
      last = { key, snapshot: result.value };
      respond(result.value);
    } else self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id: event.data.id, error: error instanceof Error ? error.message : String(error) });
  }
};
