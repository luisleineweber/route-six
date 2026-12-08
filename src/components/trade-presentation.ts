import type { PokemonSource } from '../domain/types';
import { pokemonIdentity } from '../data/dataset';
import { selectionId } from '../domain/pokemon-selection';
import { translate } from '../i18n/runtime';

export function tradeInstructions(source: PokemonSource): string[] {
  if (source.details.kind !== 'game-trade') return [];
  const details = source.details;
  const t = translate();
  const offer = details.offeredPokemonId === null ? t('acquisition.tradeAnyPokemon')
    : pokemonIdentity(details.offeredPokemonId).name;
  const level = source.level.kind === 'fixed' ? t('acquisition.tradeAtLevel', { level: source.level.value })
    : source.level.kind === 'range' ? t('acquisition.tradeAtLevelRange', { minimum: source.level.minimum, maximum: source.level.maximum })
    : t('acquisition.tradeAtOfferedLevel');
  const received = pokemonIdentity(selectionId(source.pokemonId, source.formId)).name;
  const instructions = [t('acquisition.tradeGive', { offer, trader: details.traderName ?? t('acquisition.tradeGameCharacter'), received, level })];
  if (details.cyclePosition) instructions.push(t('acquisition.tradeCycle', { position: details.cyclePosition }));
  return instructions;
}
