// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { emerald } from './local-data';
import App from '../src/App';

const rendered = vi.hoisted(() => [] as string[]);
vi.mock('../src/features/progress/PokemonCatalogueCard', async original => {
  const module = await original<typeof import('../src/features/progress/PokemonCatalogueCard')>();
  return { PokemonCatalogueCard: (props: Parameters<typeof module.PokemonCatalogueCard>[0]) => {
    rendered.push(props.selectionId);
    return createElement(module.PokemonCatalogueCard, props);
  } };
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('does not render unchanged cards again when details open or a Pokémon joins the team', async () => {
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  await act(async () => root.render(createElement(App, { initialGame: emerald })));
  const click = async (label: string) => {
    rendered.length = 0;
    await act(async () => container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
    return rendered.length;
  };
  expect(rendered.length).toBeGreaterThan(20);
  expect(await click('View Treecko details')).toBe(0);
  expect(await click('Add Treecko to team')).toBe(0);
  // The next add must see the new team, although the callback did not change.
  expect(await click('Add Mudkip to team')).toBe(0);
  const slot = (number: number) => container.querySelector(`.team-slot:nth-child(${number})`)?.getAttribute('aria-label');
  expect([slot(1), slot(2)]).toEqual(['Team slot 1: Treecko', 'Team slot 2: Mudkip']);
  await act(async () => root.unmount());
}, 30_000);
