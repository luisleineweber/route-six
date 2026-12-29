import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AcquisitionPath, AvailabilitySnapshot, GameData, PlanningTarget, PokemonProfile } from '../src/domain/types';
import { GameContext } from '../src/features/planner/GameContext';
import { PokemonSearch } from '../src/features/progress/PokemonSearch';
import { matchingCataloguePokemon, matchingCatalogueSelection } from '../src/features/progress/catalogue-filter';

const review = { referenceIds: ['gen7-dex'], checkedOn: '2026-11-23' };
const rattata: PokemonProfile = {
  pokemonId: 'rattata', regionalDex: 15, types: ['normal'], spriteSrc: '/pokemon/19.png',
  genders: ['male', 'female'], breeding: null, review,
  forms: [{ formId: 'rattata-alola', types: ['dark', 'normal'], spriteSrc: '/pokemon/rattata-alola.png',
    genders: ['male', 'female'], breeding: null, review }],
};
const pikachu: PokemonProfile = {
  pokemonId: 'pikachu', regionalDex: 25, types: ['electric'], spriteSrc: '/pokemon/25.png',
  genders: ['male', 'female'], breeding: null, review,
};

function fixture(id: string, region: string): GameData {
  return {
    game: { id, region, name: id, generation: 7, firstMilestoneId: 'start', breeding: null, planner: null, review },
    profiles: [pikachu, rattata], typeChart: { typeIds: ['normal', 'dark', 'electric'], matrix: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], review },
    milestones: [], bosses: [],
    locations: [{ id: 'field', name: 'Field', requirements: { kind: 'all', requirements: [] }, review }],
    capabilities: [], items: [], choices: [], breedingRules: [], evolutions: [], exclusions: [],
    sources: [{ id: 'local-rattata', pokemonId: 'rattata', formId: 'rattata-alola', locationId: 'field',
      requirements: { kind: 'all', requirements: [] }, level: { kind: 'fixed', value: 3 }, genders: ['male', 'female'],
      maxUses: null, choice: null, details: { kind: 'wild', method: 'grass', ratePercent: 20 }, review }],
  };
}

const alola = fixture('sun', 'Alola');
const kanto = fixture('lets-go-pikachu', 'Kanto');

const path: AcquisitionPath = {
  id: 'field-catch', pokemonId: 'rattata', formId: 'rattata-alola', sourceIds: ['local-rattata'],
  evolutionIds: [], breedingSteps: [], genders: ['male', 'female'], minimumLevel: 3, requiredLevel: 3,
  firstMilestoneIds: [], choices: [], claims: [], coProductIds: [],
};

const snapshot: AvailabilitySnapshot = {
  query: { gameId: 'lets-go-pikachu', milestoneId: 'start', respectLevelLimit: true },
  levelLimit: null, choiceGroups: [], resourceLimits: {}, paths: { [path.id]: path },
  entries: {
    rattata: { pokemonId: 'rattata', status: 'later', currentPathIds: [], futurePathIds: ['standard-catch'],
      firstMilestoneIds: [], blockers: [] },
    'rattata-alola': { pokemonId: 'rattata', status: 'available', currentPathIds: [path.id], futurePathIds: [],
      firstMilestoneIds: [], blockers: [] },
  },
};

function render(game: GameData, data: AvailabilitySnapshot | null, target: PlanningTarget = 'whole-game') {
  return renderToStaticMarkup(createElement(GameContext, { value: game }, createElement(PokemonSearch, {
    snapshot: data, progressPage: data !== null, target,
    team: Array(6).fill(null), activeSlot: null, onAdd: () => {}, onSwap: () => {}, onDetails: () => {}, onCancel: () => {},
  })));
}

