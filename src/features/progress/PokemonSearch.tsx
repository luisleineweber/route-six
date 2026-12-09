import { Fragment, memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { pokemonIdentity } from '../../data/dataset';
import { selectionId } from '../../domain/pokemon-selection';
import { useGameData } from '../planner/GameContext';
import { defaultCatalogueStatus, matchingCataloguePokemon, matchingCatalogueSelection, type CatalogueStatus } from './catalogue-filter';
import { TypeIcon, typeName } from '../../components/PokemonIdentity';
import { CatalogueFilters } from './CatalogueFilters';
import { PokemonCatalogueCard } from './PokemonCatalogueCard';
import { useProgressiveCount } from './use-progressive-count';
import { statusIcons, statusNames } from '../../components/StatusLabel';
import { LoadingNote, SkeletonLine } from '../../components/Loading';
import type { AcquisitionPath, AvailabilityEntry, AvailabilitySnapshot, GameData, PlanningTarget, PokemonProfile } from '../../domain/types';
import { isExclusionBlocker } from '../../domain/availability/exclusions';
import { regionalDexName } from '../planner/pokedex-order';
import { firstAccessOptions, pathSource } from '../../components/acquisition-presentation';

const catalogueStatuses = ['obtainable', 'available', 'later', 'blocked', 'unavailable'] as const;

/** Short source facts for a card. Multi-part summaries return each fact separately so a line never breaks inside one. */
function summarize(game: GameData, entry: AvailabilityEntry, path: AcquisitionPath | null): string[] {
  const message = (text: string | undefined) => text === undefined ? [] : [text];
  if (entry.status === 'unavailable') return message(entry.blockers.find(isExclusionBlocker)?.message);
  if (entry.status === 'blocked') return message(entry.blockers[0]?.message);
  if (!path) return ['View ways to get it'];
  if (path.evolutionIds.length) {
    const first = game.evolutions.find(rule => rule.id === path.evolutionIds[0])!;
    const last = game.evolutions.find(rule => rule.id === path.evolutionIds.at(-1))!;
    // Short facts fit one line on a card. In a narrow card, "Evolve" may break from the name, but "Lv. 16" stays whole.
    const details = [`Evolve ${pokemonIdentity(selectionId(first.fromPokemonId, first.fromFormId)).name}`];
    if (last.minimumLevel !== null) details.push(`Lv.\u00a0${last.minimumLevel}`);
    if (last.itemId) details.push(game.items.find(item => item.id === last.itemId)!.name);
    return details;
  }
  const source = pathSource(game, path);
  // A no-break space before a number keeps names such as "Route 120" together.
  const details = [game.locations.find(location => location.id === source.locationId)!.name.replace(/ (\d)/g, '\u00a0$1')];
  if (path.breedingSteps.length) details.push('Breeding');
  return details;
}

/** Each later fact starts with its separator and a no-break space, so a wrapped line never ends with a hanging dot. */
function SourceParts({ parts }: { parts: string[] }) {
  if (parts.length < 2) return <>{parts[0]}</>;
  return <>{parts.map((part, index) => <Fragment key={index}>{index > 0 && ' ·\u00a0'}{part}</Fragment>)}</>;
}

export function PokemonSearch({ snapshot, target, progressPage, team, activeSlot, onAdd, onSwap, onDetails, onCancel }: {
  snapshot: AvailabilitySnapshot | null; target: PlanningTarget; progressPage: boolean; team: (string|null)[];
  activeSlot: number|null; onAdd: (id:string) => void; onSwap: (id:string) => void; onDetails: (id:string) => void; onCancel: () => void;
}) {
  const game = useGameData();
  const [query,setQuery] = useState('');
  const [selectedTypes,setSelectedTypes] = useState<string[]>([]);
  const [statusChoice,setStatusChoice] = useState<CatalogueStatus|null>(null);
  const status = statusChoice ?? defaultCatalogueStatus(target);
  // Everything except the status filter, so the status chips can count what each one would show.
  const matching = useMemo(() => matchingCataloguePokemon(game, query, selectedTypes), [game, query, selectedTypes]);
  const access = progressPage ? snapshot : null;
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
  const renderedCount = useProgressiveCount(showsSkeleton ? 0 : visible.length, JSON.stringify([game.game.id, progressPage, showsSkeleton, query, selectedTypes, status]));
  const nationalVisible = visible.filter(({ profile }) => profile.regionalDex === undefined);
  const canAdd = activeSlot !== null || team.includes(null);
  // App creates a new add handler on each render. A stable handler lets unchanged cards skip rendering.
  const latestAdd = useRef(onAdd);
  useLayoutEffect(() => { latestAdd.current = onAdd; });
  const stableAdd = useCallback((id: string) => latestAdd.current(id), []);
  const clearFilters = () => { setQuery('');setSelectedTypes([]);setStatusChoice(null); };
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
    <CatalogueFilters resetKey={JSON.stringify([query, selectedTypes, status])} statusFilters={progressPage && <div className="chip-row" role="group" aria-label="Filter by status">{statusChips.map(({id,name,count,Icon}) => <button key={id} className={`chip status-${id}`} aria-pressed={status===id} onClick={() => setStatusChoice(id)}>
        {Icon && <Icon size={15} aria-hidden="true" />}{name}{counts && <span className="chip-count">{count}</span>}</button>)}</div>}>
      <div className="filter-row catalogue-search">
        <div className="field"><label className="search-label" htmlFor="pokemon-query">Search Pokémon</label><div className="input-icon"><Search size={18} aria-hidden="true" /><input id="pokemon-query" type="search" value={query} placeholder="Name, type, or Dex number" onChange={e => setQuery(e.target.value)} /></div></div>
      </div>
      <div className="type-filter-controls">
        <div className="type-filter" role="group" aria-label="Filter by type" aria-describedby="type-filter-hint">{game.typeChart.typeIds.map(id => <button type="button" key={id} className={`type-toggle ${selectedTypes.length && !selectedTypes.includes(id) ? 'dimmed' : ''}`} aria-pressed={selectedTypes.includes(id)} aria-label={typeName(id)} title={typeName(id)} onClick={() => setSelectedTypes(current => current.includes(id) ? current.filter(type => type !== id) : [...current, id])}><TypeIcon type={id} size={32} /></button>)}</div>
        <div className="type-filter-summary">
          <p id="type-filter-hint" role="status">{selectedTypes.length ? `Types: ${selectedTypes.map(typeName).join(' or ')}.` : 'All types. Select one or more types.'}</p>
          {selectedTypes.length > 0 && <button type="button" className="text-button" onClick={() => setSelectedTypes([])}><X size={16} aria-hidden="true" />Clear types</button>}
        </div>
      </div>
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
        return <CatalogueEntry key={profile.pokemonId} id={id} profile={profile} entry={access?.entries[id]} snapshot={snapshot}
          groupCount={startsRegionalGroup ? regionalCounts.get(profile.regionalDexSectionId)! : startsNationalGroup ? nationalVisible.length : null}
          progressPage={progressPage} showCompactStatus={showCompactStatus} activeSlot={activeSlot} canAdd={canAdd}
          onAdd={stableAdd} onSwap={onSwap} onDetails={onDetails} />;
      })}</div>}
  </section>;
}

