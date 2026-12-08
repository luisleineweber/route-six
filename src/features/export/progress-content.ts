import { pokemonIdentity } from '../../data/dataset';
import { formatBlocker } from '../../i18n/format-domain';
import { domainText } from '../../i18n/domain-text';
import { selectionId, selectionProfile } from '../../domain/pokemon-selection';
import { pathSource, pathOptionName, breedingHeldItemText, breedingParentName, sourceMethod } from '../../components/acquisition-presentation';
import { evolutionConditionText, evolutionGenderLabel, evolutionItemLabels, evolutionLabels } from '../../components/evolution-presentation';
import { encounterInstructions } from '../../components/encounter-presentation';
import { fusionInstruction } from '../../components/form-change-presentation';
import { tradeInstructions } from '../../components/trade-presentation';
import { itemSourceInstructions } from '../../components/item-source-presentation';
import { translate } from '../../i18n/runtime';
import { isExclusionBlocker } from '../../domain/availability/exclusions';
import { partnerVersionName } from '../../data/partner-versions';
import type { AcquisitionPath, AvailabilitySnapshot, Evolution, GameData, PokemonSource } from '../../domain/types';

export interface EvolutionStage {
  name: string;
  dex: number;
  spriteSrc: string;
  requirement: string | null;
  conditions: string[];
}

export interface ProgressContent {
  location: string | null;
  method: string;
  methodIconSrc: string | null;
  acquisition: string[];
  routeOptions: ProgressRouteOption[];
  stages: EvolutionStage[];
  missingSource: { title: string; explanation: string } | null;
  /** The chosen path opens only after the selected progress point. */
  availableLater: boolean;
}

export interface ProgressRouteOption {
  location: string;
  sourceName: string;
  method: string;
  methodIconSrc: string | null;
  evolutionNotes: string[];
}

function evolutionRequirement(game: GameData, rule: Evolution) {
  const t = translate();
  return rule.trigger === 'use-item' ? game.items.find(item => item.id === rule.itemId)!.name
    : rule.trigger === 'player-trade' ? t('evolutionConditions.playerTrade')
    : rule.minimumLevel ? t('evolutionConditions.level', { level: rule.minimumLevel }) : t('evolutionConditions.levelUp');
}

function extraEvolutionNotes(game: GameData, path: AcquisitionPath, selectedPath: AcquisitionPath) {
  return path.evolutionIds.filter(id => !selectedPath.evolutionIds.includes(id)).map(id => {
    const rule = game.evolutions.find(rule => rule.id === id)!;
    const target = path.coProductIds.includes(rule.toPokemonId) ? path.pokemonId : rule.toPokemonId;
    const from = pokemonIdentity(selectionId(rule.fromPokemonId, rule.fromFormId)).name;
    const to = pokemonIdentity(selectionId(target, target === rule.toPokemonId ? rule.toFormId : null)).name;
    return [`${from} → ${to}`, evolutionRequirement(game, rule), ...evolutionLabels(game, rule).slice(1)].join(' · ');
  });
}

function encounterLabels(source: PokemonSource) {
  const t = translate();
  return (source.encounterConditions ?? []).map(condition => {
    switch (condition.kind) {
      case 'sos': return condition.weather ? t('encounterLabels.sosWeather', { weather: t(`words.weather.${condition.weather}`) }) : t('encounterLabels.sos');
      case 'time': return condition.periods.map(period => t(`words.periodsTitle.${period}`)).join('/');
      case 'season': return condition.seasons.map(season => t(`words.seasonsTitle.${season}`)).join('/');
      case 'weekday': return t(`words.weekdays.${condition.day}`);
      case 'swarm': return t('encounterLabels.swarm');
      case 'funfest': return t('encounterLabels.funfest');
      case 'daily': return t('encounterLabels.daily');
      case 'radio': return t(condition.sound === 'hoenn' ? 'encounterLabels.radioHoenn' : 'encounterLabels.radioSinnoh');
      case 'headbutt-tree': return t('encounterLabels.tree', { category: t(`words.treeCategories.${condition.category}`) });
      case 'safari-blocks': return t('encounterLabels.safariBlocks');
      case 'feebas-tiles': return t('encounterLabels.feebasTiles');
    }
  });
}

