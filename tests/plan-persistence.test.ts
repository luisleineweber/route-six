// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dataset, emerald, initialState } from './local-data';
import App from '../src/App';
import { activeTeam, readLibrary, teamsKey } from '../src/features/planner/local-teams';
const activeText = () => activeTeam(readLibrary()!)?.text ?? null;
import { planStorageKey, writePlan, type Plan } from '../src/features/planner/saved-plan';
import { useAvailability } from '../src/features/planner/use-availability';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const savedPlan: Plan = { page: 'team', state: { ...initialState, team: ['treecko', null, null, null, null, 'absol'] } };
const letsGo = dataset.games.find(game => game.game.id === 'lets-go-pikachu')!;
const letsGoPlan: Plan = { page: 'team', state: { gameId: 'lets-go-pikachu', milestoneId: letsGo.game.planner!.defaultMilestoneId,
  respectLevelLimit: true, ownsExpansions: true, target: 'current-progress', team: ['pikachu-partner', null, null, null, null, null] } };

let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => {
  act(() => root?.unmount()); root = null;
  document.body.innerHTML = '';
  localStorage.clear();
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

function mount(element = createElement(App, { initialGame: emerald })) {
  const container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  act(() => root!.render(element));
  return container;
}
const slotLabel = (slot: number) => document.querySelector(`.team-slot:nth-child(${slot})`)?.getAttribute('aria-label');

describe('plan persistence', () => {
  it('restores the saved plan after start and saves each change', async () => {
    localStorage.setItem(planStorageKey, writePlan(savedPlan));
    mount();
    await vi.waitFor(() => expect(slotLabel(1)).toBe('Team slot 1: Treecko'));
    expect(slotLabel(6)).toBe('Team slot 6: Absol');
    act(() => { document.querySelector<HTMLButtonElement>('button[aria-label="Add Mudkip to team"]')!.click(); });
    expect(activeText()).toBe(writePlan({ ...savedPlan,
      state: { ...savedPlan.state, team: ['treecko', 'mudkip', null, null, null, 'absol'] } }));
  }, 30_000);

  it('previews a link and keeps the original team when saving a copy', async () => {
    localStorage.setItem(planStorageKey, writePlan(savedPlan));
    const linked = writePlan({ ...savedPlan, state: { ...savedPlan.state, team: ['torchic', null, null, null, null, null] } });
    history.replaceState(null, '', `/#${linked}`);
    mount();
    await vi.waitFor(() => expect(slotLabel(1)).toBe('Team slot 1: Torchic'));
    expect(activeText()).toBe(writePlan(savedPlan));
    expect(location.hash).toBe('#' + linked);
    expect(localStorage.getItem(teamsKey)).toBeNull();
    document.querySelector<HTMLInputElement>('.team-preview input')!.value = 'Second team';
    act(() => document.querySelector<HTMLButtonElement>('.team-preview button')!.click());
    expect(readLibrary()!.teams.map(team => team.text)).toEqual([linked, writePlan(savedPlan)]);
    expect(readLibrary()!.teams[0].name).toBe('Second team');
    await vi.waitFor(() => expect(location.hash).toBe(''));
    // A reload without the link keeps the opened plan.
    await vi.waitFor(() => expect(activeText()).toBe(linked));

    // The team menu names the current team and opens the original one again.
    const menu = () => document.querySelector<HTMLDetailsElement>('.team-menu')!;
    expect(menu().querySelector('summary')!.textContent).toContain('Second team');
    menu().open = true;
    const options = [...menu().querySelectorAll<HTMLButtonElement>('.team-menu-option')];
    expect(options.map(option => [option.textContent, option.getAttribute('aria-pressed')])).toEqual([['Second team', 'true'], ['My team', 'false']]);
    act(() => options[1].click());
    await vi.waitFor(() => expect(slotLabel(1)).toBe('Team slot 1: Treecko'));
    expect(menu().open).toBe(false);
    expect(menu().querySelector('summary')!.textContent).toContain('My team');
    expect(readLibrary()!.teams.map(team => team.name).sort()).toEqual(['My team', 'Second team']);
  }, 30_000);

  it('preserves unreadable legacy data with a notice', async () => {
    localStorage.setItem(planStorageKey, writePlan(savedPlan).replace('v=1', 'v=0'));
    mount();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Your saved plan could not be restored.'));
    expect(localStorage.getItem(planStorageKey)).toContain('v=0');
  }, 30_000);

  it('closes details from the start game when the saved plan of another game opens', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    mount();
    // The restore waits for the Let's Go data. Details opened meanwhile belong to Emerald.
    act(() => { document.querySelector<HTMLButtonElement>('button[aria-label="View Treecko details"]')!.click(); });
    await vi.waitFor(() => expect(slotLabel(1)).toBe('Team slot 1: Pikachu (Partner)'));
    await vi.waitFor(() => expect(document.querySelector('.acquisition-dialog')?.hasAttribute('open')).toBe(false));
  }, 30_000);

  it('keeps changes that the player made while the saved plan loaded, and says so', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    mount();
    act(() => { document.querySelector<HTMLButtonElement>('button[aria-label="Add Mudkip to team"]')!.click(); });
    await vi.waitFor(() => expect(document.body.textContent).toContain('The planner kept your changes.'));
    expect(slotLabel(1)).toBe('Team slot 1: Mudkip');
    await vi.waitFor(() => expect(activeText()).toBe(writePlan({ page: 'team',
      state: { ...initialState, team: ['mudkip', null, null, null, null, null] } })));
  }, 30_000);

  it('opens a plan link that the player pastes into an open page', async () => {
    mount();
    await vi.waitFor(() => expect(activeText()).toBeNull());
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    history.replaceState(null, '', '/#main');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(document.querySelector('.plan-notice')).toBeNull();
    history.replaceState(null, '', `/#${writePlan(savedPlan)}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await vi.waitFor(() => expect(slotLabel(1)).toBe('Team slot 1: Treecko'));
    expect(location.hash).toBe('#' + writePlan(savedPlan));
    expect(activeText()).toBeNull();
  }, 30_000);

  it('keeps restoring the saved plan when the skip link changes the hash during start', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    mount();
    history.replaceState(null, '', '/#main');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await vi.waitFor(() => expect(slotLabel(1)).toBe('Team slot 1: Pikachu (Partner)'));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(activeText()).toBe(writePlan(letsGoPlan));
  }, 30_000);

  it('falls back to the saved plan when an invalid plan link arrives during start', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    mount();
    history.replaceState(null, '', '/#v=1&game=emerald');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await vi.waitFor(() => expect(slotLabel(1)).toBe('Team slot 1: Pikachu (Partner)'));
    expect(document.body.textContent).toContain('This plan link is not valid. The planner opened your saved plan.');
    expect(activeText()).toBe(writePlan(letsGoPlan));
  }, 30_000);

  it('saves changes that the player made during start when there is no saved plan', async () => {
    mount();
    act(() => { document.querySelector<HTMLButtonElement>('button[aria-label="Add Mudkip to team"]')!.click(); });
    await vi.waitFor(() => expect(activeText()).toBe(writePlan({ page: 'team',
      state: { ...initialState, team: ['mudkip', null, null, null, null, null] } })));
  }, 30_000);

  it('tells the player when the browser does not save the plan', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null, removeItem: () => {}, clear: () => {},
      setItem: () => { throw new Error('Quota exceeded.'); },
    });
    mount();
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    act(() => { document.querySelector<HTMLButtonElement>('button[aria-label="Add Mudkip to team"]')!.click(); });
    await vi.waitFor(() => expect(document.body.textContent).toContain('This browser did not save your plan.'));
  }, 30_000);

  it('renders the same start page with a saved plan, so hydration has no mismatch', () => {
    const empty = renderToString(createElement(App, { initialGame: emerald }));
    localStorage.setItem(planStorageKey, writePlan(savedPlan));
    expect(renderToString(createElement(App, { initialGame: emerald }))).toBe(empty);
  });
});

describe('plan link copy', () => {
  it('copies a link to the current plan that opens the same plan', async () => {
    const writeText = vi.fn(async (_text: string) => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    localStorage.setItem(planStorageKey, writePlan(savedPlan));
    mount();
    await vi.waitFor(() => expect(slotLabel(1)).toBe('Team slot 1: Treecko'));
    await act(async () => { document.querySelector<HTMLButtonElement>('button[aria-label="Copy plan link"]')!.click(); });
    expect(writeText).toHaveBeenCalledExactlyOnceWith(`${location.origin}/#${writePlan(savedPlan)}`);
    expect(document.body.textContent).toContain('Plan link copied.');
  }, 30_000);

  it('says so when the browser does not allow copying', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: async () => { throw new Error('Denied.'); } } });
    localStorage.setItem(planStorageKey, writePlan(savedPlan));
    mount();
    await vi.waitFor(() => expect(slotLabel(1)).toBe('Team slot 1: Treecko'));
    await act(async () => { document.querySelector<HTMLButtonElement>('button[aria-label="Copy plan link"]')!.click(); });
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Could not copy the link.');
  }, 30_000);
});

