import type { AvailabilitySummary } from '../../data/availability-summary';
import type { AvailabilitySnapshot, GameData } from '../../domain/types';
import { firstAccessOptions, pathSource } from '../../components/acquisition-presentation';
import { isExclusionBlocker } from '../../domain/availability/exclusions';
import { pokemonIdentity } from '../../data/dataset';
import { selectionId } from '../../domain/pokemon-selection';

export type CatalogueAccess = AvailabilitySummary | AvailabilitySnapshot;

/** Read the same card facts from a compiled checkpoint or a custom live query. */
export function catalogueFacts(game: GameData, access: CatalogueAccess, id: string) {
  const entry = access.entries[id];
  if ('paths' in access) {
    const live = access.entries[id];
    const first = live.status === 'later' ? firstAccessOptions(game, access, live)[0] : undefined;
    const path = access.paths[live.currentPathIds[0] ?? first?.path.id ?? live.futurePathIds[0]];
    return {
      message: live.status === 'unavailable' ? live.blockers.find(isExclusionBlocker)?.message : live.blockers[0]?.message,
      earliest: first?.label,
      path: path && { sourceId: pathSource(game, path).id, evolutionIds: path.evolutionIds,
        minimumLevel: path.minimumLevel, breeding: path.breedingSteps.length > 0 },
    };
  }
  const summary = access.entries[id];
  const point = game.milestones.find(m => m.id === entry.firstMilestoneIds[0]);
  return { message: summary.message, earliest: point?.name, path: summary.path };
}

export function cardLabels(game: GameData, access: CatalogueAccess, id: string) {
  const { message, earliest, path } = catalogueFacts(game, access, id);
  const { status } = access.entries[id];
  if (!path) return { parts: message ? [message] : ['View ways to get it'], compact: null, earliest };
  const parts: string[] = [];
  if (path.evolutionIds.length) {
    const first = game.evolutions.find(rule => rule.id === path.evolutionIds[0])!;
    const last = game.evolutions.find(rule => rule.id === path.evolutionIds.at(-1))!;
    parts.push(`Evolve ${pokemonIdentity(selectionId(first.fromPokemonId, first.fromFormId)).name}`);
    if (last.minimumLevel !== null) parts.push(`Lv.\u00a0${last.minimumLevel}`);
    if (last.itemId) parts.push(game.items.find(item => item.id === last.itemId)!.name);
  } else {
    const source = game.sources.find(s => s.id === path.sourceId)!;
    parts.push(game.locations.find(location => location.id === source.locationId)!.name.replace(/ (\d)/g, '\u00a0$1'));
    if (path.breeding) parts.push('Breeding');
  }
  const compact = status === 'later' && access.levelLimit && path.minimumLevel > access.levelLimit.level
    ? `Lv. ${path.minimumLevel}` : path.evolutionIds.length ? 'Evolution' : path.breeding ? 'Breeding' : parts[0];
  return { parts, compact, earliest };
}
