import { useLayoutEffect, useRef } from 'react';
import { Plus, X } from 'lucide-react';
import { pokemonIdentity } from '../../data/dataset';
import { PokemonSprite, PokemonTypes, typeTint } from '../../components/PokemonIdentity';
import { StatusLabel } from '../../components/StatusLabel';
import { SkeletonLine } from '../../components/Loading';
import type { AvailabilitySnapshot } from '../../domain/types';
import { useGameData } from '../planner/GameContext';
import { useI18n } from '../../i18n/use-i18n';

export function TeamSlots({ team, snapshot, progressPage, activeSlot, onChoose, onRemove, onDetails }: {
  team: (string | null)[]; snapshot: AvailabilitySnapshot | null; progressPage: boolean; activeSlot: number | null;
  onChoose: (slot: number) => void; onRemove: (slot: number) => void; onDetails: (id: string) => void;
}) {
  const { t } = useI18n();
  const emptyControls = useRef<(HTMLButtonElement | null)[]>([]);
  const removedSlot = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (removedSlot.current === null) return;
    emptyControls.current[removedSlot.current]?.focus({ preventScroll: true });
    removedSlot.current = null;
  }, [team]);
  return <div className="team-slots">{team.map((id, index) => {
    const name = id ? pokemonIdentity(id).name : null;
    return <article key={index} className={`team-slot ${id ? 'filled' : 'empty'} ${activeSlot === index ? 'active-slot' : ''}`} aria-label={t(name ? 'teamBar.filledSlot' : 'teamBar.emptySlot', { slot: index + 1, pokemon: name ?? '' })}>
      <span className="slot-number" aria-hidden="true">{index + 1}</span>
      {id ? <>
        <button className="icon-button remove-button" aria-label={t('teamBar.removeFromSlot', { pokemon: name!, slot: index + 1 })} onClick={() => {
          removedSlot.current = index;
          onRemove(index);
        }}><X size={16} aria-hidden="true" /></button>
        <SpriteWell id={id} />
        <h3><button className="card-link" aria-label={t('pokemonCard.viewDetails', { pokemon: name ?? '' })} onClick={() => onDetails(id)}>{name}</button></h3>
        <PokemonTypes id={id} compact />
        {progressPage && (snapshot ? <StatusLabel status={snapshot.entries[id].status} /> : <span className="status-label status-pending"><SkeletonLine /><span className="sr-only">{t('teamBar.checkingAccess')}</span></span>)}
      </> : <button ref={element => { emptyControls.current[index] = element; }} className="empty-slot-button" onClick={() => onChoose(index)}><span className="empty-plus"><Plus size={22} aria-hidden="true" /></span>{t('teamBar.addPokemon')}<span className="sr-only">{t('teamBar.toSlot', { slot: index + 1 })}</span></button>}
    </article>;
  })}</div>;
}

function SpriteWell({ id }: { id: string }) {
  const game = useGameData();
  return <span className="sprite-well" style={typeTint(game, id)}><PokemonSprite id={id} /></span>;
}
