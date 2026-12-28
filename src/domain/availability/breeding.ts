import type { BreedingRule, BreedingStep, GameData, Gender, PokemonProfile, PokemonSource } from '../types';
import type { ProofPath } from '../proofs';
import { claimsFor, mergeChoices, unique } from '../proofs';
import { findConflict } from '../team/resources';
import { requirementWitnesses, usefulPaths, type AccessContext, type Witness } from './context';
import { factOf, type EggFact } from './facts';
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

interface BreedingProfile { profile: PokemonProfile; groupKey: string }
const profileCache = new WeakMap<GameData, Map<string, BreedingProfile>>();
function breedingProfiles(game: GameData): Map<string, BreedingProfile> {
  let profiles = profileCache.get(game);
  if (!profiles) {
    profiles = new Map(pokemonSelections(game).map(profile => [selectionId(profile.pokemonId, profile.formId),
      { profile, groupKey: [...(profile.breeding?.eggGroupIds ?? [])].sort().join() }]));
    profileCache.set(game, profiles);
  }
  return profiles;
}

const GENDERS: Gender[] = ['male', 'female', 'genderless', 'not-applicable'];
/** `genders` is one number from 0 to 15 for the gender of the parent and the partner. */
type Pair = { partner: ProofPath; genders: number };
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

function partnerPool(ctx: AccessContext, profileById: Map<string, BreedingProfile>, size: number): PartnerPool {
  const byGroup = new Map<string, ProofPath[]>();
  for (const [id, paths] of ctx.paths) for (const group of profileById.get(id)!.profile.breeding?.eggGroupIds ?? []) {
    const candidates = byGroup.get(group) ?? [];
    for (const path of usefulPaths(paths)) candidates.push(path);
    byGroup.set(group, candidates);
  }
  return { size, byGroup, pairs: new Map(), finished: new Map() };
}

function pairList(pool: PartnerPool, profileById: Map<string, BreedingProfile>, parent: ProofPath, a: PokemonProfile): PairList {
  const eggGroups = a.breeding!.eggGroupIds;
  const key = `${eggGroups.join()}|${parent.genders.join()}`;
  let list = pool.pairs.get(key);
  if (list) return list;
  const groups = eggGroups.includes('ditto') ? [...pool.byGroup.keys()] : [...eggGroups, 'ditto'];
  const pairs: Pair[] = [];
  const compatible = new Map<string, boolean>();
  for (const partner of new Set(groups.flatMap(group => pool.byGroup.get(group) ?? []))) {
    const b = profileById.get(selectionId(partner.pokemonId, partner.formId))!;
    for (const ga of parent.genders) for (const gb of partner.genders) {
      const check = `${b.groupKey}|${ga}|${gb}`;
      let fits = compatible.get(check);
      if (fits === undefined) { fits = compatibleBreedingParents(a, b.profile, ga, gb); compatible.set(check, fits); }
      if (fits) pairs.push({ partner, genders: GENDERS.indexOf(ga) * 4 + GENDERS.indexOf(gb) });
    }
  }
  list = { pairs };
  pool.pairs.set(key, list);
  return list;
}

