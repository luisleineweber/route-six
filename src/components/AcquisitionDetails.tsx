import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, ChevronDown, MapPin, Plus, X } from 'lucide-react';
import { formName, sharedData, pokemonIdentity } from '../data/dataset';
import { formatBlocker } from '../i18n/format-domain';
import { useDomainText } from '../i18n/domain-text';
import { gameReferences } from '../data/game-references';
import { useGameData } from '../features/planner/GameContext';
import { PokemonSprite, PokemonTypes, TypeBadge, typeTint } from './PokemonIdentity';
import { StatusLabel } from './StatusLabel';
import { LoadingNote, SkeletonLine } from './Loading';
import { damageMultiplier } from '../domain/team/analyze-types';
import type { AvailabilitySnapshot } from '../domain/types';
import { AcquisitionPathGroup } from './AcquisitionPathGroup';
import { firstAccessOptions, groupAcquisitionPaths } from './acquisition-presentation';
import { PokemonEvolution } from './PokemonEvolution';
import { selectionProfile } from '../domain/pokemon-selection';
import { regionalDexName } from '../features/planner/pokedex-order';
import { partnerVersionName } from '../data/partner-versions';
import { useI18n } from '../i18n/use-i18n';


export function AcquisitionDetails({ id, snapshot, progressPage, onClose, onAdd, onSwap, onNavigate, canAdd }: { id:string|null; snapshot:AvailabilitySnapshot|null; progressPage:boolean; onClose:()=>void; onAdd:(id:string)=>void; onSwap:(id:string)=>void; onNavigate:(id:string)=>void; canAdd:boolean }) {
  const { t } = useI18n();
  const game = useGameData();
  const domain = useDomainText();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [showFuture,setShowFuture] = useState(false);
  const [count,setCount] = useState(12);
  useEffect(()=>{
    setShowFuture(false); setCount(12);
    if (id && dialog.current) {
      if (!dialog.current.open) dialog.current.showModal();
      dialog.current.scrollTop = 0;
      if (content.current) content.current.scrollTop = 0;
      title.current?.focus({ preventScroll: true });
    } else dialog.current?.close();
  },[id]);
  const pokemon = id ? pokemonIdentity(id) : null;
  const entry = id ? snapshot?.entries[id] : null;
  const pathIds = entry ? showFuture ? [...entry.currentPathIds,...entry.futurePathIds] : entry.currentPathIds.length ? entry.currentPathIds : entry.futurePathIds : [];
  const groups = snapshot ? groupAcquisitionPaths(game, snapshot, pathIds) : [];
  const firstPoints = entry && snapshot ? firstAccessOptions(game, snapshot, entry) : [];
  const profile = id ? selectionProfile(game, id) : undefined;
  const forms = pokemon ? game.profiles.find(profile => profile.pokemonId === pokemon.id)!.forms ?? [] : [];
  const regionalDex = profile?.regionalDex;
  const partner = id && entry && !entry.currentPathIds.length && !entry.futurePathIds.length ? partnerVersionName(game.game.id, id) : null;
  return <dialog ref={dialog} className="acquisition-dialog" aria-labelledby="details-title" onCancel={onClose} onClick={e=>{if(e.target===dialog.current)onClose();}}>
    {pokemon && <><div className="dialog-head" style={typeTint(game, id!)}><PokemonSprite id={id!} size="lg" /><div className="dialog-title"><h2 ref={title} id="details-title" tabIndex={-1}>{pokemon.name}</h2><p className="dex-number">{regionalDex !== undefined && <span>{t('details.regionalDexNumber', { dex: regionalDexName(game, profile?.regionalDexSectionId), number: String(regionalDex).padStart(3,'0') })}</span>}<span>{t('details.nationalDexNumber', { number: String(pokemon.nationalDex).padStart(3,'0') })}</span></p><PokemonTypes id={id!} /></div><button className="icon-button" autoFocus onClick={onClose} aria-label={t('details.close')}><X size={20} aria-hidden="true" /></button></div>
      <div ref={content} className="dialog-content">{forms.length > 0 && <label className="form-selector">{t('details.form')}<select value={id!} onChange={event=>onNavigate(event.target.value)}><option value={pokemon.id}>{t('details.defaultForm')}</option>{forms.map(form=><option key={form.formId} value={form.formId}>{formName(form.formId)}</option>)}</select></label>}<PokemonEvolution key={id} id={id!} onSelect={onNavigate} /><section className="pokemon-weaknesses"><h3>{t('details.typeWeaknesses')}</h3><ul className="type-counts">{game.typeChart.typeIds.filter(type=>damageMultiplier(game,type,id!)>1).map(type=><li key={type}><TypeBadge type={type} /><span className={`type-count${damageMultiplier(game,type,id!)>=4?' type-count-double':''}`}>{damageMultiplier(game,type,id!)}×</span></li>)}</ul>{!game.typeChart.typeIds.some(type=>damageMultiplier(game,type,id!)>1)&&<p>{t('details.noWeaknesses')}</p>}</section>{progressPage ? (entry ? <>
        <div className="section-heading"><h3>{t('details.howToGet')}</h3>{entry.currentPathIds.length>0&&entry.futurePathIds.length>0&&<label className="check-label"><input type="checkbox" checked={showFuture} onChange={e=>setShowFuture(e.target.checked)} /> {t('details.showLater')}</label>}</div>
        {firstPoints.length > 0 && <section className="first-access" aria-label={t('details.firstAvailable')}><MapPin size={20} aria-hidden="true" /><p>{t('details.availableFrom', { point: firstPoints[0].label })}</p></section>}
        {groups.length ? <>{groups.slice(0,count).map(group=><AcquisitionPathGroup key={group.id} group={group} snapshot={snapshot!} />)}{groups.length>count&&<button className="secondary-button" onClick={()=>setCount(count+12)}>{t('details.showMoreWays', { count: groups.length-count })}</button>}</> : partner ? <p>{t('details.notObtainablePartner', { game: game.game.name.replace(/^Pokémon /, ''), partner })}</p>
          : <p>{t('details.noAcquisitionPath')}</p>}
        <details className="progress-details"><summary>{t('details.availabilityAtPoint')} <StatusLabel status={entry.status} /><ChevronDown className="chevron" size={16} aria-hidden="true" /></summary>
          {entry.blockers.length>0 && <div className="detail-blockers"><h4>{t('details.requirementsToCheck')}</h4><ul>{entry.blockers.map((b,i)=><li key={i}>{formatBlocker(b.detail, domain)}</li>)}</ul></div>}
          {firstPoints.length > 1 && <div><h4>{t('details.otherWays')}</h4><ul>{firstPoints.slice(1).map(point=><li key={point.id}>{point.label}</li>)}</ul></div>}
          {!entry.blockers.length && <p>{t('details.atMilestone', { milestone: game.milestones.find(point=>point.id===snapshot!.query.milestoneId)!.name })}</p>}
        </details>
      </> : <div className="details-loading"><LoadingNote title={t('details.checkingHowToGet')} /><div className="details-skeleton" aria-hidden="true">{[0, 1, 2].map(row => <div key={row}><SkeletonLine width="40%" /><SkeletonLine width="85%" /></div>)}</div></div>) : null}
      {progressPage && <details className="data-references"><summary>{t('details.sources')} <ChevronDown className="chevron" size={16} aria-hidden="true" /></summary><p>{t('details.sourcesChecked', { game: game.game.name, date: game.game.review.checkedOn })}</p><ul>{gameReferences(sharedData,game).map(r=><li key={r.id}><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a></li>)}</ul></details>}</div>
      <div className="dialog-footer">{canAdd ? <button className="primary-button" onClick={()=>{onAdd(id!);onClose();}}><Plus size={17} aria-hidden="true" /> {t('details.addToTeam', { pokemon: pokemon.name })}</button>
        : <><p className="dialog-footer-note">{t('details.teamFull')}</p><button className="primary-button" onClick={()=>onSwap(id!)}><ArrowLeftRight size={17} aria-hidden="true" /> {t('details.swapIntoTeam', { pokemon: pokemon.name })}</button></>}</div>
    </>}
  </dialog>;
}
