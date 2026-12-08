import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadRawDataset } from '../src/data/load-dataset';
import { validateDataset } from '../src/data/validate-dataset';
import { gameCatalog, sharedCatalog } from '../src/i18n/data-catalog';
import { catalogTexts, emptyGlossary, glossaryGroups } from './i18n-glossary';

/**
 * Writes the English sources that translators work from, to output/i18n-source:
 * - shared.json: the shared catalog (same keys as data/i18n/<locale>/shared.json)
 * - games/<gameId>.json: each game catalog (same keys as data/i18n/<locale>/games/<gameId>.json)
 * - glossary/<group>.json: each English text once per section, mapped to itself.
 * Translate a glossary into output/i18n-work/<locale>/<group>.json, then run scripts/i18n-apply.ts.
 */
const result = validateDataset(await loadRawDataset());
if (!result.ok) throw new Error(result.error.map(issue => issue.message).join('\n'));
const games = new Map(result.value.games.map(game => [game.game.id, game]));
const root = resolve('output/i18n-source');
await mkdir(resolve(root, 'games'), { recursive: true });
await mkdir(resolve(root, 'glossary'), { recursive: true });
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
await writeFile(resolve(root, 'shared.json'), json(sharedCatalog(result.value, result.value.games)));

const grouped = new Set(Object.values(glossaryGroups).flat());
const ungrouped = [...games.keys()].filter(id => !grouped.has(id));
if (ungrouped.length) throw new Error(`Add these games to a glossary group: ${ungrouped.join(', ')}`);

for (const [group, ids] of Object.entries(glossaryGroups)) {
  const glossary = emptyGlossary();
  for (const id of ids) {
    const game = games.get(id);
    if (!game) throw new Error(`Glossary group ${group} names an unknown game: ${id}`);
    const catalog = gameCatalog(game);
    await writeFile(resolve(root, 'games', `${id}.json`), json(catalog));
    for (const [section, text] of catalogTexts(catalog)) glossary[section][text] = text;
  }
  await writeFile(resolve(root, 'glossary', `${group}.json`), json(glossary));
  const size = Object.values(glossary).reduce((total, section) => total + Object.keys(section).length, 0);
  console.log(`${group}: ${ids.length} games, ${size} distinct texts.`);
}
console.log(`Wrote the English sources to ${root}.`);
