import { describe, expect, it } from 'vitest';
import { getAvailability } from '../src/domain/availability';
import { validateDataset } from '../src/data/validate-dataset';
import { progressCheckpoints } from '../src/features/planner/progress-checkpoints';
import { capability, evolution, fixture, milestone, review, source } from './fixtures';

function ceilingFixture() {
  const value = fixture(['wurmple']);
  delete value.game.profiles[0].regionalDex;
  value.game.game.catchLevelCeilings = [{ milestoneId: null, level: 20 }, { milestoneId: 'gate', level: 40 }];
  return value;
}

function expansionFixture() {
  const value = fixture(['wurmple']);
  delete value.game.profiles[0].regionalDex;
  value.game.game.expansions = [{ id: 'isle-pass', name: 'Isle Pass' }];
  value.game.capabilities.push({ id: 'isle-pass', name: 'Own the Isle Pass', requirements: milestone('start'), review });
  value.game.milestones.push({ id: 'isle', name: 'Isle', kind: 'area', phase: 'post-game', displayOrder: 5,
    previousIds: ['start'], locationId: null, nextBossId: null, expansionId: 'isle-pass', review });
  value.game.game.planner!.checkpoints.push({ milestoneId: 'isle', label: 'Isle', title: 'Isle', detail: 'Expansion', typeId: null });
  source(value.game, 'isle-wurmple', 'wurmple', 5, capability('isle-pass'), { details: { kind: 'gift' } });
  return value;
}

describe('Catch level ceilings', () => {
  it('holds wild Pokémon above the ceiling until the next badge lifts it', () => {
    const { data, game } = ceilingFixture();
    source(game, 'wild-wurmple', 'wurmple', 30, milestone('start'),
      { details: { kind: 'wild', method: 'grass', ratePercent: null } });
    expect(validateDataset(data).ok).toBe(true);
    const early = getAvailability(data, { gameId: game.game.id, milestoneId: 'start', respectLevelLimit: false });
    if (!early.ok) throw new Error(JSON.stringify(early.error));
    expect(early.value.entries.wurmple.status).toBe('later');
    const late = getAvailability(data, { gameId: game.game.id, milestoneId: 'gate', respectLevelLimit: false });
    if (!late.ok) throw new Error(JSON.stringify(late.error));
    expect(late.value.entries.wurmple.status).toBe('available');
  });

  it('does not limit gifts', () => {
    const { data, game } = ceilingFixture();
    source(game, 'gift-wurmple', 'wurmple', 30, milestone('start'));
    const early = getAvailability(data, { gameId: game.game.id, milestoneId: 'start', respectLevelLimit: false });
    if (!early.ok) throw new Error(JSON.stringify(early.error));
    expect(early.value.entries.wurmple.status).toBe('available');
  });

  it('rejects ceilings that fall or start late', () => {
    const { data, game } = ceilingFixture();
    game.game.catchLevelCeilings = [{ milestoneId: 'start', level: 40 }, { milestoneId: 'gate', level: 20 }];
    expect(validateDataset(data).ok).toBe(false);
  });
});

describe('Expansion ownership', () => {
  it('removes expansion sources and checkpoints when the player does not own it', () => {
    const { data, game } = expansionFixture();
    expect(validateDataset(data).ok).toBe(true);
    const owned = getAvailability(data, { gameId: game.game.id, milestoneId: 'start', respectLevelLimit: true });
    if (!owned.ok) throw new Error(JSON.stringify(owned.error));
    expect(owned.value.entries.wurmple.status).toBe('available');
    const base = getAvailability(data, { gameId: game.game.id, milestoneId: 'start', respectLevelLimit: true, ownsExpansions: false });
    if (!base.ok) throw new Error(JSON.stringify(base.error));
    expect(base.value.entries.wurmple.status).not.toBe('available');
    expect(progressCheckpoints(game).map(point => point.id)).toContain('isle');
    expect(progressCheckpoints(game, false).map(point => point.id)).not.toContain('isle');
  });

  it('keeps a Pokémon blocked, not version-exclusive, when only its expansion route is closed', () => {
    const value = expansionFixture();
    value.game.profiles.push(...structuredClone(fixture(['silcoon']).game.profiles));
    value.game.exclusions.push({ pokemonId: 'wurmple', reason: 'other-version', explanation: 'Other version needed.', review });
    value.game.sources = value.game.sources.filter(row => row.pokemonId !== 'wurmple');
    evolution(value.game, 'wurmple', 'silcoon', 7);
    source(value.game, 'isle-silcoon', 'silcoon', 5, capability('isle-pass'));
    const base = getAvailability(value.data, { gameId: value.game.game.id, milestoneId: 'start', respectLevelLimit: true, ownsExpansions: false });
    if (!base.ok) throw new Error(JSON.stringify(base.error));
    expect(base.value.entries.silcoon.status).toBe('blocked');
    expect(base.value.entries.silcoon.blockers[0].code).not.toBe('other-version');
    expect(base.value.entries.wurmple.status).toBe('unavailable');
  });

  it('requires an ownership capability for each expansion', () => {
    const { data, game } = expansionFixture();
    game.capabilities = game.capabilities.filter(item => item.id !== 'isle-pass');
    expect(validateDataset(data).ok).toBe(false);
  });
});
