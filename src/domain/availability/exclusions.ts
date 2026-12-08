import type { Blocker, Exclusion } from '../types';

export function isExclusionBlocker(blocker: Blocker): blocker is Blocker & { code: Exclusion['reason'] } {
  return blocker.code === 'other-version' || blocker.code === 'external-event' || blocker.code === 'external-connection';
}

export function excludesSelection(exclusion: Exclusion, selection: { pokemonId: string; formId?: string | null }): boolean {
  return exclusion.pokemonId === selection.pokemonId
    && (exclusion.formId === undefined || exclusion.formId === (selection.formId ?? null));
}

/** A stable key for one exclusion. An omitted form covers the species, null covers the base selection only. */
export function exclusionKey(exclusion: Pick<Exclusion, 'pokemonId' | 'formId'>): string {
  if (exclusion.formId === undefined) return exclusion.pokemonId;
  return `${exclusion.pokemonId}/${exclusion.formId ?? 'base'}`;
}
