import { Fragment, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { pokemonIdentity } from '../../data/dataset';
import { selectionId } from '../../domain/pokemon-selection';
import { useGameData } from '../planner/GameContext';
import { defaultCatalogueStatus, matchingCataloguePokemon, matchingCatalogueSelection, type CatalogueStatus } from './catalogue-filter';
import { TypeIcon } from '../../components/PokemonIdentity';
import { CatalogueFilters } from './CatalogueFilters';
import { PokemonCatalogueCard } from './PokemonCatalogueCard';
import { useProgressiveCount } from './use-progressive-count';
import { statusIcons, statusName } from '../../components/StatusLabel';
import { useI18n } from '../../i18n/use-i18n';
import { typeName } from '../../i18n/format-domain';
import { LoadingNote, SkeletonLine } from '../../components/Loading';
import type { AcquisitionPath, AvailabilityEntry, AvailabilitySnapshot, Blocker, PlanningTarget } from '../../domain/types';
import { formatBlocker, type DomainText } from '../../i18n/format-domain';
import { useDomainText } from '../../i18n/domain-text';
import { isExclusionBlocker } from '../../domain/availability/exclusions';
import { regionalDexName } from '../planner/pokedex-order';
import { firstAccessOptions, pathSource } from '../../components/acquisition-presentation';

const catalogueStatuses = ['obtainable', 'available', 'later', 'blocked', 'unavailable'] as const;

/** Short source facts for a card. Multi-part summaries return each fact separately so a line never breaks inside one. */
function summarize(text: DomainText, entry: AvailabilityEntry, path: AcquisitionPath | null): string[] {
  const { game } = text;
  const message = (blocker: Blocker | undefined) => blocker === undefined ? [] : [formatBlocker(blocker.detail, text)];
  if (entry.status === 'unavailable') return message(entry.blockers.find(isExclusionBlocker));
  if (entry.status === 'blocked') return message(entry.blockers[0]);
  if (!path) return [text.t('search.viewWays')];
  if (path.evolutionIds.length) {
    const first = game.evolutions.find(rule => rule.id === path.evolutionIds[0])!;
    const last = game.evolutions.find(rule => rule.id === path.evolutionIds.at(-1))!;
    // Short facts fit one line on a card. In a narrow card, "Evolve" may break from the name, but "Lv. 16" stays whole.
    const details = [text.t('search.evolveFrom', { pokemon: pokemonIdentity(selectionId(first.fromPokemonId, first.fromFormId)).name })];
    if (last.minimumLevel !== null) details.push(text.t('evolutionConditions.level', { level: last.minimumLevel }).replace(' ', '\u00a0'));
    if (last.itemId) details.push(game.items.find(item => item.id === last.itemId)!.name);
    return details;
  }
  const source = pathSource(game, path);
  // A no-break space before a number keeps names such as "Route 120" together.
  const details = [game.locations.find(location => location.id === source.locationId)!.name.replace(/ (\d)/g, '\u00a0$1')];
  if (path.breedingSteps.length) details.push(text.t('search.breeding'));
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
  const { t } = useI18n();
  const localizedTypeName = (id: string) => typeName(t, id);
  const game = useGameData();
  const domain = useDomainText();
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
  const clearFilters = () => { setQuery('');setSelectedTypes([]);setStatusChoice(null); };
  const statusChips = catalogueStatuses.map(id => ({
    id, name: id === 'obtainable' ? t('search.availableNowOrLater') : statusName(t, id),
    count: counts?.[id] ?? 0, Icon: id === 'obtainable' ? null : statusIcons[id],
  }));
  const catalogueTitle = progressPage
    ? target === 'whole-game' ? t('search.wholeGameTitle') : t('search.atPointTitle')
    : t('search.allPokemonTitle');
  return <section className={`catalogue ${progressPage ? 'progress-catalogue' : 'team-catalogue'}`} id="pokemon-search" aria-labelledby="catalogue-title">
    <div className="section-heading"><h2 id="catalogue-title">{catalogueTitle}</h2></div>
    {!canAdd && <p className="full-team-hint">{t('teamWarnings.swapFullTeam')}</p>}
    {activeSlot !== null && <div className="slot-prompt" role="status"><span>{t('search.choosePokemonForSlot', { slot: activeSlot + 1 })}</span><button className="text-button" onClick={onCancel}><X size={16} aria-hidden="true" /> {t('common.cancel')}</button></div>}
    <CatalogueFilters resetKey={JSON.stringify([query, selectedTypes, status])} statusFilters={progressPage && <div className="chip-row" role="group" aria-label={t('search.filterByStatus')}>{statusChips.map(({id,name,count,Icon}) => <button key={id} className={`chip status-${id}`} aria-pressed={status===id} onClick={() => setStatusChoice(id)}>
        {Icon && <Icon size={15} aria-hidden="true" />}{name}{counts && <span className="chip-count">{count}</span>}</button>)}</div>}>
      <div className="filter-row catalogue-search">
        <div className="field"><label className="search-label" htmlFor="pokemon-query">{t('search.label')}</label><div className="input-icon"><Search size={18} aria-hidden="true" /><input id="pokemon-query" type="search" value={query} placeholder={t('search.placeholder')} onChange={e => setQuery(e.target.value)} /></div></div>
      </div>
      <div className="type-filter-controls">
        <div className="type-filter" role="group" aria-label={t('search.filterByType')} aria-describedby="type-filter-hint">{game.typeChart.typeIds.map(id => <button type="button" key={id} className={`type-toggle ${selectedTypes.length && !selectedTypes.includes(id) ? 'dimmed' : ''}`} aria-pressed={selectedTypes.includes(id)} aria-label={localizedTypeName(id)} title={localizedTypeName(id)} onClick={() => setSelectedTypes(current => current.includes(id) ? current.filter(type => type !== id) : [...current, id])}><TypeIcon type={id} size={32} /></button>)}</div>
        <div className="type-filter-summary">
          <p id="type-filter-hint" role="status">{selectedTypes.length ? t('search.selectedTypes', { types: selectedTypes.map(localizedTypeName).join(' or ') }) : t('search.allTypesHint')}</p>
          {selectedTypes.length > 0 && <button type="button" className="text-button" onClick={() => setSelectedTypes([])}><X size={16} aria-hidden="true" />{t('search.clearTypes')}</button>}
        </div>
      </div>
    </CatalogueFilters>

    {showsSkeleton ? <>
        <LoadingNote title={t('search.checkingAvailability')} detail={t('search.checkingWays')} />
        <div className="pokemon-grid skeleton-grid" aria-hidden="true">{Array.from({length:18},(_,i) => <div className="pokemon-card skeleton" key={i}><span className="skeleton-sprite" /><SkeletonLine width="70%" /><SkeletonLine width="45%" /></div>)}</div>
      </>
      : !visible.length ? <div className="empty-results"><Search size={26} aria-hidden="true" /><h3>{t('search.noMatches')}</h3><p>{progressPage ? t('search.changeProgressFilters') : t('search.changeNameOrType')}</p><button className="secondary-button" onClick={clearFilters}>{t('search.clearFilters')}</button></div>
      : <div className={`pokemon-grid${showCompactStatus ? ' mixed-access' : ''}`}>{visible.slice(0, renderedCount).map(({ id, profile }, index) => {
        const entry = access?.entries[id];
        const earliest = entry?.status === 'later' && snapshot ? firstAccessOptions(game, snapshot, entry) : [];
        // Keep the source location and first-access point on the same future path.
        const pathId = entry ? entry.currentPathIds[0]
          ?? earliest[0]?.path.id
          ?? entry.futurePathIds[0] : null;
        const path = pathId && snapshot ? snapshot.paths[pathId] : null;
        const isNational = profile.regionalDex === undefined;
        const startsRegionalGroup = !isNational && (index === 0 || profile.regionalDexSectionId !== visible[index - 1].profile.regionalDexSectionId);
        const startsNationalGroup = isNational && (index === 0 || visible[index - 1].profile.regionalDex !== undefined);
        const StatusIcon = entry ? statusIcons[entry.status] : null;
        const accessLabel = entry ? t(entry.status === 'available' ? 'search.accessNow' : entry.status === 'later' ? 'search.accessLater' : entry.status === 'blocked' ? 'search.accessBlocked' : 'search.accessUnavailable') : '';
        const compactLabel = path
          ? entry?.status === 'later' && snapshot?.levelLimit && path.minimumLevel > snapshot.levelLimit.level
            ? t('evolutionConditions.level', { level: path.minimumLevel })
            : path.evolutionIds.length ? t('evolution.title')
              : path.breedingSteps.length ? t('search.breeding')
                : game.locations.find(location => location.id === pathSource(game, path).locationId)!.name
          : accessLabel;
        return <Fragment key={profile.pokemonId}>
          {startsRegionalGroup && <div className="dex-grid-heading"><h3>{t('search.regionalDexTitle', { dex: regionalDexName(game, profile.regionalDexSectionId) })}</h3><span className="dex-group-count">{t('search.pokemonCount', { count: regionalCounts.get(profile.regionalDexSectionId) ?? 0 })}</span></div>}
          {startsNationalGroup && <>
            <div className="dex-grid-heading national-dex-heading"><h3>{t('search.nationalDex')}</h3><span className="dex-group-count">{t('search.pokemonCount', { count: nationalVisible.length })}</span></div>
            {game.game.id === 'emerald' && <p className="dex-grid-note">{t('search.nationalDexNote')}</p>}
          </>}
          <PokemonCatalogueCard key={id} selectionId={id} regionalDex={profile.regionalDex} regionalDexSectionId={profile.regionalDexSectionId} progressPage={progressPage} activeSlot={activeSlot} canAdd={canAdd} onAdd={onAdd} onSwap={onSwap} onDetails={onDetails}>
          {progressPage && entry && <>
            <p className={`source-summary access-summary access-full status-label status-${entry.status}`}>{StatusIcon && <StatusIcon size={15} aria-hidden="true" />}<span>{accessLabel}: <SourceParts parts={summarize(domain, entry, path)} /></span></p>
            {showCompactStatus && <p className={`access-compact status-label status-${entry.status}`} title={`${statusName(t, entry.status)}: ${compactLabel}`}>{StatusIcon && <StatusIcon size={12} aria-hidden="true" />}<span>{compactLabel}</span></p>}
            {entry.status === 'later' && earliest.length > 0 && <p className="source-summary access-full">{t('search.availableFrom', { point: earliest[0].label })}</p>}
          </>}
          </PokemonCatalogueCard>
        </Fragment>;
      })}</div>}
  </section>;
}
