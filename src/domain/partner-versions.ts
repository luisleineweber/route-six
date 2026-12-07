import type { GameData, PokemonSource, Requirement } from './types';
import { excludesSelection } from './availability/exclusions';
import { pokemonSelections, selectionId } from './pokemon-selection';

function pokemonMet(requirement: Requirement, native: Set<string>): boolean {
  if (requirement.kind === 'all') return requirement.requirements.every(child => pokemonMet(child, native));
  if (requirement.kind === 'any') return requirement.requirements.some(child => pokemonMet(child, native));
  return requirement.kind !== 'pokemon' || native.has(requirement.id);
}

function sourceMet(game: GameData, source: PokemonSource, native: Set<string>): boolean {
  if (!pokemonMet(source.requirements, native)) return false;
  if (source.details.kind !== 'breeding') return true;
  const ruleId = source.details.ruleId;
  const rule = game.breedingRules.find(rule => rule.id === ruleId)!;
  return [...rule.parentPokemonIds, ...(rule.parentFormIds ?? [])].some(id => native.has(id));
}

/**
 * Selections with a native source chain: a source, breeding, an evolution without
 * a player trade, or a form change. Other requirements are not checked, so this
 * states that a game has the Pokémon, not when it is available.
 */
export function nativeSelectionIds(game: GameData): Set<string> {
  const excluded = new Set(pokemonSelections(game).filter(selection => game.exclusions.some(rule => excludesSelection(rule, selection)))
    .map(selection => selectionId(selection.pokemonId, selection.formId)));
  const native = new Set<string>();
  const add = (id: string) => !excluded.has(id) && !native.has(id) && !!native.add(id);
  let changed = true;
  while (changed) {
    changed = false;
    for (const source of game.sources) {
      if (sourceMet(game, source, native)) changed = add(selectionId(source.pokemonId, source.formId)) || changed;
    }
    for (const rule of game.evolutions) {
      if (rule.trigger !== 'player-trade' && native.has(selectionId(rule.fromPokemonId, rule.fromFormId))
        && pokemonMet(rule.requirements, native)) {
        for (const id of [selectionId(rule.toPokemonId, rule.toFormId), ...rule.coProductIds]) changed = add(id) || changed;
      }
    }
    for (const change of game.formChanges ?? []) {
      if (native.has(selectionId(change.pokemonId, change.fromFormId)) && pokemonMet(change.requirements, native)
        && (!change.fusionPartnerPokemonId || native.has(change.fusionPartnerPokemonId))) {
        changed = add(selectionId(change.pokemonId, change.toFormId)) || changed;
      }
    }
  }
  return native;
}

/**
 * Selections without a native source in this game that the partner version has natively.
 * Exclusion codes differ between games, so only the native sources decide.
 */
export function partnerOnlySelectionIds(game: GameData, partner: GameData): string[] {
  const here = nativeSelectionIds(game);
  const there = nativeSelectionIds(partner);
  return pokemonSelections(game).map(selection => selectionId(selection.pokemonId, selection.formId))
    .filter(id => !here.has(id) && there.has(id));
}

export function partnerVersionIndex(games: GameData[], partnerGameId: (id: string) => string | null): Record<string, string[]> {
  const byId = new Map(games.map(game => [game.game.id, game]));
  const index: Record<string, string[]> = {};
  for (const game of games) {
    const partnerId = partnerGameId(game.game.id);
    const partner = partnerId ? byId.get(partnerId) : undefined;
    if (partnerId && !partner) throw new Error(`Missing partner game data for ${game.game.id}: ${partnerId}`);
    const ids = partner ? partnerOnlySelectionIds(game, partner) : [];
    if (ids.length) index[game.game.id] = ids;
  }
  return index;
}