describe('access check retry', () => {
  it('starts a new worker and sends the query again instead of reloading the page', async () => {
    const workers: { posted: unknown[]; terminated: boolean; onerror?: (event: { message: string }) => void }[] = [];
    vi.stubGlobal('Worker', class {
      posted: unknown[] = []; terminated = false; onerror?: (event: { message: string }) => void; onmessage?: unknown;
      constructor() { workers.push(this); }
      postMessage(message: unknown) { this.posted.push(message); }
      terminate() { this.terminated = true; }
    });
    let retry = () => {};
    let error: string | null = null;
    function Harness() {
      const result = useAvailability({ ...initialState, target: 'current-progress' }, emerald, true);
      retry = result.retry; error = result.error;
      return null;
    }
    mount(createElement(Harness));
    expect(workers).toHaveLength(1);
    act(() => workers[0].onerror!({ message: 'Worker crashed.' }));
    expect(error).toBe('Worker crashed.');
    act(() => retry());
    expect(error).toBeNull();
    expect(workers).toHaveLength(2);
    expect(workers[1].posted).toHaveLength(1);
  });

  it('shows a worker that cannot start as an access check error that the player can retry', () => {
    let fail = true;
    let made = 0;
    vi.stubGlobal('Worker', class {
      constructor() { if (fail) throw new Error('Workers are blocked.'); made++; }
      postMessage() {}
      terminate() {}
    });
    let retry = () => {};
    let error: string | null = null;
    function Harness() {
      const result = useAvailability({ ...initialState, target: 'current-progress' }, emerald, true);
      retry = result.retry; error = result.error;
      return null;
    }
    mount(createElement(Harness));
    expect(error).toBe('Workers are blocked.');
    fail = false;
    act(() => retry());
    expect(made).toBe(1);
    expect(error).toBeNull();
  });
});
