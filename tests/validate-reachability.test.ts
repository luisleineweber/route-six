import { expect, it, vi } from 'vitest';
import { validateAcquisition } from '../src/data/validate-acquisition';
import { breed, evolution, fixture, review, source } from './fixtures';

vi.mock('./local-data', async () => ({
  dataset: { games: [(await import('../src/data/games/emerald')).rawGame], pokemon: [] },
}));

function uncovered(game: ReturnType<typeof fixture>['game'], id: string) {
  expect(validateAcquisition(game, '')).toContainEqual({
    recordId: id,
    fieldPath: 'pokemon.json',
    message: 'Species or form has no grounded source, evolution, or exclusion.',
  });
}

it('rejects an evolution whose item has no source', () => {
  const { game } = fixture(['pikachu', 'raichu']);
  source(game, 'catch-pikachu', 'pikachu');
  game.items.push({ id: 'thunder-stone', name: 'Thunder Stone', sources: [], review });
  evolution(game, 'pikachu', 'raichu', null, {
    trigger: 'use-item',
    itemId: 'thunder-stone',
    requirements: { kind: 'item', id: 'thunder-stone', quantity: 1, consumed: true },
  });
  uncovered(game, 'raichu');
});

it('rejects breeding when neither grounded Pokemon can be the mother', () => {
  const { game } = fixture(['marill', 'azumarill', 'azurill']);
  source(game, 'catch-marill', 'marill', 5, undefined, { genders: ['male'] });
  source(game, 'catch-azumarill', 'azumarill', 5, undefined, { genders: ['male'] });
  breed(game, 'breed-azurill', ['marill', 'azumarill'], 'azurill');
  uncovered(game, 'azurill');
});

it('rejects a source that requires an excluded Pokemon', () => {
  const { game } = fixture(['bulbasaur', 'ralts']);
  game.exclusions = [{ pokemonId: 'bulbasaur', reason: 'external-connection', explanation: 'Transfer required.', review }];
  source(game, 'get-ralts', 'ralts', 5, {
    kind: 'pokemon', id: 'bulbasaur', quantity: 1, consumed: false,
  });
  uncovered(game, 'ralts');
});
