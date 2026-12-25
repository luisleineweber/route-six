import type { AvailabilityQuery, AvailabilitySnapshot, Blocker, Dataset, GameData, QueryError, Result } from '../types';
import { solve } from './solve';
import { ancestors, limitsFor, type AccessContext } from './context';
import { pokemonBlockers } from './blockers';
import type { ProofPath } from '../proofs';
import { pathInfo } from './path-info';
import { leaves } from '../requirements';
import { pokemonSelections, selectionId } from '../pokemon-selection';
import { isExclusionBlocker } from './exclusions';
import { expansionView } from './expansions';

const contexts = new WeakMap<GameData, Map<string, AccessContext>>();
const relevantIds = new WeakMap<GameData, Set<string>>();
function context(game: GameData, milestoneId: string, limit: boolean, history: Set<string> = new Set()): AccessContext {
  let cache = contexts.get(game);
  if (!cache) { cache = new Map(); contexts.set(game, cache); }
  let relevant = relevantIds.get(game);
  if (!relevant) {
    relevant = new Set([...game.locations, ...game.capabilities, ...game.sources, ...game.evolutions, ...(game.formChanges ?? []),
      ...game.items.flatMap(i => i.sources)].flatMap(r => leaves(r.requirements)).filter(r => r.kind === 'milestone').map(r => r.id));
    for (const ceiling of game.game.catchLevelCeilings ?? []) if (ceiling.milestoneId) relevant.add(ceiling.milestoneId);
    for (const evolution of game.evolutions) for (const condition of evolution.conditions) {
      if (condition.kind !== 'known-move') continue;
      for (const route of condition.learning) if (route.kind === 'teach') {
        for (const leaf of leaves(route.requirements)) if (leaf.kind === 'milestone') relevant.add(leaf.id);
      }
    }
    relevantIds.set(game, relevant);
  }
  const selected = game.milestones.find(m => m.id === milestoneId)!;
  const bossLevel = limit ? game.bosses.find(b => b.id === selected.nextBossId)?.highestLevel ?? 100 : 100;
  const extra = [...history].filter(id => relevant!.has(id) && !ancestors(game, milestoneId).has(id));
  if (history.size && !extra.length) return context(game, milestoneId, limit);
  const stateKey = (id: string) => `${[...new Set([...ancestors(game, id), ...history])].filter(id => relevant!.has(id)).sort().join(',')}:${bossLevel}`;
  const key = `${stateKey(milestoneId)}:history=${[...history].filter(id=>relevant!.has(id)).sort().join(',')}`;
  let value = cache.get(key);
  if (!value) {
    const equivalents = game.milestones.filter(m => !history.has(m.id)
      && (limit ? game.bosses.find(b => b.id === m.nextBossId)?.highestLevel ?? 100 : 100) === bossLevel
      && stateKey(m.id) === stateKey(milestoneId));
    const first = equivalents[0];
    const reached = new Set([...ancestors(game, first.id), ...history]);
    let earlier: AccessContext | undefined;
    let largest = 0;
    for (const candidate of cache.values()) {
      if (candidate.limit > bossLevel || candidate.reached.size > reached.size) continue;
      let size = 0;
      for (const paths of candidate.paths.values()) size += paths.length;
      if (size <= largest || [...candidate.reached].some(id => !reached.has(id))) continue;
      earlier = candidate; largest = size;
    }
    value = solve(game, first, limit, history, `${first.id}:context-${cache.size}`, earlier);
    const firstIds = firstPoints(game, equivalents.map(m => m.id));
    for (const paths of value.paths.values()) for (const path of paths) path.firstMilestoneIds = firstIds;
    cache.set(key, value);
  }
  return value;
}

export function firstPoints(game: GameData, ids: string[]): string[] {
  return ids.filter(id => !ids.some(other => other !== id && ancestors(game, id).has(other)));
}

function collectPaths(contexts: Iterable<AccessContext>): Map<string, ProofPath[]> {
  const all = new Map<string, ProofPath[]>();
  for (const ctx of contexts) for (const [id, paths] of ctx.paths) {
    const known = all.get(id);
    if (known) for (const path of paths) known.push(path); else all.set(id, [...paths]);
  }
  return all;
}

/** A route behind an expansion the player does not own keeps the entry blocked, not excluded. */
export function needsClosedExpansion(game: GameData, query: AvailabilityQuery, blockers: Blocker[]): boolean {
  return query.ownsExpansions === false && blockers.some(blocker => blocker.code === 'condition'
    && game.game.expansions?.some(expansion => expansion.id === blocker.relatedId));
}

