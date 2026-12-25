// @vitest-environment happy-dom
import axe from 'axe-core';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAvailability } from '../src/domain/availability';
import type { AvailabilitySnapshot, Dataset, GameData } from '../src/domain/types';
import { GameContext } from '../src/features/planner/GameContext';
import { progressCheckpointOptions } from '../src/features/planner/progress-checkpoints';
import { TeamTimeline } from '../src/features/team/TeamTimeline';
import { buildTeamTimeline, type TeamTimelineModel } from '../src/features/team/team-timeline';
import { breed, evolution, fixture, milestone, none, review, source } from './fixtures';
import { dataset, emerald } from './local-data';

function snapshotAt(data: Dataset, game: GameData, milestoneId: string): AvailabilitySnapshot {
  const result = getAvailability({ ...data, games: [game] }, { gameId: game.game.id, milestoneId, respectLevelLimit: true });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

/** Three checkpoints in order, and a detour that opens at the first one. */
function route(ids: string[]) {
  const { data, game } = fixture(ids);
  game.game.planner!.checkpoints = [['start', 'Gym 1'], ['gate', 'Gym 2'], ['future', 'Gym 3']].map(([milestoneId, title]) =>
    ({ milestoneId, label: `${title} · Test`, title, detail: 'Test', typeId: null }));
  game.milestones.push({ id: 'detour', name: 'Hidden Garden', kind: 'area', phase: 'main-story', displayOrder: 1,
    previousIds: ['start'], locationId: null, nextBossId: 'first', review });
  return { game, at: (milestoneId: string) => snapshotAt(data, game, milestoneId) };
}

const events = (model: TeamTimelineModel) => model.steps.flatMap(step => step.events.map(event =>
  `${step.title}: ${event.kind} ${event.shownId} at ${event.milestone.id}${event.optional ? ' (detour)' : ''}${event.late ? ' (late)' : ''}`));
const sizes = (model: TeamTimelineModel) => model.steps.map(step => step.teamSize);

describe('team timeline model', () => {
  it('shows the first stage when it joins and the chosen Pokémon when its level fits', () => {
    const { game, at } = route(['treecko', 'grovyle', 'sceptile']);
    source(game, 'gift', 'treecko'); evolution(game, 'treecko', 'grovyle', 16); evolution(game, 'grovyle', 'sceptile', 36);
    const expected = ['Gym 1: joins treecko at start', 'Gym 3: becomes sceptile at future'];
    for (const point of ['start', 'gate', 'future']) {
      const model = buildTeamTimeline(game, at(point), [null, 'sceptile', null, null, null, null]);
      expect(events(model)).toEqual(expected);
      expect(sizes(model)).toEqual([1, 1, 1]);
      expect(model.steps.filter(step => step.selected)).toHaveLength(1);
    }
  });

  it('uses the earliest of several routes and marks late members', () => {
    const { game, at } = route(['pikachu', 'treecko']);
    source(game, 'late-catch', 'pikachu', 5, milestone('future')); source(game, 'early-catch', 'pikachu', 5, milestone('gate'));
    source(game, 'only-catch', 'treecko', 5, milestone('future'));
    const model = buildTeamTimeline(game, at('future'), ['pikachu', 'treecko']);
    expect(events(model)).toEqual(['Gym 2: joins pikachu at gate', 'Gym 3: joins treecko at future (late)']);
    expect(sizes(model)).toEqual([0, 1, 2]);
  });

  it('changes the route of an earlier slot when another slot can then join sooner', () => {
    const { game, at } = route(['treecko', 'swablu']);
    // Only a female starter can have an egg here, but the male one comes first.
    source(game, 'starter', 'treecko', 5, none, { maxUses: 1, genders: ['male', 'female'] });
    source(game, 'partner', 'swablu', 5, milestone('gate'), { genders: ['male'] });
    source(game, 'late-catch', 'treecko', 5, milestone('end'));
    breed(game, 'treecko-egg', ['treecko'], 'treecko');
    expect(events(buildTeamTimeline(game, at('future'), ['treecko', 'treecko']))).toEqual([
      'Gym 1: joins treecko at start', 'Gym 2: joins treecko at gate']);
  });

  it('keeps a detour behind the later story progress that its catch needs', () => {
    const { game, at } = route(['pikachu', 'treecko']);
    source(game, 'garden', 'treecko', 5, milestone('detour'));
    source(game, 'garden-rod', 'pikachu', 5, { kind: 'all', requirements: [milestone('detour'), { kind: 'capability', id: 'old-rod' }] });
    expect(events(buildTeamTimeline(game, at('future'), ['treecko', 'pikachu']))).toEqual([
      'Gym 1: joins treecko at detour (detour)', 'Gym 2: joins pikachu at detour (detour)']);
  });

  it('keeps an evolution on a detour behind the level limit of each checkpoint', () => {
    // The limits are 15, 24, and 50.
    const { game, at } = route(['treecko', 'grovyle', 'sceptile', 'pikachu', 'raichu']);
    Object.assign(game.milestones.find(point => point.id === 'detour')!,
      { nextBossId: null, noNextBossReason: 'The garden is a dead end with no boss.' });
    source(game, 'garden', 'treecko', 5, milestone('detour')); source(game, 'garden-catch', 'pikachu', 5, milestone('detour'));
    evolution(game, 'treecko', 'grovyle', 16); evolution(game, 'grovyle', 'sceptile', 36); evolution(game, 'pikachu', 'raichu', 60);
    for (const point of ['start', 'gate', 'future']) expect(events(buildTeamTimeline(game, at(point), ['grovyle', 'sceptile', 'raichu']))).toEqual([
      'Gym 1: joins treecko at detour (detour)', 'Gym 1: joins treecko at detour (detour)', 'Gym 1: joins pikachu at detour (detour)',
      'Gym 2: becomes grovyle at detour (detour)', 'Gym 3: becomes sceptile at detour (detour)', 'After Gym 3: becomes raichu at detour (detour)']);
  });

  it('waits when a later checkpoint has a lower level limit', () => {
    const { game, at } = route(['treecko']);
    game.bosses.find(boss => boss.id === 'first')!.highestLevel = 30;
    game.milestones.find(point => point.id === 'detour')!.previousIds = ['gate'];
    Object.assign(game.milestones.find(point => point.id === 'detour')!,
      { nextBossId: null, noNextBossReason: 'The garden is a dead end with no boss.' });
    source(game, 'garden', 'treecko', 28, milestone('detour'));
    for (const point of ['start', 'gate', 'future']) expect(events(buildTeamTimeline(game, at(point), ['treecko'])))
      .toEqual(['Gym 3: joins treecko at detour (detour) (late)']);
  });

  it('counts the level of a breeding parent and of an item holder', () => {
    // The limits are 15, 24, and 50. The egg and the evolution need no level themselves.
    const { game, at } = route(['treecko', 'ralts', 'pikachu', 'raichu']);
    Object.assign(game.milestones.find(point => point.id === 'detour')!,
      { nextBossId: null, noNextBossReason: 'The garden is a dead end with no boss.' });
    game.capabilities.find(capability => capability.id === 'day-care')!.requirements = none;
    source(game, 'parents', 'treecko', 29, milestone('detour')); breed(game, 'treecko-egg', ['treecko'], 'treecko');
    source(game, 'holder', 'ralts', 5, milestone('detour')); source(game, 'mouse', 'pikachu', 5);
    game.items.push({ id: 'stone', name: 'Stone', review, sources: [{ id: 'pickup-stone', locationId: 'field', requirements: none, maxUses: null, choice: null, review,
      details: { kind: 'pickup', pokemonSourceId: 'holder', minimumLevel: 41, maximumLevel: 50, ratePercent: 1 } }] });
    evolution(game, 'pikachu', 'raichu', null, { trigger: 'use-item', itemId: 'stone', requirements: { kind: 'item', id: 'stone', quantity: 1, consumed: true } });
    for (const point of ['start', 'gate']) {
      const snapshot = at(point);
      expect(Object.values(snapshot.paths).filter(path => path.breedingSteps.length).map(path => [path.minimumLevel, path.requiredLevel])).toContainEqual([5, 29]);
      expect(events(buildTeamTimeline(game, snapshot, ['treecko', 'raichu']))).toEqual([
        'Gym 1: joins pikachu at start', 'Gym 3: joins treecko at detour (detour) (late)', 'Gym 3: becomes raichu at detour (detour)']);
    }
  });

  // Mr. Mime hatches from a level 29 parent. Pickup finds the Shiny Stone from level 41.
  it.each([['mr-mime', 'Fantina', 29], ['mime-jr', 'Fantina', 29], ['roserade', 'Roark', 41]])(
    'keeps %s in Platinum behind the level that its route needs', (member, gym, level) => {
      const game = dataset.games.find(entry => entry.game.id === 'platinum')!;
      const points = progressCheckpointOptions(game);
      const point = points.find(option => option.label.includes(gym))!;
      const model = buildTeamTimeline(game, snapshotAt(dataset, game, point.id), [member]);
      const step = model.steps.findIndex(option => option.events.some(event => event.shownId === member));
      const milestone = game.milestones.find(entry => entry.id === points[step]?.id);
      expect(step).toBeGreaterThan(points.indexOf(point));
      expect(game.bosses.find(boss => boss.id === milestone?.nextBossId)?.highestLevel ?? 100).toBeGreaterThanOrEqual(level);
    }, 60_000);

  it.each([
    ['gold', 'typhlosion', '0 joins cyndaquil', '7 becomes typhlosion'],
    ['red', 'arbok', '1 joins ekans', '2 becomes arbok'],
  ])('shows the same dates in %s for %s from the first and the last checkpoint', (gameId, member, join, change) => {
    const game = dataset.games.find(entry => entry.game.id === gameId)!;
    const points = progressCheckpointOptions(game);
    for (const point of [points[0], points.at(-1)!]) {
      const model = buildTeamTimeline(game, snapshotAt(dataset, game, point.id), [member]);
      expect(model.steps.flatMap((step, index) => step.events.map(event => `${index} ${event.kind} ${event.shownId}`))).toEqual([join, change]);
    }
  }, 60_000);

  it('adds a step after the last checkpoint only for members that need it', () => {
    const { game, at } = route(['pikachu', 'treecko']);
    source(game, 'now', 'treecko'); source(game, 'post', 'pikachu', 5, milestone('end'));
    expect(buildTeamTimeline(game, at('gate'), ['treecko']).steps).toHaveLength(3);
    const model = buildTeamTimeline(game, at('gate'), ['treecko', 'pikachu']);
    expect(events(model).at(-1)).toBe('After Gym 3: joins pikachu at end (late)');
    expect(sizes(model)).toEqual([1, 1, 1, 2]);
  });

  it('does not count members that share an exclusive choice or have no route', () => {
    const { game, at } = route(['treecko', 'torchic', 'pikachu']);
    game.choices.push({ id: 'starter', name: 'Starter', options: ['treecko', 'torchic'], maximumSelections: 1, review });
    for (const id of ['treecko', 'torchic']) source(game, id, id, 5, none, { maxUses: 1, choice: { groupId: 'starter', optionId: id } });
    const model = buildTeamTimeline(game, at('future'), ['treecko', 'torchic', 'pikachu']);
    expect(sizes(model)).toEqual([1, 1, 1]);
    expect(model.missing.map(({ slot, memberId, reason }) => [slot, memberId, reason])).toEqual([
      [1, 'torchic', 'Conflicting team choices'], [2, 'pikachu', 'Requirement not met']]);
  });

  it('places real Emerald members at their reviewed milestones', () => {
    const model = buildTeamTimeline(emerald, snapshotAt(dataset, emerald, 'victory-road'), ['swampert', 'gardevoir', 'rayquaza', null, null, null]);
    expect(events(model)[0]).toBe('Gym 1: joins mudkip at starter');
    expect(events(model)).toContain('Gym 1: joins ralts at pokedex');
    // Rayquaza is above the level limit until the League is complete.
    expect(events(model).at(-1)).toBe('After Victory Road: joins rayquaza at wallace-defeated (late)');
    expect(sizes(model)).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 2, 3]);
  }, 60_000);
});

