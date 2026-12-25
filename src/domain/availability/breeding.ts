import type { Gender, PokemonProfile, PokemonSource } from '../types';
import type { ProofPath } from '../proofs';
import { claimsFor, mergeChoices, unique } from '../proofs';
import { findConflict } from '../team/resources';
import { requirementWitnesses, usefulPaths, witnessKey, type AccessContext } from './context';
import { partnerKey, pathInfo, unconstrained } from './path-info';
import { pokemonSelections, selectionId } from '../pokemon-selection';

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

type Pair = { partner: ProofPath; ga: Gender; gb: Gender };
/** Every partner for parents with the same Egg Groups and genders. */
interface PairList { pairs: Pair[]; all?: Representatives }
/** `sourceIds` names every source whose exclusion can change the result. */
interface Representatives { partners: ProofPath[]; sourceIds: Set<string> }
export interface PartnerPool {
  /** The number of proofs when the pool was built. An equal count means that nothing changed. */
  size: number;
  byGroup: Map<string, ProofPath[]>;
  pairs: Map<string, PairList>;
  finished: Map<string, string>;
}

function proofCount(ctx: AccessContext): number {
  let size = 0;
  for (const paths of ctx.paths.values()) size += paths.length;
  return size;
}

function partnerPool(ctx: AccessContext, profileById: Map<string, PokemonProfile>, size: number): PartnerPool {
  const byGroup = new Map<string, ProofPath[]>();
  for (const paths of ctx.paths.values()) for (const path of usefulPaths(ctx, paths)) {
    const profile = profileById.get(selectionId(path.pokemonId, path.formId))!;
    for (const group of profile.breeding?.eggGroupIds ?? []) {
      const candidates = byGroup.get(group);
      if (candidates) candidates.push(path); else byGroup.set(group, [path]);
    }
  }
  return { size, byGroup, pairs: new Map(), finished: new Map() };
}

function pairList(pool: PartnerPool, profileById: Map<string, PokemonProfile>, parent: ProofPath, a: PokemonProfile): PairList {
  const eggGroups = a.breeding!.eggGroupIds;
  const key = JSON.stringify([eggGroups, parent.genders]);
  let list = pool.pairs.get(key);
  if (list) return list;
  const groups = eggGroups.includes('ditto') ? [...pool.byGroup.keys()] : [...eggGroups, 'ditto'];
  const pairs: Pair[] = [];
  for (const partner of new Set(groups.flatMap(group => pool.byGroup.get(group) ?? []))) {
    const b = profileById.get(selectionId(partner.pokemonId, partner.formId))!;
    for (const ga of parent.genders) for (const gb of partner.genders) {
      if (compatibleBreedingParents(a, b, ga, gb)) pairs.push({ partner, ga, gb });
    }
  }
  list = { pairs };
  pool.pairs.set(key, list);
  return list;
}

/** Equivalent partners share gender, choice and finite resource constraints. Keep the lowest level of each. */
function representativePartners(ctx: AccessContext, pairs: Pair[]): Representatives {
  const limits = ctx.resourceLimits;
  const freeGenders = new Set(pairs.filter(p => unconstrained(p.partner, limits)).map(p => `${p.ga}:${p.gb}`));
  const representatives = new Map<string, ProofPath>();
  const sourceIds = new Set<string>();
  for (const { partner, ga, gb } of pairs) {
    const genders = `${ga}:${gb}`;
    if (freeGenders.has(genders) && !unconstrained(partner, limits)) continue;
    const key = genders + partnerKey(partner, limits);
    const previous = representatives.get(key);
    if (!previous) for (const id of partner.sourceIds) sourceIds.add(id); // The first partner sets the order.
    if (!previous || previous.minimumLevel > partner.minimumLevel) representatives.set(key, partner);
  }
  const partners = [...new Set(representatives.values())];
  for (const partner of partners) for (const id of partner.sourceIds) sourceIds.add(id);
  return { partners, sourceIds };
}

function retained(path: ProofPath): ProofPath['individuals'] {
  return path.individuals.map(p => p.origin === path.outputOrigin && p.use === 'consume'
    ? { ...p, use: 'retain' } : { ...p });
}