export function getAvailability(data: Dataset, query: AvailabilityQuery): Result<AvailabilitySnapshot, QueryError> {
  const found = data.games.find(g => g.game.id === query.gameId);
  if (!found) return { ok: false, error: { code: 'unknown-game', gameId: query.gameId } };
  const game = expansionView(found, query.ownsExpansions !== false);
  if (game.game.planner === null) return { ok: false, error: { code: 'progress-not-ready', gameId: query.gameId } };
  const milestone = game.milestones.find(m => m.id === query.milestoneId);
  if (!milestone) return { ok: false, error: { code: 'unknown-milestone', milestoneId: query.milestoneId } };
  const { current, present, future } = availabilityContexts(game, query);
  const boss = game.bosses.find(b => b.id === milestone.nextBossId);
  const snapshot: AvailabilitySnapshot = { query, levelLimit: boss ? { bossId: boss.id, level: boss.highestLevel } : null,
    entries: {}, paths: {}, choiceGroups: game.choices, resourceLimits: limitsFor(game) };
  // Keep earlier acquisitions even if a later milestone uses a lower recommended level.
  const currentPaths = collectPaths(present);
  const aliases = new Map<string, string>();
  // Future access must extend this query's required history, including optional branches.
  const futurePaths = collectPaths(future);
  for (const profile of pokemonSelections(game)) {
    const id = selectionId(profile.pokemonId, profile.formId);
    const now = currentPaths.get(id) ?? [];
    const later = futurePaths.get(id) ?? [];
    const blockers = now.length ? [] : pokemonBlockers(game, current, id);
    const exclusionIndex = later.length || needsClosedExpansion(game, query, blockers) ? -1 : blockers.findIndex(isExclusionBlocker);
    const unavailable = exclusionIndex >= 0;
    if (exclusionIndex > 0) blockers.unshift(...blockers.splice(exclusionIndex, 1));
    const firstMilestoneIds = firstPoints(game, [...new Set((now.length ? now : later).flatMap(p => p.firstMilestoneIds))]);
    const canonical = new Map<string, ProofPath>();
    const currentKeys = new Set(now.map(path => pathInfo(path).signature));
    const compact = (paths: ProofPath[], future = false) => paths.map(path => {
      const key = pathInfo(path).signature;
      const existing = canonical.get(key);
      if (existing) {
        aliases.set(path.id, existing.id);
        // The same route can use other parents in another context. The higher level is safe for both.
        existing.requiredLevel = Math.max(existing.requiredLevel, path.requiredLevel);
        // A future optional visit includes the selected history. It cannot make
        // an existing catch available earlier than its current proof.
        if (!future || !currentKeys.has(key)) {
          existing.firstMilestoneIds = firstPoints(game, [...new Set([...existing.firstMilestoneIds, ...path.firstMilestoneIds])]);
        }
        return existing;
      }
      const copy = { ...path, firstMilestoneIds: [...path.firstMilestoneIds] };
      aliases.set(path.id, copy.id);
      canonical.set(key, copy); return copy;
    });
    const compactNow = compact(now); const compactLater = compact(later, true);
    for (const path of [...compactNow, ...compactLater]) snapshot.paths[path.id] = path;
    snapshot.entries[id] = { pokemonId: profile.pokemonId, status: now.length ? 'available' : later.length ? 'later' : unavailable ? 'unavailable' : 'blocked',
      currentPathIds: [...new Set(compactNow.map(p => p.id))], futurePathIds: [...new Set(compactLater.map(p => p.id))], firstMilestoneIds, blockers };
  }
  for (const path of Object.values(snapshot.paths)) path.breedingSteps = path.breedingSteps.map(step => ({ ...step,
    parents: step.parents.map(parent => ({ ...parent, pathId: aliases.get(parent.pathId) ?? parent.pathId })) as typeof step.parents }));
  return { ok: true, value: snapshot };
}

export function availabilityContexts(game: GameData, query: AvailabilityQuery) {
  const { milestoneId, respectLevelLimit } = query;
  const current = context(game, milestoneId, respectLevelLimit);
  const reached = ancestors(game, milestoneId);
  const present = new Set([...reached].map(id => context(game, id, respectLevelLimit)));
  const future = new Set<AccessContext>();
  for (const m of game.milestones) {
    if (reached.has(m.id)) continue;
    const ctx = context(game, m.id, respectLevelLimit, reached);
    if (!present.has(ctx)) future.add(ctx);
  }
  return { current, present, future };
}

export function clearAvailabilityContexts(game: GameData) {
  contexts.delete(game);
}
