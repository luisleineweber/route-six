import { pathSource } from '../../components/acquisition-presentation';
import { ancestors } from '../../domain/availability/context';
import { selectionId } from '../../domain/pokemon-selection';
import { checkTeam } from '../../domain/team/check-team';
import type { AcquisitionPath, AvailabilitySnapshot, GameData, Milestone, Requirement } from '../../domain/types';
import { compareProgressPaths, evolutionRequirement } from '../export/progress-content';
import { progressCheckpointOptions } from '../planner/progress-checkpoints';
import { groupTeamWarnings } from './team-warning-summary';

export interface TimelineEvent {
  /** A member joins as the Pokémon its route starts with, then can become the chosen Pokémon later. */
  kind: 'joins' | 'becomes';
  slot: number;
  memberId: string;
  shownId: string;
  /** The Pokémon that joined earlier. Null for a join. */
  fromId: string | null;
  /** What the last change needs, such as "Lv. 36". Null for a join or a form change. */
  requirement: string | null;
  milestone: Milestone;
  /** The milestone is a detour that no checkpoint requires. */
  optional: boolean;
  /** Half of the checkpoints or more pass before this member joins. */
  late: boolean;
}

export interface TimelineStep {
  id: string;
  title: string;
  label: string;
  typeId: string | null;
  selected: boolean;
  teamSize: number;
  events: TimelineEvent[];
}

export interface MissingMember { slot: number; memberId: string; reason: string; message: string | null }
export interface TeamTimelineModel { steps: TimelineStep[]; members: number; missing: MissingMember[] }

interface Arrival { step: number; milestone: Milestone; optional: boolean }
const compareArrivals = (first: Arrival, second: Arrival) => first.step - second.step
  || Number(first.optional) - Number(second.optional) || first.milestone.displayOrder - second.milestone.displayOrder;

/** Whether the steps of a proven path work with these milestones. */
function pathOpen(game: GameData, snapshot: AvailabilitySnapshot, path: AcquisitionPath, reached: ReadonlySet<string>): boolean {
  const claimed = new Set(path.claims.map(claim => claim.resourceId));
  const open = (requirement: Requirement): boolean => {
    switch (requirement.kind) {
      case 'all': return requirement.requirements.every(open);
      case 'any': return requirement.requirements.some(open);
      case 'milestone': return reached.has(requirement.id);
      case 'location': return open(game.locations.find(location => location.id === requirement.id)!.requirements);
      case 'capability': return open(game.capabilities.find(capability => capability.id === requirement.id)!.requirements);
      // The path claims its own item and Pokémon sources. Those sources are checked below.
      case 'item': return game.items.find(item => item.id === requirement.id)!.sources.some(source => claimed.has(`item-source:${source.id}`));
      case 'pokemon': return path.sourceIds.length > 1;
    }
  };
  const at = (locationId: string) => open({ kind: 'location', id: locationId });
  return path.sourceIds.every(id => {
    const source = game.sources.find(source => source.id === id)!;
    return at(source.locationId) && open(source.requirements);
  }) && game.items.every(item => item.sources.every(source => !claimed.has(`item-source:${source.id}`)
    || (at(source.locationId) && open(source.requirements))))
    && path.evolutionIds.every(id => {
      const rule = game.evolutions.find(rule => rule.id === id)!;
      return open(rule.requirements) && rule.conditions.every(condition => condition.kind === 'location' ? at(condition.locationId)
        : condition.kind !== 'known-move' || condition.learning.some(route => route.kind === 'level-up' || open(route.requirements)));
    })
    && (path.formChangeIds ?? []).every(id => open(game.formChanges!.find(change => change.id === id)!.requirements))
    && path.breedingSteps.every(step => step.parents.every(parent => {
      const proof = snapshot.paths[parent.pathId];
      return !proof || proof.id === path.id || pathOpen(game, snapshot, proof, reached);
    }));
}

