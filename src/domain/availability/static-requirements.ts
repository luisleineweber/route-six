import type { GameData, Requirement } from '../types';

/**
 * A requirement that reaches only milestones gives the same witnesses in every
 * solver pass of one context. Pokémon and item leaves depend on found proofs.
 */
export function isStaticRequirement(game: GameData, req: Requirement, seen: ReadonlySet<string> = new Set()): boolean {
  switch (req.kind) {
    case 'all': case 'any': return req.requirements.every(child => isStaticRequirement(game, child, seen));
    case 'milestone': return true;
    case 'location': case 'capability': {
      const key = `${req.kind}:${req.id}`;
      if (seen.has(key)) return true;
      const target = req.kind === 'location'
        ? game.locations.find(location => location.id === req.id)
        : game.capabilities.find(capability => capability.id === req.id);
      if (!target) throw new Error(`Missing ${req.kind}: ${req.id}`);
      return isStaticRequirement(game, target.requirements, new Set([...seen, key]));
    }
    case 'item': case 'pokemon': return false;
  }
}
