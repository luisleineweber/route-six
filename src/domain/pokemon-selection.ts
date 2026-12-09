import type { GameData, PokemonProfile, SharedData } from './types';

/** A base species uses its species ID. An alternate form uses its shared form ID. */
export function selectionId(pokemonId: string, formId?: string | null): string {
  return formId ?? pokemonId;
}

export interface PokemonSelection extends PokemonProfile {
  formId: string | null;
}

export function pokemonSelections(game: GameData): PokemonSelection[] {
  return game.profiles.flatMap(profile => [
    { ...profile, formId: null },
    ...(profile.forms ?? []).map(form => ({ ...profile, ...form })),
  ]);
}

// Every catalogue card looks up its selection. An index per data set replaces a scan of all profiles.
const selectionIndex = new WeakMap<GameData, Map<string, PokemonSelection>>();
const identityIndex = new WeakMap<SharedData, { forms: Map<string, NonNullable<SharedData['forms']>[number]>; pokemon: Map<string, SharedData['pokemon'][number]> }>();

export function selectionProfile(game: GameData, id: string): PokemonSelection {
  let index = selectionIndex.get(game);
  if (!index) {
    // A base species ID wins over a form with the same ID, as in the profile order before.
    index = new Map(pokemonSelections(game).reverse().map(selection => [selection.formId ?? selection.pokemonId, selection]));
    for (const profile of game.profiles) index.set(profile.pokemonId, { ...profile, formId: null });
    selectionIndex.set(game, index);
  }
  const selection = index.get(id);
  if (selection) return { ...selection };
  throw new Error(`Missing Pokémon selection in ${game.game.name}: ${id}`);
}

export function selectionIdentity(shared: SharedData, id: string) {
  let index = identityIndex.get(shared);
  if (!index) {
    index = { forms: new Map((shared.forms ?? []).map(form => [form.id, form])), pokemon: new Map(shared.pokemon.map(pokemon => [pokemon.id, pokemon])) };
    identityIndex.set(shared, index);
  }
  const form = index.forms.get(id);
  const pokemon = index.pokemon.get(form?.pokemonId ?? id);
  if (!pokemon) throw new Error(`Missing Pokémon identity: ${id}`);
  return { ...pokemon, selectionId: id, formId: form?.id ?? null,
    name: form ? `${pokemon.name} (${form.name})` : pokemon.name };
}
