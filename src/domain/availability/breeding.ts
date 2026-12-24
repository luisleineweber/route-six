import type { Gender, PokemonProfile, PokemonSource } from '../types';
import type { ProofPath } from '../proofs';
import { mergeChoices, unique } from '../proofs';
import { requirementWitnesses, usefulPaths, type AccessContext } from './context';
import { pokemonSelections, selectionId } from '../pokemon-selection';
import { isStaticRequirement } from './static-requirements';

export function compatibleGenders(a: PokemonProfile, b: PokemonProfile, ga: Gender, gb: Gender): boolean {
  if (!a.breeding || !b.breeding || ga === 'not-applicable' || gb === 'not-applicable') return false;
  const ae = a.breeding.eggGroupIds; const be = b.breeding.eggGroupIds;
  if (ae.includes('undiscovered') || be.includes('undiscovered')) return false;
  const ad = ae.includes('ditto'); const bd = be.includes('ditto');
  if (ad || bd) return ad !== bd;
  return ga !== 'genderless' && gb !== 'genderless' && ga !== gb && ae.some(group => be.includes(group));
}

export function compatibleBreedingParents(a: PokemonProfile, b: PokemonProfile, ga: Gender, gb: Gender): boolean {
  return compatibleGenders(a, b, ga, gb) && (ga === 'female' || b.breeding!.eggGroupIds.includes('ditto'));
}

function retained(path: ProofPath): ProofPath['individuals'] {
  return path.individuals.map(p => p.origin === path.outputOrigin && p.use === 'consume'
    ? { ...p, use: 'retain' } : { ...p });
}

// A proof belongs to one context, and its game fixes the resource limits.
const partnerKeys = new WeakMap<ProofPath, string>();
const freePaths = new WeakMap<ProofPath, boolean>();

/** Parents with the same Egg Groups share partner compatibility. */
function eggGroupKey(ctx: AccessContext, profileById: Map<string, PokemonProfile>, path: ProofPath): string {
  const id = selectionId(path.pokemonId, path.formId);
  const keys = ctx.eggGroupKeys ??= new Map();
  let key = keys.get(id);
  if (key === undefined) {
    key = JSON.stringify([...profileById.get(id)!.breeding!.eggGroupIds].sort());
    keys.set(id, key);
  }
  return key;
}

interface PartnerPair { partner: ProofPath; ga: Gender; gb: Gender }
export interface SharedPartners { pairs: PartnerPair[]; sourceIds: Set<string>; chosen: ProofPath[] | null }

