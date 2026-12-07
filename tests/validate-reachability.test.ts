import { expect, it, vi } from 'vitest';
import { getAvailability } from '../src/domain/availability';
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

it('documents player-trade evolutions without making them native prerequisites', () => {
  const { game } = fixture(['kadabra', 'alakazam', 'ralts']);
  source(game, 'catch-kadabra', 'kadabra');
  evolution(game, 'kadabra', 'alakazam', null, { trigger: 'player-trade' });
  source(game, 'get-ralts', 'ralts', 5, {
    kind: 'pokemon', id: 'alakazam', quantity: 1, consumed: false,
  });
  const issues = validateAcquisition(game, '');
  expect(issues.map(issue => issue.recordId)).toEqual(['ralts']);
});

it('documents an evolution from an excluded parent', () => {
  const { game } = fixture(['bulbasaur', 'ivysaur']);
  game.exclusions = [{ pokemonId: 'bulbasaur', reason: 'external-connection', explanation: 'Transfer required.', review }];
  evolution(game, 'bulbasaur', 'ivysaur', 16);
  expect(validateAcquisition(game, '')).toEqual([]);
});

it('accepts an explicit exclusion for a source gated by an external Pokemon', () => {
  const { game } = fixture(['bulbasaur', 'ralts', 'kirlia']);
  evolution(game, 'ralts', 'kirlia', 20);
  game.exclusions = [
    { pokemonId: 'bulbasaur', reason: 'external-connection', explanation: 'Transfer required.', review },
    { pokemonId: 'ralts', reason: 'external-connection', explanation: 'Requires a transferred Bulbasaur.', review },
  ];
  const gift = source(game, 'get-ralts', 'ralts', 5, {
    kind: 'pokemon', id: 'bulbasaur', quantity: 1, consumed: false,
  });
  expect(validateAcquisition(game, '')).toEqual([]);
  gift.requirements = { kind: 'pokemon', id: 'ralts', quantity: 1, consumed: false };
  expect(validateAcquisition(game, '').map(issue => issue.recordId)).toEqual(['ralts']);
  gift.requirements = { kind: 'pokemon', id: 'kirlia', quantity: 1, consumed: false };
  expect(validateAcquisition(game, '').map(issue => issue.recordId)).toEqual(['ralts']);
  gift.requirements = { kind: 'all', requirements: [] };
  expect(validateAcquisition(game, '').map(issue => issue.recordId)).toEqual(['ralts']);
});

it('grounds a compatible breeding pair acquired by evolution and an in-game trade', () => {
  const { game } = fixture(['marill', 'azumarill', 'azurill', 'ralts', 'ditto']);
  source(game, 'catch-marill', 'marill', 5, undefined, { genders: ['male'] });
  evolution(game, 'marill', 'azumarill', 18);
  source(game, 'catch-ralts', 'ralts');
  source(game, 'trade-ditto', 'ditto', 5, {
    kind: 'pokemon', id: 'ralts', quantity: 1, consumed: true,
  }, { details: { kind: 'game-trade', offeredPokemonId: 'ralts' } });
  breed(game, 'breed-azurill', ['azumarill'], 'azurill');
  expect(validateAcquisition(game, '')).toEqual([]);
});

it('requires two individuals even when a single gift can have either gender', () => {
  const { game } = fixture(['marill', 'azumarill', 'azurill']);
  evolution(game, 'marill', 'azumarill', 18);
  const gift = source(game, 'gift-marill', 'marill', 5, undefined, { maxUses: 1 });
  breed(game, 'breed-azurill', ['marill', 'azumarill'], 'azurill');
  uncovered(game, 'azurill');
  gift.maxUses = 2;
  expect(validateAcquisition(game, '')).toEqual([]);
});

it('rejects a teaching-only evolution when its teaching item is unreachable', () => {
  const { game } = fixture(['pikachu', 'raichu']);
  const parent = source(game, 'catch-pikachu', 'pikachu');
  game.items.push({ id: 'move-disc', name: 'Move Disc', sources: [], review });
  evolution(game, 'pikachu', 'raichu', null, { conditions: [{
    kind: 'known-move', moveId: 'thunderbolt', moveName: 'Thunderbolt', learning: [{
      kind: 'teach', minimumLevel: 1,
      requirements: { kind: 'item', id: 'move-disc', quantity: 1, consumed: true },
    }],
  }] });
  uncovered(game, 'raichu');
  parent.knownMoveIds = ['thunderbolt'];
  expect(validateAcquisition(game, '')).toEqual([]);
});

