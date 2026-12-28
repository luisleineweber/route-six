import { cardLabels, type CatalogueAccess } from './catalogue-access';
import { Fragment, memo, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useGameData } from '../planner/GameContext';
import { defaultCatalogueStatus, matchingCataloguePokemon, matchingCatalogueSelection, type CatalogueStatus } from './catalogue-filter';
import { TypeIcon, typeName } from '../../components/PokemonIdentity';
import { catalogueIndex, nextGym, type Filters } from './catalogue-index';
import { CatalogueOptions, CatalogueOptionsButton } from './CatalogueOptions';
import { CatalogueFilters } from './CatalogueFilters';
import { PokemonCatalogueCard } from './PokemonCatalogueCard';
import { useProgressiveCount } from './use-progressive-count';
import { statusIcons, statusNames } from '../../components/StatusLabel';
import { LoadingNote, SkeletonLine } from '../../components/Loading';
import type { PlanningTarget, PokemonProfile } from '../../domain/types';
import { regionalDexName } from '../planner/pokedex-order';

const catalogueStatuses = ['obtainable', 'available', 'later', 'blocked', 'unavailable'] as const;

/** Each later fact starts with its separator and a no-break space, so a wrapped line never ends with a hanging dot. */
function SourceParts({ parts }: { parts: string[] }) {
  if (parts.length < 2) return <>{parts[0]}</>;
  return <>{parts.map((part, index) => <Fragment key={index}>{index > 0 && ' ·\u00a0'}{part}</Fragment>)}</>;
}

/** Memoized: opening details or a dialog renders the planner, but does not change the cards. */
const CatalogueCard = memo(function CatalogueCard({ id, profile, access, compact, ...card }: {
  id: string; profile: PokemonProfile; access: CatalogueAccess | null; compact: boolean; progressPage: boolean; activeSlot: number | null;
  canAdd: boolean; onAdd: (id: string) => void; onSwap: (id: string) => void; onDetails: (id: string) => void;
}) {
  const game = useGameData();
  const entry = access?.entries[id];
  const labels = entry && access ? cardLabels(game, access, id) : null;
  const StatusIcon = entry ? statusIcons[entry.status] : null;
  const accessLabel = entry ? { available: 'Now', later: 'Later', blocked: 'Blocked', unavailable: 'Unavailable' }[entry.status] : '';
  const compactLabel = labels?.compact ?? accessLabel;
  return <PokemonCatalogueCard {...card} selectionId={id} regionalDex={profile.regionalDex} regionalDexSectionId={profile.regionalDexSectionId}>
    {entry && <>
      <p className={`source-summary access-summary access-full status-label status-${entry.status}`}>{StatusIcon && <StatusIcon size={15} aria-hidden="true" />}<span>{accessLabel}: <SourceParts parts={labels!.parts} /></span></p>
      {compact && <p className={`access-compact status-label status-${entry.status}`} title={`${statusNames[entry.status]}: ${compactLabel}`}>{StatusIcon && <StatusIcon size={12} aria-hidden="true" />}<span>{compactLabel}</span></p>}
      {entry.status === 'later' && labels?.earliest && <p className="source-summary access-full">Available from {labels.earliest}</p>}
    </>}
  </PokemonCatalogueCard>;
});

