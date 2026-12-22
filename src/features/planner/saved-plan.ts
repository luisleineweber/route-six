import type { GameLoadError } from '../../data/game-loader';
import { gameLoadMessage } from '../../data/game-loader';
import { pokemonSelections, selectionId } from '../../domain/pokemon-selection';
import type { GameData, PlanningTarget, Result } from '../../domain/types';
import type { PlannerPage } from '../../components/AppHeader';
import { progressCheckpoints } from './progress-checkpoints';
import type { PlannerState } from './state';

/**
 * One plan format for the browser storage and for shared links. It is a URL
 * query string, so a link stays short and readable:
 * `v=1&game=emerald&team=treecko,,,,,absol&milestone=…&limit=1&target=current-progress&page=team`.
 * `expansions=0` appears only when the player switched the paid expansions off.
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
  if (!state.ownsExpansions) params.set('expansions', '0');
  params.set('target', state.target);
  params.set('page', page);
  // A comma is valid in a URL fragment and keeps the team readable. IDs never contain one.
  return params.toString().replaceAll('%2C', ',');
}

/** Checks the format only. `checkPlan` then checks the plan against the game data. */
export function readPlan(text: string): Plan | null {
  const params = new URLSearchParams(text);
  const gameId = params.get('game');
  const team = params.get('team')?.split(',').map(id => id || null);
  const limit = params.get('limit');
  const expansions = params.get('expansions');
  const target = params.get('target') as PlanningTarget;
  const page = params.get('page') as PlannerPage;
  if (params.get('v') !== planVersion || !gameId || team?.length !== 6 || (limit !== '1' && limit !== '0')
    || (expansions !== null && expansions !== '0')
    || !targets.includes(target) || !pages.includes(page)) return null;
  return { page, state: { gameId, team, milestoneId: params.get('milestone'), respectLevelLimit: limit === '1',
    ownsExpansions: expansions === null, target } };
}

export function checkPlan(plan: Plan, game: GameData): boolean {
  const selections = new Set(pokemonSelections(game).map(selection => selectionId(selection.pokemonId, selection.formId)));
  const milestones = progressCheckpoints(game, plan.state.ownsExpansions).map(milestone => milestone.id);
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

export function isPlanLink(hash: string): boolean {
  return linkedPlan(hash) !== null;
}

/** Storage access can throw, for example when site data is blocked. The page then works without it. */
export function readStored(storage: () => PlanStorage): string | null {
  try { return storage().getItem(planStorageKey); }
  catch (error) { console.warn('The browser did not give access to the saved plan.', error); return null; }
}

/**
 * Removes an invalid saved plan. The check for a valid plan waits for game
 * data, so another tab can save a new plan meanwhile; that plan stays.
 */
function removeStored(storage: () => PlanStorage, text: string) {
  try { if (storage().getItem(planStorageKey) === text) storage().removeItem(planStorageKey); }
  catch (error) { console.warn('The browser did not remove the saved plan.', error); }
}

export function savePlan(storage: () => PlanStorage, plan: Plan): { ok: true } | { ok: false; error: unknown } {
  try { storage().setItem(planStorageKey, writePlan(plan)); return { ok: true }; }
  catch (error) { return { ok: false, error }; }
}

/**
 * `invalid`: the link can never open, so the page removes it from the address.
 * `load-failed`: the game data did not load, so the link stays for a reload.
 */
export type LinkStatus = 'none' | 'opened' | 'invalid' | 'load-failed';

export interface RestoredPlan {
  plan: (Plan & { game: GameData }) | null;
  notice: string | null;
  link: LinkStatus;
  /** The saved plan did not load and stays in storage, so the page must not overwrite it unasked. */
  storedKept: boolean;
}

/**
 * Finds the plan to show. A plan link has priority over the saved plan. At
 * start, `fallback` opens the saved plan when there is no usable link; for a
 * link that the player opens in a running page, the current plan stays. The
 * player sees a notice when a link or saved plan cannot open.
 */
export async function restorePlan({ hash, storage, loadGame, fallback }: {
  hash: string; storage: () => PlanStorage; loadGame: LoadGame; fallback: boolean;
}): Promise<RestoredPlan> {
  const linkText = linkedPlan(hash);
  let link: LinkStatus = 'none';
  let linkNotice: string | null = null;
  if (linkText !== null) {
    const opened = await openPlan(linkText, loadGame);
    if (opened.ok) return { plan: opened.plan, notice: null, link: 'opened', storedKept: false };
    console.warn('Plan link did not open:', opened.message);
    link = opened.reason === 'load-failed' ? 'load-failed' : 'invalid';
    linkNotice = link === 'load-failed'
      ? `This plan link could not open. ${opened.message} Reload the page to try again.`
      : 'This plan link is not valid.';
  }
  if (!fallback) return { plan: null, notice: linkNotice && link === 'invalid' ? `${linkNotice} The planner kept your plan.` : linkNotice, link, storedKept: false };
  const stored = readStored(storage);
  if (stored === null) return { plan: null, notice: linkNotice && `${linkNotice} The planner started a new plan.`, link, storedKept: false };
  const opened = await openPlan(stored, loadGame);
  if (opened.ok) return { plan: opened.plan, notice: linkNotice && `${linkNotice} The planner opened your saved plan.`, link, storedKept: false };
  console.warn('Saved plan did not open:', opened.message);
  if (opened.reason === 'load-failed') return { plan: null, notice: `${linkNotice ?? ''} Your saved plan could not open. ${opened.message}`.trim(), link, storedKept: true };
  removeStored(storage, stored);
  return { plan: null, notice: `${linkNotice ?? ''} Your saved plan could not be restored. The planner started a new plan.`.trim(), link, storedKept: false };
}
