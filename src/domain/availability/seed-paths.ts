import type { BreedingStep } from '../types';
import type { ProofPath } from '../proofs';
import type { AccessContext } from './context';
import { factOf, type Fact } from './facts';

/** Positive access rules remain valid when progress and the level limit increase. */
export function seedPaths(ctx: AccessContext, earlier: AccessContext, accept: (fact: Fact, steps: BreedingStep[]) => ProofPath): void {
  if (earlier.game !== ctx.game || earlier.limit > ctx.limit || [...earlier.reached].some(id => !ctx.reached.has(id))) {
    throw new Error('Cannot reuse a context with different access or a higher level limit.');
  }
  const aliases = new Map<string, string>();
  for (const paths of earlier.paths.values()) for (const original of paths) {
    const copy = accept(factOf(original), original.breedingSteps);
    aliases.set(original.id, copy.id);
  }
  for (const paths of ctx.paths.values()) for (const path of paths) if (path.breedingSteps.length) {
    path.breedingSteps = path.breedingSteps.map(step => ({ ...step,
      parents: step.parents.map(parent => {
        const pathId = aliases.get(parent.pathId);
        if (!pathId) throw new Error(`Missing reused breeding parent: ${parent.pathId}`);
        return { ...parent, pathId };
      }) as typeof step.parents }));
  }
}
