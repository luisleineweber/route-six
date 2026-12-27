import { expect, it } from 'vitest';
import { activeTeam, readLibrary, resolveStartupGameId, saveTeam, teamsFor } from '../src/features/planner/local-teams';
import { planStorageKey, writePlan, type Plan } from '../src/features/planner/saved-plan';

const plan = (gameId: string, member: string): Plan => ({ page: 'team', state: {
  team: [member, null, null, null, null, null], gameId, milestoneId: null,
  respectLevelLimit: true, ownsExpansions: true, target: 'current-progress',
} });

it('keeps named copies by game and resolves shared, saved and unknown game IDs', () => {
  const emerald = plan('emerald', 'treecko');
  const moon = plan('moon', 'rowlet');
  const values = new Map([[planStorageKey, writePlan(emerald)]]);
  const storage = () => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  });
  expect(resolveStartupGameId('#' + writePlan(moon), storage)).toBe('moon');
  expect(values.size).toBe(1);
  const first = saveTeam(moon, undefined, 'Alola', storage)!;
  expect(resolveStartupGameId('', storage)).toBe('moon');
  expect(resolveStartupGameId('#' + writePlan(plan('unknown', 'rowlet')), storage)).toBe('moon');
  const second = saveTeam(plan('moon', 'litten'), undefined, 'Alola', storage)!;
  expect(second.name).toBe('Alola 2');
  const library = readLibrary(storage)!;
  expect(activeTeam(library)).toEqual(second);
  expect(teamsFor(library, 'moon')).toEqual([second, first]);
  expect(teamsFor(library, 'emerald')[0].text).toBe(writePlan(emerald));
  expect(saveTeam(plan('moon', 'popplio'), first, undefined, storage)).toBeTruthy();
  expect(saveTeam(moon, first, undefined, storage)).toBeNull();
});
