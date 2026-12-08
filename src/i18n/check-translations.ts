import type { GameData, SharedData } from '../domain/types';
import { gameCatalog, sharedCatalog } from './data-catalog';
import type { TranslationLocale } from './locales';

export interface TranslationIssue { file: string; path: string; message: string }

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort().join(',');

/**
 * Compares a translation with its English source: the same keys at every level,
 * a non-empty string for every text, and the same {placeholders} in every message.
 */
export function compareTranslation(file: string, source: unknown, translated: unknown, path = ''): TranslationIssue[] {
  const issue = (message: string) => [{ file, path: path || '(root)', message }];
  if (typeof source === 'string') {
    if (typeof translated !== 'string' || !translated.trim()) return issue('Missing or empty text.');
    if (placeholders(source) !== placeholders(translated)) {
      return issue(`Placeholders differ: expected {${placeholders(source)}}, found {${placeholders(translated)}}.`);
    }
    return [];
  }
  if (!source || typeof source !== 'object') throw new Error(`Unexpected source value at ${file} ${path}`);
  if (!translated || typeof translated !== 'object' || Array.isArray(translated)) return issue('Missing section.');
  const expected = source as Record<string, unknown>;
  const actual = translated as Record<string, unknown>;
  return [
    ...Object.keys(expected).flatMap(key => compareTranslation(file, expected[key], actual[key], path ? `${path}.${key}` : key)),
    ...Object.keys(actual).filter(key => !(key in expected)).map(key => ({ file, path: path ? `${path}.${key}` : key, message: 'Unknown key.' })),
  ];
}

export interface LocaleFiles {
  messages: unknown;
  shared: unknown;
  games: Record<string, unknown>;
}

/** Every issue of one locale. Game catalogs follow the games in the dataset. */
export function checkLocale(locale: TranslationLocale, english: { messages: unknown; shared: SharedData; games: readonly GameData[] }, files: LocaleFiles): TranslationIssue[] {
  return [
    ...compareTranslation(`src/i18n/messages/${locale}.json`, english.messages, files.messages),
    ...compareTranslation(`data/i18n/${locale}/shared.json`, sharedCatalog(english.shared, english.games), files.shared),
    ...english.games.flatMap(game => compareTranslation(`data/i18n/${locale}/games/${game.game.id}.json`, gameCatalog(game), files.games[game.game.id])),
    ...Object.keys(files.games).filter(id => !english.games.some(game => game.game.id === id))
      .map(id => ({ file: `data/i18n/${locale}/games/${id}.json`, path: '(root)', message: 'No game has this ID.' })),
  ];
}
