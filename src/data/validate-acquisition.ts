import type { GameData, Gender, Requirement, ValidationIssue } from '../domain/types';
import { leaves } from '../domain/requirements';
import { pokemonSelections, selectionId } from '../domain/pokemon-selection';
import { validateItemSources } from './validate-item-sources';
import { formChangeRequirements } from '../domain/availability/form-changes';
import { validateUnovaSource } from './validate-unova-sources';
import { excludesSelection } from '../domain/availability/exclusions';
import { compatibleBreedingParents } from '../domain/availability/breeding';
import { conditionRequirement, evolutionRequirements, moveLearningOptions } from '../domain/availability/evolution-actions';

function requiresCapability(requirement: Requirement, id: string): boolean {
  if (requirement.kind === 'all') return requirement.requirements.some(child => requiresCapability(child, id));
  if (requirement.kind === 'any') return requirement.requirements.length > 0 && requirement.requirements.every(child => requiresCapability(child, id));
  return requirement.kind === 'capability' && requirement.id === id;
}

export function validateAcquisition(game: GameData, base: string): ValidationIssue[] {
  const issues: ValidationIssue[] = validateItemSources(game, base);
  const issue = (id: string, file: string, message: string) => issues.push({ recordId: id, fieldPath: base+file+'.json', message });
  const profiles = new Map(pokemonSelections(game).map(p => [selectionId(p.pokemonId, p.formId), p]));
  const locations = new Map(game.locations.map(location => [location.id, location]));
  const capabilities = new Map(game.capabilities.map(capability => [capability.id, capability]));
  const items = new Map(game.items.map(item => [item.id, item]));
  const sources = new Map(game.sources.map(source => [source.id, source]));
  const rules = new Map(game.breedingRules.map(r => [r.id, r]));
  const choices = new Map(game.choices.map(c => [c.id, c]));
  const has = (req: Requirement, kind: string, id: string, consumed?: boolean) => leaves(req).some(l => l.kind === kind && l.id === id && (consumed === undefined || ('consumed' in l && l.consumed === consumed)));
  for (const group of game.choices) if (group.maximumSelections > group.options.length) issue(group.id, 'choices', 'Choice limit exceeds available options.');
  const allSources = [...game.sources, ...game.items.flatMap(i => i.sources)];
  const sourceIds = new Set<string>();
  for (const source of allSources) {
    if (sourceIds.has(source.id)) issue(source.id, 'sources', 'Source IDs must also be unique across items.');
    sourceIds.add(source.id);
    if (source.choice) {
      const group = choices.get(source.choice.groupId);
      if (!group?.options.includes(source.choice.optionId)) issue(source.id, 'sources', 'Unknown choice group or option.');
    }
  }
  for (const source of game.sources) {
    issues.push(...validateUnovaSource(game, source, base));
    const profile = profiles.get(selectionId(source.pokemonId, source.formId));
    if (!profile || profile.pokemonId !== source.pokemonId) { issue(source.id, 'sources', 'Unknown species or form.'); continue; }
    if (!locations.has(source.locationId)) issue(source.id, 'sources', 'Unknown location.');
    if (!source.genders.every(g => profile.genders.includes(g))) issue(source.id, 'sources', 'Source genders do not match the game profile.');
    if (source.level.kind === 'range' && source.level.minimum > source.level.maximum) issue(source.id, 'sources', 'Source level range is reversed.');
    if (source.details.kind === 'game-trade') {
      const offered = source.details.offeredPokemonId;
      if (offered !== null && !has(source.requirements, 'pokemon', offered, true)) issue(source.id, 'sources', 'Trade must consume its offered Pokémon.');
      if (source.level.kind === 'match-traded-pokemon' && source.level.pokemonId !== offered) issue(source.id, 'sources', 'Trade level refers to a different offered Pokémon.');
    }
    if (source.details.kind === 'fossil' && !has(source.requirements, 'item', source.details.itemId, true)) issue(source.id, 'sources', 'Fossil revival must consume its fossil.');
    if (source.details.kind === 'wild' && source.details.method !== 'grass' && !has(source.requirements, 'capability', source.details.method)) issue(source.id, 'sources', 'Encounter method must have an explicit capability requirement.');
    if (source.details.kind === 'wild') {
      const waterAccess = source.details.method === 'surf-spots' ? 'surf'
        : source.details.method === 'super-rod-spots' ? 'super-rod' : null;
      if (waterAccess && !has(source.requirements, 'capability', waterAccess)) {
        issue(source.id, 'sources', 'Rippling water encounters must also require their water access capability.');
      }
    }
    if (source.details.kind === 'overworld' && source.details.habitat !== 'land') {
      const access = source.details.habitat === 'air' ? 'high-flight' : 'sea-skim';
      if (!requiresCapability(source.requirements, access)) issue(source.id, 'sources', `Overworld encounters here require ${access}.`);
    }
    if (source.details.kind === 'honey-tree') {
      if (!has(source.requirements, 'capability', 'honey-tree') || !has(source.requirements, 'item', 'honey', true)) {
        issue(source.id, 'sources', 'Honey Tree encounters require the Honey Tree action and consumed Honey.');
      }
      if (source.maxUses !== null) issue(source.id, 'sources', 'Honey Tree encounters must be repeatable.');
    }
    if (source.details.kind === 'hideaway') {
      if (!requiresCapability(source.requirements, 'grand-underground')) {
        issue(source.id, 'sources', 'Hideaway encounters require the grand-underground action in every alternative.');
      }
      if (source.maxUses !== null) issue(source.id, 'sources', 'Hideaway encounters must be repeatable.');
    }
    if (source.details.kind === 'berry-tree') {
      if (!requiresCapability(source.requirements, 'berry-tree')) {
        issue(source.id, 'sources', 'Berry tree encounters require the berry-tree action in every alternative.');
      }
      if (source.maxUses !== null) issue(source.id, 'sources', 'Berry tree encounters must be repeatable.');
    }
    if (source.details.kind === 'dexnav') {
      if (!requiresCapability(source.requirements, 'dexnav')) {
        issue(source.id, 'sources', 'DexNav hidden Pokémon require the dexnav action in every alternative.');
      }
      if (source.maxUses !== null) issue(source.id, 'sources', 'DexNav hidden Pokémon must be repeatable.');
    }
    for (const condition of source.encounterConditions ?? []) {
      if (condition.kind === 'sos') {
        if (source.details.kind !== 'wild' || source.details.method !== 'sos') {
          issue(source.id, 'sources', 'SOS caller and weather conditions require an SOS encounter.');
        }
        for (const id of condition.callerIds) if (!profiles.has(id)) issue(source.id, 'sources', `Unknown SOS caller: ${id}`);
      }
      const action = condition.kind === 'radio' ? `${condition.sound}-sound`
        : condition.kind === 'headbutt-tree' ? 'headbutt' : condition.kind === 'safari-blocks' ? 'safari-blocks' : null;
      if (action && !requiresCapability(source.requirements, action)) {
        issue(source.id, 'sources', 'Encounter action must be required in every alternative.');
      }
      if (condition.kind === 'radio' && (source.details.kind !== 'wild' || source.details.method !== 'grass')) {
        issue(source.id, 'sources', 'Radio sound conditions require a grass encounter.');
      }
      if (condition.kind === 'headbutt-tree' && (source.details.kind !== 'wild' || source.details.method !== 'headbutt')) {
        issue(source.id, 'sources', 'Headbutt tree conditions require a Headbutt encounter.');
      }
      if (condition.kind === 'safari-blocks') {
        if (source.details.kind !== 'wild' || !['grass', 'surf', 'old-rod', 'good-rod', 'super-rod'].includes(source.details.method)) {
          issue(source.id, 'sources', 'Safari block conditions require grass, Surf, or fishing.');
        }
        if (new Set(condition.blocks.map(block => block.type)).size !== condition.blocks.length) {
          issue(source.id, 'sources', 'Safari block types must be unique.');
        }
        if (condition.blocks.reduce((count, block) => count + Math.ceil(block.points / 7), 0) > 30) {
          issue(source.id, 'sources', 'Safari block conditions exceed the 30-object limit, even at maximum area age.');
        }
      }
      const capability = condition.kind === 'swarm' ? 'swarm' : condition.kind === 'daily' ? `${condition.system}-daily` : null;
      if (capability && !has(source.requirements, 'capability', capability)) issue(source.id, 'sources', 'Conditional encounter needs its explicit action capability.');
      if (condition.kind === 'feebas-tiles' && (source.details.kind !== 'wild'
        || !['old-rod', 'good-rod', 'super-rod'].includes(source.details.method))) {
        issue(source.id, 'sources', 'Feebas tile conditions require a fishing method.');
      }
    }
    if (source.details.kind === 'breeding') {
      const rule = rules.get(source.details.ruleId);
      if (!rule?.offspringPokemonIds.some(id => id === source.pokemonId || id === selectionId(source.pokemonId, source.formId))) {
        issue(source.id, 'sources', 'Breeding source does not match its offspring rule.');
      }
      if (!has(source.requirements, 'capability', source.details.capabilityId)) issue(source.id, 'sources', 'Breeding source must require Day Care access.');
      if (game.game.breeding === null) issue(source.id, 'sources', 'Breeding is not supported in this game.');
      else if (source.level.kind !== 'fixed' || source.level.value !== game.game.breeding.hatchLevel) {
        issue(source.id, 'sources', `Eggs must hatch at level ${game.game.breeding.hatchLevel}.`);
      }
      if (rule?.requiredHeldItemId && !has(source.requirements, 'item', rule.requiredHeldItemId, false)) issue(source.id, 'sources', 'Breeding held item must be retained.');
    }
  }
  for (const rule of game.breedingRules) {
    for (const id of [...rule.parentPokemonIds, ...rule.offspringPokemonIds]) if (!profiles.has(id)) issue(rule.id, 'breeding-rules', `Unknown Pokémon: ${id}`);
    for (const id of rule.parentFormIds ?? []) if (!profiles.get(id)?.formId) issue(rule.id, 'breeding-rules', `Unknown parent form: ${id}`);
    if (rule.offspringPokemonIds.some(id => profiles.get(id)?.breeding?.eggGroupIds.includes('ditto'))) {
      issue(rule.id, 'breeding-rules', 'Ditto cannot be an offspring of breeding.');
    }
    if (rule.requiredHeldItemId && !items.has(rule.requiredHeldItemId)) issue(rule.id, 'breeding-rules', 'Unknown held item.');
  }
  for (const evolution of game.evolutions) {
    const from = profiles.get(selectionId(evolution.fromPokemonId, evolution.fromFormId));
    const to = profiles.get(selectionId(evolution.toPokemonId, evolution.toFormId));
    if (!from || !to || from.pokemonId !== evolution.fromPokemonId || to.pokemonId !== evolution.toPokemonId) {
      issue(evolution.id, 'evolutions', 'Unknown evolution species or form.'); continue;
    }
    for (const id of evolution.excludedSourceIds ?? []) {
      if (sources.get(id)?.pokemonId !== evolution.fromPokemonId) {
        issue(evolution.id, 'evolutions', 'Evolution source restriction must name a source of its parent species.');
      }
    }
    if (evolution.itemId && !items.has(evolution.itemId)) issue(evolution.id, 'evolutions', 'Unknown evolution item.');
    if (evolution.trigger === 'use-item' && !has(evolution.requirements, 'item', evolution.itemId!, true)) issue(evolution.id, 'evolutions', 'Item evolution must consume the evolution item.');
    for (const condition of evolution.conditions) {
      if (condition.kind === 'spin' && !items.has(condition.itemId)) issue(evolution.id, 'evolutions', 'Unknown spin item.');
      if (condition.kind === 'location' || condition.kind === 'held-item' || condition.kind === 'spin'
        || condition.kind === 'damage-taken' || condition.kind === 'tower-scroll' || condition.kind === 'critical-hits' || condition.kind === 'nature' || condition.kind === 'recoil-damage'
        || condition.kind === 'party-pokemon' || condition.kind === 'party-type' || condition.kind === 'known-move') {
        if (evolution.trigger !== 'level-up') issue(evolution.id, 'evolutions', 'This evolution action requires a level gain.');
        if (condition.kind === 'party-pokemon' && condition.pokemonId === evolution.fromPokemonId) {
          issue(evolution.id, 'evolutions', 'The required party species must differ from the evolving species.');
        }
        if (condition.kind === 'party-type') {
          if (!game.typeChart.typeIds.includes(condition.typeId)) issue(evolution.id, 'evolutions', 'Unknown party type.');
          if (![...profiles.values()].some(profile => profile.pokemonId !== evolution.fromPokemonId && profile.types.includes(condition.typeId))) {
            issue(evolution.id, 'evolutions', 'The party type needs another reviewed species or form.');
          }
        }
        if (condition.kind === 'known-move') for (const route of condition.learning) {
          if (route.kind === 'teach' && !leaves(route.requirements).length) {
            issue(evolution.id, 'evolutions', 'Move teaching needs an explicit reviewed action requirement.');
          }
        }
        continue;
      }
      if (condition.kind === 'affection' || condition.kind === 'weather' || condition.kind === 'device-orientation') {
        if (evolution.trigger !== 'level-up') issue(evolution.id, 'evolutions', 'This evolution action requires a level gain.');
        const capability = condition.kind === 'affection' ? 'affection'
          : condition.kind === 'weather' ? condition.weather : condition.orientation;
        if (!requiresCapability(evolution.requirements, capability)) issue(evolution.id, 'evolutions', `Evolution must prove its ${condition.kind} action in every alternative.`);
        continue;
      }
      if (condition.kind === 'personality' && (condition.minimum > condition.maximum || condition.maximum >= condition.modulus)) issue(evolution.id, 'evolutions', 'Invalid personality interval.');
      const capability = { friendship: 'friendship', beauty: 'beauty', stats: 'stat-training', time: condition.kind === 'time' ? condition.period : '', personality: 'personality', 'party-space': 'party-space',
        'move-style': 'move-styles', 'full-moon': 'full-moon' }[condition.kind];
      if (!has(evolution.requirements, 'capability', capability)) issue(evolution.id, 'evolutions', `Evolution must prove its ${condition.kind} action.`);
    }
    for (const transition of evolution.genderTransitions ?? []) if (!from.genders.includes(transition.from) || !to.genders.includes(transition.to)) issue(evolution.id, 'evolutions', 'Invalid gender transition.');
    if (!evolution.genderTransitions && !from.genders.every(g => to.genders.includes(g))) issue(evolution.id, 'evolutions', 'Evolution needs explicit gender transitions.');
    for (const id of evolution.coProductIds) if (!profiles.has(id)) issue(evolution.id, 'evolutions', 'Unknown simultaneous product.');
  }
  for (const change of game.formChanges ?? []) {
    const from = profiles.get(selectionId(change.pokemonId, change.fromFormId));
    const to = profiles.get(selectionId(change.pokemonId, change.toFormId));
    if (!from || !to || from.pokemonId !== change.pokemonId || to.pokemonId !== change.pokemonId) issue(change.id, 'form-changes', 'Form change must use two profiles of the same species.');
    if (change.fromFormId === change.toFormId) issue(change.id, 'form-changes', 'Form change must change the form.');
    if (change.heldItemId && !items.has(change.heldItemId)) issue(change.id, 'form-changes', 'Unknown held item.');
    if (change.fusionPartnerPokemonId && (change.fusionPartnerPokemonId === change.pokemonId
      || !game.profiles.some(profile => profile.pokemonId === change.fusionPartnerPokemonId))) {
      issue(change.id, 'form-changes', 'Fusion needs another supported species as its partner.');
    }
  }
  type Source = GameData['sources'][number];
  type Acquisition = { source?: Source; gender: Gender; minimumLevel: number; knownMoveIds: string[]; tradedSources: Source[] };
  const grounded = new Map<string, Map<string, Acquisition>>();
  const nativeSources = new Set<string>();
  let changed = true;
  const ground = (id: string, acquisition: Acquisition, available = grounded) => {
    const key = JSON.stringify([acquisition.source?.id, acquisition.gender, acquisition.knownMoveIds, acquisition.tradedSources.map(source => source.id)]);
    const known = available.get(id) ?? new Map<string, Acquisition>();
    const previous = known.get(key);
    if (previous && previous.minimumLevel <= acquisition.minimumLevel) return;
    known.set(key, acquisition);
    available.set(id, known);
    changed = true;
  };
  const canCoexist = (a: Acquisition, b: Acquisition) => {
    const uses = new Map<string, number>();
    const selected = new Map<string, Set<string>>();
    for (const source of [a.source, b.source, ...a.tradedSources, ...b.tradedSources]) {
      if (!source) continue;
      const count = (uses.get(source.id) ?? 0) + 1;
      if (source.maxUses !== null && count > source.maxUses) return false;
      uses.set(source.id, count);
      if (!source.choice) continue;
      const { groupId, optionId } = source.choice;
      const options = selected.get(groupId) ?? new Set<string>();
      options.add(optionId);
      if (options.size > (choices.get(groupId)?.maximumSelections ?? 0)) return false;
      selected.set(groupId, options);
    }
    return true;
  };
  const groundRequirement = (requirement: Requirement, available = grounded, seen = new Set<string>()): boolean => {
    if (requirement.kind === 'all') return requirement.requirements.every(child => groundRequirement(child, available, seen));
    if (requirement.kind === 'any') return requirement.requirements.some(child => groundRequirement(child, available, seen));
    if (requirement.kind === 'milestone') return true;
    if (requirement.kind === 'pokemon') return available.has(requirement.id);

    const key = `${requirement.kind}:${requirement.id}`;
    if (seen.has(key)) return false;
    const next = new Set([...seen, key]);
    if (requirement.kind === 'location' || requirement.kind === 'capability') {
      const records = requirement.kind === 'location' ? locations : capabilities;
      const record = records.get(requirement.id);
      return !!record && groundRequirement(record.requirements, available, next);
    }

    return items.get(requirement.id)?.sources.some(source => {
      if (source.details) {
        const holder = sources.get(source.details.pokemonSourceId);
        if (!holder || !available.has(selectionId(holder.pokemonId, holder.formId))
          || !groundRequirement(holder.requirements, available, next)) return false;
      }
      return groundRequirement(source.requirements, available, next)
        && groundRequirement({ kind: 'location', id: source.locationId }, available, next);
    }) ?? false;
  };
  const hasSourceAccess = (source: GameData['sources'][number], available = grounded) =>
    groundRequirement({ kind: 'location', id: source.locationId }, available)
    && groundRequirement(source.requirements, available);
  const evolutionAccess = game.evolutions.map(evolution => ({
    evolution,
    requirements: evolutionRequirements(evolution, game),
    partyPartners: evolution.conditions.flatMap(condition => {
      if (condition.kind !== 'party-pokemon' && condition.kind !== 'party-type') return [];
      return [leaves(conditionRequirement(condition, game, evolution.fromPokemonId)!)
        .filter(requirement => requirement.kind === 'pokemon').map(requirement => requirement.id)];
    }),
  }));
  const groundEvolutions = (available: typeof grounded) => {
    for (const { evolution, requirements, partyPartners } of evolutionAccess) {
      const from = available.get(selectionId(evolution.fromPokemonId, evolution.fromFormId));
      if (!from || (evolution.trigger === 'player-trade' && available === grounded) || !groundRequirement(requirements, available)) continue;
      // A trading partner can provide the held item.
      if (evolution.trigger !== 'player-trade' && evolution.itemId && !groundRequirement({
        kind: 'item', id: evolution.itemId, quantity: 1, consumed: true,
      }, available)) continue;
      for (const parent of from.values()) {
        if (parent.source && evolution.excludedSourceIds?.includes(parent.source.id)) continue;
        if (!partyPartners.every(ids => ids.some(id => {
          for (const partner of available.get(id)?.values() ?? []) {
            if (canCoexist(parent, partner)) return true;
          }
          return false;
        }))) continue;
        const genders = evolution.genderTransitions
          ? evolution.genderTransitions.filter(transition => transition.from === parent.gender).map(transition => transition.to)
          : [parent.gender];
        let minimumLevel = evolution.trigger === 'level-up'
          ? Math.max(evolution.minimumLevel ?? 1, parent.minimumLevel + 1) : parent.minimumLevel;
        const knownMoveIds = new Set(parent.knownMoveIds);
        for (const condition of evolution.conditions) {
          if (condition.kind !== 'known-move') continue;
          const levels = moveLearningOptions(condition, parent).flatMap(route => {
            if (!route) return [0];
            if (route.kind === 'level-up') return [route.level];
            return groundRequirement(route.requirements, available) ? [route.minimumLevel + 1] : [];
          });
          minimumLevel = Math.max(minimumLevel, Math.min(...levels));
          knownMoveIds.add(condition.moveId);
        }
        if (minimumLevel > 100) continue;
        const evolved = { ...parent, minimumLevel, knownMoveIds: [...knownMoveIds].sort() };
        for (const gender of genders) ground(selectionId(evolution.toPokemonId, evolution.toFormId), { ...evolved, gender }, available);
        if (!genders.length) continue;
        for (const id of evolution.coProductIds) {
          const profile = profiles.get(id);
          if (!profile) continue;
          const productGenders = profile.genders.includes(parent.gender) ? [parent.gender] : profile.genders;
          for (const gender of productGenders) ground(id, { ...evolved, gender }, available);
        }
      }
    }
  };
  const fusions = new Set((game.formChanges ?? []).filter(change => change.fusionPartnerPokemonId)
    .map(change => selectionId(change.pokemonId, change.toFormId)));
  const anyTradeOffers = () => {
    const offers: Acquisition[] = [];
    let repeatable: Acquisition | undefined;
    for (const [id, paths] of grounded) {
      if (fusions.has(id)) continue;
      for (const offer of paths.values()) {
        // One repeatable, uncommitted source can cover any number of trades.
        if (offer.source?.maxUses === null && !offer.source.choice && !offer.tradedSources.length) {
          if (!repeatable || offer.minimumLevel < repeatable.minimumLevel) repeatable = offer;
        } else {
          offers.push(offer);
        }
      }
    }
    return repeatable ? [repeatable] : offers;
  };
  while (changed) {
    changed = false;
    let unrestrictedOffers: Acquisition[] | undefined;
    for (const source of game.sources) {
      const id = selectionId(source.pokemonId, source.formId);
      const trade = source.details.kind === 'game-trade' ? source.details : undefined;
      if ((!trade && nativeSources.has(source.id)) || !hasSourceAccess(source)) continue;
      if (source.details.kind === 'breeding') {
        const rule = rules.get(source.details.ruleId);
        if (!game.game.breeding || !rule?.offspringPokemonIds.some(offspring => offspring === id || offspring === source.pokemonId)) continue;
        if (rule.requiredHeldItemId && !groundRequirement({
          kind: 'item', id: rule.requiredHeldItemId, quantity: 1, consumed: false,
        })) continue;
        const hasPair = [...rule.parentPokemonIds, ...(rule.parentFormIds ?? [])].some(parentId => {
          const parent = profiles.get(parentId);
          const parents = grounded.get(parentId);
          if (!parent || !parents) return false;
          for (const [partnerId, partners] of grounded) {
            const partner = profiles.get(partnerId);
            if (!partner) continue;
            for (const a of parents.values()) for (const b of partners.values()) {
              if (compatibleBreedingParents(parent, partner, a.gender, b.gender) && canCoexist(a, b)) return true;
            }
          }
          return false;
        });
        if (!hasPair) continue;
      }
      const offers = !trade ? [undefined] : trade.offeredPokemonId === null
        ? (unrestrictedOffers ??= anyTradeOffers())
        : [...(grounded.get(trade.offeredPokemonId)?.values() ?? [])];
      for (const offer of offers) {
        const tradedSources = offer?.source ? [...offer.tradedSources, offer.source] : [];
        if (tradedSources.includes(source)) continue;
        tradedSources.sort((a, b) => a.id.localeCompare(b.id));
        const minimumLevel = source.level.kind === 'fixed' ? source.level.value
          : source.level.kind === 'range' ? source.level.minimum : offer?.minimumLevel ?? 1;
        const knownMoveIds = [...source.knownMoveIds ?? []].sort();
        for (const gender of source.genders) ground(id, { source, gender, minimumLevel, knownMoveIds, tradedSources });
        nativeSources.add(source.id);
      }
    }
    groundEvolutions(grounded);
    for (const change of game.formChanges ?? []) {
      const from = grounded.get(selectionId(change.pokemonId, change.fromFormId));
      const to = selectionId(change.pokemonId, change.toFormId);
      if (from && groundRequirement(formChangeRequirements(change))) {
        for (const parent of from.values()) {
          if (profiles.get(to)?.genders.includes(parent.gender)) ground(to, parent);
        }
      }
    }
  }
  // Exclusions and player-trade evolutions can document profiles without
  // satisfying the prerequisites for native sources.
  const excludedProfiles = new Map([...profiles].map(([id, profile]) =>
    [id, game.exclusions.filter(exclusion => excludesSelection(exclusion, profile))]));
  const coverageSeeds = (ignored?: GameData['exclusions'][number]) => {
    const covered = new Map([...grounded].map(([id, paths]) => [id, new Map(paths)]));
    for (const [id, exclusions] of excludedProfiles) {
      if (!exclusions.some(exclusion => exclusion !== ignored)) continue;
      for (const gender of profiles.get(id)!.genders) {
        ground(id, { gender, minimumLevel: 1, knownMoveIds: [], tradedSources: [] }, covered);
      }
    }
    return covered;
  };
  const extendCoverage = (covered: typeof grounded) => {
    do {
      changed = false;
      groundEvolutions(covered);
    } while (changed);
    return covered;
  };
  const covered = extendCoverage(coverageSeeds());
  for (const [id] of profiles) {
    if (!covered.has(id)) {
      issue(id, 'pokemon', 'Species or form has no grounded source, evolution, or exclusion.');
    }
  }
  for (const exclusion of game.exclusions) {
    const id = selectionId(exclusion.pokemonId, exclusion.formId);
    if (profiles.get(id)?.pokemonId !== exclusion.pokemonId) issue(id, 'exclusions', 'Unknown excluded species or form.');
    let independentSeeds: typeof grounded | undefined;
    let independentCoverage: typeof grounded | undefined;
    for (const source of game.sources) {
      if (!excludesSelection(exclusion, source) || source.details.kind === 'breeding') continue;
      const documentedExternalAccess = exclusion.reason === 'external-connection'
        && !nativeSources.has(source.id)
        && (hasSourceAccess(source, independentSeeds ??= coverageSeeds(exclusion))
          || hasSourceAccess(source, independentCoverage ??= extendCoverage(independentSeeds)));
      if (!documentedExternalAccess) {
        issue(id, 'exclusions', 'Excluded selection also has a direct source.');
        break;
      }
    }
    if (exclusion.formId !== undefined && game.exclusions.some(e => e.pokemonId === exclusion.pokemonId && e.formId === undefined)) {
      issue(id, 'exclusions', 'This selection already has a species-wide exclusion.');
    }
  }
  // A capability/item cycle without Pokémon participation is a data error.
  const dependencyRows = new Map<string, Requirement[]>([
    ...game.capabilities.map(c => [`capability:${c.id}`, [c.requirements]] as [string, Requirement[]]),
    ...game.locations.map(location => [`location:${location.id}`, [location.requirements]] as [string, Requirement[]]),
    ...game.items.map(i => [`item:${i.id}`, i.sources.map(s => s.requirements)] as [string, Requirement[]]),
  ]);
  const active = new Set<string>(); const done = new Set<string>();
  function visit(id: string) {
    if (active.has(id)) { issue(id, 'capabilities', 'Access dependency cycle.'); return; }
    if (done.has(id)) return;
    active.add(id);
    for (const req of dependencyRows.get(id) ?? []) for (const leaf of leaves(req)) {
      if (leaf.kind === 'capability' || leaf.kind === 'item' || leaf.kind === 'location') visit(`${leaf.kind}:${leaf.id}`);
    }
    active.delete(id); done.add(id);
  }
  for (const id of dependencyRows.keys()) visit(id);
  return issues;
}