/** Place each milestone in the first checkpoint stretch that can reach it. */
function createPlacement(game: GameData, snapshot: AvailabilitySnapshot, checkpointIds: string[]) {
  // Checkpoints can skip an earlier one, such as Brawly before Wattson. Players pass them in order.
  const reachedBy: Set<string>[] = [];
  for (const id of checkpointIds) reachedBy.push(new Set([...(reachedBy.at(-1) ?? []), ...ancestors(game, id)]));
  const mainRoute = reachedBy.at(-1)!;
  const last = checkpointIds.at(-1)!;
  const selected = snapshot.query.milestoneId;
  const selectedStep = checkpointIds.indexOf(selected);
  const milestones = new Map(game.milestones.map(milestone => [milestone.id, milestone]));
  const levelLimits = checkpointIds.map(id => snapshot.query.respectLevelLimit
    ? game.bosses.find(boss => boss.id === milestones.get(id)!.nextBossId)?.highestLevel ?? Infinity : Infinity);

  function milestoneArrival(id: string): Arrival {
    const milestone = milestones.get(id)!;
    const needed = [...ancestors(game, id)];
    const optional = !mainRoute.has(id);
    if (optional && needed.includes(last)) return { step: checkpointIds.length, milestone, optional: false };
    const step = reachedBy.findIndex(reached => needed.every(need => reached.has(need) || !mainRoute.has(need)));
    return { step, milestone, optional };
  }

  return (path: AcquisitionPath): Arrival => path.firstMilestoneIds.map(id => {
    const arrival = milestoneArrival(id);
    // Points before the selected one have an exact proof.
    if (ancestors(game, selected).has(id)) return arrival;
    const detour = ancestors(game, id);
    // Other proofs assume that the player already reached the selected point, so a detour that opens early can still need later story progress.
    const accessible = (step: number) => step >= selectedStep || pathOpen(game, snapshot, path, new Set([...reachedBy[step], ...detour]));
    // A detour has no level limit of its own, or the limit of a later boss. The player still has the limit of the current checkpoint,
    // also for breeding parents and for the holder of an item.
    const levelFits = (step: number) => !arrival.optional || path.requiredLevel <= levelLimits[step];
    let step = arrival.step;
    while (step < checkpointIds.length && !(accessible(step) && levelFits(step))) step++;
    return { ...arrival, step };
  }).sort(compareArrivals)[0];
}

/** The same catch before its evolutions and form changes. It must not need a source or choice that the route does not use. */
function firstStage(game: GameData, snapshot: AvailabilitySnapshot, path: AcquisitionPath, place: (path: AcquisitionPath) => Arrival) {
  const source = pathSource(game, path);
  const id = selectionId(source.pokemonId, source.formId);
  const choices = new Set(path.choices.map(choice => `${choice.groupId}:${choice.optionId}`));
  const entry = snapshot.entries[id];
  const arrivals = [...new Set([...entry.currentPathIds, ...entry.futurePathIds])].map(pathId => snapshot.paths[pathId])
    .filter(stage => !stage.evolutionIds.length && !stage.formChangeIds?.length && pathSource(game, stage).id === source.id
      && stage.sourceIds.every(sourceId => path.sourceIds.includes(sourceId))
      && stage.choices.every(choice => choices.has(`${choice.groupId}:${choice.optionId}`)))
    .map(place).sort(compareArrivals);
  return { id, arrival: arrivals.at(0) };
}

/**
 * Show when each member can join over the whole game. One snapshot is enough: it proves the routes before
 * the selected point and the routes after it. Earlier slots get their earliest route first.
 */