describe('Catalogue forms', () => {
  it('shows the Alolan sprite in Alola and keeps one result per Pokédex entry', () => {
    const html = render(alola, null);
    expect(html.match(/<article\b/g)).toHaveLength(2);
    expect(html).toContain('2 Pokémon');
    expect(html).toContain('/pokemon/rattata-alola.png');
    expect(html).toContain('aria-label="View Rattata (Alolan Form) details"');
    expect(html).toContain('aria-label="Add Rattata (Alolan Form) to team"');
    expect(html.indexOf('#015')).toBeLessThan(html.indexOf('#025'));
  });

  it('shows the regional form first when the game excludes the base form', () => {
    const hisui: GameData = { ...fixture('legends-arceus', 'Hisui'), exclusions: [{ pokemonId: 'rattata', formId: null,
      reason: 'external-connection', explanation: 'Only the regional form lives here.', review }] };
    const html = render(hisui, null);
    expect(html).toContain('/pokemon/rattata-alola.png');
    expect(html).not.toContain('/pokemon/19.png');
    expect(matchingCataloguePokemon(hisui, 'rattata', []).map(row => row.ids)).toEqual([['rattata-alola', 'rattata']]);
  });

  it('keeps the Kanto default in Let’s Go and searches the alternate name and types', () => {
    expect(render(kanto, null)).toContain('/pokemon/19.png');
    expect(render(kanto, null)).not.toContain('/pokemon/rattata-alola.png');
    for (const [query, types] of [['alolan rattata 15', []], ['', ['dark']]] as const) {
      expect(matchingCataloguePokemon(kanto, query, types).map(row => row.ids)).toEqual([['rattata-alola']]);
    }
    expect(matchingCataloguePokemon(kanto, 'alolan rattata', ['electric'])).toEqual([]);
  });

  it('shows the form available at the selected point with that form’s catch and actions', () => {
    const html = render(kanto, snapshot, 'current-progress');
    expect(html.match(/<article\b/g)).toHaveLength(1);
    expect(html).toContain('/pokemon/rattata-alola.png');
    // The Available now chip names the status, so the card shows only the source.
    expect(html).toContain('<span>Field');
    expect(html).not.toContain('Now: Field');
    expect(html).toContain('aria-label="Add Rattata (Alolan Form) to team"');
    expect(html).toContain('Available now or later<span class="chip-count">1</span>');
    expect(html).toContain('Available later<span class="chip-count">1</span>');
  });

  it('uses the selected status to choose a form from the name and type results', () => {
    const [item] = matchingCataloguePokemon(kanto, 'rattata', []);
    expect(matchingCatalogueSelection(item.ids, snapshot, 'available')).toBe('rattata-alola');
    expect(matchingCatalogueSelection(item.ids, snapshot, 'later')).toBe('rattata');
    const [alolan] = matchingCataloguePokemon(kanto, 'rattata', ['dark']);
    expect(matchingCatalogueSelection(alolan.ids, snapshot, 'later')).toBeUndefined();
  });
});

describe('catalogue search filters', () => {
  it('indexes once per game and filters the generation of each form', () => {
    const game = fixture('sun', 'Alola');
    let reads = 0;
    Object.defineProperty(game, 'sources', { get() { reads++; return []; } });
    expect(matchingCataloguePokemon(game, 'rattata', [], { generation: 7 })[0].ids).toEqual(['rattata-alola']);
    expect(matchingCataloguePokemon(game, 'rattata', ['dark'], { generation: 1 })).toEqual([]);
    expect(reads).toBe(1);
  });

  it('uses the game dex, evolution edges and legendary classification independently', () => {
    const game = fixture('sun', 'Alola');
    game.profiles.push({ ...pikachu, pokemonId: 'zapdos', regionalDex: undefined });
    game.evolutions.push({ id: 'evolve', fromPokemonId: 'rattata', toPokemonId: 'raticate',
      trigger: 'level-up', minimumLevel: 20, itemId: null, conditions: [], genderTransitions: null,
      requirements: { kind: 'all', requirements: [] }, coProductIds: [], review });
    expect(matchingCataloguePokemon(game, 'zapdos', [])).toHaveLength(1);
    expect(matchingCataloguePokemon(game, 'zapdos', [], { regional: true })).toEqual([]);
    expect(matchingCataloguePokemon(game, 'zapdos', [], { excludeLegendary: true })).toEqual([]);
    expect(matchingCataloguePokemon(game, 'rattata', [], { fullyEvolved: true })[0].ids).toEqual(['rattata-alola']);
  });

  it('matches a new type and a resistance to a team weakness on the same form', () => {
    const game = fixture('sun', 'Alola');
    game.typeChart.matrix[2] = [2, 0, 1];
    const filters = { missingType: true, defensive: true };
    expect(matchingCataloguePokemon(game, '', [], filters, ['rattata', null]).flatMap(row => row.ids))
      .toEqual(['rattata-alola']);
    expect(matchingCataloguePokemon(game, '', [], filters, ['rattata', 'rattata-alola'])).toEqual([]);
    expect(matchingCataloguePokemon(game, 'rattata', [], { missingType: true }, ['rattata-alola'])).toEqual([]);
  });

  it('applies checkpoint status and trade restrictions to the same form', () => {
    const access = { query: snapshot.query, levelLimit: null, entries: {
      rattata: { ...snapshot.entries.rattata, noTrade: true, message: null, path: null, firstPaths: [] },
      'rattata-alola': { ...snapshot.entries['rattata-alola'], noTrade: false, message: null, path: null, firstPaths: [] },
    } };
    expect(matchingCataloguePokemon(kanto, 'rattata', [], { noTrading: true }, [], access)[0].ids).toEqual(['rattata']);
    expect(matchingCataloguePokemon(kanto, 'rattata', [], { beforeGym: true }, [], access)[0].ids).toEqual(['rattata-alola']);
    expect(matchingCataloguePokemon(kanto, 'rattata', [], { noTrading: true, beforeGym: true }, [], access)).toEqual([]);
  });
});
