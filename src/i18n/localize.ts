import type { GameData, SharedData } from '../domain/types';
import { exclusionKey } from '../domain/availability/exclusions';
import type { GameCatalog, SharedCatalog } from './data-catalog';

function text(record: Record<string, string>, id: string, kind: string): string {
  const value = record[id];
  if (value === undefined) throw new Error(`Missing translation for ${kind} ${id}.`);
  return value;
}

/** The game with every translatable text taken from the catalog. IDs and rules stay unchanged. */
export function localizeGame(game: GameData, catalog: GameCatalog): GameData {
  return {
    ...game,
    game: {
      ...game.game,
      name: catalog.game.name,
      regionalDexSections: game.game.regionalDexSections?.map(section =>
        ({ ...section, name: text(catalog.game.regionalDexSections, section.id, 'regional Pokédex section') })),
      planner: game.game.planner && {
        ...game.game.planner,
        checkpoints: game.game.planner.checkpoints.map(checkpoint => {
          const translated = catalog.checkpoints[checkpoint.milestoneId];
          if (!translated) throw new Error(`Missing translation for checkpoint ${checkpoint.milestoneId}.`);
          return { ...checkpoint, ...translated };
        }),
      },
    },
    milestones: game.milestones.map(m => ({ ...m, name: text(catalog.milestones, m.id, 'milestone') })),
    locations: game.locations.map(l => ({ ...l, name: text(catalog.locations, l.id, 'location') })),
    capabilities: game.capabilities.map(c => ({ ...c, name: text(catalog.capabilities, c.id, 'capability') })),
    items: game.items.map(i => ({ ...i, name: text(catalog.items, i.id, 'item') })),
    bosses: game.bosses.map(b => ({ ...b, name: text(catalog.bosses, b.id, 'boss') })),
    choices: game.choices.map(c => ({ ...c, name: text(catalog.choices, c.id, 'choice') })),
    exclusions: game.exclusions.map(e => ({ ...e, explanation: text(catalog.exclusions, exclusionKey(e), 'exclusion') })),
  };
}

export function localizeShared(shared: SharedData, catalog: SharedCatalog): SharedData {
  return {
    ...shared,
    pokemon: shared.pokemon.map(p => ({ ...p, name: text(catalog.pokemon, p.id, 'Pokémon') })),
    forms: shared.forms?.map(f => ({ ...f, name: text(catalog.forms, f.id, 'form') })),
  };
}
