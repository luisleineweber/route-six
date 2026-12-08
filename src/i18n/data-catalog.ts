import type { GameData, SharedData } from '../domain/types';
import { exclusionKey } from '../domain/availability/exclusions';

/**
 * Translatable text of one game, keyed by stable record IDs.
 * The English text stays in data/games. Each other locale stores one file per
 * game at data/i18n/<locale>/games/<gameId>.json with exactly these keys.
 */
export interface GameCatalog {
  game: { name: string; regionalDexSections: Record<string, string> };
  milestones: Record<string, string>;
  checkpoints: Record<string, { label: string; title: string; detail: string }>;
  locations: Record<string, string>;
  capabilities: Record<string, string>;
  items: Record<string, string>;
  bosses: Record<string, string>;
  choices: Record<string, string>;
  /** Keyed by exclusionKey(). */
  exclusions: Record<string, string>;
}

/** Translatable text shared by all games, at data/i18n/<locale>/shared.json. */
export interface SharedCatalog {
  pokemon: Record<string, string>;
  forms: Record<string, string>;
  /** Keyed by move ID from evolution conditions. */
  moves: Record<string, string>;
}

function byId<T extends { id: string }>(records: readonly T[], text: (record: T) => string): Record<string, string> {
  return Object.fromEntries(records.map(record => [record.id, text(record)]));
}

export function gameCatalog(game: GameData): GameCatalog {
  return {
    game: { name: game.game.name, regionalDexSections: byId(game.game.regionalDexSections ?? [], s => s.name) },
    milestones: byId(game.milestones, m => m.name),
    checkpoints: Object.fromEntries((game.game.planner?.checkpoints ?? []).map(c =>
      [c.milestoneId, { label: c.label, title: c.title, detail: c.detail }])),
    locations: byId(game.locations, l => l.name),
    capabilities: byId(game.capabilities, c => c.name),
    items: byId(game.items, i => i.name),
    bosses: byId(game.bosses, b => b.name),
    choices: byId(game.choices, c => c.name),
    exclusions: Object.fromEntries(game.exclusions.map(e => [exclusionKey(e), e.explanation])),
  };
}

export function sharedCatalog(shared: SharedData, games: readonly GameData[]): SharedCatalog {
  const moves: Record<string, string> = {};
  for (const game of games) for (const evolution of game.evolutions) for (const condition of evolution.conditions) {
    if (condition.kind === 'known-move') moves[condition.moveId] = condition.moveName;
  }
  return {
    pokemon: byId(shared.pokemon, p => p.name),
    forms: byId(shared.forms ?? [], f => f.name),
    moves: Object.fromEntries(Object.entries(moves).sort(([a], [b]) => a.localeCompare(b))),
  };
}
