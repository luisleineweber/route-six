import type { AcquisitionPath, GameData } from '../domain/types';
import { pokemonIdentity } from '../data/dataset';
import { selectionId } from '../domain/pokemon-selection';
import { encounterInstructions } from './encounter-presentation';
import { translate } from '../i18n/runtime';

export function itemSourceInstructions(game: GameData, path: AcquisitionPath): string[] {
  const t = translate();
  const used = new Set(path.claims.map(claim => claim.resourceId));
  return game.items.flatMap(item => item.sources.flatMap(source => {
    const details = source.details;
    if (!details || !used.has(`item-source:${source.id}`)) return [];
    const capture = game.sources.find(value => value.id === details.pokemonSourceId);
    if (!capture) throw new Error(`Missing item holder source: ${details.pokemonSourceId}`);
    const name = pokemonIdentity(selectionId(capture.pokemonId, capture.formId)).name;
    const location = game.locations.find(value => value.id === source.locationId);
    if (!location) throw new Error(`Missing item holder location: ${source.locationId}`);
    if (details.kind === 'received-held-item') return [
      t('acquisition.itemReceived', { pokemon: name, location: location.name, item: item.name }),
      ...encounterInstructions(capture),
    ];
    if (details.kind === 'pickup') return [
      t('acquisition.itemPickup', { pokemon: name, minimum: details.minimumLevel, maximum: details.maximumLevel, location: location.name, percent: details.ratePercent, item: item.name }),
      ...encounterInstructions(capture),
    ];
    return [t('acquisition.itemCapture', { pokemon: name, location: location.name, item: item.name, percent: details.ratePercent }),
      ...encounterInstructions(capture)];
  }));
}
