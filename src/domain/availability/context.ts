import type { Boss, GameData, Milestone, PokemonSource, Requirement } from '../types';
import type { ProofPath } from '../proofs';
import { mergeChoices, unique } from '../proofs';
import { itemSourceWitnesses, usefulItemWitnesses } from './item-sources';
import { factOf, type FactStore } from './facts';
import type { Attempts } from './attempts';
import type { PartnerPool } from './breeding';

export interface Witness {
  choices: ProofPath['choices'];
  individuals: ProofPath['individuals'];
  itemUses: ProofPath['itemUses'];
  sourceIds: string[];
  minimumLevel: number;
  /** The highest level of any Pokémon that this witness uses. */
  requiredLevel: number;
}
export const emptyWitness = (): Witness => ({ choices: [], individuals: [], itemUses: [], sourceIds: [], minimumLevel: 1, requiredLevel: 1 });
export function mergeWitness(a: Witness, b: Witness): Witness {
  return { choices: mergeChoices([...a.choices, ...b.choices]), individuals: [...a.individuals, ...b.individuals],
    itemUses: [...a.itemUses, ...b.itemUses], sourceIds: unique([...a.sourceIds, ...b.sourceIds]), minimumLevel: Math.max(a.minimumLevel, b.minimumLevel),
    requiredLevel: Math.max(a.requiredLevel, b.requiredLevel) };
}

const ancestryCache = new WeakMap<GameData, Map<string, Set<string>>>();
export function ancestors(game: GameData, id: string): Set<string> {
  let cache = ancestryCache.get(game);
  if (!cache) { cache = new Map(); ancestryCache.set(game, cache); }
  const cached = cache.get(id);
  if (cached) return cached;
  const milestones = new Map(game.milestones.map(m => [m.id, m]));
  const found = new Set<string>();
  function visit(current: string) {
    if (found.has(current)) return;
    const m = milestones.get(current);
    if (!m) throw new Error(`Missing validated milestone: ${current}`);
    found.add(current); m.previousIds.forEach(visit);
  }
  visit(id); cache.set(id, found); return found;
}

/** The boss that sets the level limit, or null when no boss follows. Missing data must not lift the limit. */
export function nextBoss(game: GameData, milestone: Milestone): Boss | null {
  if (milestone.nextBossId === null) {
    if (milestone.phase === 'main-story' && !milestone.noNextBossReason) throw new Error(`Missing next boss: ${milestone.id}`);
    return null;
  }
  const boss = game.bosses.find(b => b.id === milestone.nextBossId);
  if (!boss) throw new Error(`Unknown next boss: ${milestone.nextBossId}`);
  return boss;
}

export function levelLimitAt(game: GameData, milestone: Milestone, respectLevelLimit: boolean): number {
  return respectLevelLimit ? nextBoss(game, milestone)?.highestLevel ?? 100 : 100;
}

export interface AccessContext {
  game: GameData;
  milestone: Milestone;
  reached: Set<string>;
  limit: number;
  /** Highest wild level the player can catch here; 100 when the game has no catch limit. */
  catchCeiling: number;
  paths: Map<string, ProofPath[]>;
  resourceLimits: Record<string, number | null>;
  requirementCache?: Map<string, Witness[]>;
  partnerCache?: PartnerPool;
  /** The pool of the previous round. It stays valid when that round found no new proof. */
  previousPartners?: PartnerPool;
  attempts: Attempts;
  facts: FactStore;
  /** Results that no Pokémon proof can change. They stay valid for the whole context. */
  fixedRequirements: Map<string, Witness[]>;
}

/** The catch ceiling of the last reached ceiling milestone. */
export function catchCeilingFor(game: GameData, reached: ReadonlySet<string>): number {
  let level = 100;
  for (const ceiling of game.game.catchLevelCeilings ?? []) {
    if (ceiling.milestoneId === null || reached.has(ceiling.milestoneId)) level = ceiling.level;
  }
  return level;
}

/** Wild captures follow the badge catch ceiling. Gifts, trades, eggs and raids do not. */
export function followsCatchCeiling(source: PokemonSource): boolean {
  return ['wild', 'overworld', 'static', 'roaming', 'hideaway', 'honey-tree'].includes(source.details.kind);
}

const limitCache = new WeakMap<GameData, Record<string, number | null>>();
export function limitsFor(game: GameData): Record<string, number | null> {
  let limits = limitCache.get(game);
  if (!limits) { limits = readLimits(game); limitCache.set(game, limits); }
  return limits;
}

function readLimits(game: GameData): Record<string, number | null> {
  return Object.fromEntries([
    ...game.sources.map(s => [`source:${s.id}`, s.maxUses]),
    ...game.items.flatMap(item => item.sources.map(s => [`item-source:${s.id}`, s.maxUses])),
    ...game.items.flatMap(item => item.sources.flatMap(source => source.details?.kind === 'wild-held-item'
      ? [[`wild-loot:${source.details.pokemonSourceId}`, game.sources.find(capture => capture.id === source.details!.pokemonSourceId)!.maxUses]] : [])),
    ...game.items.flatMap(item => item.sources.flatMap(source => source.details?.kind === 'received-held-item'
      ? [[`received-loot:${source.details.pokemonSourceId}`, 1]] : [])),
  ]);
}

const requirementKeys = new WeakMap<Requirement, string>();
function requirementKey(req: Requirement): string {
  let key = requirementKeys.get(req);
  if (key === undefined) { key = JSON.stringify(req); requirementKeys.set(req, key); }
  return key;
}