export function breedingPaths(ctx: AccessContext, source: PokemonSource): ProofPath[] {
  if (source.details.kind !== 'breeding' || ctx.game.game.breeding === null) return [];
  const rule = ctx.game.breedingRules.find(r => r.id === (source.details as { ruleId: string }).ruleId)!;
  const profileById = ctx.breedingProfiles ??= new Map(pokemonSelections(ctx.game)
    .map(profile => [selectionId(profile.pokemonId, profile.formId), profile]));
  const requirements = requirementWitnesses(ctx, source.requirements);
  if (!requirements.length || source.level.kind !== 'fixed' || source.level.value > ctx.limit) return [];
  const access = witnessKey(requirements);
  if (!ctx.partnerCache) {
    const size = proofCount(ctx);
    ctx.partnerCache = ctx.previousPartners?.size === size ? ctx.previousPartners : partnerPool(ctx, profileById, size);
  }
  const pool = ctx.partnerCache;
  // New parents can still arrive after the pool. Their count belongs to the same check.
  const parentIds = [...rule.parentPokemonIds, ...(rule.parentFormIds ?? [])];
  const state = `${parentIds.map(id => ctx.paths.get(id)?.length ?? 0).join()}|${access}`;
  if (pool.finished.get(source.id) === state) return [];
  pool.finished.set(source.id, state);
  const results: ProofPath[] = [];
  const parentPaths = parentIds.flatMap(id => usefulPaths(ctx, ctx.paths.get(id) ?? []))
    .filter(path => !path.sourceIds.includes(source.id));
  const representatives = new Map<PairList, ProofPath[]>();
  const parentKey = (path: ProofPath, gender: Gender) => JSON.stringify([
    gender, [...profileById.get(selectionId(path.pokemonId, path.formId))!.breeding!.eggGroupIds].sort(),
  ]);
  const freeParents = new Map<string, ProofPath>();
  for (const path of parentPaths) if (unconstrained(path, ctx.resourceLimits)) for (const gender of path.genders) {
    const key = parentKey(path, gender);
    const previous = freeParents.get(key);
    if (!previous || path.minimumLevel < previous.minimumLevel) freeParents.set(key, path);
  }
  // The same offspring needs no costly parent alternative when a repeatable
  // parent has the same gender and partner compatibility.
  const parentCandidates = [...new Set([...freeParents.values(), ...parentPaths.filter(path =>
    path.genders.some(gender => !freeParents.has(parentKey(path, gender))))])];
  for (const parent of parentCandidates) {
    if (parent.sourceIds.includes(source.id)) continue;
    const a = profileById.get(selectionId(parent.pokemonId, parent.formId))!;
    const list = pairList(pool, profileById, parent, a);
    let partners = representatives.get(list);
    if (!partners) {
      // An egg cannot be its own ancestor. Sources that no representative uses share one result.
      const all = list.all ??= representativePartners(ctx, list.pairs);
      partners = (all.sourceIds.has(source.id)
        ? representativePartners(ctx, list.pairs.filter(pair => !pair.partner.sourceIds.includes(source.id))) : all).partners;
      representatives.set(list, partners);
    }
    for (const partner of partners) {
      if (!ctx.attempts.pair(source.id, pathInfo(parent), pathInfo(partner), access)) continue;
      const b = profileById.get(selectionId(partner.pokemonId, partner.formId))!;
      for (const ga of parent.genders) for (const gb of partner.genders) if (compatibleBreedingParents(a, b, ga, gb)) for (const req of requirements) {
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
            genders: [offspringGender], minimumLevel: source.level.value,
            requiredLevel: Math.max(source.level.value, parent.requiredLevel, partner.requiredLevel, req.requiredLevel), firstMilestoneIds: [ctx.milestone.id],
            choices, claims: [], coProductIds: [],
            individuals: [...parentProof, ...partnerProof, ...req.individuals,
              { origin: outputOrigin, gender: offspringGender, stages: [`${selectionId(source.pokemonId, source.formId)}:${offspringGender}`], use: 'consume', coProducts: [] }],
            itemUses: [...parent.itemUses, ...partner.itemUses, ...req.itemUses.map(u=>u.consumed&&!u.ownerOrigin&&!u.acquisitionId?{...u,ownerOrigin:outputOrigin}:u)],
            ancestors: [],
            knownMoveIds: source.knownMoveIds ?? [],
            conditions: [`Breed ${parent.pokemonId} (${ga}) with ${partner.pokemonId} (${gb}) at the Day Care.`, ...(rule.requiredHeldItemId ? [`One parent must hold ${rule.requiredHeldItemId}.`] : [])],
          };
          path.claims = claimsFor(path);
          if (!findConflict({ choiceGroups: ctx.game.choices, resourceLimits: ctx.resourceLimits }, [path])) results.push(path);
        }
      }
    }
  }
  return results;
}
