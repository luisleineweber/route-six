import { expect, it, vi } from 'vitest';
import { compileAvailability } from '../scripts/compile-availability';
import { loadAvailabilitySummary, readSummary, summaryQueries, validateSummaryFile } from '../src/data/availability-summary';
import { getAvailability } from '../src/domain/availability';
import { capability, fixture, milestone, none, source } from './fixtures';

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

it('leaves expansion Pokémon out when the player does not own the expansions', () => {
  const { data, game } = fixture(['treecko', 'torchic', 'mudkip']);
  game.game.expansions = [{ id: 'isle-pass', name: 'Isle Pass' }];
  game.capabilities.push({ id: 'isle-pass', name: 'Isle Pass', requirements: none, review: game.game.review });
  game.milestones.find(point => point.id === 'optional')!.expansionId = 'isle-pass';
  game.game.planner!.checkpoints.push({ ...game.game.planner!.checkpoints[0], milestoneId: 'optional' });
  source(game, 'starter', 'treecko');
  source(game, 'isle', 'torchic', 5, capability('isle-pass'));
  const file = validateSummaryFile(game, JSON.parse(JSON.stringify(compileAvailability(game))));
  // The expansion point exists only for owners.
  expect(Object.keys(file.checkpoints).sort()).toEqual(['gate:limited', 'gate:limited:base', 'gate:open', 'gate:open:base', 'optional:limited', 'optional:open']);
  for (const query of summaryQueries(game)) {
    const live = getAvailability(data, query);
    if (!live.ok) throw new Error(live.error.code);
    const summary = readSummary(game, file, query);
    for (const [id, entry] of Object.entries(live.value.entries)) expect(summary.entries[id].status).toBe(entry.status);
    expect(summary.entries.torchic.status).toBe(query.ownsExpansions ? 'available' : 'blocked');
  }
});

it('rejects a structurally valid stale checkpoint and retries with the build fingerprint', async () => {
  const { game } = fixture(['treecko']);
  source(game, 'starter', 'treecko');
  const file = compileAvailability(game);
  const query = summaryQueries(game)[0];
  const fetchSummary = vi.fn()
    .mockResolvedValueOnce(Response.json({ ...file, fingerprint: 'old' }))
    .mockResolvedValueOnce(Response.json({ ...file, fingerprint: 'current' }));
  vi.stubGlobal('__AVAILABILITY_FINGERPRINTS__', { [game.game.id]: 'current' });
  vi.stubGlobal('fetch', fetchSummary);
  try {
    await expect(loadAvailabilitySummary(game, query)).rejects.toThrow('Stale availability summary');
    await expect(loadAvailabilitySummary(game, query)).resolves.toEqual(readSummary(game, file, query));
    expect(fetchSummary).toHaveBeenLastCalledWith('/availability/' + game.game.id + '.json?v=current');
  } finally {
    vi.unstubAllGlobals();
  }
});
