import type { BreedingStep, GameData, Requirement } from '../types';
import type { ProofPath } from '../proofs';
import { compactItemUses, pathSignature } from '../proofs';
import { findConflict } from '../team/resources';
import { limitsFor, type Witness } from './context';

/** The content of a proof, without its context. Equal content is one object for the whole game, so sibling contexts share it. */
export interface Fact {
  path: ProofPath;
  signature: number;
  /** Only for eggs. Repeatable parents with the same key prove the same egg. */
  breedingKey?: number;
  /** Paths with the same key differ only in repeatable captures and levels. */
  usefulKey: number;
  /** Breeding partners with the same key claim the same choices and finite resources. */
  partnerKey: number;
  /** Retained keys and held items can serve both parents and later eggs. */
  unconstrained: boolean;
  conflict: boolean;
}

/** An egg with its steps. The parents get their path IDs in the context that accepts the egg. */
export interface EggFact { fact: Fact; steps: BreedingStep[] }

const pathFacts = new WeakMap<ProofPath, Fact>();
export function setFact(path: ProofPath, fact: Fact): void { pathFacts.set(path, fact); }
/** Only for a path that a context accepted. Later steps never change the content that the fact describes. */
export function factOf(path: ProofPath): Fact { return pathFacts.get(path)!; }

/** Results of the solver rules for one game. Each result depends only on its key, never on the progress point. */
export class FactStore {
  readonly limits: Record<string, number | null>;
  private readonly facts = new Map<string, Fact>();
  private readonly ids = new Map<string, number>();
  private readonly witnessIds = new WeakMap<Witness[], number>();
  private readonly fixedRequirements = new WeakMap<Requirement, boolean>();
  /** Rule and access. */
  readonly sources = new Map<string, Fact[]>();
  /** Rule and access, then the parent. */
  readonly evolutions = new Map<string, Map<Fact, Fact[]>>();
  /** Rule and access, then the parent and the partner. `contexts` names the contexts that tried the pair. */
  readonly eggs = new Map<string, Map<Fact, Map<Fact, { contexts: Set<number>; eggs: EggFact[] }>>>();

  constructor(private readonly game: GameData) { this.limits = limitsFor(game); }

  private id(text: string): number {
    let id = this.ids.get(text);
    if (id === undefined) { id = this.ids.size; this.ids.set(text, id); }
    return id;
  }

  /** Describes the full content of a witness list, so equal lists from different contexts match. */
  witnesses(list: Witness[]): number {
    let id = this.witnessIds.get(list);
    if (id === undefined) { id = this.id(JSON.stringify(list)); this.witnessIds.set(list, id); }
    return id;
  }

  /** Takes over the draft. */
  fact(path: ProofPath): Fact {
    path.itemUses = compactItemUses(path.itemUses);
    const signature = this.id(pathSignature(path));
    // The signature omits these fields, but later rules read them.
    const key = `${signature}|${JSON.stringify([path.outputOrigin, path.requiredLevel, path.ancestors, path.coProductIds, path.claims, path.breedingSteps.length > 0])}`;
    let fact = this.facts.get(key);
    if (fact) return fact;
    const limits = this.limits;
    const animals = path.individuals.filter(i => limits[i.origin] !== null);
    const items = path.itemUses.filter(i => limits[i.resourceId] !== null);
    const identity = [path.pokemonId, path.formId ?? null, path.genders, path.choices, path.knownMoveIds ?? []];
    const costs = items.filter(i => (i.consumed || i.heldByOrigin) && !i.acquisitionId);
    fact = {
      path, signature,
      // Keep distinct finite sources, genders, item costs and resulting levels.
      ...(path.breedingSteps.length ? { breedingKey: this.id(`egg${JSON.stringify([identity, path.minimumLevel,
        animals.map(i => [i.origin, i.gender, i.use]), items])}`) } : {}),
      usefulKey: this.id(`useful${JSON.stringify([identity, animals, items])}`),
      partnerKey: this.id(`partner${JSON.stringify([path.choices, animals, costs])}`),
      unconstrained: !path.choices.length && !animals.length && !costs.length,
      conflict: !!findConflict({ choiceGroups: this.game.choices, resourceLimits: limits }, [path]),
    };
    this.facts.set(key, fact);
    return fact;
  }

  /** True when no Pokémon proof can add a witness, so the result holds for a whole context. */
  isFixed(requirement: Requirement): boolean {
    let known = this.fixedRequirements.get(requirement);
    if (known === undefined) { known = this.readFixed(requirement, new Set()); this.fixedRequirements.set(requirement, known); }
    return known;
  }

  private readFixed(requirement: Requirement, seen: Set<string>): boolean {
    if ('requirements' in requirement) return requirement.requirements.every(child => this.readFixed(child, seen));
    if (requirement.kind === 'milestone') return true;
    if (requirement.kind === 'pokemon') return false;
    const { kind, id } = requirement;
    if (seen.has(`${kind}:${id}`)) return true;
    seen.add(`${kind}:${id}`);
    const { locations, capabilities, items } = this.game;
    // An unknown record stays open here. Its evaluation reports the error.
    if (kind === 'item') return items.find(item => item.id === id)?.sources.every(source => !source.details
      && this.readFixed({ kind: 'location', id: source.locationId }, seen) && this.readFixed(source.requirements, seen)) ?? false;
    const record = (kind === 'location' ? locations : capabilities).find(row => row.id === id);
    return !!record && this.readFixed(record.requirements, seen);
  }
}

const stores = new WeakMap<GameData, FactStore>();
export function factStore(game: GameData): FactStore {
  let store = stores.get(game);
  if (!store) { store = new FactStore(game); stores.set(game, store); }
  return store;
}
export function clearFacts(game: GameData): void { stores.delete(game); }
