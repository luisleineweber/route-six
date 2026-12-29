import { describe, expect, it, vi } from 'vitest';
import { dataset, emerald, initialState } from './local-data';
import { planStorageKey, restorePlan, savePlan, writePlan, type Plan } from '../src/features/planner/saved-plan';
import type { GameData } from '../src/domain/types';

const letsGo = dataset.games.find(game => game.game.id === 'lets-go-pikachu')!;
const sword = dataset.games.find(game => game.game.id === 'sword')!;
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
  state: { gameId: 'lets-go-pikachu', milestoneId: letsGo.game.planner!.defaultMilestoneId, respectLevelLimit: true, ownsExpansions: true,
    target: 'current-progress', team: ['pikachu-partner', null, null, null, null, null] },
};
const swordPlan: Plan = {
  page: 'progress',
  state: { gameId: 'sword', milestoneId: sword.game.planner!.defaultMilestoneId, respectLevelLimit: true, ownsExpansions: false,
    target: 'current-progress', team: Array(6).fill(null) },
};
const restore = (options: { hash?: string; storage?: () => ReturnType<typeof memoryStorage>; fallback?: boolean; load?: Parameters<typeof restorePlan>[0]['loadGame'] }) =>
  restorePlan({ hash: options.hash ?? '', storage: options.storage ?? (() => memoryStorage()), loadGame: options.load ?? loadGame,
    fallback: options.fallback ?? true });

describe('saved plan', () => {
  it('restores the stored plan with its game, team forms, milestone, level limit, target, and page', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(letsGoPlan) });
    const result = await restore({ storage: () => storage });
    expect(result.notice).toBeNull();
    expect(result.plan?.game).toBe(letsGo);
    expect(result.plan?.state).toEqual(letsGoPlan.state);
    expect(result.plan?.page).toBe('team');
  });

  it('keeps the expansions switched off in a stored plan and in a plan link', async () => {
    const text = writePlan(swordPlan);
    expect((await restore({ storage: () => memoryStorage({ [planStorageKey]: text }) })).plan?.state).toEqual(swordPlan.state);
    expect((await restore({ hash: `#${text}` })).plan?.state).toEqual(swordPlan.state);
  });

  it('counts the expansions as owned in a plan from before the expansion switch', async () => {
    const text = writePlan({ ...swordPlan, state: { ...swordPlan.state, ownsExpansions: true } });
    expect(text).not.toContain('expansions');
    expect((await restore({ hash: `#${text}` })).plan?.state.ownsExpansions).toBe(true);
  });

  it('rejects an expansion milestone only while the expansions are off', async () => {
    const point = swordPlan.state.milestoneId;
    const game: GameData = { ...sword, milestones: sword.milestones.map(milestone =>
      milestone.id === point ? { ...milestone, expansionId: 'isle-of-armor' } : milestone) };
    const load = async () => ({ ok: true as const, value: game });
    expect((await restore({ hash: `#${writePlan(swordPlan)}`, load })).link).toBe('invalid');
    const owned = writePlan({ ...swordPlan, state: { ...swordPlan.state, ownsExpansions: true } });
    expect((await restore({ hash: `#${owned}`, load })).link).toBe('opened');
  });

  it('starts with no plan and no notice when nothing is stored or storage is blocked', async () => {
    expect(await restore({})).toEqual({ plan: null, notice: null, link: 'none', storedKept: false });
    expect(await restore({ storage: brokenStorage })).toEqual({ plan: null, notice: null, link: 'none', storedKept: false });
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
    ['an unknown expansion value', writePlan(swordPlan).replace('expansions=0', 'expansions=2')],
    ['too many team slots', writePlan(emeraldPlan).replace('absol', 'absol,absol')],
    ['an unknown page', writePlan(emeraldPlan).replace('page=progress', 'page=settings')],
  ])('discards a stored plan with %s and says so', async (_case, text) => {
    const storage = memoryStorage({ [planStorageKey]: text });
    const result = await restore({ storage: () => storage });
    expect(result.plan).toBeNull();
    expect(result.notice).toMatch(/saved plan/i);
    expect(storage.data.has(planStorageKey)).toBe(false);
  });

  it('keeps a plan that another tab saved while the invalid plan was checked', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(emeraldPlan).replace('treecko', 'pikachu-partner') });
    const result = await restore({ storage: () => storage, load: async gameId => {
      storage.setItem(planStorageKey, writePlan(letsGoPlan));
      return loadGame(gameId);
    } });
    expect(result.plan).toBeNull();
    expect(storage.data.get(planStorageKey)).toBe(writePlan(letsGoPlan));
  });

  it('keeps a saved plan whose game only failed to load and says so', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(emeraldPlan) });
    const result = await restore({ storage: () => storage,
      load: async gameId => ({ ok: false, error: { code: 'load-failed', gameId, message: 'Network error.' } }) });
    expect(result.plan).toBeNull();
    expect(result.notice).toMatch(/could not open/i);
    expect(result.storedKept).toBe(true);
    expect(storage.data.get(planStorageKey)).toBe(writePlan(emeraldPlan));
  });
});

describe('plan link', () => {
  it('takes priority over the stored plan', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(emeraldPlan) });
    const result = await restore({ hash: `#${writePlan(letsGoPlan)}`, storage: () => storage });
    expect(result).toMatchObject({ link: 'opened', notice: null });
    expect(result.plan?.state).toEqual(letsGoPlan.state);
  });

  it('ignores a hash that is not a plan link, such as the skip link target', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(emeraldPlan) });
    const result = await restore({ hash: '#main', storage: () => storage });
    expect(result).toMatchObject({ link: 'none', notice: null });
    expect(result.plan?.state).toEqual(emeraldPlan.state);
  });

  it('says that an invalid link did not open and falls back to the stored plan', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(emeraldPlan) });
    const result = await restore({ hash: `#${writePlan(emeraldPlan).replace('treecko', 'not-a-pokemon')}`, storage: () => storage });
    expect(result.link).toBe('invalid');
    expect(result.notice).toMatch(/link is not valid/i);
    expect(result.plan?.state).toEqual(emeraldPlan.state);
    expect(storage.data.get(planStorageKey)).toBe(writePlan(emeraldPlan));
  });

  it('reports a link whose game failed to load as a load failure, not as an invalid link', async () => {
    const result = await restore({ hash: `#${writePlan(letsGoPlan)}`,
      load: async gameId => ({ ok: false, error: { code: 'load-failed', gameId, message: 'Network error.' } }) });
    expect(result.link).toBe('load-failed');
    expect(result.notice).toMatch(/could not open/i);
    expect(result.notice).not.toMatch(/not valid/i);
  });

  it('opens only the link when the page is already open, and keeps the current plan when the link is invalid', async () => {
    const storage = memoryStorage({ [planStorageKey]: writePlan(emeraldPlan) });
    const opened = await restore({ hash: `#${writePlan(letsGoPlan)}`, storage: () => storage, fallback: false });
    expect(opened.plan?.state).toEqual(letsGoPlan.state);
    const invalid = await restore({ hash: '#v=1&game=emerald', storage: () => storage, fallback: false });
    expect(invalid).toMatchObject({ plan: null, link: 'invalid' });
    expect(invalid.notice).toMatch(/kept your plan/i);
    expect(await restore({ hash: '#main', storage: () => storage, fallback: false })).toEqual({ plan: null, notice: null, link: 'none', storedKept: false });
  });
});
