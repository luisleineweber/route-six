import type { GameData, Result, ValidationIssue } from '../domain/types';
import { gameLoaders } from './game-registry';

export type GameLoadError =
  | { code: 'unknown-game'; gameId: string }
  | { code: 'invalid-data'; gameId: string; issues: ValidationIssue[] }
  | { code: 'load-failed'; gameId: string; message: string };

export function gameLoadMessage(error: GameLoadError): string {
  if (error.code === 'unknown-game') return `No reviewed local data exists for ${error.gameId}.`;
  if (error.code === 'load-failed') return `Could not load ${error.gameId}: ${error.message}`;
  return error.issues.map(issue => `${issue.fieldPath} [${issue.recordId ?? error.gameId}]: ${issue.message}`).join('\n');
}

export function createGameLoader(loaders: Readonly<Record<string, () => Promise<unknown>>>) {
  const loaded = new Map<string, GameData>();
  const pending = new Map<string, Promise<Result<GameData, GameLoadError>>>();

  async function read(gameId: string): Promise<Result<GameData, GameLoadError>> {
    try {
      // The production build validates every registry entry with data:check.
      const game = await loaders[gameId]() as GameData;
      if (game?.game?.id !== gameId) return { ok: false, error: { code: 'invalid-data', gameId, issues: [{
        recordId: game?.game?.id ?? null, fieldPath: `data/games/${gameId}/game.json/id`, message: 'Game ID does not match its registry entry.',
      }] } };
      loaded.set(gameId, game);
      if (loaded.size > 3) loaded.delete(loaded.keys().next().value!);
      return { ok: true, value: game };
    } catch (error) {
      return { ok: false, error: { code: 'load-failed', gameId, message: error instanceof Error ? error.message : String(error) } };
    }
  }

  return async function loadGame(gameId: string): Promise<Result<GameData, GameLoadError>> {
    if (!Object.hasOwn(loaders, gameId)) return { ok: false, error: { code: 'unknown-game', gameId } };
    const game = loaded.get(gameId);
    if (game) {
      loaded.delete(gameId);
      loaded.set(gameId, game);
      return { ok: true, value: game };
    }
    const current = pending.get(gameId);
    if (current) return current;
    const request = read(gameId);
    pending.set(gameId, request);
    try { return await request; }
    finally { pending.delete(gameId); }
  };
}

export const loadGame = createGameLoader(gameLoaders);

// Development and server rendering can use the maintained modules directly.
export const loadCatalogue = import.meta.env?.PROD && !import.meta.env.SSR
  ? createGameLoader(Object.fromEntries(Object.keys(gameLoaders).map(id => [id, async () => {
    const response = await fetch(`${import.meta.env.BASE_URL}catalogues/${id}.json`);
    if (!response.ok) throw new Error(`Catalogue request failed (${response.status})`);
    return response.json();
  }])))
  : loadGame;
