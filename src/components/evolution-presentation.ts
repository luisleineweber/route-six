import type { Evolution, EvolutionCondition, GameData, Requirement } from '../domain/types';
import { pokemonIdentity } from '../data/dataset';
import { translate } from '../i18n/runtime';
import { typeName } from '../i18n/format-domain';
import { selectionId, selectionProfile } from '../domain/pokemon-selection';

export function evolutionFamily(game: GameData, pokemonId: string) {
  const members = new Set([pokemonId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const evolution of game.evolutions) {
      const from = selectionId(evolution.fromPokemonId, evolution.fromFormId);
      const to = selectionId(evolution.toPokemonId, evolution.toFormId);
      if (!members.has(from) && !members.has(to)) continue;
      for (const id of [from, to]) {
        if (!members.has(id)) { members.add(id); changed = true; }
      }
    }
  }
  const evolutions = game.evolutions.filter(evolution => members.has(selectionId(evolution.fromPokemonId, evolution.fromFormId)));
  const destinations = new Set(evolutions.map(evolution => selectionId(evolution.toPokemonId, evolution.toFormId)));
  const roots = [...members].filter(id => !destinations.has(id));
  return { roots, evolutions };
}

function conditionLabel(game: GameData, condition: EvolutionCondition): string {
  const t = translate();
  switch (condition.kind) {
    case 'friendship': return t('evolutionConditions.friendship', { minimum: condition.minimum });
    case 'beauty': return t('evolutionConditions.beauty', { minimum: condition.minimum });
    case 'time': return condition.period === 'dusk' ? t('evolutionConditions.atDusk')
      : t('evolutionConditions.during', { period: t(`words.periods.${condition.period}`) });
    case 'stats': return t(statKeys[condition.relation]);
    case 'personality': return t('evolutionConditions.personality', { minimum: condition.minimum, maximum: condition.maximum, modulus: condition.modulus });
    case 'party-space': return t('evolutionConditions.partySpace', { count: condition.freeSlots });
    case 'location': return t('evolutionConditions.at', { location: locationName(game, condition.locationId) });
    case 'held-item': return t('evolutionConditions.hold', { item: itemName(game, condition.itemId) });
    case 'party-pokemon': return t('evolutionConditions.inParty', { pokemon: pokemonIdentity(condition.pokemonId).name });
    case 'party-type': return t('evolutionConditions.partyType', { type: typeName(t, condition.typeId) });
    case 'affection': return t(game.game.generation === 7 ? 'evolutionConditions.affectionRefresh' : 'evolutionConditions.affectionAmie');
    case 'weather': return t('evolutionConditions.rain');
    case 'device-orientation': return t('evolutionConditions.upsideDown');
    case 'known-move': return t('evolutionConditions.knowMove', { move: condition.moveName });
  }
}

const statKeys = {
  'attack-lt-defense': 'evolutionConditions.attackLtDefense',
  'attack-eq-defense': 'evolutionConditions.attackEqDefense',
  'attack-gt-defense': 'evolutionConditions.attackGtDefense',
} as const;

function locationName(game: GameData, id: string) {
  return game.locations.find(location => location.id === id)!.name;
}

function itemName(game: GameData, id: string) {
  return game.items.find(item => item.id === id)!.name;
}

export function evolutionConditionText(game: GameData, condition: EvolutionCondition): string {
  const t = translate();
  switch (condition.kind) {
    case 'friendship': return t('evolutionInstructions.friendship', { minimum: condition.minimum });
    case 'beauty': return t(game.game.generation === 4 ? 'evolutionInstructions.beautyPoffins' : 'evolutionInstructions.beautyPokeblocks', { minimum: condition.minimum });
    case 'time': return condition.period === 'dusk' ? t('evolutionInstructions.dusk')
      : t('evolutionInstructions.period', { period: t(`words.periods.${condition.period}`) });
    case 'stats': return t('evolutionInstructions.stats', { relation: t(statKeys[condition.relation]) });
    case 'personality': return t('evolutionInstructions.personality', { minimum: condition.minimum, maximum: condition.maximum, modulus: condition.modulus });
    case 'party-space': return t('evolutionInstructions.partySpace', { count: condition.freeSlots });
    case 'location': return t('evolutionInstructions.location', { location: locationName(game, condition.locationId) });
    case 'held-item': return t('evolutionInstructions.heldItem', { item: itemName(game, condition.itemId) });
    case 'party-pokemon': return t('evolutionInstructions.partyPokemon', { pokemon: pokemonIdentity(condition.pokemonId).name });
    case 'party-type': return t('evolutionInstructions.partyType', { type: typeName(t, condition.typeId) });
    case 'affection': return t(game.game.generation === 7 ? 'evolutionInstructions.affectionRefresh' : 'evolutionInstructions.affectionAmie');
    case 'weather': return t('evolutionInstructions.rain');
    case 'device-orientation': return t('evolutionInstructions.upsideDown');
    case 'known-move': return t('evolutionInstructions.knownMove', { move: condition.moveName });
  }
}

function requiredItemLabels(game: GameData, evolution: Evolution, requirement: Requirement): string[] {
  if (requirement.kind === 'all') {
    return requirement.requirements.flatMap(child => requiredItemLabels(game, evolution, child));
  }
  if (requirement.kind !== 'item' || requirement.id === evolution.itemId) return [];
  const item = game.items.find(item => item.id === requirement.id);
  if (!item) throw new Error(`Missing evolution requirement item: ${requirement.id}`);
  const t = translate();
  const name = requirement.quantity === 1 ? item.name : t('evolutionConditions.itemQuantity', { item: item.name, quantity: requirement.quantity });
  return [t(requirement.consumed ? 'evolutionConditions.use' : 'evolutionConditions.carry', { item: name })];
}

/** Items the evolution needs besides its trigger item, such as the Poké Ball for Shedinja. */
export function evolutionItemLabels(game: GameData, evolution: Evolution): string[] {
  return requiredItemLabels(game, evolution, evolution.requirements);
}

/** Name the one gender that can evolve, when the species has more than one. */
export function evolutionGenderLabel(game: GameData, evolution: Evolution): string | null {
  const genders = [...new Set(evolution.genderTransitions?.map(transition => transition.from))];
  return genders.length === 1 && selectionProfile(game, selectionId(evolution.fromPokemonId, evolution.fromFormId)).genders.length > 1
    ? translate()('evolutionConditions.genderOnly', { gender: translate()(`words.genders.${genders[0]}`) }) : null;
}

export function evolutionLabels(game: GameData, evolution: Evolution): string[] {
  const item = evolution.itemId ? game.items.find(item => item.id === evolution.itemId) : null;
  if (evolution.itemId && !item) throw new Error(`Missing evolution item: ${evolution.itemId}`);
  const t = translate();
  const trigger = evolution.trigger === 'use-item' ? t('evolutionConditions.use', { item: item!.name })
    : evolution.trigger === 'player-trade' ? item ? t('evolutionConditions.tradeHolding', { item: item.name }) : t('evolutionConditions.trade')
    : evolution.minimumLevel !== null ? t('evolutionConditions.levelUpAt', { level: evolution.minimumLevel }) : t('evolutionConditions.levelUp');
  const gender = evolutionGenderLabel(game, evolution);
  return [trigger, ...(gender ? [gender] : []), ...evolution.conditions.map(condition => conditionLabel(game, condition)),
    ...evolutionItemLabels(game, evolution)];
}
