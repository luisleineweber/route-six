import { loadRawDataset } from '../src/data/load-dataset';
import { validateDataset } from '../src/data/validate-dataset';
import { checkGameAssets } from './check-assets';
import { checkBaseStatCoverage } from '../src/data/base-stats';

import { generateAvailability } from './generate-availability';
import { partnerGameId } from '../src/data/game-catalogue';
import { partnerVersionIndex } from '../src/domain/partner-versions';
import { mkdir, writeFile } from 'node:fs/promises';

const result = validateDataset(await loadRawDataset());
if (!result.ok) {
  for (const issue of result.error) console.error(`${issue.fieldPath} [${issue.recordId ?? 'dataset'}]: ${issue.message}`);
  process.exitCode = 1;
} else {
  const issues = [...await checkGameAssets(result.value), ...checkBaseStatCoverage(result.value.games)];
  if (issues.length) {
    for (const issue of issues) console.error(`${issue.fieldPath} [${issue.recordId}]: ${issue.message}`);
    process.exitCode = 1;
  } else {
    if (process.argv.includes('--compile')) {
      const index = partnerVersionIndex(result.value.games, partnerGameId);
      await writeFile('src/data/partner-version-index.json', JSON.stringify(index, null, 2) + '\n');
      await mkdir('public/catalogues', { recursive: true });
      for (const game of result.value.games) {
        // Team mode uses starter forms, excluded base forms, evolution labels and type analysis.
        // Keep encounter and breeding proofs in the separate progress module.
        const catalogue = { ...game, catalogueOnly: true,
          sources: game.sources.filter(source => source.details.kind === 'starter'),
          breedingRules: [], exclusions: game.exclusions.filter(exclusion => exclusion.formId === null), items: game.items.map(item => ({ ...item, sources: [] })) };
        await writeFile(`public/catalogues/${game.game.id}.json`, JSON.stringify(catalogue));
      }
      await generateAvailability(result.value.games);
    }
    for (const game of result.value.games) {
      console.log(`${game.game.name}: ${game.profiles.length} profiles, ${game.milestones.length} milestones, ${game.sources.length} sources, ${game.evolutions.length} evolutions, ${game.breedingRules.length} breeding rules. Data and local image checks passed.`);
    }
  }
}
