import type { GameData } from '../types';

const views = new WeakMap<GameData, GameData>();

/** The game as a player without its expansions sees it: each expansion capability can never be met. */
export function expansionView(game: GameData, owned: boolean): GameData {
  if (owned || !game.game.expansions?.length) return game;
  let view = views.get(game);
  if (!view) {
    const ids = new Set(game.game.expansions.map(expansion => expansion.id));
    view = { ...game, capabilities: game.capabilities.map(capability => ids.has(capability.id)
      ? { ...capability, requirements: { kind: 'any' as const, requirements: [] } } : capability) };
    views.set(game, view);
  }
  return view;
}
