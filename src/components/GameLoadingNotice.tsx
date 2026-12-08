import type { CSSProperties } from 'react';
import { gameCatalogue } from '../data/game-catalogue';
import { GameLogo } from './GameLogo';
import { LoadingMark } from './Loading';
import { useI18n } from '../i18n/use-i18n';
import type { MessageKey } from '../i18n/messages';

/** Shows the game that is loading, in the same place as the notice that follows the change. */
export function GameLoadingNotice({ gameId }: { gameId: string }) {
  const { t } = useI18n();
  const game = gameCatalogue.find(option => option.id === gameId);
  if (!game) throw new Error(`Missing game: ${gameId}`);
  return <div className="game-loading-notice" role="status" style={{ '--next-hue': game.accent.hue, '--next-chroma': game.accent.chroma } as CSSProperties}>
    <GameLogo gameId={gameId} />
    <p><strong>{t('gameSelector.loadingNamed', { game: t(`gameNames.${gameId}` as MessageKey) })}</strong><span>{t('gameSelector.loadingDetails')}</span></p>
    <LoadingMark size="sm" />
    <span className="game-loading-bar" aria-hidden="true" />
  </div>;
}
