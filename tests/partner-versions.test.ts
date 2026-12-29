import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dataset } from './local-data';
import type { AvailabilitySnapshot, GameData } from '../src/domain/types';
import { partnerOnlySelectionIds, partnerVersionIndex } from '../src/domain/partner-versions';
import { partnerGameId } from '../src/data/game-catalogue';
import { partnerVersionName } from '../src/data/partner-versions';
import generatedIndex from '../src/data/partner-version-index.json';
import { groupTeamWarnings } from '../src/features/team/team-warning-summary';
import { checkTeam } from '../src/domain/team/check-team';
import { progressContent } from '../src/features/export/progress-content';
import { AcquisitionDetails } from '../src/components/AcquisitionDetails';
import { GameContext } from '../src/features/planner/GameContext';
import { excludesSelection } from '../src/domain/availability/exclusions';

const game = (id: string) => dataset.games.find(entry => entry.game.id === id)!;

function unavailable(data: GameData, ids: string[]): AvailabilitySnapshot {
  return {
    query: { gameId: data.game.id, milestoneId: data.game.planner!.defaultMilestoneId, respectLevelLimit: false },
    levelLimit: null, paths: {}, choiceGroups: [], resourceLimits: {},
    entries: Object.fromEntries(ids.map(id => {
      const exclusion = data.exclusions.find(rule => excludesSelection(rule, { pokemonId: id }))!;
      return [id, { pokemonId: id, status: 'unavailable', currentPathIds: [], futurePathIds: [], firstMilestoneIds: [],
        blockers: [{ code: exclusion.reason, relatedId: id, message: exclusion.explanation }] }];
    })),
  };
}

