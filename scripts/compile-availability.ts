import type { GameData, AcquisitionPath } from '../src/domain/types';
import { availabilityContexts, clearAvailabilityContexts, firstPoints, needsClosedExpansion } from '../src/domain/availability';
import { pokemonBlockers } from '../src/domain/availability/blockers';
import { isExclusionBlocker } from '../src/domain/availability/exclusions';
import { expansionView } from '../src/domain/availability/expansions';
import { pokemonSelections, selectionId } from '../src/domain/pokemon-selection';
import { summaryKey, summaryQueries, type SummaryEntry, type SummaryFile, type SummaryPath } from '../src/data/availability-summary';

function describe(path: AcquisitionPath): SummaryPath {
  return { sourceId: path.breedingSteps[0]?.sourceId ?? path.sourceIds[0], evolutionIds: path.evolutionIds,
    minimumLevel: path.minimumLevel, breeding: path.breedingSteps.length > 0 };
}

export function compileAvailability(game: GameData): SummaryFile {
  const trades = new Set(game.sources.filter(source => source.details.kind === 'game-trade').map(source => source.id));
  const selections = pokemonSelections(game);
  const ids = selections.map(p => selectionId(p.pokemonId, p.formId));
  const file: SummaryFile = { version: 1, gameId: game.game.id, ids, rows: [], checkpoints: {} };
  const rows = new Map<string, number>();
  function intern(entry: SummaryEntry) {
    const key = JSON.stringify(entry);
    const previous = rows.get(key);
    if (previous !== undefined) return previous;
    const index = file.rows.push(entry) - 1;
    rows.set(key, index);
    return index;
  }
  try {
    for (const query of summaryQueries(game)) {
      const view = expansionView(game, query.ownsExpansions !== false);
      const { current, present, future } = availabilityContexts(view, query);
      file.checkpoints[summaryKey(game, query)] = ids.map((id, i) => {
        const pokemonId = selections[i].pokemonId;
        // All proofs within one context share its first points.
        const byPoint = new Map<string, AcquisitionPath>();
        for (const contexts of [present, future]) {
          for (const ctx of contexts) {
            const path = ctx.paths.get(id)?.[0];
            if (path) for (const point of path.firstMilestoneIds) if (!byPoint.has(point)) byPoint.set(point, path);
          }
          if (!byPoint.size) continue;
          const firstMilestoneIds = firstPoints(game, [...byPoint.keys()]);
          const firstPaths = firstMilestoneIds.map(point => describe(byPoint.get(point)!));
          const now = contexts === present;
          const noTrade = [...contexts].some(ctx => ctx.paths.get(id)?.some(path =>
            path.sourceIds.every(source => !trades.has(source))));
          return intern({ pokemonId, noTrade, status: now ? 'available' : 'later', message: null,
            path: now ? describe(byPoint.values().next().value!) : firstPaths[0], firstMilestoneIds, firstPaths });
        }
        const blockers = pokemonBlockers(view, current, id);
        const exclusion = needsClosedExpansion(view, query, blockers) ? undefined : blockers.find(isExclusionBlocker);
        return intern({ pokemonId, noTrade: false, status: exclusion ? 'unavailable' : 'blocked',
          message: (exclusion ?? blockers[0])?.message ?? null, firstMilestoneIds: [], firstPaths: [], path: null });
      });
    }
    return file;
  } finally {
    clearAvailabilityContexts(game);
    clearAvailabilityContexts(expansionView(game, false));
  }
}
