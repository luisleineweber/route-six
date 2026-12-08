import type { BlockerDetail, GameData, TeamWarningDetail } from '../domain/types';
import { exclusionKey } from '../domain/availability/exclusions';
import type { MessageKey, Translate } from './messages';

/** Names the formatter needs. Each comes from data in the active locale. */
export interface DomainText {
  t: Translate;
  /** The game in the active locale. */
  game: GameData;
  pokemonName: (selectionId: string) => string;
  moveName: (moveId: string, english: string) => string;
}

function named<T extends { id: string; name: string }>(records: readonly T[], id: string, kind: string): string {
  const record = records.find(record => record.id === id);
  if (!record) throw new Error(`Unknown ${kind}: ${id}`);
  return record.name;
}

export function typeName(t: Translate, typeId: string): string {
  return t(`types.${typeId}` as MessageKey);
}

export function formatBlocker(detail: BlockerDetail, { t, game, pokemonName, moveName }: DomainText): string {
  switch (detail.kind) {
    case 'requirement-cycle': return t('blockers.requirementCycle', { requirement: detail.requirementId });
    case 'reach-milestone': return t('blockers.reachMilestone', { milestone: named(game.milestones, detail.milestoneId, 'milestone') });
    case 'reach-location': return t('blockers.reachLocation', { location: named(game.locations, detail.locationId, 'location') });
    case 'needs-capability': return t('blockers.needsCapability', { capability: named(game.capabilities, detail.capabilityId, 'capability') });
    case 'obtain-pokemon': return t(detail.consumed ? 'blockers.obtainPokemonConsumed' : 'blockers.obtainPokemonKept',
      { quantity: detail.quantity, pokemon: pokemonName(detail.pokemonId) });
    case 'needs-item': return t(detail.consumed ? 'blockers.needsItemConsumed' : 'blockers.needsItemKept',
      { item: named(game.items, detail.itemId, 'item') });
    case 'breeding-cycle': return t('blockers.breedingCycle');
    case 'exclusion': {
      const exclusion = game.exclusions.find(exclusion => exclusionKey(exclusion) === detail.exclusionKey);
      if (!exclusion) throw new Error(`Unknown exclusion: ${detail.exclusionKey}`);
      return exclusion.explanation;
    }
    case 'source-level': return t('blockers.sourceLevel', { level: detail.level, limit: detail.limit });
    case 'breeding-parents': return t('blockers.breedingParents');
    case 'player-trade-evolution': return t('blockers.playerTradeEvolution', { pokemon: pokemonName(detail.pokemonId) });
    case 'unusable-sources': return t('blockers.unusableSources');
    case 'evolution-level': return t('blockers.evolutionLevel', { level: detail.level, limit: detail.limit });
    case 'party-type': return t('blockers.partyType', { type: typeName(t, detail.typeId) });
    case 'known-move': return t('blockers.knownMove', { move: moveName(detail.moveId, detail.moveName) });
    case 'no-proof': return t('blockers.noProof');
  }
}

/** `members` names the team members a conflict concerns, such as "These members" or a list of names. */
export function formatTeamWarning(detail: TeamWarningDetail, text: DomainText, members: string): string {
  const { t, game, pokemonName } = text;
  switch (detail.kind) {
    case 'too-many-members': return t('teamWarnings.tooManyMembers');
    case 'later': return t('teamWarnings.later', { pokemon: pokemonName(detail.pokemonId) });
    case 'unavailable': return t('teamWarnings.unavailable', { pokemon: pokemonName(detail.pokemonId),
      reason: detail.blocker ? formatBlocker(detail.blocker.detail, text) : t('teamWarnings.noPath') });
    case 'combined-conflict': return t('teamWarnings.combinedConflict', { members });
    case 'choice-conflict': return t('teamWarnings.choiceConflict', { members, choice: named(game.choices, detail.groupId, 'choice') });
    case 'resource-limit': return t('teamWarnings.resourceLimit', { members, resource: detail.resourceId.replace(/^(source|item-source):/, '') });
  }
}
