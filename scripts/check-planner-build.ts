import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { gameLoaders } from '../src/data/game-registry';
import { readSummary, summaryQueries, validateSummaryFile } from '../src/data/availability-summary';
import type { GameData } from '../src/domain/types';
import { matchingCataloguePokemon } from '../src/features/progress/catalogue-filter';

const html = await readFile('dist/index.html', 'utf8');
const cards = html.match(/<article class="pokemon-card\b/g)?.length ?? 0;
const tags = html.match(/<[a-zA-Z][\w-]*/g)?.length ?? 0;
const bytes = Buffer.byteLength(html);
console.log(`Start page: ${bytes} bytes, ${tags} opening tags, ${cards} cards`);
if (cards !== 24 || bytes >= 80_000 || tags >= 1_200) throw new Error('Start page exceeded its rendering budget');

for (const [id, load] of Object.entries(gameLoaders)) {
  const game = await load() as GameData;
  const catalogue = JSON.parse(await readFile(`dist/catalogues/${id}.json`, 'utf8')) as GameData;
  if (catalogue.game.id !== id || catalogue.sources.some(source => source.details.kind !== 'starter')) {
    throw new Error(`Invalid team catalogue for ${id}`);
  }
  const selections = (data: GameData) => matchingCataloguePokemon(data, '', []).map(row => row.ids);
  if (JSON.stringify(selections(game)) !== JSON.stringify(selections(catalogue))) {
    throw new Error(`Catalogue order or forms changed for ${id}`);
  }
  if (!game.game.planner) continue;
  const raw = await readFile(`dist/availability/${id}.json`);
  const start = performance.now();
  const file = validateSummaryFile(game, JSON.parse(raw.toString()));
  const parseMs = performance.now() - start;
  for (const query of summaryQueries(game)) {
    const summary = readSummary(game, file, query);
    if (Object.keys(summary.entries).length !== file.ids.length) throw new Error(`Missing selections in ${id}`);
  }
  console.log(`${id}: ${Object.keys(file.checkpoints).length} queries, ${gzipSync(raw).length} gzip bytes, ${parseMs.toFixed(1)} ms local parse and validation`);
}
