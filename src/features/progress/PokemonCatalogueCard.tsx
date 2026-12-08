import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeftRight, Check, ChevronRight, Plus } from 'lucide-react';
import { pokemonIdentity } from '../../data/dataset';
import { PokemonSprite, PokemonTypes } from '../../components/PokemonIdentity';
import { useGameData } from '../planner/GameContext';
import { regionalDexName } from '../planner/pokedex-order';
import { useI18n } from '../../i18n/use-i18n';

export function PokemonCatalogueCard({ selectionId, regionalDex, regionalDexSectionId, progressPage, activeSlot, canAdd, onAdd, onSwap, onDetails, children }: {
  selectionId: string; regionalDex?: number; regionalDexSectionId?: string; progressPage: boolean; activeSlot: number | null; canAdd: boolean;
  onAdd: (id: string) => void; onSwap: (id: string) => void; onDetails: (id: string) => void; children?: ReactNode;
}) {
  const game = useGameData();
  const { t } = useI18n();
  const pokemon = pokemonIdentity(selectionId);
  const hasRegionalDex = regionalDex !== undefined;
  const dexName = hasRegionalDex ? regionalDexName(game, regionalDexSectionId) : t('common.national');
  const [feedback, setFeedback] = useState(0);
  // The check icon joins the DOM on the first add only. The prerendered page
  // then has no hidden icon in each of its cards; @starting-style fades it in.
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(0), 1800);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  return <article className={`pokemon-card${feedback ? ' pokemon-added' : ''}`}>
    <span className="dex-number" title={t('pokemonCard.dexTitle', { dex: dexName })}><span className="dex-name">{`${dexName} `}</span>{`#${String(regionalDex ?? pokemon.nationalDex).padStart(3, '0')}`}</span>
    {/* The add button stays during its feedback, also when that add fills the team. */}
    {canAdd || feedback > 0 ? <button className="icon-button add-button" aria-label={t(activeSlot !== null ? 'pokemonCard.setInSlot' : 'pokemonCard.addToTeam', { pokemon: pokemon.name, slot: activeSlot === null ? '' : activeSlot + 1 })} disabled={!canAdd} onClick={() => {
      onAdd(selectionId);
      setAdded(true);
      setFeedback(value => value + 1);
    }}>
      <Plus className="add-icon" size={18} aria-hidden="true" />
      {added && <Check className="added-icon" size={18} aria-hidden="true" />}
      {feedback > 0 && <span className="pokemon-add-label" aria-hidden="true">{t('pokemonCard.added')}</span>}
    </button>
    : <button className="icon-button add-button swap-button" aria-label={t('details.swapIntoTeam', { pokemon: pokemon.name })} title={t('pokemonCard.swapIntoTeam')} onClick={() => onSwap(selectionId)}>
      <ArrowLeftRight size={18} aria-hidden="true" />
    </button>}
    <div className="catalogue-card-identity">
      <h3 className="card-identity"><button className="card-link" title={pokemon.name} aria-label={t('pokemonCard.viewDetails', { pokemon: pokemon.name })} onClick={() => onDetails(selectionId)}>
        <span className="card-sprite">
          <PokemonSprite id={selectionId} />
          {feedback > 0 && <span key={feedback} className="pokemon-add-flight" aria-hidden="true"><PokemonSprite id={selectionId} /></span>}
        </span>
        <span className="card-name">{pokemon.name}</span>
        {progressPage && <span className="card-details-cue" aria-hidden="true">{t('pokemonCard.details')} <ChevronRight size={13} /></span>}
      </button></h3>
      <PokemonTypes id={selectionId} compact joined={!progressPage} />
    </div>
    {children}
  </article>;
}
