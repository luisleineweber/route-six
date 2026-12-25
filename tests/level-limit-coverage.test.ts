import { expect, it } from 'vitest';
import { getAvailability } from '../src/domain/availability';
import { rawGame } from '../src/data/games/blue';
import type { Dataset, GameData } from '../src/domain/types';

const blue = rawGame as unknown as GameData;
const data = { games: [blue], pokemon: [], references: [] } as unknown as Dataset;

it('keeps Charizard out of the Blue Gym 4 checkpoint when the level limit applies', () => {
  const result = getAvailability(data, { gameId: 'blue', milestoneId: 'erika-defeated', respectLevelLimit: true });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  expect(result.value.levelLimit).toEqual({ bossId: 'erika', level: 29 });
  const current = Object.values(result.value.entries).flatMap(entry => entry.currentPathIds.map(id => result.value.paths[id]));
  expect(current.filter(path => path.minimumLevel > 29).map(path => `${path.pokemonId} Lv. ${path.minimumLevel}`)).toEqual([]);
  expect(result.value.entries.charizard.status).not.toBe('available');
}, 120_000);
