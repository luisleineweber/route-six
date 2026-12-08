import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Dataset } from '../src/domain/types';
import { checkLocale, type TranslationIssue } from '../src/i18n/check-translations';
import { translationLocales } from '../src/i18n/locales';

const json = async (path: string): Promise<unknown> => {
  try { return JSON.parse(await readFile(resolve(path), 'utf8')); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
};

/** Checks every translation file against the English messages and data. */
export async function checkTranslations(dataset: Dataset): Promise<TranslationIssue[]> {
  const messages = await json('src/i18n/messages/en.json');
  const issues: TranslationIssue[] = [];
  for (const locale of translationLocales) {
    const gameDir = resolve('data/i18n', locale, 'games');
    const ids = (await readdir(gameDir).catch(() => [] as string[])).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5));
    const games = Object.fromEntries(await Promise.all(ids.map(async id => [id, await json(`data/i18n/${locale}/games/${id}.json`)])));
    issues.push(...checkLocale(locale, { messages, shared: dataset, games: dataset.games }, {
      messages: await json(`src/i18n/messages/${locale}.json`),
      shared: await json(`data/i18n/${locale}/shared.json`),
      games,
    }));
  }
  return issues;
}
