import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AvailabilitySnapshot, Blocker, BlockerDetail, GameData } from '../src/domain/types';
import { GameContext } from '../src/features/planner/GameContext';
import { domainText } from '../src/i18n/domain-text';
import { TeamWarnings } from '../src/features/team/TeamWarnings';
import { checkTeam } from '../src/domain/team/check-team';
import { groupTeamWarnings } from '../src/features/team/team-warning-summary';
import { evolution, fixture, milestone, none, review, source } from './fixtures';
import { emerald } from './local-data';
import { buildTeamExport } from '../src/features/export/export-model';
import { createInitialState } from '../src/features/planner/state';
import { getAvailability } from '../src/domain/availability';

function blocked(members: [string, Blocker['code'], BlockerDetail][]): AvailabilitySnapshot {
  return {
    query: { gameId: 'diamond', milestoneId: 'victory-road', respectLevelLimit: true },
    levelLimit: null, paths: {}, choiceGroups: [], resourceLimits: {},
    entries: Object.fromEntries(members.map(([id, code, detail]) => [id, {
      pokemonId: id, status: 'unavailable', currentPathIds: [], futurePathIds: [],
      firstMilestoneIds: [], blockers: [{ code, detail, relatedId: id }],
    }])),
  };
}

const plainGame = { ...fixture(['ralts']).game, items: emerald.items };
const exclusion = (id: string): BlockerDetail => ({ kind: 'exclusion', exclusionKey: id });

function render(snapshot: AvailabilitySnapshot, team: string[], target: 'current-progress' | 'whole-game' = 'current-progress', game: GameData = plainGame) {
  return renderToStaticMarkup(createElement(GameContext, { value: game },
    createElement(TeamWarnings, { snapshot, team, target, onDetails: () => {} })));
}

