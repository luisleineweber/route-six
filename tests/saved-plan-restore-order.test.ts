// @vitest-environment happy-dom
import { act, createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dataset, emerald, initialState } from './local-data';
import { activeTeam, readLibrary } from '../src/features/planner/local-teams';
const activeText = () => activeTeam(readLibrary()!)?.text ?? null;
import { planStorageKey, writePlan, type Plan } from '../src/features/planner/saved-plan';
import { useSavedPlan } from '../src/features/planner/use-saved-plan';
import type { PlannerPage } from '../src/components/AppHeader';
import type { GameLoadError } from '../src/data/game-loader';
import type { GameData, Result } from '../src/domain/types';
import type { PlannerState } from '../src/features/planner/state';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type LoadResult = Result<GameData, GameLoadError>;
const letsGo = dataset.games.find(game => game.game.id === 'lets-go-pikachu')!;
const letsGoPlan: Plan = { page: 'team', state: { gameId: 'lets-go-pikachu', milestoneId: letsGo.game.planner!.defaultMilestoneId,
  respectLevelLimit: true, ownsExpansions: true, target: 'current-progress', team: ['pikachu-partner', null, null, null, null, null] } };
const torchicPlan: Plan = { page: 'team', state: { ...initialState, team: ['torchic', null, null, null, null, null] } };
const edited: PlannerState = { ...initialState, team: ['mudkip', null, null, null, null, null] };

/** Emerald loads at once. Let's Go waits until the test resolves it, as a slow network would. */
function slowLetsGo() {
  let resolve!: (result: LoadResult) => void;
  const pending = new Promise<LoadResult>(done => { resolve = done; });
  const load = vi.fn(async (gameId: string): Promise<LoadResult> => gameId === 'emerald' ? { ok: true, value: emerald } : pending);
  return {
    load,
    loaded: () => act(async () => { resolve({ ok: true, value: letsGo }); await pending; }),
    failed: () => act(async () => { resolve({ ok: false, error: { code: 'load-failed', gameId: 'lets-go-pikachu', message: 'Network error.' } }); await pending; }),
  };
}

// happy-dom fires hashchange for history.replaceState; browsers do not. The tests
// change the address with replaceState and send hashchange themselves.
let hashChanges = false;
const blockHashChange = (event: Event) => { if (!hashChanges) event.stopImmediatePropagation(); };
const changeHash = () => act(() => {
  hashChanges = true;
  try { window.dispatchEvent(new HashChangeEvent('hashchange')); } finally { hashChanges = false; }
});
beforeEach(() => { window.addEventListener('hashchange', blockHashChange); });

let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => {
  window.removeEventListener('hashchange', blockHashChange);
  act(() => root?.unmount()); root = null;
  document.body.innerHTML = '';
  localStorage.clear();
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

/** A planner reduced to the plan: state, page, and the saved-plan hook. */
function mountPlanner(load: (gameId: string) => Promise<LoadResult>) {
  const view = {} as { state: PlannerState; page: PlannerPage; notice: string | null; noteEdit: () => void;
    setState: (state: PlannerState) => void; setPage: (page: PlannerPage) => void;
    finishGameSwitch: (state: PlannerState) => void };
  function Planner() {
    const [state, setState] = useState(initialState);
    const [page, setPage] = useState<PlannerPage>('team');
    const { notice, noteEdit, noteApplied } = useSavedPlan(state, page, plan => { setState(plan.state); setPage(plan.page); }, load);
    // As in the app: a game switch counts as an edit when the player selects it, not when it ends.
    const finishGameSwitch = (next: PlannerState) => { noteApplied(next); setState(next); };
    Object.assign(view, { state, page, notice, noteEdit, setState, setPage, finishGameSwitch });
    return null;
  }
  root = createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root!.render(createElement(Planner)));
  return view;
}
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });

