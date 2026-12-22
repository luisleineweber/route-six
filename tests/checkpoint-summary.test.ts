import { expect, it } from 'vitest';
import { compileAvailability } from '../scripts/compile-availability';
import { readSummary, validateSummaryFile } from '../src/data/availability-summary';
import { getAvailability } from '../src/domain/availability';
import { fixture, milestone, source } from './fixtures';

it('matches live access and earliest points for both level policies', () => {
  const { data, game } = fixture(['treecko', 'torchic', 'mudkip', 'poochyena']);
  source(game, 'starter', 'treecko');
  source(game, 'high', 'torchic', 40);
  source(game, 'late', 'mudkip', 10, milestone('future'));
  const file = validateSummaryFile(game, JSON.parse(JSON.stringify(compileAvailability(game))));
  for (const respectLevelLimit of [true, false]) {
    const query = { gameId: game.game.id, milestoneId: 'gate', respectLevelLimit };
    const live = getAvailability(data, query);
    if (!live.ok) throw new Error(live.error.code);
    const summary = readSummary(game, file, query);
    expect(summary.levelLimit).toEqual(live.value.levelLimit);
    for (const [id, entry] of Object.entries(live.value.entries)) {
      expect(summary.entries[id]).toMatchObject({
        status: entry.status, firstMilestoneIds: entry.firstMilestoneIds,
      });
    }
  }
  file.checkpoints['gate:open'][0] = -1;
  expect(() => validateSummaryFile(game, file)).toThrow('Invalid availability summary');
});