export function buildTeamTimeline(game: GameData, snapshot: AvailabilitySnapshot, team: (string | null)[]): TeamTimelineModel {
  const checkpoints = progressCheckpointOptions(game, snapshot.query.ownsExpansions !== false);
  const place = createPlacement(game, snapshot, checkpoints.map(point => point.id));
  const members = team.flatMap((memberId, slot) => memberId ? [{ slot, memberId }] : []);

  const arrivals = new Map<string, Arrival>();
  const entries = { ...snapshot.entries };
  for (const { memberId } of members) {
    const entry = snapshot.entries[memberId];
    const ids = [...new Set([...entry.currentPathIds, ...entry.futurePathIds])];
    for (const id of ids) if (!arrivals.has(id)) arrivals.set(id, place(snapshot.paths[id]));
    ids.sort((a, b) => compareArrivals(arrivals.get(a)!, arrivals.get(b)!) || compareProgressPaths(game, snapshot.paths[a], snapshot.paths[b]));
    entries[memberId] = { ...entry, currentPathIds: ids, futurePathIds: [] };
  }
  const ordered = { ...snapshot, entries };

  const missing: MissingMember[] = [];
  type Placed = typeof members[number] & { by: number };
  const stepOf = (pathId: string) => arrivals.get(pathId)!.step;
  /** Check slots that may only use routes up to their own step. Two slots can hold the same Pokémon with different steps. */
  const checkSlots = (slots: Placed[]) => checkTeam({ ...snapshot, entries: Object.fromEntries(slots.map(({ slot, memberId, by }) =>
    [`slot-${slot}`, { ...entries[memberId], currentPathIds: entries[memberId].currentPathIds.filter(id => stepOf(id) <= by) }])) },
    slots.map(({ slot }) => `slot-${slot}`), 'whole-game');
  let placed: Placed[] = [];
  let check = checkSlots([]);
  for (const member of members) {
    const full = checkTeam(ordered, [...placed, member].map(item => item.memberId), 'whole-game');
    if (!full.feasible) {
      const group = groupTeamWarnings(snapshot, full.warnings)[0];
      missing.push({ ...member, reason: group.title, message: group.message });
      continue;
    }
    // The first routes of earlier slots can block an early route here, although other routes to the same step do not.
    const steps = [...new Set(entries[member.memberId].currentPathIds.map(stepOf))];
    const slots = steps.map(by => [...placed, { ...member, by }]).find(option => checkSlots(option).feasible)
      // The whole team fits only when an earlier slot waits, so every slot may use all its routes.
      ?? [...placed, member].map(slot => ({ ...slot, by: Infinity }));
    placed = slots;
    check = checkSlots(slots);
  }

  const events: (TimelineEvent & { step: number })[] = placed.flatMap(({ slot, memberId }, index) => {
    const path = snapshot.paths[check.chosenPathIds[index]!];
    const ready = arrivals.get(path.id)!;
    const stage = firstStage(game, snapshot, path, place);
    const early = stage.id !== memberId && stage.arrival && stage.arrival.step < ready.step ? stage.arrival : null;
    const join = early ?? ready;
    const joined = { kind: 'joins' as const, slot, memberId, shownId: early ? stage.id : memberId, fromId: null, requirement: null, ...join,
      late: join.step >= checkpoints.length / 2 };
    const lastEvolution = path.formChangeIds?.length ? undefined : game.evolutions.find(rule => rule.id === path.evolutionIds.at(-1));
    return early ? [joined, { kind: 'becomes' as const, slot, memberId, shownId: memberId, fromId: stage.id,
      requirement: lastEvolution ? evolutionRequirement(game, lastEvolution) : null, ...ready, late: false }] : [joined];
  });

  const end = checkpoints.at(-1)!;
  const points = [...checkpoints, ...(events.some(event => event.step === checkpoints.length)
    ? [{ id: 'after-route', title: `After ${end.title}`, label: `After ${end.title}`, typeId: null }] : [])];
  return { members: members.length, missing, steps: points.map((point, step) => ({
    id: point.id, title: point.title, label: point.label, typeId: point.typeId, selected: point.id === snapshot.query.milestoneId,
    teamSize: events.filter(event => event.kind === 'joins' && event.step <= step).length,
    events: events.filter(event => event.step === step).map(({ step: _, ...event }) => event),
  })) };
}
