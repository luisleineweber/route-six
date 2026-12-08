import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadRawDataset } from '../src/data/load-dataset';
import { validateDataset } from '../src/data/validate-dataset';
import { gameCatalog, sharedCatalog, type SharedCatalog } from '../src/i18n/data-catalog';
import { translationLocales } from '../src/i18n/locales';
import { glossaryGroups, translateCatalog, type Glossary } from './i18n-glossary';

/**
 * Builds data/i18n/<locale>/games/<gameId>.json from the translated glossaries in
 * output/i18n-work/<locale>/<group>.json, and data/i18n/<locale>/shared.json from
 * output/i18n-work/<locale>/shared.json. Official PokéAPI names in
 * output/i18n-official/<locale>.json replace model translations of items and locations.
 * Pass locales or groups to limit the run:
 *   tsx scripts/i18n-apply.ts de hoenn
 * It stops with a list of missing texts instead of writing an incomplete file.
 */
const args = process.argv.slice(2);
const locales = translationLocales.filter(locale => !args.some(arg => translationLocales.includes(arg as never)) || args.includes(locale));
const groups = Object.keys(glossaryGroups).filter(group => !args.some(arg => arg in glossaryGroups) || args.includes(group));

const result = validateDataset(await loadRawDataset());
if (!result.ok) throw new Error(result.error.map(issue => issue.message).join('\n'));
const games = new Map(result.value.games.map(game => [game.game.id, game]));
/** output/i18n-official/<locale>.json: official item and location names from PokéAPI, by English name. */
type OfficialNames = { items: Record<string, string>; locations: Record<string, string> };
const official = Object.fromEntries(await Promise.all(locales.map(async locale =>
  [locale, JSON.parse(await readFile(resolve('output/i18n-official', `${locale}.json`), 'utf8')) as OfficialNames]))) as Record<string, OfficialNames>;
let failed = false;
for (const locale of locales) {
  await mkdir(resolve('data/i18n', locale, 'games'), { recursive: true });
  const shared = JSON.parse(await readFile(resolve('output/i18n-work', locale, 'shared.json'), 'utf8')) as SharedCatalog;
  const source = sharedCatalog(result.value, result.value.games);
  const missingShared = (Object.keys(source) as (keyof SharedCatalog)[])
    .flatMap(section => Object.keys(source[section]).filter(id => !shared[section]?.[id]?.trim()).map(id => `${section}: ${id}`));
  if (missingShared.length) {
    failed = true;
    console.error(`${locale}/shared: ${missingShared.length} missing texts:\n  ${missingShared.join('\n  ')}`);
  } else {
    const ordered = Object.fromEntries((Object.keys(source) as (keyof SharedCatalog)[]).map(section =>
      [section, Object.fromEntries(Object.keys(source[section]).map(id => [id, shared[section][id]]))]));
    await writeFile(resolve('data/i18n', locale, 'shared.json'), `${JSON.stringify(ordered, null, 2)}\n`);
    console.log(`Wrote data/i18n/${locale}/shared.json`);
  }
  for (const group of groups) {
    const path = resolve('output/i18n-work', locale, `${group}.json`);
    const glossary = JSON.parse(await readFile(path, 'utf8')) as Glossary;
    // Official names win over model translations when the English name matches exactly.
    for (const section of ['locations', 'items'] as const) {
      for (const english of Object.keys(glossary[section] ?? {})) {
        const name = official[locale][section][english];
        if (name) glossary[section][english] = name;
      }
    }
    for (const id of glossaryGroups[group]) {
      const { catalog, missing } = translateCatalog(gameCatalog(games.get(id)!), glossary);
      if (missing.length) {
        failed = true;
        console.error(`${locale}/${id}: ${missing.length} missing texts in ${path}:\n  ${[...new Set(missing)].join('\n  ')}`);
        continue;
      }
      await writeFile(resolve('data/i18n', locale, 'games', `${id}.json`), `${JSON.stringify(catalog, null, 2)}\n`);
      console.log(`Wrote data/i18n/${locale}/games/${id}.json`);
    }
  }
}
if (failed) process.exitCode = 1;