function otherRouteOptions(game: GameData, snapshot: AvailabilitySnapshot, id: string, selectedPath: AcquisitionPath) {
  const entry = snapshot.entries[id];
  const ids = entry.currentPathIds.length ? entry.currentPathIds : entry.futurePathIds;
  const selectedSource = pathSource(game, selectedPath);
  const options = new Map<string, ProgressRouteOption>();
  for (const pathId of [...ids].sort((a, b) => compareProgressPaths(game, snapshot.paths[a], snapshot.paths[b]))) {
    const path = snapshot.paths[pathId];
    const source = pathSource(game, path);
    if (source.details.kind !== 'wild' && source.details.kind !== 'overworld') continue;
    const conditions = encounterLabels(source);
    if (source.locationId === selectedSource.locationId || options.has(source.locationId)) continue;
    const method = sourceMethod(source.details);
    options.set(source.locationId, {
      location: game.locations.find(location => location.id === source.locationId)!.name,
      sourceName: pokemonIdentity(selectionId(source.pokemonId, source.formId)).name,
      method: conditions.length ? `${method.name} (${conditions.join(', ')})` : method.name,
      methodIconSrc: method.iconSrc,
      evolutionNotes: extraEvolutionNotes(game, path, selectedPath),
    });
  }
  return [...options.values()];
}

function stage(game: GameData, id: string, requirement: string | null = null, conditions: string[] = []): EvolutionStage {
  const pokemon = pokemonIdentity(id);
  return { name: pokemon.name, dex: pokemon.nationalDex,
    spriteSrc: selectionProfile(game, id).spriteSrc, requirement, conditions };
}

function progressPathPriority(game: GameData, path: AcquisitionPath): number {
  const conditions = path.evolutionIds.reduce((count, id) => count + game.evolutions.find(rule => rule.id === id)!.conditions.length, 0);
  return path.breedingSteps.length * 100 + conditions * 10 + path.evolutionIds.length;
}

/** Choose an earlier proven path before a simpler late catch. This does not grant access. */
export function compareProgressPaths(game: GameData, first: AcquisitionPath, second: AcquisitionPath): number {
  const order = (path: AcquisitionPath) => Math.min(Number.MAX_SAFE_INTEGER, ...path.firstMilestoneIds.map(id => {
    const index = game.milestones.findIndex(point => point.id === id);
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  }));
  return order(first) - order(second)
    || progressPathPriority(game, first) - progressPathPriority(game, second)
    || first.minimumLevel - second.minimumLevel;
}

