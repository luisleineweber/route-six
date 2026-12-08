import en from './messages/en.json';
import type { GameData, SharedData } from '../domain/types';
import type { GameCatalog, SharedCatalog } from './data-catalog';
import { isLocale, preferredLocale, sourceLocale, type Locale } from './locales';
import { localizeGame, localizeShared } from './localize';
import { createTranslate, type Messages, type Translate } from './messages';

/**
 * The active language. It is page-wide state like the colour theme: the URL
 * does not change, the choice is stored in localStorage, and the first visit
 * follows the browser language. English needs no catalogs; every other locale
 * loads its messages and data catalogs before it becomes active.
 */
export const localeStorageKey = 'route-six-locale';

const messageFiles = import.meta.glob<Messages>(['./messages/*.json', '!./messages/en.json'], { import: 'default' });
const sharedFiles = import.meta.glob<SharedCatalog>('../../data/i18n/*/shared.json', { import: 'default' });
const gameFiles = import.meta.glob<GameCatalog>('../../data/i18n/*/games/*.json', { import: 'default' });

interface ActiveLocale { locale: Locale; t: Translate; shared: SharedCatalog | null }
let active: ActiveLocale = { locale: sourceLocale, t: createTranslate(sourceLocale, en), shared: null };
const gameCatalogs = new Map<string, GameCatalog>();
const listeners = new Set<() => void>();

function load<T>(files: Record<string, () => Promise<T>>, path: string): Promise<T> {
  const file = files[path];
  if (!file) throw new Error(`The translation file ${path} is missing.`);
  return file();
}

export function activeLocale(): Locale { return active.locale; }
export function translate(): Translate { return active.t; }

export function subscribeLocale(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The stored choice, else the browser language. Storage can fail in private windows. */
export function initialLocale(): Locale {
  let stored: string | null = null;
  try { stored = window.localStorage.getItem(localeStorageKey); } catch { /* use the browser language */ }
  return isLocale(stored) ? stored : preferredLocale(navigator.languages ?? [navigator.language]);
}

/** Loads the catalog of one game for a locale, so localizedGame() can return it synchronously. */
export async function loadGameCatalog(locale: Locale, gameId: string): Promise<void> {
  if (locale === sourceLocale || gameCatalogs.has(`${locale}/${gameId}`)) return;
  gameCatalogs.set(`${locale}/${gameId}`, await load(gameFiles, `../../data/i18n/${locale}/games/${gameId}.json`));
}

/** Loads the messages, the shared catalog and the catalogs of the given games, then switches the page. */
export async function setLocale(locale: Locale, gameIds: readonly string[], { save = true } = {}): Promise<void> {
  const [messages, shared] = locale === sourceLocale ? [en, null]
    : await Promise.all([load(messageFiles, `./messages/${locale}.json`), load(sharedFiles, `../../data/i18n/${locale}/shared.json`)]);
  await Promise.all(gameIds.map(gameId => loadGameCatalog(locale, gameId)));
  active = { locale, t: createTranslate(locale, messages), shared };
  localizedSharedCache = null;
  document.documentElement.lang = locale;
  if (save) {
    try { window.localStorage.setItem(localeStorageKey, locale); }
    catch (error) { console.warn('The language applies to this visit only. The browser did not save it.', error); }
  }
  listeners.forEach(listener => listener());
}

let localizedSharedCache: { source: SharedData; value: SharedData } | null = null;
export function localizedShared(shared: SharedData): SharedData {
  if (!active.shared) return shared;
  if (localizedSharedCache?.source !== shared) localizedSharedCache = { source: shared, value: localizeShared(shared, active.shared) };
  return localizedSharedCache.value;
}

const localizedGames = new WeakMap<GameData, Map<Locale, GameData>>();
/** The game in the active locale. Call loadGameCatalog() first for a locale other than English. */
export function localizedGame(game: GameData): GameData {
  if (active.locale === sourceLocale) return game;
  const byLocale = localizedGames.get(game) ?? new Map<Locale, GameData>();
  localizedGames.set(game, byLocale);
  let value = byLocale.get(active.locale);
  if (!value) {
    const catalog = gameCatalogs.get(`${active.locale}/${game.game.id}`);
    if (!catalog) throw new Error(`The ${active.locale} catalog of ${game.game.id} has not loaded.`);
    value = localizeGame(game, catalog);
    byLocale.set(active.locale, value);
  }
  return value;
}

/** Translated move name. Move names live in evolution conditions, so the shared catalog holds them by move ID. */
export function moveName(moveId: string, english: string): string {
  if (!active.shared) return english;
  const name = active.shared.moves[moveId];
  if (name === undefined) throw new Error(`Missing translation for move ${moveId}.`);
  return name;
}
