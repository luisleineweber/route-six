import { expect, it } from 'vitest';
import { getAvailability } from '../src/domain/availability';
import { checkTeam } from '../src/domain/team/check-team';
import { selectionDetails } from '../src/features/planner/selection-details';
import { breed, evolution, fixture, none, source } from './fixtures';

it('retains parent proofs and finite-resource conflicts without copying unrelated encounters', () => {
  const { data, game } = fixture(['treecko', 'pikachu', 'pichu', 'poochyena']);
  source(game, 'gift', 'treecko', 5, none, { maxUses: 1 });
  source(game, 'wild', 'pikachu');
  source(game, 'unrelated', 'poochyena');
  breed(game, 'pichu-egg', ['pikachu'], 'pichu');
  const result = getAvailability(data, { gameId: 'emerald', milestoneId: 'gate', respectLevelLimit: true });
  if (!result.ok) throw new Error(result.error.code);
  const team = ['treecko', 'treecko', 'pichu'];
  const details = structuredClone(selectionDetails(game, result.value, team));
  expect(Object.keys(details.entries)).toEqual(['treecko', 'pichu']);
  expect(Object.values(details.paths).some(path => path.pokemonId === 'pikachu')).toBe(true);
  expect(Object.values(details.paths).some(path => path.pokemonId === 'poochyena')).toBe(false);
  expect(checkTeam(details, team, 'current-progress')).toEqual(checkTeam(result.value, team, 'current-progress'));
  expect(checkTeam(details, team, 'current-progress').warnings[0].code).toBe('finite-resource');
});

it('retains the original capture for the timeline of an evolved member', () => {
  const { data, game } = fixture(['treecko', 'grovyle']);
  source(game, 'gift', 'treecko');
  evolution(game, 'treecko', 'grovyle', 16);
  const result = getAvailability(data, { gameId: 'emerald', milestoneId: 'gate', respectLevelLimit: true });
  if (!result.ok) throw new Error(result.error.code);
  const details = selectionDetails(game, result.value, ['grovyle']);
  expect(details.entries.treecko).toEqual(result.value.entries.treecko);
  expect(details.paths[details.entries.treecko.currentPathIds[0]].pokemonId).toBe('treecko');
});
