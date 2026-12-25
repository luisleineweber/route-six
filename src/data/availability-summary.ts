import type { AvailabilityEntry, AvailabilityQuery, AvailabilitySnapshot, GameData } from '../domain/types';
import { pokemonSelections, selectionId } from '../domain/pokemon-selection';
import { progressCheckpoints } from '../features/planner/progress-checkpoints';

export interface SummaryPath {
  sourceId: string;
  evolutionIds: string[];
  minimumLevel: number;
  breeding: boolean;
}

export interface SummaryEntry extends Pick<AvailabilityEntry, 'pokemonId' | 'status' | 'firstMilestoneIds'> {
  noTrade: boolean;
  message: string | null;
  path: SummaryPath | null;
  firstPaths: SummaryPath[];
}

export interface AvailabilitySummary extends Pick<AvailabilitySnapshot, 'query' | 'levelLimit'> {
  entries: Record<string, SummaryEntry>;
}

// Each checkpoint stores one index per selection. Repeated entries share a row.
export interface SummaryFile {
  version: 1;
  gameId: string;
  ids: string[];
  rows: SummaryEntry[];
  checkpoints: Record<string, number[]>;
}

/** Without the expansions a game has other access, so those checkpoints have their own keys. */
export function summaryKey(game: GameData, query: AvailabilityQuery) {
  const base = query.ownsExpansions === false && !!game.game.expansions?.length;
  return query.milestoneId + (query.respectLevelLimit ? ':limited' : ':open') + (base ? ':base' : '');
}

/** Every query that a summary file answers. */
export function summaryQueries(game: GameData): AvailabilityQuery[] {
  return (game.game.expansions?.length ? [true, false] : [true]).flatMap(ownsExpansions => [true, false].flatMap(respectLevelLimit =>
    progressCheckpoints(game, ownsExpansions).map(({ id }) => ({ gameId: game.game.id, milestoneId: id, respectLevelLimit, ownsExpansions }))));
}

export function validateSummaryFile(game: GameData, file: SummaryFile) {
  const fail = () => { throw new Error('Invalid availability summary for ' + game.game.id); };
  const ids = pokemonSelections(game).map(p => selectionId(p.pokemonId, p.formId));
  if (file.version !== 1 || file.gameId !== game.game.id || JSON.stringify(ids) !== JSON.stringify(file.ids)) fail();
  const sources = new Set(game.sources.map(s => s.id));
  const evolutions = new Set(game.evolutions.map(e => e.id));
  const milestones = new Set(game.milestones.map(m => m.id));
  for (const row of file.rows) {
    if (typeof row.noTrade !== 'boolean' || !['available', 'later', 'blocked', 'unavailable'].includes(row.status)
      || (row.status === 'available' || row.status === 'later') !== (row.path !== null)
      || (row.message !== null && typeof row.message !== 'string')
      || row.firstPaths.length !== row.firstMilestoneIds.length
      || Boolean(row.path) !== Boolean(row.firstPaths.length)
      || !row.firstMilestoneIds.every(id => milestones.has(id))) fail();
    for (const path of row.path ? [row.path, ...row.firstPaths] : []) {
      if (!sources.has(path.sourceId) || !path.evolutionIds.every(id => evolutions.has(id))
        || typeof path.breeding !== 'boolean' || !Number.isInteger(path.minimumLevel)
        || path.minimumLevel < 1 || path.minimumLevel > 100) fail();
    }
  }
  const selections = pokemonSelections(game);
  const queries = summaryQueries(game);
  if (Object.keys(file.checkpoints).length !== queries.length) fail();
  for (const query of queries) {
    const indices = file.checkpoints[summaryKey(game, query)];
    if (!Array.isArray(indices) || indices.length !== ids.length || indices.some((index, i) =>
      !Number.isInteger(index) || file.rows[index]?.pokemonId !== selections[i].pokemonId)) fail();
  }
  return file;
}

export function readSummary(game: GameData, file: SummaryFile, query: AvailabilityQuery): AvailabilitySummary {
  const point = game.milestones.find(m => m.id === query.milestoneId)!;
  const boss = game.bosses.find(b => b.id === point.nextBossId);
  const indices = file.checkpoints[summaryKey(game, query)];
  return { query, levelLimit: boss ? { bossId: boss.id, level: boss.highestLevel } : null,
    entries: Object.fromEntries(file.ids.map((id, i) => [id, file.rows[indices[i]]])) };
}

declare const __AVAILABILITY_FINGERPRINTS__: Record<string, string>;

const pending = new WeakMap<GameData, Promise<SummaryFile>>();

export async function loadAvailabilitySummary(game: GameData, query: AvailabilityQuery): Promise<AvailabilitySummary | null> {
  if (query.gameId !== game.game.id || !progressCheckpoints(game, query.ownsExpansions !== false).some(point => point.id === query.milestoneId)) return null;
  const expected = __AVAILABILITY_FINGERPRINTS__[game.game.id];
  if (!expected) return null;
  let request = pending.get(game);
  if (!request) {
    request = fetch(import.meta.env.BASE_URL + 'availability/' + game.game.id + '.json?v=' + expected).then(async response => {
      if (!response.ok) throw new Error('Could not load availability for ' + game.game.id + ' (' + response.status + ')');
      const file = await response.json();
      if (file.fingerprint !== expected) throw new Error('Stale availability summary for ' + game.game.id);
      return validateSummaryFile(game, file);
    }).catch(error => { pending.delete(game); throw error; });
    pending.set(game, request);
  }
  return readSummary(game, await request, query);
}