describe('team timeline panel', () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.replaceChildren(); vi.restoreAllMocks(); });
  function show(game: GameData, snapshot: AvailabilitySnapshot | null, team: (string | null)[], onDetails = () => {}) {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('main');
    document.body.append(container);
    root = createRoot(container);
    act(() => root!.render(createElement(GameContext, { value: game }, createElement(TeamTimeline, { snapshot, team, onDetails }))));
    return container;
  }

  it('gives each point its size, names the limits, and opens the chosen member', async () => {
    const { game, at } = route(['treecko', 'grovyle', 'pikachu']);
    game.milestones.find(point => point.id === 'detour')!.nextBossId = 'second';
    source(game, 'garden', 'treecko', 5, milestone('detour')); evolution(game, 'treecko', 'grovyle', 16);
    const onDetails = vi.fn();
    const panel = show(game, at('gate'), ['grovyle', 'pikachu'], onDetails);
    expect(panel.querySelector('summary')!.textContent).toContain('1 of 2 join, the last by Gym 1');
    const details = panel.querySelector('details')!;
    expect(details.open).toBe(false);
    details.open = true;
    const steps = [...panel.querySelectorAll('.timeline-step')];
    expect(steps.map(step => step.querySelector('.timeline-size .sr-only')!.textContent)).toEqual(['Team size: 1 of 2', 'Team size: 1 of 2', 'Team size: 1 of 2']);
    expect(steps.map(step => step.getAttribute('aria-current'))).toEqual([null, 'step', null]);
    const join = steps[0].querySelector('button')!;
    expect(join.textContent).toBe('TreeckoHidden GardenDetour');
    expect(steps[1].querySelector('button')!.textContent).toBe('GrovyleFrom Treecko · Lv.\u00a016');
    act(() => join.click());
    expect(onDetails).toHaveBeenCalledWith('grovyle');
    expect(panel.querySelector('.timeline-missing')!.textContent).toContain('PikachuRequirement not met');
    const result = await axe.run(panel, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map(violation => violation.id)).toEqual([]);
  });

  it('shows nothing without a team and a status while access loads', () => {
    const { game } = route(['treecko']);
    expect(show(game, null, [null, null]).innerHTML).toBe('');
    expect(show(game, null, ['treecko']).querySelector('[role="status"]')!.textContent).toContain('Building the team timeline');
  });
});