describe('partner version hints', () => {
  it('pairs only the games that have a partner version', () => {
    expect(partnerGameId('ruby')).toBe('sapphire');
    expect(partnerGameId('sapphire')).toBe('ruby');
    expect(partnerGameId('lets-go-eevee')).toBe('lets-go-pikachu');
    for (const id of ['yellow', 'crystal', 'emerald', 'platinum']) expect(partnerGameId(id)).toBeNull();
  });

  it('hints a real version exclusive but not a species that neither version has natively', () => {
    const ids = partnerOnlySelectionIds(game('ruby'), game('sapphire'));
    expect(ids).toContain('lotad');
    expect(ids).toContain('seviper');
    expect(ids).not.toContain('bulbasaur');
    expect(partnerOnlySelectionIds(game('sapphire'), game('ruby'))).toEqual(expect.arrayContaining(['seedot', 'zangoose']));
    expect(partnerOnlySelectionIds(game('sapphire'), game('ruby'))).not.toContain('ivysaur');
  });

  it('does not count a player-trade evolution in the partner version as native', () => {
    const ids = partnerOnlySelectionIds(game('gold'), game('silver'));
    expect(ids).toContain('ledyba');
    expect(ids).not.toContain('gengar');
    expect(ids).not.toContain('alakazam');
  });

  it('keeps the generated build index equal to the game data', () => {
    expect(generatedIndex, 'Run npm run partner-versions:compile').toEqual(partnerVersionIndex(dataset.games, partnerGameId));
    expect(partnerVersionName('ruby', 'lotad')).toBe('Pokémon Sapphire');
    expect(partnerVersionName('ruby', 'bulbasaur')).toBeNull();
    expect(partnerVersionName('emerald', 'lotad')).toBeNull();
  });

  it('names the partner version in the team warning only for its exclusives', () => {
    const snapshot = unavailable(game('ruby'), ['lotad', 'bulbasaur']);
    const groups = groupTeamWarnings(snapshot, checkTeam(snapshot, ['lotad', 'bulbasaur'], 'current-progress').warnings);
    expect(groups).toEqual([
      { title: 'Not obtainable in this game', message: 'Found in Pokémon Sapphire.', pokemonIds: ['lotad'] },
      { title: 'Not obtainable in this game', message: null, pokemonIds: ['bulbasaur'] },
    ]);
  });

  it('names the partner version in the PNG export only for its exclusives', () => {
    const snapshot = unavailable(game('ruby'), ['lotad', 'bulbasaur']);
    expect(progressContent(game('ruby'), snapshot, 'lotad').missingSource).toEqual({
      title: 'Not obtainable in Ruby',
      explanation: 'Found in Pokémon Sapphire. Player trades are excluded from this planner.',
    });
    expect(progressContent(game('ruby'), snapshot, 'bulbasaur').missingSource!.explanation)
      .toBe('Requires another game version or a player trade. Player trades are excluded from this planner.');
  });

  it('labels Rayquaza as requiring an external connection in the HeartGold PNG export', () => {
    const heartgold = game('heartgold');
    const snapshot = unavailable(heartgold, ['rayquaza']);
    const result = progressContent(heartgold, snapshot, 'rayquaza').missingSource;
    expect(result).toEqual({
      title: 'External connection required',
      explanation: expect.stringContaining('Groudon caught at the Embedded Tower in SoulSilver'),
    });
  });

  it('compares native sources, not the exclusion code', () => {
    // Unova records version exclusives as external connections.
    expect(partnerOnlySelectionIds(game('black'), game('white'))).toContain('zekrom');
    expect(partnerOnlySelectionIds(game('white'), game('black'))).toContain('reshiram');
    // Evolutions and fusion forms inherit the missing source without an own exclusion.
    expect(partnerOnlySelectionIds(game('ruby'), game('sapphire'))).toEqual(expect.arrayContaining(['lombre', 'ludicolo']));
    expect(partnerOnlySelectionIds(game('white-2'), game('black-2'))).toContain('kyurem-black');
    expect(partnerOnlySelectionIds(game('white-2'), game('black-2'))).not.toContain('kyurem');
  });

  it('counts evolution co-products only when the partner can obtain them natively', () => {
    const ruby = game('ruby');
    const sapphire = game('sapphire');
    const partner: GameData = {
      ...sapphire,
      exclusions: sapphire.exclusions.filter(row => row.pokemonId !== 'bulbasaur'),
      evolutions: sapphire.evolutions.map(rule => rule.fromPokemonId === 'lotad'
        ? { ...rule, coProductIds: ['bulbasaur'] }
        : rule),
    };
    expect(partnerOnlySelectionIds(ruby, partner)).toContain('bulbasaur');
    expect(partnerOnlySelectionIds(ruby, { ...partner, exclusions: sapphire.exclusions })).not.toContain('bulbasaur');
  });

  it('names the partner version for a blocked evolution and an external-connection exclusive', () => {
    const lombre: AvailabilitySnapshot = { ...unavailable(game('ruby'), []), entries: { lombre: {
      pokemonId: 'lombre', status: 'blocked', currentPathIds: [], futurePathIds: [], firstMilestoneIds: [],
      blockers: [{ code: 'pokemon', relatedId: 'lotad', message: 'Requires lotad.' }] } } };
    expect(groupTeamWarnings(lombre, checkTeam(lombre, ['lombre'], 'current-progress').warnings))
      .toEqual([{ title: 'Requirement not met', message: 'Requires lotad. Found in Pokémon Sapphire.', pokemonIds: ['lombre'] }]);
    expect(progressContent(game('ruby'), lombre, 'lombre').missingSource).toEqual({
      title: 'Requirements not met',
      explanation: 'Requires Lotad. Found in Pokémon Sapphire.',
    });
    const html = renderToStaticMarkup(createElement(GameContext, { value: game('ruby') },
      createElement(AcquisitionDetails, { id: 'lombre', snapshot: lombre, progressPage: true, canAdd: true,
        onClose: () => {}, onAdd: () => {}, onSwap: () => {}, onNavigate: () => {} })));
    expect(html).toContain('Not obtainable in Ruby. Found in Pokémon Sapphire.');
    const zekrom = unavailable(game('black'), ['zekrom']);
    expect(groupTeamWarnings(zekrom, checkTeam(zekrom, ['zekrom'], 'current-progress').warnings))
      .toEqual([{ title: 'External connection required', message: 'Found in Pokémon White.', pokemonIds: ['zekrom'] }]);
  });

  it('keeps an event reason and adds the partner version', () => {
    const latias = unavailable(game('ruby'), ['latias']);
    expect(latias.entries.latias.blockers[0].code).toBe('external-event');
    expect(groupTeamWarnings(latias, checkTeam(latias, ['latias'], 'current-progress').warnings))
      .toEqual([{ title: 'External event required', message: 'Found in Pokémon Sapphire.', pokemonIds: ['latias'] }]);
    expect(progressContent(game('ruby'), latias, 'latias').missingSource).toEqual({
      title: 'Not obtainable in Ruby',
      explanation: 'Requires an external distribution event. These events are excluded from this planner. Found in Pokémon Sapphire.',
    });
  });

  it('names the partner version in the details only for its exclusives', () => {
    const snapshot = unavailable(game('ruby'), ['lotad', 'bulbasaur']);
    const render = (id: string) => renderToStaticMarkup(createElement(GameContext, { value: game('ruby') },
      createElement(AcquisitionDetails, { id, snapshot, progressPage: true, canAdd: true,
        onClose: () => {}, onAdd: () => {}, onSwap: () => {}, onNavigate: () => {} })));
    expect(render('lotad')).toContain('Not obtainable in Ruby. Found in Pokémon Sapphire.');
    expect(render('bulbasaur')).not.toContain('Found in');
  });
});