describe('plan restore order', () => {
  it('opens the saved plan in the view that the player chose during start', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    act(() => view.setPage('progress'));
    await game.loaded();
    expect(view.state).toEqual(letsGoPlan.state);
    expect(view.page).toBe('progress');
    expect(activeText()).toBe(writePlan({ ...letsGoPlan, page: 'progress' }));
  });

  it('removes a link that failed to load when the edits of the player win', async () => {
    history.replaceState(null, '', `/#${writePlan(letsGoPlan)}`);
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    act(() => view.setState(edited));
    await game.failed();
    expect(location.hash).toBe('');
    expect(activeText()).toBe(writePlan({ state: edited, page: 'team' }));
  });

  it('keeps edits from the start when a later invalid link falls back to the saved plan', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    act(() => view.setState(edited));
    history.replaceState(null, '', '/#v=1&game=emerald');
    changeHash();
    await game.loaded();
    await settle();
    expect(view.state).toEqual(edited);
    expect(activeText()).toBe(writePlan({ state: edited, page: 'team' }));
  });

  it('does not apply an older link or remove a newer link from the address', async () => {
    history.replaceState(null, '', `/#${writePlan(letsGoPlan)}`);
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    const newer = `#${writePlan(torchicPlan)}`;
    history.replaceState(null, '', `/${newer}`);
    await game.loaded();
    expect(location.hash).toBe(newer);
    expect(view.state).toEqual(initialState);
    changeHash();
    await settle();
    expect(view.state).toEqual(torchicPlan.state);
    expect(location.hash).toBe(newer);
  });

  it('keeps an opened link in the address while the browser does not save the plan', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, removeItem: () => {}, clear: () => {},
      setItem: () => { throw new Error('Quota exceeded.'); } });
    const link = `#${writePlan(torchicPlan)}`;
    history.replaceState(null, '', `/${link}`);
    const view = mountPlanner(slowLetsGo().load);
    await settle();
    expect(view.state).toEqual(torchicPlan.state);
    expect(location.hash).toBe(link);
    expect(view.notice).toBeNull();
  });
});

