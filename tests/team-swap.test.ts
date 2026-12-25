// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { emerald } from './local-data';
import { loadGame } from '../src/data/game-loader';
import App from '../src/App';
import { GameContext } from '../src/features/planner/GameContext';
import { PokemonCatalogueCard } from '../src/features/progress/PokemonCatalogueCard';
import { SwapTeamDialog } from '../src/features/team/SwapTeamDialog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const card = (canAdd: boolean) => renderToStaticMarkup(createElement(GameContext, { value: emerald },
  createElement(PokemonCatalogueCard, {
    selectionId: 'silcoon', progressPage: false, activeSlot: null,
    canAdd, onAdd: () => {}, onSwap: () => {}, onDetails: () => {},
  })));

const swapChoices = (pokemonId: string, team: string[]) => {
  const html = renderToStaticMarkup(createElement(GameContext, { value: emerald },
    createElement(SwapTeamDialog, { pokemonId, team, onSwap: () => {}, onClose: () => {} })));
  return [...html.matchAll(/<button type="button" class="swap-option"([^>]*)aria-label="([^"]+)"/g)]
    .map(([, attributes, label]) => `${label}${attributes.includes('disabled') ? ' (disabled)' : ''}`);
};

const fullTeam = ['swampert', 'gardevoir', 'aggron', 'altaria', 'roselia', 'absol'];

describe('swapping into a full team', () => {
  it('shows the add button while the team has room', () => {
    const html = card(true);
    expect(html).toContain('aria-label="Add Silcoon to team"');
    expect(html).not.toContain('swap-button');
  });

  it('shows a swap button instead of the add button when the team is full', () => {
    const html = card(false);
    expect(html).toContain('aria-label="Swap Silcoon into team"');
    expect(html).not.toContain('Add Silcoon to team');
  });

  it('lists every team member as a swap choice by slot', () => {
    expect(swapChoices('silcoon', fullTeam)).toEqual([
      'Replace Swampert in slot 1', 'Replace Gardevoir in slot 2', 'Replace Aggron in slot 3',
      'Replace Altaria in slot 4', 'Replace Roselia in slot 5', 'Replace Absol in slot 6',
    ]);
  });

  it('disables only the slots that already hold the incoming Pokémon', () => {
    expect(swapChoices('absol', ['absol', 'gardevoir', 'aggron', 'altaria', 'roselia', 'absol'])).toEqual([
      'Absol is already in slot 1 (disabled)', 'Replace Gardevoir in slot 2', 'Replace Aggron in slot 3',
      'Replace Altaria in slot 4', 'Replace Roselia in slot 5', 'Absol is already in slot 6 (disabled)',
    ]);
  });

  it('explains that no slot can change when every slot holds the incoming Pokémon', () => {
    const html = renderToStaticMarkup(createElement(GameContext, { value: emerald },
      createElement(SwapTeamDialog, { pokemonId: 'absol', team: Array(6).fill('absol'), onSwap: () => {}, onClose: () => {} })));
    expect(html).toContain('<p id="swap-hint">Every slot already has Absol.</p>');
    expect(html).toContain('aria-label="Cancel swap"');
    expect(swapChoices('absol', Array(6).fill('absol')).every(choice => choice.endsWith('(disabled)'))).toBe(true);
  });
});

describe('focus after a swap', () => {
  let root: ReturnType<typeof createRoot> | null = null;
  afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; });

  const button = (label: string, scope: ParentNode = document) => {
    const element = scope.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    if (!element) throw new Error(`Missing button: ${label}`);
    return element;
  };
  const click = (element: HTMLElement) => act(() => { element.click(); });

  it('swaps the partner form from the catalogue into a full team', async () => {
    const loaded = await loadGame('lets-go-pikachu');
    if (!loaded.ok) throw new Error(JSON.stringify(loaded.error));
    const container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
    act(() => root!.render(createElement(App, { initialGame: loaded.value })));
    const catalogue = document.getElementById('pokemon-search')!;
    for (const name of ['Bulbasaur', 'Ivysaur', 'Venusaur', 'Charmander', 'Charmeleon', 'Charizard']) {
      click(button(`Add ${name} to team`, catalogue));
    }

    // Pikachu is the first card after the first batch. Without scrolling, the button loads the next one.
    click(catalogue.querySelector<HTMLButtonElement>('.catalogue-more')!);
    click(button('Swap Pikachu (Partner) into team', catalogue));
    click(button('Replace Charizard in slot 6', document.querySelector('.swap-dialog')!));
    expect(document.querySelector('.team-slot:nth-child(6)')?.getAttribute('aria-label'))
      .toBe('Team slot 6: Pikachu (Partner)');
  }, 30_000);

  it('moves focus to the team slot that got the new Pokémon when the swap starts in the details dialog', () => {
    const container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
    act(() => root!.render(createElement(App, { initialGame: emerald })));
    const catalogue = document.getElementById('pokemon-search')!;
    for (const name of ['Treecko', 'Grovyle', 'Sceptile', 'Torchic', 'Combusken', 'Blaziken']) click(button(`Add ${name} to team`, catalogue));

    click(button('View Mudkip details', catalogue));
    click(Array.from(document.querySelectorAll<HTMLButtonElement>('.dialog-footer button')).find(element => element.textContent?.includes('Swap Mudkip into team'))!);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Replace Treecko in slot 1');
    const focusCalls: { label: string | null; options?: FocusOptions }[] = [];
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
      focusCalls.push({ label: this.getAttribute('aria-label'), options });
      focus.call(this, options);
    };
    try { click(button('Replace Blaziken in slot 6', document.querySelector('.swap-dialog')!)); }
    finally { HTMLElement.prototype.focus = focus; }
    // The team section can be far above the catalogue. Focus must not scroll the page there.
    expect(focusCalls.filter(call => call.label === 'View Mudkip details')).toEqual([{ label: 'View Mudkip details', options: { preventScroll: true } }]);

    expect(document.querySelector('.acquisition-dialog')!.hasAttribute('open')).toBe(false);
    expect(document.querySelector('.swap-dialog')!.hasAttribute('open')).toBe(false);
    const focused = document.activeElement as HTMLElement;
    expect(focused.getAttribute('aria-label')).toBe('View Mudkip details');
    expect(focused.closest('.team-slot')?.getAttribute('aria-label')).toBe('Team slot 6: Mudkip');
  }, 30_000);
});