export function progressContent(game: GameData, snapshot: AvailabilitySnapshot, id: string, selectedPath?: AcquisitionPath): ProgressContent {
  const entry = snapshot.entries[id];
  const ids = entry.currentPathIds.length ? entry.currentPathIds : entry.futurePathIds;
  const paths = ids.map(id => snapshot.paths[id]);
  const path = selectedPath ?? paths.reduce<AcquisitionPath | null>((best, candidate) =>
    !best || compareProgressPaths(game, candidate, best) < 0 ? candidate : best, null);
  const t = translate();
  if (!path) {
    const exclusion = entry.blockers.find(isExclusionBlocker);
    const partner = partnerVersionName(game.game.id, id);
    // Like the team warning: the partner hint replaces only a missing or other-version reason.
    const replace = partner !== null && (!entry.blockers.length || entry.blockers[0].code === 'other-version');
    const reason = replace ? t('progressExport.foundInPartner', { partner: partner! })
      : exclusion?.code === 'other-version'
      ? t('progressExport.otherVersion')
      : exclusion?.code === 'external-event'
        ? t('progressExport.externalEvent')
        : exclusion?.code === 'external-connection' ? formatBlocker(exclusion.detail, domainText(game))
        : entry.blockers[0] ? formatBlocker(entry.blockers[0].detail, domainText(game))
          : t('progressExport.noPath');
    const explanation = partner && !replace ? t('progressExport.withPartner', { reason, partner }) : reason;
    return { location: null, method: '', methodIconSrc: null, acquisition: [], routeOptions: [], stages: [], availableLater: false, missingSource: {
      title: exclusion?.code === 'external-connection' ? t('teamWarnings.titleExternalConnection')
        : exclusion || replace ? t('progressExport.notObtainableIn', { game: game.game.name.replace(/^Pokémon /, '') }) : t('progressExport.requirementsNotMet'),
      explanation,
    } };
  }
  const source = pathSource(game, path);
  const location = game.locations.find(location => location.id === source.locationId)!;
  const method = sourceMethod(source.details);
  const stages = [stage(game, selectionId(source.pokemonId, source.formId))];
  for (const id of path.evolutionIds) {
    const rule = game.evolutions.find(rule => rule.id === id)!;
    const target = path.coProductIds.includes(rule.toPokemonId) ? path.pokemonId : rule.toPokemonId;
    const requirement = evolutionRequirement(game, rule);
    const gender = evolutionGenderLabel(game, rule);
    const conditions = [...(gender ? [`${gender}.`] : []), ...evolutionItemLabels(game, rule).map(label => `${label}.`),
      ...rule.conditions.map(condition => evolutionConditionText(game, condition))];
    stages.push(stage(game, selectionId(target, target === rule.toPokemonId ? rule.toFormId : null), requirement, conditions));
  }
  const acquisition = path.breedingSteps.flatMap(step => {
    const heldItem = breedingHeldItemText(game, step.ruleId);
    return [t('progressExport.parents', { parents: step.parents.map(parent => breedingParentName(parent, snapshot)).join(' + ') }), ...(heldItem ? [heldItem] : [])];
  });
  acquisition.push(...encounterInstructions(source));
  acquisition.push(...itemSourceInstructions(game,path));
  for (const id of path.formChangeIds ?? []) {
    const change = game.formChanges!.find(change => change.id === id)!;
    acquisition.push(t('progressExport.changeFormTo', { pokemon: pokemonIdentity(selectionId(change.pokemonId, change.toFormId)).name }));
    const fusion = fusionInstruction(change);
    if (fusion) acquisition.push(fusion);
    if (change.heldItemId) acquisition.push(t('progressExport.keepHeld', { item: game.items.find(item => item.id === change.heldItemId)!.name }));
  }
  const selected = pokemonIdentity(selectionId(path.pokemonId, path.formId));
  if (path.formChangeIds?.length && stages.at(-1)!.name !== selected.name) stages.push(stage(game, selected.selectionId, t('progressExport.changeForm')));
  if (source.details.kind === 'game-trade') {
    if (source.details.offeredPokemonId === null) acquisition.push(...tradeInstructions(source));
    else acquisition.push(t('progressExport.offer', { pokemon: pokemonIdentity(source.details.offeredPokemonId).name }));
  }
  if (source.details.kind === 'fossil') {
    const itemId = source.details.itemId;
    acquisition.push(t('progressExport.revive', { item: game.items.find(item => item.id === itemId)!.name }));
  }
  const area = source.details.kind === 'wild' ? pathOptionName(game, { ...path, evolutionIds: [] }) : null;
  const locationName = area === null || area === t('acquisition.sourceOption') ? location.name : `${location.name} · ${area.replace(/\bb?\d+f\b/gi, floor => floor.toUpperCase())}`;
  return { location: locationName,
    method: method.name,
    methodIconSrc: method.iconSrc,
    acquisition, routeOptions: otherRouteOptions(game, snapshot, id, path), stages, missingSource: null,
    availableLater: !entry.currentPathIds.includes(path.id) };
}
