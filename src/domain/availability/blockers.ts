import type { Blocker, GameData, Requirement } from '../types';
import { requirementWitnesses, type AccessContext } from './context';
import { evolutionRequirements, evolutionWitnesses } from './evolution-actions';
import { selectionId, selectionProfile } from '../pokemon-selection';
import { formChangeRequirements } from './form-changes';
import { excludesSelection, exclusionKey } from './exclusions';

export function requirementBlockers(ctx: AccessContext, req: Requirement, seen = new Set<string>()): Blocker[] {
  if (requirementWitnesses(ctx, req).length) return [];
  if ('requirements' in req) {
    const results = req.requirements.map(r => requirementBlockers(ctx, r, seen));
    return req.kind === 'any' ? results.sort((a, b) => a.length - b.length)[0] ?? [] : results.flat();
  }
  const key = `${req.kind}:${req.id}`;
  if (seen.has(key)) return [{ code: 'condition', relatedId: req.id, detail: { kind: 'requirement-cycle', requirementId: req.id } }];
  const next = new Set([...seen, key]);
  if (req.kind === 'milestone') return [{ code: 'progress', relatedId: req.id,
    detail: { kind: 'reach-milestone', milestoneId: req.id } }];
  if (req.kind === 'location') {
    const location = ctx.game.locations.find(location => location.id === req.id)!;
    return [{ code: 'condition', relatedId: req.id, detail: { kind: 'reach-location', locationId: req.id } },
      ...requirementBlockers(ctx, location.requirements, next)];
  }
  if (req.kind === 'capability') {
    const capability = ctx.game.capabilities.find(c => c.id === req.id)!;
    return [{ code: 'condition', relatedId: req.id, detail: { kind: 'needs-capability', capabilityId: req.id } }, ...requirementBlockers(ctx, capability.requirements, next)];
  }
  if (req.kind === 'pokemon') return [{ code: 'pokemon', relatedId: req.id,
    detail: { kind: 'obtain-pokemon', pokemonId: req.id, quantity: req.quantity, consumed: req.consumed } }];
  return [{ code: 'item', relatedId: req.id, detail: { kind: 'needs-item', itemId: req.id, consumed: req.consumed } }];
}

export function pokemonBlockers(game: GameData, ctx: AccessContext, id: string, seen = new Set<string>()): Blocker[] {
  if (seen.has(id)) return [{ code: 'breeding-parents', relatedId: id, detail: { kind: 'breeding-cycle' } }];
  const next = new Set([...seen, id]);
  const profile = selectionProfile(game, id);
  const exclusion = game.exclusions.find(e => excludesSelection(e, profile));
  if (exclusion && exclusion.reason !== 'external-connection') {
    return [{ code: exclusion.reason, relatedId: id, detail: { kind: 'exclusion', exclusionKey: exclusionKey(exclusion) } }];
  }
  const reasons: Blocker[] = [];
  const locations = new Map(game.locations.map(l => [l.id, l]));
  for (const source of game.sources.filter(s => selectionId(s.pokemonId, s.formId) === id)) {
    const access = requirementBlockers(ctx, { kind: 'all', requirements: [locations.get(source.locationId)!.requirements, source.requirements] });
    reasons.push(...access);
    const minimum = source.level.kind === 'fixed' ? source.level.value : source.level.kind === 'range' ? source.level.minimum : null;
    if (minimum !== null && minimum > ctx.limit) reasons.push({ code: 'level-limit', relatedId: source.id, detail: { kind: 'source-level', level: minimum, limit: ctx.limit } });
    if (source.details.kind === 'breeding' && !access.length) reasons.push({ code: 'breeding-parents', relatedId: source.id, detail: { kind: 'breeding-parents' } });
  }
  for (const change of game.formChanges ?? []) if (selectionId(change.pokemonId, change.toFormId) === id) {
    const from = selectionId(change.pokemonId, change.fromFormId);
    if (!ctx.paths.has(from)) reasons.push(...pokemonBlockers(game, ctx, from, next));
    reasons.push(...requirementBlockers(ctx, formChangeRequirements(change)));
  }
  for (const evolution of game.evolutions.filter(e => selectionId(e.toPokemonId, e.toFormId) === id || e.coProductIds.includes(id))) {
    if (evolution.trigger === 'player-trade') {
      reasons.push({ code: 'player-trade', relatedId: evolution.id, detail: { kind: 'player-trade-evolution', pokemonId: evolution.fromPokemonId } });
      continue;
    }
    const from = selectionId(evolution.fromPokemonId, evolution.fromFormId);
    const acquiredParents = ctx.paths.get(from) ?? [];
    const parents = acquiredParents.filter(parent => !evolution.excludedSourceIds?.some(id => parent.outputOrigin === `source:${id}`));
    if (!acquiredParents.length) reasons.push(...pokemonBlockers(game, ctx, from, next));
    else if (!parents.length) reasons.push({ code: 'condition', relatedId: evolution.id,
      detail: { kind: 'unusable-sources' } });
    else {
      const possibilities = parents.flatMap(parent => evolutionWitnesses(ctx, evolution, parent));
      const minimum = possibilities.length ? Math.min(...possibilities.map(witness => witness.minimumLevel)) : null;
      if (minimum !== null && minimum > ctx.limit) reasons.push({ code: 'level-limit', relatedId: evolution.id, detail: { kind: 'evolution-level', level: minimum, limit: ctx.limit } });
      if (!possibilities.length) for (const condition of evolution.conditions) {
        if (condition.kind === 'party-type') reasons.push({ code: 'condition', relatedId: evolution.id,
          detail: { kind: 'party-type', typeId: condition.typeId } });
        if (condition.kind !== 'known-move') continue;
        reasons.push({ code: 'condition', relatedId: evolution.id, detail: { kind: 'known-move', moveId: condition.moveId, moveName: condition.moveName } });
        for (const route of condition.learning) if (route.kind === 'teach') reasons.push(...requirementBlockers(ctx, route.requirements));
      }
    }
    reasons.push(...requirementBlockers(ctx, evolutionRequirements(evolution, game)));
  }
  if (exclusion) reasons.push({ code: exclusion.reason, relatedId: id, detail: { kind: 'exclusion', exclusionKey: exclusionKey(exclusion) } });
  const distinct = [...new Map(reasons.map(b => [`${b.code}:${b.relatedId}:${JSON.stringify(b.detail)}`, b])).values()];
  return distinct.length ? distinct : [{ code: 'condition', relatedId: id, detail: { kind: 'no-proof' } }];
}
