import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { FullGamePlanner } from '../src/features/full-game/FullGamePlanner';
import { GameContext } from '../src/features/planner/GameContext';
import { createInitialState } from '../src/features/planner/state';
import { emerald } from './local-data';

// DESIGN.md: state that checks apply to each team separately until checks
// across stages are complete.
it('says that each stage team is checked separately', () => {
  const html = renderToStaticMarkup(createElement(GameContext, { value: emerald },
    createElement(FullGamePlanner, { state: createInitialState(emerald), dispatch: () => {} })));
  expect(html).toContain('Each team is checked separately, before its battle.');
});
