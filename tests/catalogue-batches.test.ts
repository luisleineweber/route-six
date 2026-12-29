import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { emerald } from './local-data';
import { GameContext } from '../src/features/planner/GameContext';
import { PokemonSearch } from '../src/features/progress/PokemonSearch';
import { firstBatchSize } from '../src/features/progress/use-progressive-count';

describe('Catalogue batches', () => {
  it('renders 24 cards with full group counts and a manual continuation', () => {
    const html = renderToStaticMarkup(createElement(GameContext, { value: emerald }, createElement(PokemonSearch, {
      snapshot: null, target: 'whole-game', progressPage: false, team: Array(6).fill(null), activeSlot: null,
      onSwap: () => {}, onAdd: () => {}, onDetails: () => {}, onCancel: () => {},
    })));
    expect(emerald.profiles.length).toBeGreaterThan(firstBatchSize);
    expect(html.match(/<article\b/g)).toHaveLength(24);
    expect(html).toContain('Show more');
    expect(html).toContain('202 Pokémon');
  });
});
