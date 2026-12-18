import type { GameData } from '../../domain/types';

/** Progress points in display order. Expansion points are left out when the player does not own them. */
export function progressCheckpoints(game: GameData, ownsExpansions = true) {
  if (game.game.planner === null) return [];
  const ids = new Set(game.game.planner.checkpoints.map(point => point.milestoneId));
  return game.milestones.filter(milestone => ids.has(milestone.id) && (ownsExpansions || !milestone.expansionId))
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export function progressCheckpointOptions(game: GameData, ownsExpansions = true) {
  const planner = game.game.planner;
  if (planner === null) return [];
  return progressCheckpoints(game, ownsExpansions).map(milestone => {
    const { milestoneId, ...option } = planner.checkpoints.find(point => point.milestoneId === milestone.id)!;
    return { id: milestoneId, ...option };
  });
}

export type ProgressCheckpointOption = ReturnType<typeof progressCheckpointOptions>[number];