export function PokemonSearch({ snapshot, target, progressPage, team, activeSlot, onAdd, onSwap, onDetails, onCancel }: {
  snapshot: CatalogueAccess | null; target: PlanningTarget; progressPage: boolean; team: (string|null)[];
  activeSlot: number|null; onAdd: (id:string) => void; onSwap: (id:string) => void; onDetails: (id:string) => void; onCancel: () => void;
}) {
  const game = useGameData();
  const [query,setQuery] = useState('');
  const [selectedTypes,setSelectedTypes] = useState<string[]>([]);
  const [statusChoice,setStatusChoice] = useState<CatalogueStatus|null>(null);
  const status = statusChoice ?? defaultCatalogueStatus(target);
  // Everything except the status filter, so the status chips can count what each one would show.
  const [filters, setFilters] = useState<Filters>({});
  const [optionsOpen, setOptionsOpen] = useState(false);
  const access = progressPage ? snapshot : null;
  const gym = nextGym(game, access);
  const matching = useMemo(() => matchingCataloguePokemon(game, query, selectedTypes,
    { ...filters, beforeGym: !!gym && filters.beforeGym }, team.filter((_, slot) => slot !== activeSlot), access),
    [game, query, selectedTypes, filters, team, activeSlot, access, gym]);
  const counts = useMemo(() => access ? Object.fromEntries(catalogueStatuses.map(option =>
    [option, matching.filter(({ ids }) => matchingCatalogueSelection(ids, access, option)).length],
  )) : null, [matching, access]);
  const visible = useMemo(() => matching.flatMap(({ profile, ids }) => {
    const id = matchingCatalogueSelection(ids, access, status);
    return id ? [{ id, profile }] : [];
  }), [matching, access, status]);
  const showCompactStatus = progressPage && snapshot !== null && status === 'obtainable';
  const regionalCounts = new Map<string | undefined, number>();
  for (const { profile } of visible) {
    if (profile.regionalDex !== undefined) regionalCounts.set(profile.regionalDexSectionId, (regionalCounts.get(profile.regionalDexSectionId) ?? 0) + 1);
  }
  const showsSkeleton = progressPage && !snapshot;
  const { renderedCount, button, showMore } = useProgressiveCount(showsSkeleton ? 0 : visible.length, JSON.stringify([game.game.id, progressPage, showsSkeleton, query, selectedTypes, status, filters]));
  const nationalVisible = visible.filter(({ profile }) => profile.regionalDex === undefined);
  const canAdd = activeSlot !== null || team.includes(null);
  const clearFilters = () => { setQuery('');setSelectedTypes([]);setStatusChoice(null);setFilters({}); };
  const statusChips = catalogueStatuses.map(id => ({
    id, name: id === 'obtainable' ? 'Available now or later' : statusNames[id],
    count: counts?.[id] ?? 0, Icon: id === 'obtainable' ? null : statusIcons[id],
  }));
  const catalogueTitle = progressPage
    ? target === 'whole-game' ? 'Pokémon you can get in this game' : 'Pokémon available at this point'
    : 'All Pokémon';
  return <section className={`catalogue ${progressPage ? 'progress-catalogue' : 'team-catalogue'}`} id="pokemon-search" aria-labelledby="catalogue-title">
    <div className="section-heading"><h2 id="catalogue-title">{catalogueTitle}</h2></div>
    {!canAdd && <p className="full-team-hint">Your team is full. Use the swap button on a Pokémon to replace a team member.</p>}
    {activeSlot !== null && <div className="slot-prompt" role="status"><span>Choose a Pokémon for slot {activeSlot+1}.</span><button className="text-button" onClick={onCancel}><X size={16} aria-hidden="true" /> Cancel</button></div>}
    <CatalogueFilters resetKey={JSON.stringify([query, selectedTypes, status, filters])} statusFilters={progressPage && <div className="chip-row" role="group" aria-label="Filter by status">{statusChips.map(({id,name,count,Icon}) => <button key={id} className={`chip status-${id}`} aria-pressed={status===id} onClick={() => setStatusChoice(id)}>
        {Icon && <Icon size={15} aria-hidden="true" />}{name}{counts && <span className="chip-count">{count}</span>}</button>)}</div>}>
      <div className="filter-row catalogue-search">
        <div className="field"><label className="search-label" htmlFor="pokemon-query">Search Pokémon</label><div className="input-icon"><Search size={18} aria-hidden="true" /><input id="pokemon-query" type="search" value={query} placeholder="Name, type, or Dex number" onChange={e => setQuery(e.target.value)} /></div></div>
        <CatalogueOptionsButton filters={filters} open={optionsOpen} onToggle={() => setOptionsOpen(open => !open)} />
      </div>
      <div className="type-filter-controls">
        <div className="type-filter" role="group" aria-label="Filter by type" aria-describedby="type-filter-hint">{game.typeChart.typeIds.map(id => <button type="button" key={id} className={`type-toggle ${selectedTypes.length && !selectedTypes.includes(id) ? 'dimmed' : ''}`} aria-pressed={selectedTypes.includes(id)} aria-label={typeName(id)} title={typeName(id)} onClick={() => setSelectedTypes(current => current.includes(id) ? current.filter(type => type !== id) : [...current, id])}><TypeIcon type={id} size={32} /></button>)}</div>
        <div className="type-filter-summary">
          <p id="type-filter-hint" role="status">{selectedTypes.length ? `Types: ${selectedTypes.map(typeName).join(' or ')}.` : 'All types. Select one or more types.'}</p>
          {selectedTypes.length > 0 && <button type="button" className="text-button" onClick={() => setSelectedTypes([])}><X size={16} aria-hidden="true" />Clear types</button>}
        </div>
      </div>
      <CatalogueOptions filters={filters} change={setFilters} generations={catalogueIndex(game).generations} gym={gym?.name} progress={progressPage} open={optionsOpen} />
    </CatalogueFilters>

    {showsSkeleton ? <>
        <LoadingNote title="Checking which Pokémon are available…" detail="Checking each way to catch, evolve, trade, or breed them." />
        <div className="pokemon-grid skeleton-grid" aria-hidden="true">{Array.from({length:18},(_,i) => <div className="pokemon-card skeleton" key={i}><span className="skeleton-sprite" /><SkeletonLine width="70%" /><SkeletonLine width="45%" /></div>)}</div>
      </>
      : !visible.length ? <div className="empty-results"><Search size={26} aria-hidden="true" /><h3>No Pokémon match these filters.</h3><p>{progressPage ? 'Change your search, type, or status filters.' : 'Change the name or type.'}</p><button className="secondary-button" onClick={clearFilters}>Clear filters</button></div>
      : <div className={`pokemon-grid${showCompactStatus ? ' mixed-access' : ''}`}>{visible.slice(0, renderedCount).map(({ id, profile }, index) => {
        const isNational = profile.regionalDex === undefined;
        const startsRegionalGroup = !isNational && (index === 0 || profile.regionalDexSectionId !== visible[index - 1].profile.regionalDexSectionId);
        const startsNationalGroup = isNational && (index === 0 || visible[index - 1].profile.regionalDex !== undefined);
        return <Fragment key={profile.pokemonId}>
          {startsRegionalGroup && <div className="dex-grid-heading"><h3>{regionalDexName(game, profile.regionalDexSectionId)} Pokédex</h3><span className="dex-group-count">{regionalCounts.get(profile.regionalDexSectionId)} Pokémon</span></div>}
          {startsNationalGroup && <>
            <div className="dex-grid-heading national-dex-heading"><h3>National Pokédex</h3><span className="dex-group-count">{nationalVisible.length} Pokémon</span></div>
            {game.game.id === 'emerald' && <p className="dex-grid-note">The National Pokédex unlocks after the Hall of Fame. Some species are available earlier.</p>}
          </>}
          <CatalogueCard key={id} id={id} profile={profile} access={access} compact={showCompactStatus} progressPage={progressPage} activeSlot={activeSlot} canAdd={canAdd} onAdd={onAdd} onSwap={onSwap} onDetails={onDetails} />
        </Fragment>;
      })}</div>}
    {!showsSkeleton && renderedCount < visible.length &&
      <button type="button" ref={button} className="secondary-button catalogue-more" onClick={showMore}>
        Show more ({renderedCount} of {visible.length})
      </button>}
  </section>;
}