export function breedingPaths(ctx: AccessContext, source: PokemonSource): ProofPath[] {
  if (source.details.kind !== 'breeding' || ctx.game.game.breeding === null) return [];
  const rule = ctx.game.breedingRules.find(r => r.id === (source.details as { ruleId: string }).ruleId)!;
  const profileById = ctx.breedingProfiles ??= new Map(pokemonSelections(ctx.game)
    .map(profile => [selectionId(profile.pokemonId, profile.formId), profile]));
  const requirements = requirementWitnesses(ctx, source.requirements);
  // With static requirements, one parent pair always gives the same eggs. A repeated egg is rejected again.
  const expanded = isStaticRequirement(ctx.game, source.requirements) ? ctx.breedingPairs ??= new Set() : null;
  if (!requirements.length || source.level.kind !== 'fixed' || source.level.value > ctx.limit) return [];
  const results: ProofPath[] = [];
  const parentIds = [...rule.parentPokemonIds, ...(rule.parentFormIds ?? [])];
  const parentPaths = parentIds.flatMap(id => usefulPaths(ctx, ctx.paths.get(id) ?? []))
    .filter(path => !path.sourceIds.includes(source.id));
  const partners = ctx.partnerCache ??= new Map<string, ProofPath[]>();
  if (!partners.size) {
    ctx.partnerVersion = [...ctx.paths.values()].reduce((total, paths) => total + paths.length, 0);
    ctx.partnerPairs = new Map();
  }
  if (!partners.size) for (const paths of ctx.paths.values()) for (const path of usefulPaths(ctx, paths)) {
    const profile = profileById.get(selectionId(path.pokemonId, path.formId))!;
    for (const group of profile.breeding?.eggGroupIds ?? []) {
      const candidates = partners.get(group) ?? [];
      candidates.push(path); partners.set(group, candidates);
    }
  }
  if (expanded) {
    // Proof lists only grow. Equal lengths mean equal parents and partners, so every egg would repeat.
    const version = `${ctx.partnerVersion}|${parentIds.map(id => ctx.paths.get(id)?.length ?? 0).join(',')}`;
    const versions = ctx.breedingVersions ??= new Map();
    if (versions.get(source.id) === version) return [];
    versions.set(source.id, version);
  }
  // Retained keys and held items can serve both parents and later eggs.
  const unconstrained = (p: ProofPath) => {
    let free = freePaths.get(p);
    if (free === undefined) {
      free = !p.choices.length && p.individuals.every(i => ctx.resourceLimits[i.origin] === null)
        && p.itemUses.every(i => (!i.consumed && !i.heldByOrigin) || i.acquisitionId || ctx.resourceLimits[i.resourceId] === null);
      freePaths.set(p, free);
    }
    return free;
  };
  const partnerKey = (p: ProofPath) => {
    let key = partnerKeys.get(p);
    if (key === undefined) {
      key = JSON.stringify([p.choices, p.individuals.filter(i => ctx.resourceLimits[i.origin] !== null),
        p.itemUses.filter(i => (i.consumed || i.heldByOrigin) && !i.acquisitionId && ctx.resourceLimits[i.resourceId] !== null)]);
      partnerKeys.set(p, key);
    }
    return key;
  };
  const parentKey = (path: ProofPath, gender: Gender) => `${gender}|${eggGroupKey(ctx, profileById, path)}`;
  const freeParents = new Map<string, ProofPath>();
  for (const path of parentPaths) if (unconstrained(path)) for (const gender of path.genders) {
    const key = parentKey(path, gender);
    const previous = freeParents.get(key);
    if (!previous || path.minimumLevel < previous.minimumLevel) freeParents.set(key, path);
  }
  // The same offspring needs no costly parent alternative when a repeatable
  // parent has the same gender and partner compatibility.
  const parentCandidates = [...new Set([...freeParents.values(), ...parentPaths.filter(path =>
    path.genders.some(gender => !freeParents.has(parentKey(path, gender))))])];
  // The partner choice depends only on the parent's Egg Groups and genders, so parents that share them share it.
  // Compatible pairs depend only on the partner snapshot, so breeding sources in one pass share them.
  const partnerChoices = new Map<string, ProofPath[]>();
  const representativePartners = (a: PokemonProfile, genders: Gender[]): ProofPath[] => {
    const cacheKey = JSON.stringify([[...a.breeding!.eggGroupIds].sort(), genders]);
    const cached = partnerChoices.get(cacheKey);
    if (cached) return cached;
    // Candidate order follows the Egg Group order of this profile, which decides ties between partners.
    const pairKey = JSON.stringify([a.breeding!.eggGroupIds, genders]);
    let shared = ctx.partnerPairs!.get(pairKey);
    if (!shared) {
      const all: PartnerPair[] = [];
      const groups = a.breeding!.eggGroupIds.includes('ditto') ? [...partners.keys()]
        : [...a.breeding!.eggGroupIds, 'ditto'];
      const candidates = new Set(groups.flatMap(group => partners.get(group) ?? []));
      for (const partner of candidates) {
        const b = profileById.get(selectionId(partner.pokemonId, partner.formId))!;
        for (const ga of genders) for (const gb of partner.genders) {
          if (compatibleBreedingParents(a, b, ga, gb)) all.push({ partner, ga, gb });
        }
      }
      shared = { pairs: all, sourceIds: new Set(all.flatMap(pair => pair.partner.sourceIds)), chosen: null };
      ctx.partnerPairs!.set(pairKey, shared);
    }
    // A partner that already uses this breeding source cannot be its parent.
    const excludes = shared.sourceIds.has(source.id);
    if (!excludes && shared.chosen) return shared.chosen;
    const pairs = excludes ? shared.pairs.filter(pair => !pair.partner.sourceIds.includes(source.id)) : shared.pairs;
    // Equivalent partners share Egg Groups, gender, choice and finite resource constraints.
    const representatives = new Map<string, ProofPath>();
    const freeGenders = new Set(pairs.filter(p => unconstrained(p.partner)).map(p => `${p.ga}:${p.gb}`));
    for (const { partner, ga, gb } of pairs) {
      if (freeGenders.has(`${ga}:${gb}`) && !unconstrained(partner)) continue;
      const key = `${ga}:${gb}:${partnerKey(partner)}`;
      if (!representatives.has(key) || representatives.get(key)!.minimumLevel > partner.minimumLevel) representatives.set(key, partner);
    }
    const chosen = [...representatives.values()];
    partnerChoices.set(cacheKey, chosen);
    if (!excludes) shared.chosen = chosen;
    return chosen;
  };
  for (const parent of parentCandidates) {
    if (parent.sourceIds.includes(source.id)) continue;
    const a = profileById.get(selectionId(parent.pokemonId, parent.formId))!;
    for (const partner of representativePartners(a, parent.genders)) for (const ga of parent.genders) for (const gb of partner.genders) {
      const b = profileById.get(selectionId(partner.pokemonId, partner.formId))!;
      if (!compatibleBreedingParents(a, b, ga, gb)) continue;
      for (const [reqIndex, req] of requirements.entries()) {
        if (expanded) {
          const pair = `${source.id}|${parent.id}|${partner.id}|${ga}|${gb}|${reqIndex}`;
          if (expanded.has(pair)) continue;
          expanded.add(pair);
        }
        const parentProof = retained(parent);
        const partnerProof = retained(partner).map(p => parent.outputOrigin===partner.outputOrigin && p.origin===partner.outputOrigin
          && parentProof.some(a=>a.origin===p.origin&&a.gender===p.gender)
          ? {...p,copy:1} : p);
        // Both parents must be alive together. One parent's earlier trade cannot
        // consume the sole animal that is needed as the other parent.
        for(const [retains,other] of [[parentProof,partnerProof],[partnerProof,parentProof]]) {
          for(const animal of retains.filter(p=>p.use==='retain')) {
            if(other.some(p=>p.use==='consume'&&p.origin===animal.origin&&p.gender===animal.gender)) {
              animal.copy=0;
              for(const used of other.filter(p=>p.use==='consume'&&p.origin===animal.origin&&p.gender===animal.gender))used.copy=1;
            }
          }
        }
        const outputOrigin = `source:${source.id}`;
        const choices = mergeChoices([...parent.choices, ...partner.choices, ...req.choices]);
        for (const offspringGender of source.genders) {
          const path: ProofPath = {
            id: '', pokemonId: source.pokemonId, formId: source.formId ?? null, formChangeIds: [], outputOrigin,
            sourceIds: unique([...parent.sourceIds, ...partner.sourceIds, source.id, ...req.sourceIds]),
            evolutionIds: [], breedingSteps: [{ sourceId: source.id, ruleId: rule.id,
              parents: [{ pokemonId: parent.pokemonId, formId: parent.formId ?? null, gender: ga, pathId: parent.id },
                { pokemonId: partner.pokemonId, formId: partner.formId ?? null, gender: gb, pathId: partner.id }] }],
            genders: [offspringGender], minimumLevel: source.level.value, firstMilestoneIds: [ctx.milestone.id],
            choices, claims: [], coProductIds: [],
            individuals: [...parentProof, ...partnerProof, ...req.individuals,
              { origin: outputOrigin, gender: offspringGender, stages: [`${selectionId(source.pokemonId, source.formId)}:${offspringGender}`], use: 'consume', coProducts: [] }],
            itemUses: [...parent.itemUses, ...partner.itemUses, ...req.itemUses.map(u=>u.consumed&&!u.ownerOrigin&&!u.acquisitionId?{...u,ownerOrigin:outputOrigin}:u)],
            ancestors: [],
            knownMoveIds: source.knownMoveIds ?? [],
            conditions: [`Breed ${parent.pokemonId} (${ga}) with ${partner.pokemonId} (${gb}) at the Day Care.`, ...(rule.requiredHeldItemId ? [`One parent must hold ${rule.requiredHeldItemId}.`] : [])],
          };
          results.push(path);
        }
      }
    }
  }
  return results;
}
