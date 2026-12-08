import type { FormChange } from '../domain/types';
import { pokemonIdentity } from '../data/dataset';
import { translate } from '../i18n/runtime';

export function fusionInstruction(change: FormChange): string | null {
  if (!change.fusionPartnerPokemonId) return null;
  const partner = pokemonIdentity(change.fusionPartnerPokemonId).name;
  return translate()('acquisition.fusion', { partner });
}