describe('plan save rule', () => {
  it('F1: removes a link that failed to load once a later edit is saved', async () => {
    const link = `#${writePlan(letsGoPlan)}`;
    history.replaceState(null, '', `/${link}`);
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    await game.failed();
    expect(location.hash).toBe(link);
    act(() => view.setState(edited));
    expect(activeText()).toBe(writePlan({ state: edited, page: 'team' }));
    // A reload must not open the link over the saved edit.
    expect(location.hash).toBe('');
  });

  it('F2: does not overwrite a saved plan that failed to load when only the page changes', async () => {
    const stored = writePlan(letsGoPlan);
    localStorage.setItem(planStorageKey, stored);
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    await game.failed();
    act(() => view.setPage('progress'));
    expect(activeText()).toBe(stored);
    act(() => view.setState(edited));
    expect(activeText()).toBe(writePlan({ state: edited, page: 'progress' }));
  });

  it('F3: saves an edit at once while the start restore still loads', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    act(() => view.setState(edited));
    expect(activeText()).toBe(writePlan({ state: edited, page: 'team' }));
    await game.loaded();
    expect(view.state).toEqual(edited);
    expect(activeText()).toBe(writePlan({ state: edited, page: 'team' }));
  });

  it('G1: removes a link that failed to load after the saved plan opened, once a later edit is saved', async () => {
    localStorage.setItem(planStorageKey, writePlan(torchicPlan));
    const link = `#${writePlan(letsGoPlan)}`;
    history.replaceState(null, '', `/${link}`);
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    await game.failed();
    await settle();
    expect(view.state).toEqual(torchicPlan.state);
    expect(location.hash).toBe(link);
    act(() => view.setState(edited));
    expect(activeText()).toBe(writePlan({ state: edited, page: 'team' }));
    expect(location.hash).toBe('');
  });

  it('G2: does not overwrite a newer plan from another tab when only the page changes', async () => {
    localStorage.setItem(planStorageKey, writePlan(torchicPlan));
    const view = mountPlanner(slowLetsGo().load);
    await settle();
    expect(view.state).toEqual(torchicPlan.state);
    const otherTab = writePlan({ state: edited, page: 'team' });
    localStorage.setItem(planStorageKey, otherTab);
    act(() => view.setPage('progress'));
    expect(activeText()).toBe(otherTab);
  });

  it('G3: keeps edits that return to the start plan while the saved plan loads', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    act(() => view.setState(edited));
    act(() => view.setState(initialState));
    expect(activeText()).toBe(writePlan({ state: initialState, page: 'team' }));
    await game.loaded();
    expect(view.state).toEqual(initialState);
    expect(activeText()).toBe(writePlan({ state: initialState, page: 'team' }));
  });

  it('R6-1: drops a pasted link when the player goes back before its game loads', async () => {
    const stored = writePlan(torchicPlan);
    localStorage.setItem(planStorageKey, stored);
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    await settle();
    expect(view.state).toEqual(torchicPlan.state);
    history.replaceState(null, '', `/#${writePlan(letsGoPlan)}`);
    changeHash();
    history.replaceState(null, '', '/');
    changeHash();
    await game.loaded();
    expect(view.state).toEqual(torchicPlan.state);
    expect(activeText()).toBe(stored);
  });

  it('R6-1: opens the saved plan when the player leaves a start link before its game loads', async () => {
    localStorage.setItem(planStorageKey, writePlan(torchicPlan));
    history.replaceState(null, '', `/#${writePlan(letsGoPlan)}`);
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    history.replaceState(null, '', '/');
    changeHash();
    await game.loaded();
    await settle();
    expect(view.state).toEqual(torchicPlan.state);
  });

  it('R6-2: keeps the save failure notice when edits win over a loading plan', async () => {
    vi.stubGlobal('localStorage', { getItem: () => writePlan(letsGoPlan), removeItem: () => {}, clear: () => {},
      setItem: () => { throw new Error('Quota exceeded.'); } });
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    act(() => view.setState(edited));
    expect(view.notice).toContain('This browser did not save your plan.');
    await game.loaded();
    expect(view.state).toEqual(edited);
    expect(view.notice).toContain('This browser did not save your plan.');
  });

  it('R6-3: does not apply a loading plan over a game switch that started during the load', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    act(() => view.noteEdit());
    await game.loaded();
    expect(view.state).toEqual(initialState);
    expect(view.notice).toContain('The planner kept your changes.');
  });

  it('keeps the saved team when a failed game switch blocks its restore and the player edits', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    act(() => view.noteEdit());
    await game.loaded();
    act(() => view.setState(edited));
    expect(readLibrary()!.teams.map(team => team.text)).toEqual([writePlan({ state: edited, page: 'team' }), writePlan(letsGoPlan)]);
  });

  it('R6-4: saves a page change when storage had no plan', async () => {
    const view = mountPlanner(slowLetsGo().load);
    await settle();
    act(() => view.setPage('progress'));
    expect(activeText()).toBe(writePlan({ state: initialState, page: 'progress' }));
  });

  it('R7-1: opens a link pasted after an edit during a slow start restore', async () => {
    localStorage.setItem(planStorageKey, writePlan(letsGoPlan));
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    act(() => view.setState(edited));
    history.replaceState(null, '', `/#${writePlan(torchicPlan)}`);
    changeHash();
    await settle();
    expect(view.state).toEqual(torchicPlan.state);
    expect(activeText()).toBe(writePlan({ state: edited, page: 'team' }));
  });

  it('R7-2: a game switch selected before a link does not replace the link when it ends first', async () => {
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    await settle();
    act(() => view.noteEdit());
    const link = `#${writePlan(letsGoPlan)}`;
    history.replaceState(null, '', `/${link}`);
    changeHash();
    act(() => view.finishGameSwitch(edited));
    expect(location.hash).toBe(link);
    await game.loaded();
    expect(view.state).toEqual(letsGoPlan.state);
    expect(activeText()).toBe(writePlan({ state: edited, page: 'team' }));
    expect(location.hash).toBe(link);
  });

  it('R7-3: opens the saved plan at once when the player leaves a slow start link', async () => {
    localStorage.setItem(planStorageKey, writePlan(torchicPlan));
    history.replaceState(null, '', `/#${writePlan(letsGoPlan)}`);
    const view = mountPlanner(slowLetsGo().load);
    history.replaceState(null, '', '/');
    changeHash();
    await settle();
    expect(view.state).toEqual(torchicPlan.state);
  });

  it('R7-4: saves a page change from the load when the start finds no saved plan', async () => {
    history.replaceState(null, '', `/#${writePlan(letsGoPlan)}`);
    const game = slowLetsGo();
    const view = mountPlanner(game.load);
    act(() => view.setPage('progress'));
    await game.failed();
    await settle();
    expect(activeText()).toBe(writePlan({ state: initialState, page: 'progress' }));
  });

  it('R7-5: removes the save failure notice when a later save succeeds', async () => {
    const data = new Map<string, string>();
    let failures = 1;
    vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null, removeItem: (key: string) => { data.delete(key); },
      clear: () => data.clear(), setItem: (key: string, value: string) => {
        if (failures-- > 0) throw new Error('Quota exceeded.');
        data.set(key, value);
      } });
    const view = mountPlanner(slowLetsGo().load);
    await settle();
    act(() => view.setState(edited));
    expect(view.notice).toContain('This browser did not save your plan.');
    act(() => view.setState(torchicPlan.state));
    expect(activeText()).toBe(writePlan(torchicPlan));
    expect(view.notice).toBeNull();
  });
});
