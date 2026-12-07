// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emerald, initialState } from './local-data';
import App from '../src/App';
import { planStorageKey, writePlan, type Plan } from '../src/features/planner/saved-plan';
import { useAvailability } from '../src/features/planner/use-availability';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const savedPlan: Plan = { page: 'team', state: { ...initialState, team: ['treecko', null, null, null, null, 'absol'] } };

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
    expect(localStorage.getItem(planStorageKey)).toBe(writePlan({ ...savedPlan,
      state: { ...savedPlan.state, team: ['treecko', 'mudkip', null, null, null, 'absol'] } }));
  }, 30_000);

  it('opens a plan link before the saved plan and removes the link from the address', async () => {
    localStorage.setItem(planStorageKey, writePlan(savedPlan));
    const linked = writePlan({ ...savedPlan, state: { ...savedPlan.state, team: ['torchic', null, null, null, null, null] } });
    history.replaceState(null, '', `/#${linked}`);
    mount();
    await vi.waitFor(() => expect(slotLabel(1)).toBe('Team slot 1: Torchic'));
    expect(location.hash).toBe('');
    // A reload without the link keeps the opened plan.
    await vi.waitFor(() => expect(localStorage.getItem(planStorageKey)).toBe(linked));
  }, 30_000);

  it('shows a notice when it discards a saved plan', async () => {
    localStorage.setItem(planStorageKey, writePlan(savedPlan).replace('v=1', 'v=0'));
    mount();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Your saved plan could not be restored.'));
    expect(localStorage.getItem(planStorageKey)).toBeNull();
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
    mount();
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
});