type CatalogueEntryProps = {
  id: string; profile: PokemonProfile; entry: AvailabilityEntry | undefined; snapshot: AvailabilitySnapshot | null;
  /** The size of the Pokédex group that starts with this card, or null inside a group. */
  groupCount: number | null; progressPage: boolean; showCompactStatus: boolean; activeSlot: number | null; canAdd: boolean;
  onAdd: (id: string) => void; onSwap: (id: string) => void; onDetails: (id: string) => void;
};

/** One catalogue card with its group heading. Memoized: a later card batch renders only the new cards. */
const CatalogueEntry = memo(function CatalogueEntry({ id, profile, entry, snapshot, groupCount, progressPage, showCompactStatus, activeSlot, canAdd, onAdd, onSwap, onDetails }: CatalogueEntryProps) {
  const game = useGameData();
  const earliest = entry?.status === 'later' && snapshot ? firstAccessOptions(game, snapshot, entry) : [];
  // Keep the source location and first-access point on the same future path.
  const pathId = entry ? entry.currentPathIds[0]
    ?? earliest[0]?.path.id
    ?? entry.futurePathIds[0] : null;
  const path = pathId && snapshot ? snapshot.paths[pathId] : null;
  const isNational = profile.regionalDex === undefined;
  const StatusIcon = entry ? statusIcons[entry.status] : null;
  const accessLabel = entry ? { available: 'Now', later: 'Later', blocked: 'Blocked', unavailable: 'Unavailable' }[entry.status] : '';
  const compactLabel = path
    ? entry?.status === 'later' && snapshot?.levelLimit && path.minimumLevel > snapshot.levelLimit.level
      ? `Lv. ${path.minimumLevel}`
      : path.evolutionIds.length ? 'Evolution'
        : path.breedingSteps.length ? 'Breeding'
          : game.locations.find(location => location.id === pathSource(game, path).locationId)!.name
    : accessLabel;
  return <>
    {groupCount !== null && !isNational && <div className="dex-grid-heading"><h3>{regionalDexName(game, profile.regionalDexSectionId)} Pokédex</h3><span className="dex-group-count">{groupCount} Pokémon</span></div>}
    {groupCount !== null && isNational && <>
      <div className="dex-grid-heading national-dex-heading"><h3>National Pokédex</h3><span className="dex-group-count">{groupCount} Pokémon</span></div>
      {game.game.id === 'emerald' && <p className="dex-grid-note">The National Pokédex unlocks after the Hall of Fame. Some species are available earlier.</p>}
    </>}
    <PokemonCatalogueCard selectionId={id} regionalDex={profile.regionalDex} regionalDexSectionId={profile.regionalDexSectionId} progressPage={progressPage} activeSlot={activeSlot} canAdd={canAdd} onAdd={onAdd} onSwap={onSwap} onDetails={onDetails}>
    {progressPage && entry && <>
      <p className={`source-summary access-summary access-full status-label status-${entry.status}`}>{StatusIcon && <StatusIcon size={15} aria-hidden="true" />}<span>{accessLabel}: <SourceParts parts={summarize(game, entry, path)} /></span></p>
      {showCompactStatus && <p className={`access-compact status-label status-${entry.status}`} title={`${statusNames[entry.status]}: ${compactLabel}`}>{StatusIcon && <StatusIcon size={12} aria-hidden="true" />}<span>{compactLabel}</span></p>}
      {entry.status === 'later' && earliest.length > 0 && <p className="source-summary access-full">Available from {earliest[0].label}</p>}
    </>}
    </PokemonCatalogueCard>
  </>;
});
