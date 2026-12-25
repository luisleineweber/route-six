import type { CatalogueAccess } from './catalogue-access';
import { catalogueIndex, searchCatalogue, type Filters } from './catalogue-index';
import type { AvailabilityEntry, GameData, PlanningTarget } from '../../domain/types';


export type CatalogueStatus = AvailabilityEntry['status'] | 'obtainable';

export function matchesCatalogueTypes(pokemonTypes: readonly string[], selectedTypes: readonly string[]) {
  return selectedTypes.length === 0 || selectedTypes.some(type => pokemonTypes.includes(type));
}

export function defaultCatalogueStatus(target: PlanningTarget): CatalogueStatus {
  return target === 'whole-game' ? 'obtainable' : 'available';
}

export function matchesCatalogueStatus(entry: Pick<AvailabilityEntry, 'status'>, status: CatalogueStatus) {
  return status === 'obtainable'
    ? entry.status === 'available' || entry.status === 'later'
    : entry.status === status;
}

export function matchingCataloguePokemon(game: GameData, query: string, selectedTypes: readonly string[],
  filters: Filters = {}, team: (string|null)[] = [], access: CatalogueAccess | null = null) {
  const index = catalogueIndex(game);
  const groups = new Map<GameData['profiles'][number], string[]>();
  for (const { id, base } of searchCatalogue(index, query, [...selectedTypes], filters, team)) {
    const entry = access?.entries[id];
    if (filters.beforeGym && entry && entry.status !== 'available') continue;
    if (filters.noTrading && entry && access) {
      const allowed = 'noTrade' in entry ? entry.noTrade : 'paths' in access &&
        (entry.currentPathIds.length ? entry.currentPathIds : entry.futurePathIds)
          .some(key => access.paths[key].sourceIds.every(source => !index.trades.has(source)));
      if (!allowed) continue;
    }
    const ids = groups.get(base) ?? [];
    ids.push(id);
    groups.set(base, ids);
  }
  return Array.from(groups, ([profile, ids]) => ({ profile, ids }));
}

/** Choose a form only after checking that the same form matches all active filters. */
export function matchingCatalogueSelection(ids: readonly string[], snapshot: CatalogueAccess | null, status: CatalogueStatus) {
  if (!snapshot) return ids[0];
  return ids.find(id => {
    const entry = snapshot.entries[id];
    return entry && matchesCatalogueStatus(entry, status);
  });
}