describe('team access warnings', () => {
  it('keeps the general heading when a choice limit and a shared resource block the team together', () => {
    const { data, game } = fixture(['pikachu', 'raichu', 'treecko']);
    game.choices.push({ id: 'starter', name: 'Starter', options: ['treecko', 'raichu'], maximumSelections: 1, review });
    source(game, 'treecko', 'treecko', 5, none, { maxUses: 1, choice: { groupId: 'starter', optionId: 'treecko' } });
    source(game, 'raichu-choice', 'raichu', 5, none, { maxUses: 1, choice: { groupId: 'starter', optionId: 'raichu' } });
    source(game, 'shared', 'pikachu', 5, none, { maxUses: 1 }); evolution(game, 'pikachu', 'raichu', 10);
    const result = getAvailability(data, { gameId: 'emerald', milestoneId: 'gate', respectLevelLimit: true });
    if (!result.ok) throw new Error('Invalid test query');
    const team = ['treecko', 'raichu', 'pikachu'];
    const html = render(result.value, team, 'current-progress', game);
    expect(html).toContain('Team requirements conflict');
    expect(html).not.toContain('Not enough shared resources');
    expect(html).not.toContain('Conflicting team choices');
    const model = buildTeamExport(game, { ...createInitialState(game), team: [...team, null, null, null] }, true, result.value);
    expect(model.notes).toEqual(['Team conflict: Treecko, Raichu, and Pikachu cannot all be obtained in one playthrough. Select another family or source.']);
  });

  it('groups repeated issues with the reason before its Pokémon controls', () => {
    const snapshot = blocked([
      ['spiritomb', 'other-version', exclusion('spiritomb')],
      ['bulbasaur', 'other-version', exclusion('bulbasaur')],
      ['alakazam', 'player-trade', { kind: 'player-trade-evolution', pokemonId: 'kadabra' }],
    ]);
    const html = render(snapshot, ['spiritomb', 'bulbasaur', 'alakazam']);
    expect(html).toContain('3 Pokémon unavailable for this plan');
    expect(html.match(/<li>/g)).toHaveLength(2);
    expect(html.match(/Not obtainable in this game/g)).toHaveLength(1);
    expect(html.indexOf('Not obtainable in this game')).toBeLessThan(html.indexOf('View Spiritomb access details'));
    expect(html.indexOf('Player trade required')).toBeLessThan(html.indexOf('View Alakazam access details'));
    for (const name of ['Spiritomb', 'Bulbasaur', 'Alakazam']) {
      expect(html).toContain(`aria-label="View ${name} access details"`);
    }
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(3);
    expect(html.match(/type="button"/g)).toHaveLength(3);
    expect(html).toContain('Select a Pokémon for access details.');
    expect(snapshot.entries.spiritomb.blockers[0].detail).toEqual(exclusion('spiritomb'));
    expect(html).toContain('Player trades are excluded from this plan.');
  });

  it('keeps external events and external connections distinct', () => {
    const snapshot = blocked([
      ['mew', 'external-event', exclusion('mew')],
      ['spiritomb', 'external-connection', exclusion('spiritomb')],
    ]);
    const team = ['mew', 'spiritomb'];
    const groups = groupTeamWarnings(snapshot, checkTeam(snapshot, team, 'current-progress').warnings, domainText(plainGame));
    expect(groups).toEqual([
      { title: 'External event required', message: null, pokemonIds: ['mew'] },
      { title: 'External connection required', message: null, pokemonIds: ['spiritomb'] },
    ]);
  });

  it('keeps the six-member screenshot example in two reason groups', () => {
    const snapshot = blocked([
      ['suicune', 'other-version', exclusion('suicune')],
      ['entei', 'other-version', exclusion('entei')],
      ['raikou', 'other-version', exclusion('raikou')],
      ['ho-oh', 'external-event', exclusion('ho-oh')],
      ['lugia', 'external-event', exclusion('lugia')],
      ['tyranitar', 'other-version', exclusion('tyranitar')],
    ]);
    const html = render(snapshot, ['suicune', 'entei', 'raikou', 'ho-oh', 'lugia', 'tyranitar']);
    expect(html).toContain('6 Pokémon unavailable for this plan');
    expect(html.match(/<li>/g)).toHaveLength(2);
    expect(html.match(/class="team-issue-details"/g)).toHaveLength(6);
    expect(html.indexOf('External event required')).toBeLessThan(html.indexOf('View Ho-Oh access details'));
    expect(html).not.toContain('source review');
  });

  it('counts duplicate team slots but shows a single details control per species', () => {
    const snapshot = blocked([['raichu', 'item', { kind: 'needs-item', itemId: 'thunder-stone', consumed: true }]]);
    const html = render(snapshot, ['raichu', 'raichu']);
    expect(html).toContain('2 Pokémon unavailable for this plan');
    expect(html.match(/View Raichu access details/g)).toHaveLength(1);
  });

  it('keeps specific requirements and shows a readable Pokémon name', () => {
    const snapshot = blocked([['raichu', 'item', { kind: 'needs-item', itemId: 'thunder-stone', consumed: true }]]);
    const html = render(snapshot, ['raichu']);
    expect(html).toContain('1 Pokémon unavailable for this plan');
    expect(html).toContain('Requirement not met');
    expect(html).toContain('Requires Thunder Stone (consumed).');
    expect(html).toContain('View Raichu access details');
  });

  it('labels level limits separately without hiding the specific blocker', () => {
    const html = render(blocked([['dragonite', 'level-limit', { kind: 'source-level', level: 55, limit: 49 }]]), ['dragonite']);
    expect(html).toContain('Above the level limit');
    expect(html).toContain('Source level 55 exceeds the level limit of 49.');
  });

  it('keeps team resource conflicts visible without inventing a species link', () => {
    const snapshot = blocked([]);
    const { game } = fixture(['treecko']);
    game.choices.push({ id: 'starter', name: 'Starter', options: ['treecko'], maximumSelections: 1, review });
    const message = 'These members need incompatible choices in Starter. Select another family or source.';
    expect(groupTeamWarnings(snapshot, [{ code: 'choice-conflict', detail: { kind: 'choice-conflict', groupId: 'starter' }, relatedId: 'starter', slotIndexes: [0, 1] }], domainText(game)))
      .toEqual([{ title: 'Conflicting team choices', message, pokemonIds: [] }]);
  });

  it('does not describe obtainable members as unavailable when their choices conflict', () => {
    const { data, game } = fixture(['treecko', 'torchic']);
    game.choices.push({ id: 'starter', name: 'Starter', options: ['treecko', 'torchic'], maximumSelections: 1, review });
    for (const id of ['treecko', 'torchic']) source(game, id, id, 5, none, { maxUses: 1, choice: { groupId: 'starter', optionId: id } });
    const result = getAvailability(data, { gameId: 'emerald', milestoneId: 'gate', respectLevelLimit: false });
    if (!result.ok) throw new Error('Fixture query failed');
    const html = render(result.value, ['treecko', 'torchic'], 'current-progress', game);
    expect(html).toContain('This team needs a change');
    expect(html).toContain('Conflicting team choices');
    expect(html).not.toContain('Pokémon unavailable');
    expect(html).not.toContain('Select a Pokémon for access details.');
    expect(html).not.toContain('<button');
  });

  it('offers later planning only when the current target prevents access', () => {
    const { data, game } = fixture(['ralts']);
    source(game, 'future-ralts', 'ralts', 5, milestone('future'));
    const result = getAvailability(data, { gameId: 'emerald', milestoneId: 'gate', respectLevelLimit: false });
    if (!result.ok) throw new Error('Fixture query failed');
    const current = render(result.value, ['ralts']);
    expect(current).toContain('1 Pokémon available later');
    expect(current).toContain('Choose a later progress point or plan for the whole game.');
    // The heading already says "available later", so the group repeats no title.
    expect(current).not.toContain('<h4>');
    const html = render(result.value, ['ralts'], 'whole-game');
    expect(html).toContain('Team available over the whole game.');
    expect(html).toContain('Ralts is available later.');
    expect(html).not.toContain('team-issue-list');
  });

  it('does not claim current team access when only a future source removes a choice conflict', () => {
    const { data, game } = fixture(['treecko', 'torchic']);
    game.choices.push({ id: 'starter', name: 'Starter', options: ['treecko', 'torchic'], maximumSelections: 1, review });
    for (const id of ['treecko', 'torchic']) {
      source(game, `starter-${id}`, id, 5, none, { maxUses: 1, choice: { groupId: 'starter', optionId: id } });
    }
    source(game, 'future-torchic', 'torchic', 5, milestone('future'));
    const result = getAvailability(data, { gameId: 'emerald', milestoneId: 'gate', respectLevelLimit: true });
    if (!result.ok) throw new Error('Fixture query failed');
    const snapshot = result.value;
    const team = ['treecko', 'torchic'];
    expect(team.map(id => snapshot.entries[id].status)).toEqual(['available', 'available']);
    expect(checkTeam(snapshot, team, 'current-progress').feasible).toBe(false);
    expect(checkTeam(snapshot, team, 'whole-game').feasible).toBe(true);
    const html = render(snapshot, team, 'whole-game', game);
    expect(html).toContain('Team available over the whole game.');
    expect(html).not.toContain('Team available at your selected progress.');
  });

  it('shows Pokémon names instead of raw ids in warning reasons', () => {
    const single = render(blocked([['zekrom', 'pokemon', { kind: 'obtain-pokemon', pokemonId: 'zekrom', quantity: 1, consumed: false }]]), ['zekrom']);
    expect(single).toContain('Obtain 1 Zekrom for this action.');
    expect(single).not.toContain('1 zekrom');
  });

  it('keeps empty and successful teams quiet and informative', () => {
    const empty = render(blocked([]), []);
    expect(empty).toContain('Add a Pokémon to check team access.');
    expect(empty).toContain('role="status"');
    expect(empty).not.toContain('team-issue-list');
    const { data, game } = fixture(['ralts']);
    source(game, 'wild-ralts', 'ralts');
    const result = getAvailability(data, { gameId: 'emerald', milestoneId: 'gate', respectLevelLimit: false });
    if (!result.ok) throw new Error('Fixture query failed');
    const html = render(result.value, ['ralts']);
    expect(html).toContain('Team available at this point in the game.');
    expect(html).not.toContain('team-issue-list');
  });
});
