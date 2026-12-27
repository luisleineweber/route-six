import { defaultGameId, gameLoaders } from '../../data/game-registry';
import { isPlanLink, planStorageKey, readPlan, writePlan, type Plan, type PlanStorage } from './saved-plan';

export const teamsKey = 'route-six-teams-v1';
export interface LocalTeam { name: string; text: string }
export interface Library { active: string; teams: LocalTeam[] }
const browser = () => window.localStorage;

function validText(text: unknown): text is string {
  if (typeof text !== 'string') return false;
  const plan = readPlan(text);
  return !!plan && Object.hasOwn(gameLoaders, plan.state.gameId);
}

// Keep the legacy value intact. The first successful write migrates all entries together.
export function readLibrary(storage: () => PlanStorage = browser): Library | null {
  try {
    const data = storage();
    const raw = data.getItem(teamsKey);
    if (raw === null) {
      const text = data.getItem(planStorageKey);
      if (text === null) return { active: defaultGameId, teams: [] };
      return validText(text) ? { active: readPlan(text)!.state.gameId, teams: [{ name: 'My team', text }] } : null;
    }
    const value = JSON.parse(raw);
    if (!value || typeof value.active !== 'string' || !Array.isArray(value.teams)
      || !value.teams.every((item: LocalTeam) => item && typeof item.name === 'string' && item.name.trim() && validText(item.text))
      || !activeTeam(value)) return null;
    return value;
  } catch (error) {
    console.warn('Cannot read local teams.', error);
    return null;
  }
}

// Most recently selected team comes first within each game.
export function teamsFor(library: Library, gameId: string) {
  return library.teams.filter(team => readPlan(team.text)!.state.gameId === gameId);
}
export function activeTeam(library: Library) {
  return teamsFor(library, library.active)[0];
}

export function resolveStartupGameId(hash = window.location.hash, storage: () => PlanStorage = browser) {
  const link = hash.slice(1);
  if (isPlanLink(hash) && validText(link)) return readPlan(link)!.state.gameId;
  return readLibrary(storage)?.active ?? defaultGameId;
}

export function saveTeam(plan: Plan, previous: LocalTeam | undefined, name?: string, storage = browser as () => PlanStorage) {
  const library = readLibrary(storage);
  if (!library) return null;
  const active = plan.state.gameId;
  const index = previous ? library.teams.findIndex(team => team.name === previous.name && team.text === previous.text) : -1;
  if (previous && index < 0) return null; // Another tab changed this team.
  if (index >= 0) library.teams.splice(index, 1);
  const base = name?.trim() || previous?.name || 'My team';
  let title = base;
  for (let n = 2; teamsFor(library, active).some(team => team.name === title); n++) title = base + ' ' + n;
  const team = { name: title, text: writePlan(plan) };
  try {
    storage().setItem(teamsKey, JSON.stringify({ active, teams: [team, ...library.teams] }));
    return team;
  } catch (error) {
    console.warn('Cannot save local team.', error);
    return null;
  }
}
