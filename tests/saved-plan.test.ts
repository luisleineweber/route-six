import { describe, expect, it, vi } from 'vitest';
import { dataset, emerald, initialState } from './local-data';
import { planStorageKey, restorePlan, savePlan, writePlan, type Plan } from '../src/features/planner/saved-plan';
import type { GameData } from '../src/domain/types';

const letsGo = dataset.games.find(game => game.game.id === 'lets-go-pikachu')!;
const games = new Map<string, GameData>(dataset.games.map(game => [game.game.id, game]));
const loadGame = vi.fn(async (gameId: string) => {
  const game = games.get(gameId);
  return game ? { ok: true as const, value: game } : { ok: false as const, error: { code: 'unknown-game' as const, gameId } };
});

function memoryStorage(values: Record<string, string> = {}) {
  const data = new Map(Object.entries(values));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
    data,
  };
}
const brokenStorage = () => { throw new Error('Site data is blocked.'); };

const emeraldPlan: Plan = {
  page: 'progress',
  state: { ...initialState, milestoneId: emerald.game.planner!.checkpoints[2].milestoneId, respectLevelLimit: false,
    target: 'whole-game', team: ['treecko', null, 'mudkip', null, null, 'absol'] },
};
const letsGoPlan: Plan = {
  page: 'team',
  state: { gameId: 'lets-go-pikachu', milestoneId: letsGo.game.planner!.defaultMilestoneId, respectLevelLimit: true,
    target: 'current-progress', team: ['pikachu-partner', null, null, null, null, null] },
};
const restore = (options: { hash?: string; storage?: () => ReturnType<typeof memoryStorage> }) =>
  restorePlan({ hash: options.hash ?? '', storage: options.storage ?? (() => memoryStorage()), loadGame });

describe('saved plan', () => {
  it('restores the stored plan with its game, team forms, milestone, level limit, target, and page', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(letsGoPlan) });
    const result = await restore({ storage: () => storage });
    expect(result.notice).toBeNull();
    expect(result.plan?.game).toBe(letsGo);
    expect(result.plan?.state).toEqual(letsGoPlan.state);
    expect(result.plan?.page).toBe('team');
  });

  it('starts with no plan and no notice when nothing is stored or storage is blocked', async () => {
    expect(await restore({})).toEqual({ plan: null, notice: null, fromLink: false });
    expect(await restore({ storage: brokenStorage })).toEqual({ plan: null, notice: null, fromLink: false });
  });

  it('saves the plan, and reports a blocked storage without throwing', () => {
    const storage = memoryStorage();
    expect(savePlan(() => storage, emeraldPlan)).toEqual({ ok: true });
    expect(storage.data.get(planStorageKey)).toBe(writePlan(emeraldPlan));
    expect(savePlan(brokenStorage, emeraldPlan).ok).toBe(false);
  });

  it.each([
    ['an old format version', writePlan(emeraldPlan).replace('v=1', 'v=0')],
    ['text that is not a plan', '{"team":["treecko"]}'],
    ['an unknown game', writePlan(emeraldPlan).replace('game=emerald', 'game=gold-x')],
    ['a Pokémon that is not in the game', writePlan(emeraldPlan).replace('treecko', 'pikachu-partner')],
    ['a milestone from another game', writePlan({ ...emeraldPlan, state: { ...emeraldPlan.state, milestoneId: letsGoPlan.state.milestoneId } })],
    ['too many team slots', writePlan(emeraldPlan).replace('absol', 'absol,absol')],
    ['an unknown page', writePlan(emeraldPlan).replace('page=progress', 'page=settings')],
  ])('discards a stored plan with %s and says so', async (_case, text) => {
    const storage = memoryStorage({ [planStorageKey]: text });
    const result = await restore({ storage: () => storage });
    expect(result.plan).toBeNull();
    expect(result.notice).toMatch(/saved plan/i);
    expect(storage.data.has(planStorageKey)).toBe(false);
  });
});

describe('plan link', () => {
  it('takes priority over the stored plan', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(emeraldPlan) });
    const result = await restore({ hash: `#${writePlan(letsGoPlan)}`, storage: () => storage });
    expect(result).toMatchObject({ fromLink: true, notice: null });
    expect(result.plan?.state).toEqual(letsGoPlan.state);
  });

  it('ignores a hash that is not a plan link, such as the skip link target', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(emeraldPlan) });
    const result = await restore({ hash: '#main', storage: () => storage });
    expect(result).toMatchObject({ fromLink: false, notice: null });
    expect(result.plan?.state).toEqual(emeraldPlan.state);
  });

  it('says that an invalid link did not open and falls back to the stored plan', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(emeraldPlan) });
    const result = await restore({ hash: `#${writePlan(emeraldPlan).replace('treecko', 'not-a-pokemon')}`, storage: () => storage });
    expect(result.fromLink).toBe(true);
    expect(result.notice).toMatch(/link/i);
    expect(result.plan?.state).toEqual(emeraldPlan.state);
    expect(storage.data.get(planStorageKey)).toBe(writePlan(emeraldPlan));
  });
});
