import { rawSharedData } from './shared-data';
import type { SharedData } from '../domain/types';
import { selectionIdentity } from '../domain/pokemon-selection';
import { localizedShared } from '../i18n/runtime';

// Shared JSON is validated together with the games by data:check.
/** The English source data. The availability rules use it; text for people comes from the functions below. */
export const sharedData = rawSharedData as SharedData;
/** Species records by ID. Use pokemonIdentity() for a name in the active language. */
export const pokemonById = new Map(sharedData.pokemon.map(p => [p.id, p]));
/** Species or form identity with its name in the active language. */
export const pokemonIdentity = (id: string) => selectionIdentity(localizedShared(sharedData), id);
/** Form name in the active language, without the species name. */
export function formName(formId: string): string {
  const form = localizedShared(sharedData).forms?.find(form => form.id === formId);
  if (!form) throw new Error(`Missing form: ${formId}`);
  return form.name;
}
