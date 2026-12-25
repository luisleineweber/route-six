import type { ProofPath } from '../proofs';
import type { AccessContext } from './context';
import type { PathInfo } from './path-info';
import { pathInfo } from './path-info';

/** Positive access rules remain valid when progress and the level limit increase. */
export function seedPaths(ctx: AccessContext, earlier: AccessContext, accept: (path: ProofPath, info: PathInfo) => void): void {
  if (earlier.game !== ctx.game || earlier.limit > ctx.limit || [...earlier.reached].some(id => !ctx.reached.has(id))) {
    throw new Error('Cannot reuse a context with different access or a higher level limit.');
  }
  const aliases = new Map<string, string>();
  for (const paths of earlier.paths.values()) for (const original of paths) {
    const copy = { ...original, id: '', firstMilestoneIds: [ctx.milestone.id] };
    accept(copy, pathInfo(original));
    aliases.set(original.id, copy.id);
  }
  for (const paths of ctx.paths.values()) for (const path of paths) {
    path.breedingSteps = path.breedingSteps.map(step => ({ ...step,
      parents: step.parents.map(parent => {
        const pathId = aliases.get(parent.pathId);
        if (!pathId) throw new Error(`Missing reused breeding parent: ${parent.pathId}`);
        return { ...parent, pathId };
      }) as typeof step.parents }));
  }
}
