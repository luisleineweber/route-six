import { writeFile } from 'node:fs/promises';
import { loadRawDataset } from '../src/data/load-dataset';
import { validateDataset } from '../src/data/validate-dataset';
import { partnerGameId } from '../src/data/game-catalogue';
import { partnerVersionIndex } from '../src/domain/partner-versions';

// The page loads one game at a time. This small index lets it name the partner
// version of an exclusive without loading the partner game's data.
const result = validateDataset(await loadRawDataset());
if (!result.ok) {
  for (const issue of result.error) console.error(`${issue.fieldPath} [${issue.recordId ?? 'dataset'}]: ${issue.message}`);
  throw new Error('Partner version index needs valid game data. Run npm run data:check.');
}
const index = partnerVersionIndex(result.value.games, partnerGameId);
await writeFile(new URL('../src/data/partner-version-index.json', import.meta.url), `${JSON.stringify(index, null, 2)}\n`);