/** Equivalent partners share gender, choice and finite resource constraints. Keep the lowest level of each. */
function representativePartners(pairs: Pair[]): Representatives {
  const freeGenders = new Set(pairs.filter(p => factOf(p.partner).unconstrained).map(p => p.genders));
  const representatives = new Map<number, ProofPath>();
  const sourceIds = new Set<string>();
  for (const { partner, genders } of pairs) {
    const fact = factOf(partner);
    if (!fact.unconstrained && freeGenders.has(genders)) continue;
    const key = fact.partnerKey * 16 + genders;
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

export interface Egg extends EggFact { parent: ProofPath; partner: ProofPath }

export function breedingPaths(ctx: AccessContext, source: PokemonSource): Egg[] {
  if (source.details.kind !== 'breeding' || ctx.game.game.breeding === null) return [];
  const rule = ctx.game.breedingRules.find(r => r.id === (source.details as { ruleId: string }).ruleId)!;
  const profileById = breedingProfiles(ctx.game);
  const requirements = requirementWitnesses(ctx, source.requirements);
  if (!requirements.length || source.level.kind !== 'fixed' || source.level.value > ctx.limit) return [];
  const access = ctx.facts.witnesses(requirements);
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
  const results: Egg[] = [];
  const parentPaths = parentIds.flatMap(id => usefulPaths(ctx.paths.get(id) ?? []))
    .filter(path => !path.sourceIds.includes(source.id));
  const representatives = new Map<PairList, ProofPath[]>();
  const parentKey = (path: ProofPath, gender: Gender) => `${gender}|${profileById.get(selectionId(path.pokemonId, path.formId))!.groupKey}`;
  const freeParents = new Map<string, ProofPath>();
  for (const path of parentPaths) if (factOf(path).unconstrained) for (const gender of path.genders) {
    const key = parentKey(path, gender);
    const previous = freeParents.get(key);
    if (!previous || path.minimumLevel < previous.minimumLevel) freeParents.set(key, path);
  }
  // The same offspring needs no costly parent alternative when a repeatable
  // parent has the same gender and partner compatibility.
  const parentCandidates = [...new Set([...freeParents.values(), ...parentPaths.filter(path =>
    path.genders.some(gender => !freeParents.has(parentKey(path, gender))))])];
  const eggRule = `${source.id}|${access}`;
  let byParent = ctx.facts.eggs.get(eggRule);
  if (!byParent) { byParent = new Map(); ctx.facts.eggs.set(eggRule, byParent); }
  for (const parent of parentCandidates) {
    const a = profileById.get(selectionId(parent.pokemonId, parent.formId))!.profile;
    const list = pairList(pool, profileById, parent, a);
    let partners = representatives.get(list);
    if (!partners) {
      // An egg cannot be its own ancestor. Sources that no representative uses share one result.
      const all = list.all ??= representativePartners(list.pairs);
      partners = (all.sourceIds.has(source.id)
        ? representativePartners(list.pairs.filter(pair => !pair.partner.sourceIds.includes(source.id))) : all).partners;
      representatives.set(list, partners);
    }
    let byPartner = byParent.get(factOf(parent));
    if (!byPartner) { byPartner = new Map(); byParent.set(factOf(parent), byPartner); }
    for (const partner of partners) {
      let known = byPartner.get(factOf(partner));
      if (!known) {
        const b = profileById.get(selectionId(partner.pokemonId, partner.formId))!.profile;
        known = { contexts: new Set(), eggs: eggFacts(ctx, source, rule, source.level.value, requirements, parent, a, partner, b) };
        byPartner.set(factOf(partner), known);
      }
      if (!ctx.attempts.first(known.contexts)) continue;
      for (const egg of known.eggs) results.push({ ...egg, parent, partner });
    }
  }
  return results;
}

/** Every egg of one parent pair. The result depends only on the two proofs and the access. */
function eggFacts(ctx: AccessContext, source: PokemonSource, rule: BreedingRule, level: number, requirements: Witness[],
  parent: ProofPath, a: PokemonProfile, partner: ProofPath, b: PokemonProfile): EggFact[] {
  const eggs: EggFact[] = [];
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
      const steps: BreedingStep[] = [{ sourceId: source.id, ruleId: rule.id,
        parents: [{ pokemonId: parent.pokemonId, formId: parent.formId ?? null, gender: ga, pathId: '' },
          { pokemonId: partner.pokemonId, formId: partner.formId ?? null, gender: gb, pathId: '' }] }];
      const path: ProofPath = {
        id: '', pokemonId: source.pokemonId, formId: source.formId ?? null, formChangeIds: [], outputOrigin,
        sourceIds: unique([...parent.sourceIds, ...partner.sourceIds, source.id, ...req.sourceIds]),
        evolutionIds: [], breedingSteps: steps,
        genders: [offspringGender], minimumLevel: level,
        requiredLevel: Math.max(level, parent.requiredLevel, partner.requiredLevel, req.requiredLevel), firstMilestoneIds: [],
        choices, claims: [], coProductIds: [],
        individuals: [...parentProof, ...partnerProof, ...req.individuals,
          { origin: outputOrigin, gender: offspringGender, stages: [`${selectionId(source.pokemonId, source.formId)}:${offspringGender}`], use: 'consume', coProducts: [] }],
        itemUses: [...parent.itemUses, ...partner.itemUses, ...req.itemUses.map(u=>u.consumed&&!u.ownerOrigin&&!u.acquisitionId?{...u,ownerOrigin:outputOrigin}:u)],
        ancestors: [],
        knownMoveIds: source.knownMoveIds ?? [],
        conditions: [`Breed ${parent.pokemonId} (${ga}) with ${partner.pokemonId} (${gb}) at the Day Care.`, ...(rule.requiredHeldItemId ? [`One parent must hold ${rule.requiredHeldItemId}.`] : [])],
      };
      path.claims = claimsFor(path);
      if (!findConflict({ choiceGroups: ctx.game.choices, resourceLimits: ctx.resourceLimits }, [path])) eggs.push({ fact: ctx.facts.fact(path), steps });
    }
  }
  return eggs;
}
