import type { GameLoadError } from '../../data/game-loader';
import { gameLoadMessage } from '../../data/game-loader';
import { pokemonSelections, selectionId } from '../../domain/pokemon-selection';
import type { GameData, PlanningTarget, Result } from '../../domain/types';
import type { PlannerPage } from '../../components/AppHeader';
import type { PlannerState } from './state';

/**
 * One plan format for the browser storage and for shared links. It is a URL
 * query string, so a link stays short and readable:
 * `v=1&game=emerald&team=treecko,,,,,absol&milestone=…&limit=1&target=current-progress&page=team`.
 * Change `planVersion` when the format changes; older plans are then discarded with a notice.
 */
export const planVersion = '1';
export const planStorageKey = 'route-six-plan';

export interface Plan { state: PlannerState; page: PlannerPage }

export type PlanStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type LoadGame = (gameId: string) => Promise<Result<GameData, GameLoadError>>;

const pages: readonly PlannerPage[] = ['team', 'progress'];
const targets: readonly PlanningTarget[] = ['current-progress', 'whole-game'];

export function writePlan({ state, page }: Plan): string {
  const params = new URLSearchParams({ v: planVersion, game: state.gameId, team: state.team.map(id => id ?? '').join(',') });
  if (state.milestoneId !== null) params.set('milestone', state.milestoneId);
  params.set('limit', state.respectLevelLimit ? '1' : '0');
  params.set('target', state.target);
  params.set('page', page);
  // A comma is valid in a URL fragment and keeps the team readable. IDs never contain one.
  return params.toString().replaceAll('%2C', ',');
}

/** Checks the format only. `checkPlan` then checks the plan against the game data. */
function readPlan(text: string): Plan | null {
  const params = new URLSearchParams(text);
  const gameId = params.get('game');
  const team = params.get('team')?.split(',').map(id => id || null);
  const limit = params.get('limit');
  const target = params.get('target') as PlanningTarget;
  const page = params.get('page') as PlannerPage;
  if (params.get('v') !== planVersion || !gameId || team?.length !== 6 || (limit !== '1' && limit !== '0')
    || !targets.includes(target) || !pages.includes(page)) return null;
  return { page, state: { gameId, team, milestoneId: params.get('milestone'), respectLevelLimit: limit === '1', target } };
}

function checkPlan(plan: Plan, game: GameData): boolean {
  const selections = new Set(pokemonSelections(game).map(selection => selectionId(selection.pokemonId, selection.formId)));
  const milestones = game.game.planner?.checkpoints.map(point => point.milestoneId) ?? [];
  return plan.state.team.every(id => id === null || selections.has(id))
    && (game.game.planner === null ? plan.state.milestoneId === null : milestones.includes(plan.state.milestoneId ?? ''));
}

type Opened = { ok: true; plan: Plan & { game: GameData } } | { ok: false; reason: 'invalid' | 'load-failed'; message: string };

async function openPlan(text: string, loadGame: LoadGame): Promise<Opened> {
  const plan = readPlan(text);
  if (!plan) return { ok: false, reason: 'invalid', message: 'The plan has a wrong or old format.' };
  const loaded = await loadGame(plan.state.gameId);
  if (!loaded.ok) return loaded.error.code === 'unknown-game'
    ? { ok: false, reason: 'invalid', message: gameLoadMessage(loaded.error) }
    : { ok: false, reason: 'load-failed', message: gameLoadMessage(loaded.error) };
  if (!checkPlan(plan, loaded.value)) return { ok: false, reason: 'invalid', message: `The plan does not match the ${loaded.value.game.name} data.` };
  return { ok: true, plan: { ...plan, game: loaded.value } };
}

/** A hash is a plan link when it has a format version. Other hashes, such as `#main`, are not. */
function linkedPlan(hash: string): string | null {
  const text = hash.replace(/^#/, '');
  return new URLSearchParams(text).has('v') ? text : null;
}

/** Storage access can throw, for example when site data is blocked. The page then works without it. */
function readStored(storage: () => PlanStorage): string | null {
  try { return storage().getItem(planStorageKey); }
  catch (error) { console.warn('The browser did not give access to the saved plan.', error); return null; }
}

function removeStored(storage: () => PlanStorage) {
  try { storage().removeItem(planStorageKey); }
  catch (error) { console.warn('The browser did not remove the saved plan.', error); }
}

export function savePlan(storage: () => PlanStorage, plan: Plan): { ok: true } | { ok: false; error: unknown } {
  try { storage().setItem(planStorageKey, writePlan(plan)); return { ok: true }; }
  catch (error) { return { ok: false, error }; }
}

export interface RestoredPlan {
  plan: (Plan & { game: GameData }) | null;
  notice: string | null;
  fromLink: boolean;
}

/**
 * Finds the plan to show at start. A plan link has priority over the saved
 * plan. The player sees a notice when a link or saved plan cannot open.
 */
export async function restorePlan({ hash, storage, loadGame }: {
  hash: string; storage: () => PlanStorage; loadGame: LoadGame;
}): Promise<RestoredPlan> {
  const link = linkedPlan(hash);
  let linkNotice: string | null = null;
  if (link !== null) {
    const opened = await openPlan(link, loadGame);
    if (opened.ok) return { plan: opened.plan, notice: null, fromLink: true };
    console.warn('Plan link did not open:', opened.message);
    linkNotice = 'This plan link is not valid.';
  }
  const stored = readStored(storage);
  const fromLink = link !== null;
  if (stored === null) return { plan: null, notice: linkNotice && `${linkNotice} The planner started a new plan.`, fromLink };
  const opened = await openPlan(stored, loadGame);
  if (opened.ok) return { plan: opened.plan, notice: linkNotice && `${linkNotice} The planner opened your saved plan.`, fromLink };
  console.warn('Saved plan did not open:', opened.message);
  if (opened.reason === 'load-failed') return { plan: null, notice: `${linkNotice ?? ''} Your saved plan could not open. ${opened.message}`.trim(), fromLink };
  removeStored(storage);
  return { plan: null, notice: `${linkNotice ?? ''} Your saved plan could not be restored. The planner started a new plan.`.trim(), fromLink };
}