const accessRequirements = new WeakMap<object, Requirement>();
/** The place and the record itself must be open. One object per record keeps its cache key. */
export function accessRequirement(location: { requirements: Requirement }, record: { requirements: Requirement }): Requirement {
  let requirement = accessRequirements.get(record);
  if (!requirement) {
    requirement = { kind: 'all', requirements: [location.requirements, record.requirements] };
    accessRequirements.set(record, requirement);
  }
  return requirement;
}

export function requirementWitnesses(ctx: AccessContext, req: Requirement, seen = new Set<string>()): Witness[] {
  const key = seen.size ? `${requirementKey(req)}|${[...seen].sort().join('|')}` : requirementKey(req);
  const cached = ctx.fixedRequirements.get(key) ?? ctx.requirementCache?.get(key);
  if (cached) return cached;
  const value = evaluateRequirement(ctx, req, seen);
  (ctx.facts.isFixed(req) ? ctx.fixedRequirements : ctx.requirementCache)?.set(key, value);
  return value;
}

function evaluateRequirement(ctx: AccessContext, req: Requirement, seen: Set<string>): Witness[] {
  if (req.kind === 'all') {
    let current = [emptyWitness()];
    for (const child of req.requirements) current = current.flatMap(a => requirementWitnesses(ctx, child, seen).map(b => mergeWitness(a, b)));
    return current;
  }
  if (req.kind === 'any') return req.requirements.flatMap(child => requirementWitnesses(ctx, child, seen));
  if (req.kind === 'milestone') return ctx.reached.has(req.id) ? [emptyWitness()] : [];
  const key = `${req.kind}:${req.id}`;
  if (seen.has(key)) return [];
  const nextSeen = new Set([...seen, key]);
  if (req.kind === 'location') {
    const location = ctx.game.locations.find(location => location.id === req.id);
    if (!location) throw new Error(`Missing location: ${req.id}`);
    return requirementWitnesses(ctx, location.requirements, nextSeen);
  }
  if (req.kind === 'capability') {
    const capability = ctx.game.capabilities.find(c => c.id === req.id);
    if (!capability) throw new Error(`Missing capability: ${req.id}`);
    return requirementWitnesses(ctx, capability.requirements, nextSeen);
  }
  if (req.kind === 'pokemon') {
    return usefulPaths(ctx.paths.get(req.id) ?? []).map(path => ({ choices: path.choices,
      individuals: Array.from({ length: req.quantity }, (_, copy) => path.individuals.map(p => p.origin === path.outputOrigin && p.use === 'consume'
        ? { ...p, use: req.consumed ? p.use : 'retain' as const, ...(req.quantity>1?{copy}:{}) } : p)).flat(),
      itemUses: path.itemUses, sourceIds: path.sourceIds, minimumLevel: path.minimumLevel, requiredLevel: path.requiredLevel }));
  }
  const item = ctx.game.items.find(i => i.id === req.id);
  if (!item) throw new Error(`Missing item: ${req.id}`);
  return usefulItemWitnesses(ctx, item.sources.flatMap(source => {
    const location = ctx.game.locations.find(l => l.id === source.locationId)!;
    const access = requirementWitnesses(ctx, accessRequirement(location, source), nextSeen);
    const holders = source.details ? itemSourceWitnesses(ctx, source) : [];
    const witnesses = source.details ? access.flatMap(a => holders.map(b => mergeWitness(a, b))) : access;
    return witnesses.map(witness => ({ ...witness,
      choices: mergeChoices([...witness.choices, ...(source.choice ? [source.choice] : [])]),
      itemUses: [...witness.itemUses.map(use => !req.consumed && use.consumed && !use.ownerOrigin && !use.acquisitionId
        ? { ...use, acquisitionId: `item-source:${source.id}`, quantity: use.quantity * req.quantity } : use),
        ...(source.details?.kind === 'wild-held-item' || source.details?.kind === 'received-held-item'
          ? [{ resourceId: `${source.details.kind === 'wild-held-item' ? 'wild' : 'received'}-loot:${source.details.pokemonSourceId}`,
          token: `extract:${source.id}`, quantity: req.quantity, consumed: true,
          ...(!req.consumed ? { acquisitionId: `item-source:${source.id}` } : {}) }] : []),
        { resourceId: `item-source:${source.id}`, token: `${req.id}:${source.id}`, quantity: req.quantity, consumed: req.consumed }],
    }));
  }));
}

interface UsefulPaths { count: number; best: Map<number, ProofPath>; result: ProofPath[] }
/** A list only grows at the end, so its length shows which proofs are new. */
const usefulCache = new WeakMap<ProofPath[], UsefulPaths>();

/** Keep every finite/choice alternative. Equivalent repeatable parents need one lowest-level witness. */
export function usefulPaths(paths: ProofPath[]): ProofPath[] {
  let known = usefulCache.get(paths);
  if (known?.count === paths.length) return known.result;
  if (!known) { known = { count: 0, best: new Map(), result: [] }; usefulCache.set(paths, known); }
  for (; known.count < paths.length; known.count++) {
    const path = paths[known.count];
    const key = factOf(path).usefulKey;
    const existing = known.best.get(key);
    if (!existing || path.minimumLevel < existing.minimumLevel) known.best.set(key, path);
  }
  known.result = [...known.best.values()];
  return known.result;
}
