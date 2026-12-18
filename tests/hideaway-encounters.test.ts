import { describe, expect, it } from 'vitest';
import { getAvailability } from '../src/domain/availability';
import { validateDataset } from '../src/data/validate-dataset';
import { capability, fixture, milestone, none, review, source } from './fixtures';
import { progressContent } from '../src/features/export/progress-content';
import { encounterInstructions } from '../src/components/encounter-presentation';

function hideawayFixture(requirements = capability('grand-underground')) {
  const value = fixture(['wurmple']);
  delete value.game.profiles[0].regionalDex;
  value.game.capabilities.push({ id: 'grand-underground', name: 'Explore the Grand Underground', requirements: milestone('gate'), review });
  const encounter = source(value.game, 'hideaway-wurmple', 'wurmple', 5, requirements,
    { details: { kind: 'hideaway', pool: 'rare' } });
  return { ...value, encounter };
}

describe('Grand Underground hideaway encounters', () => {
  it('opens a hideaway spawn with the Grand Underground action and names its pool', () => {
    const { data, game, encounter } = hideawayFixture();
    const checked = validateDataset(data);
    expect(checked.ok, JSON.stringify(checked)).toBe(true);
    const early = getAvailability(data, { gameId: game.game.id, milestoneId: 'start', respectLevelLimit: false });
    const later = getAvailability(data, { gameId: game.game.id, milestoneId: 'gate', respectLevelLimit: false });
    if (!early.ok || !later.ok) throw new Error('Fixture query failed');
    expect(early.value.entries.wurmple.status).toBe('later');
    expect(later.value.entries.wurmple.status).toBe('available');
    expect(progressContent(game, later.value, 'wurmple').method).toBe('Hideaway · rare');
    expect(encounterInstructions(encounter)).toEqual(['Hideaway levels rise with your badge count.']);
  });

  it('rejects a hideaway spawn with an alternative that skips the Grand Underground', () => {
    const { data } = hideawayFixture({ kind: 'any', requirements: [capability('grand-underground'), none] });
    expect(validateDataset(data).ok).toBe(false);
  });

  it('rejects a one-time hideaway spawn', () => {
    const { data, encounter } = hideawayFixture();
    encounter.maxUses = 1;
    expect(validateDataset(data).ok).toBe(false);
  });
});
