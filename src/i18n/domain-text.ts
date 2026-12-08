import { pokemonIdentity } from '../data/dataset';
import type { GameData } from '../domain/types';
import { useGameData } from '../features/planner/GameContext';
import type { DomainText } from './format-domain';
import { moveName, translate } from './runtime';
import { useI18n } from './use-i18n';

/** Names for domain text in the active language. `game` must be the localized game. */
export function domainText(game: GameData): DomainText {
  return { t: translate(), game, pokemonName: id => pokemonIdentity(id).name, moveName };
}

/** Domain text for the game in GameContext. It renders again when the language changes. */
export function useDomainText(): DomainText {
  useI18n();
  return domainText(useGameData());
}
