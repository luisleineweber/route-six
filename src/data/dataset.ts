import { rawSharedData } from './shared-data';
import type { SharedData } from '../domain/types';
import { selectionIdentity } from '../domain/pokemon-selection';

// Shared JSON is validated together with the games by data:check.
export const sharedData = rawSharedData as SharedData;
export const pokemonById = new Map(sharedData.pokemon.map(p => [p.id, p]));
export const pokemonIdentity = (id: string) => selectionIdentity(sharedData, id);
export const pokemonNames = new Map([...sharedData.pokemon.map(pokemon => [pokemon.id, pokemon.name] as const),
  ...(sharedData.forms ?? []).map(form => [form.id, pokemonIdentity(form.id).name] as const)]);
