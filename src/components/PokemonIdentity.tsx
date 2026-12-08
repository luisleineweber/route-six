import { useGameData } from '../features/planner/GameContext';
import { selectionProfile } from '../domain/pokemon-selection';
import { assetUrl } from '../data/asset-url';
import type { CSSProperties } from 'react';
import type { GameData } from '../domain/types';
import { typeColor } from '../features/export/type-colors';
import { typeName } from '../i18n/format-domain';
import { useI18n } from '../i18n/use-i18n';

export function TypeIcon({ type, size = 20 }: { type: string; size?: number }) {
  return <img className="type-icon" src={assetUrl(`/types/${type}.svg`)} alt="" width={size} height={size} decoding="async" />;
}

/** The compact form shows only the logo; the name stays available to assistive technology and as a tooltip. */
export function TypeBadge({ type, compact = false }: { type: string; compact?: boolean }) {
  const { t } = useI18n();
  const name = typeName(t, type);
  return <span className="type-badge" title={compact ? name : undefined}>
    <TypeIcon type={type} size={compact ? 24 : 20} />
    <span className={compact ? 'sr-only' : undefined}>{name}</span>
  </span>;
}

const spriteSizes = { md: 96, lg: 128 } as const;

export function PokemonSprite({ id, size = 'md' }: { id: string; size?: keyof typeof spriteSizes }) {
  const game = useGameData();
  const profile = selectionProfile(game, id);
  const pixels = spriteSizes[size];
  return <img className="pokemon-sprite" src={assetUrl(profile.spriteSrc)} alt="" width={pixels} height={pixels} loading="lazy" />;
}

export function PokemonTypes({ id, compact = false, joined = false }: { id: string; compact?: boolean; joined?: boolean }) {
  const game = useGameData();
  const { t } = useI18n();
  const profile = selectionProfile(game, id);
  const name = (type: string) => typeName(t, type);
  const joinPair = joined && profile.types.length === 2;
  return <div className={`type-list${joinPair ? ' joined-types' : ''}`} title={joinPair ? profile.types.map(name).join(' / ') : undefined}>
    {profile.types.map(type => <TypeBadge key={type} type={type} compact={compact} />)}
  </div>;
}

/** Soft type colours behind a sprite. A single type uses its colour twice. */
export function typeTint(game: GameData, id: string): CSSProperties {
  const [first, second = first] = selectionProfile(game, id).types;
  return { '--tint-a': typeColor(first), '--tint-b': typeColor(second) } as CSSProperties;
}
