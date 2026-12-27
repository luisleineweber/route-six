import { gameLoadMessage, loadCatalogue } from './data/game-loader';
import { defaultGameId } from './data/game-registry';
import type { GameData } from './domain/types';

/** Loads the game that the start page shows. The build and the browser use the same game. */
export async function loadStartGame(gameId: string = defaultGameId): Promise<GameData> {
  const result = await loadCatalogue(gameId);
  if (!result.ok) throw new Error(gameLoadMessage(result.error));
  return result.value;
}
