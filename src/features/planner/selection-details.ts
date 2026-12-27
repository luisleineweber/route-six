import type { AvailabilitySnapshot, GameData } from '../../domain/types';
import { selectionId } from '../../domain/pokemon-selection';

/** Keep the full proof graph in the worker. Team checks and the open dialog
 * need every alternative for their selections, including nested egg parents. */
export function selectionDetails(game: GameData, snapshot: AvailabilitySnapshot, selections: readonly string[]): AvailabilitySnapshot {
  const entries: AvailabilitySnapshot['entries'] = {};
  const paths: AvailabilitySnapshot['paths'] = {};
  const pending = new Set<string>();
  const sources = new Map(game.sources.map(source => [source.id, source]));
  const required = new Set(selections);
  for (const id of required) {
    const entry = snapshot.entries[id];
    if (!entry) throw new Error(`Unknown selection: ${id}`);
    entries[id] = entry;
    for (const path of entry.currentPathIds) pending.add(path);
    for (const path of entry.futurePathIds) pending.add(path);
    // The timeline compares evolved members with the original capture.
    for (const key of [...entry.currentPathIds, ...entry.futurePathIds]) {
      const path = snapshot.paths[key];
      const source = sources.get(path.breedingSteps[0]?.sourceId ?? path.sourceIds[0]);
      if (source) required.add(selectionId(source.pokemonId, source.formId));
    }
  }
  // Set iteration visits new dependencies exactly once, even for shared parents.
  for (const id of pending) {
    const path = snapshot.paths[id];
    if (!path) throw new Error(`Missing acquisition proof: ${id}`);
    paths[id] = path;
    for (const step of path.breedingSteps) {
      for (const parent of step.parents) pending.add(parent.pathId);
    }
  }
  return { ...snapshot, entries, paths };
}