it('rejects a pair when its trade consumes the other parent', () => {
  const { game } = fixture(['marill', 'azumarill', 'azurill', 'ditto']);
  const gift = source(game, 'gift-marill', 'marill', 5, undefined, { genders: ['female'], maxUses: 1 });
  evolution(game, 'marill', 'azumarill', 18);
  source(game, 'trade-ditto', 'ditto', 5, {
    kind: 'pokemon', id: 'marill', quantity: 1, consumed: true,
  }, { details: { kind: 'game-trade', offeredPokemonId: 'marill' } });
  breed(game, 'breed-azurill', ['azumarill'], 'azurill');
  uncovered(game, 'azurill');
  gift.maxUses = 2;
  expect(validateAcquisition(game, '')).toEqual([]);
});

it('prioritizes the external requirement and retains encounter details', () => {
  const { game, data } = fixture(['bulbasaur', 'ralts']);
  game.exclusions = [
    { pokemonId: 'bulbasaur', reason: 'external-connection', explanation: 'Transfer required.', review },
    { pokemonId: 'ralts', reason: 'external-connection', explanation: 'Requires a transferred Bulbasaur.', review },
  ];
  source(game, 'get-ralts', 'ralts', 5, { kind: 'all', requirements: [
    { kind: 'milestone', id: 'gate' },
    { kind: 'pokemon', id: 'bulbasaur', quantity: 1, consumed: false },
  ] });
  const result = getAvailability(data, { gameId: 'emerald', milestoneId: 'start', respectLevelLimit: false });
  if (!result.ok) throw new Error('Expected availability for the fixture.');
  const entry = result.value.entries.ralts;
  expect(entry.status).toBe('unavailable');
  expect(entry.blockers[0].code).toBe('external-connection');
  expect(entry.blockers).toContainEqual(expect.objectContaining({ code: 'progress', relatedId: 'gate' }));
});

it('accounts for the Pokemon surrendered in an any-offer trade', () => {
  const { game } = fixture(['marill', 'azurill', 'ditto']);
  const gift = source(game, 'gift-marill', 'marill', 5, undefined, { genders: ['female'], maxUses: 1 });
  source(game, 'trade-ditto', 'ditto', 5, undefined, {
    details: { kind: 'game-trade', offeredPokemonId: null },
  });
  breed(game, 'breed-azurill', ['marill'], 'azurill');
  uncovered(game, 'azurill');
  gift.maxUses = 2;
  expect(validateAcquisition(game, '')).toEqual([]);
});

it('requires the evolving Pokemon and its party partner to coexist', () => {
  const { game } = fixture(['machop', 'machoke', 'poochyena']);
  const gift = source(game, 'gift-machop', 'machop', 5, undefined, { maxUses: 1 });
  source(game, 'trade-poochyena', 'poochyena', 5, {
    kind: 'pokemon', id: 'machop', quantity: 1, consumed: true,
  }, { details: { kind: 'game-trade', offeredPokemonId: 'machop' } });
  evolution(game, 'machop', 'machoke', 32, { conditions: [{ kind: 'party-type', typeId: 'dark' }] });
  uncovered(game, 'machoke');
  gift.maxUses = 2;
  expect(validateAcquisition(game, '')).toEqual([]);
});

it('requires a named party partner from a compatible choice', () => {
  const { game } = fixture(['machop', 'machoke', 'poochyena']);
  game.choices.push({
    id: 'gift-choice', name: 'Gift choice', options: ['machop', 'poochyena'], maximumSelections: 1, review,
  });
  source(game, 'gift-machop', 'machop', 5, undefined, {
    maxUses: 1, choice: { groupId: 'gift-choice', optionId: 'machop' },
  });
  source(game, 'gift-poochyena', 'poochyena', 5, undefined, {
    maxUses: 1, choice: { groupId: 'gift-choice', optionId: 'poochyena' },
  });
  evolution(game, 'machop', 'machoke', 32, { conditions: [{ kind: 'party-pokemon', pokemonId: 'poochyena' }] });
  uncovered(game, 'machoke');
  source(game, 'catch-poochyena', 'poochyena');
  expect(validateAcquisition(game, '')).toEqual([]);
});
