// scripts/compile-partner-versions.ts writes this index before each build. A test checks that it is current.
import index from './partner-version-index.json';
import { gameCatalogue, partnerGameId } from './game-catalogue';

const partnerOnly = new Map(Object.entries(index as Record<string, string[]>).map(([id, ids]) => [id, new Set(ids)]));

/** The partner version's name when it has a native source for a selection that this game lacks. */
export function partnerVersionName(gameId: string, selectionId: string): string | null {
  if (!partnerOnly.get(gameId)?.has(selectionId)) return null;
  return gameCatalogue.find(game => game.id === partnerGameId(gameId))!.name;
}
