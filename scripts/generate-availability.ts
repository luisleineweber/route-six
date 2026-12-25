import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { GameData } from '../src/domain/types';
import { summaryQueries, validateSummaryFile } from '../src/data/availability-summary';
import { compileAvailability } from './compile-availability';

async function compilerVersion() {
  const hash = createHash('sha256');
  const files = (await readdir('src/domain', { recursive: true })).filter(f => f.endsWith('.ts')).sort();
  for (const file of [...files.map(f => join('src/domain', f)), 'scripts/compile-availability.ts', 'src/data/availability-summary.ts', 'src/features/planner/progress-checkpoints.ts']) {
    hash.update(await readFile(file));
  }
  return hash.digest('hex');
}

export async function generateAvailability(games: GameData[]) {
  const version = await compilerVersion();
  const directory = 'public/availability';
  await mkdir(directory, { recursive: true });
  const fingerprints: Record<string, string> = {};
  for (const game of games) {
    if (!game.game.planner) continue;
    const start = performance.now();
    const id = game.game.id;
    const path = join(directory, id + '.json');
    const fingerprint = createHash('sha256').update(version).update(JSON.stringify(game)).digest('hex');
    fingerprints[id] = fingerprint;
    if (existsSync(path)) {
      const cached = JSON.parse(await readFile(path, 'utf8'));
      if (cached.fingerprint === fingerprint) {
        validateSummaryFile(game, cached);
        console.log(id + ': validated cached summary');
        continue;
      }
    }
    const json = JSON.stringify({ fingerprint, ...compileAvailability(game) });
    validateSummaryFile(game, JSON.parse(json));
    await writeFile(path, json);
    console.log(id, summaryQueries(game).length, 'queries', gzipSync(json).length,
      'gzip bytes', Math.round(performance.now() - start), 'ms');
  }
  await writeFile(join(directory, 'fingerprints.json'), JSON.stringify(fingerprints));
}
