import type { ProofPath } from '../proofs';
import { pathSignature } from '../proofs';

type Limits = Record<string, number | null>;

/** Facts about the content of one proof. A context that reuses a proof shares its facts, so the object also identifies the proof. */
export interface PathInfo {
  signature: string;
  /** Only for eggs. Repeatable parents with the same key prove the same egg. */
  breedingKey?: string;
  usefulKey?: string;
  unconstrained?: boolean;
  partnerKey?: string;
}

const infos = new WeakMap<ProofPath, PathInfo>();

/** Call this only after a context accepted the path. Later steps never change the content that the facts describe. */
export function pathInfo(path: ProofPath): PathInfo {
  let info = infos.get(path);
  if (!info) { info = { signature: pathSignature(path) }; infos.set(path, info); }
  return info;
}

export function setPathInfo(path: ProofPath, info: PathInfo): void { infos.set(path, info); }

/** Paths with the same key differ only in repeatable captures and levels. */
export function usefulKey(path: ProofPath, limits: Limits): string {
  return pathInfo(path).usefulKey ??= JSON.stringify([path.pokemonId, path.formId ?? null, path.genders, path.choices, path.knownMoveIds ?? [],
    path.individuals.filter(i => limits[i.origin] !== null),
    path.itemUses.filter(i => limits[i.resourceId] !== null)]);
}

/** Retained keys and held items can serve both parents and later eggs. */
export function unconstrained(path: ProofPath, limits: Limits): boolean {
  return pathInfo(path).unconstrained ??= !path.choices.length && path.individuals.every(i => limits[i.origin] === null)
    && path.itemUses.every(i => (!i.consumed && !i.heldByOrigin) || !!i.acquisitionId || limits[i.resourceId] === null);
}

/** Breeding partners with the same key claim the same choices and finite resources. */
export function partnerKey(path: ProofPath, limits: Limits): string {
  return pathInfo(path).partnerKey ??= JSON.stringify([path.choices, path.individuals.filter(i => limits[i.origin] !== null),
    path.itemUses.filter(i => (i.consumed || i.heldByOrigin) && !i.acquisitionId && limits[i.resourceId] !== null)]);
}
