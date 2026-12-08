import { assetUrl } from '../data/asset-url';
import { pokemonById, pokemonIdentity } from '../data/dataset';
import { selectionId } from '../domain/pokemon-selection';
import { useGameData } from '../features/planner/GameContext';
import { evolutionConditionText, evolutionItemLabels } from './evolution-presentation';
import type { AcquisitionPath, AvailabilitySnapshot } from '../domain/types';
import { RequirementList } from './RequirementList';
import { firstAccessLabel, pathSource, sourceMethod, breedingHeldItemText, breedingParentName } from './acquisition-presentation';
import { encounterInstructions } from './encounter-presentation';
import { itemSourceInstructions } from './item-source-presentation';
import { fusionInstruction } from './form-change-presentation';
import { tradeInstructions } from './trade-presentation';
import { useI18n } from '../i18n/use-i18n';

export function AcquisitionPathBody({ path, snapshot }: { path: AcquisitionPath; snapshot: AvailabilitySnapshot }) {
  const { t } = useI18n();
  const game = useGameData();
  const source = pathSource(game, path);
  const location = game.locations.find(l => l.id === source.locationId)!;
  const level = source.level.kind === 'range' ? t('acquisition.rangeLevel', { minimum: source.level.minimum, maximum: source.level.maximum }) : source.level.kind === 'fixed' ? t('acquisition.fixedLevel', { level: source.level.value }) : t('acquisition.offeredPokemonMatches');
  const fossilId = source.details.kind === 'fossil' ? source.details.itemId : null;
  const method = sourceMethod(source.details);
  return <div className="path-body">
    {path.evolutionIds.length > 0 && <h4>{t('acquisition.startingSource', { pokemon: pokemonIdentity(selectionId(source.pokemonId, source.formId)).name })}</h4>}
    <dl className="source-facts">
      <div><dt>{t('acquisition.method')}</dt><dd className="path-method">{method.iconSrc && <img className="method-icon" src={assetUrl(method.iconSrc)} alt="" width={24} height={24} />}<span>{method.name}</span></dd></div>
      <div><dt>{t('acquisition.location')}</dt><dd>{location.name}</dd></div>
      <div><dt>{t('acquisition.sourceLevel')}</dt><dd>{level}</dd></div>
      {source.details.kind === 'wild' && source.details.ratePercent !== null && <div><dt>{t('acquisition.encounterRate')}</dt><dd>{source.details.ratePercent}%</dd></div>}
      <div><dt>{t('acquisition.minimumLevel')}</dt><dd>{t('acquisition.fixedLevel', { level: path.minimumLevel })}</dd></div>
      {path.firstMilestoneIds.length > 0 && <div><dt>{t('acquisition.availableFrom')}</dt><dd>{firstAccessLabel(game, path, path.firstMilestoneIds[0])}</dd></div>}
    </dl>
      {encounterInstructions(source).map(instruction=><p key={instruction}>{instruction}</p>)}
      {itemSourceInstructions(game,path).map(instruction=><p key={instruction}>{instruction}</p>)}
      {source.id.startsWith('feebas-six-tiles') && <p>{t('acquisition.feebasTileInstructions')}</p>}
      {source.id.startsWith('outbreak-') && <p>{t('acquisition.outbreakInstructions')}</p>}
      {source.id.startsWith('wild-mirage-island') && <p>{t('acquisition.mirageIslandInstructions')}</p>}
      {source.id.includes('shoal-cave') && <p>{t('acquisition.shoalCaveInstructions')}</p>}
      {tradeInstructions(source).map(instruction => <p key={instruction}>{instruction}</p>)}
      {fossilId && <p>Revive a {game.items.find(i=>i.id===fossilId)!.name} at {location.name}. This uses up the fossil.</p>}
      <section className="path-requirements"><h4>{t('acquisition.requirements')}</h4><RequirementList requirement={{kind:'all',requirements:[location.requirements,source.requirements]}} /></section>
      {path.breedingSteps.map((step,i)=><div key={i}><h4>{t('acquisition.parentPair')}</h4><ul>{step.parents.map((parent,j)=><li key={j}>{breedingParentName(parent,snapshot)} ({t(`words.genders.${parent.gender}`)}){snapshot.paths[parent.pathId] ? ` · ${t('acquisition.parentMinimumLevel', { level: snapshot.paths[parent.pathId].minimumLevel })}` : ''}<span className="small">{snapshot.paths[parent.pathId]?.sourceIds.map(id=>game.sources.find(s=>s.id===id)).filter(s=>s&&s.details.kind!=='breeding').slice(0,3).map(s=>game.locations.find(l=>l.id===s!.locationId)!.name).join(', ')}</span></li>)}</ul><p>{t('acquisition.parentsReusable', { level: game.game.breeding!.hatchLevel })} {breedingHeldItemText(game,step.ruleId)}</p></div>)}
      {!!path.formChangeIds?.length && <section><h4>{t('acquisition.formChanges')}</h4><ul>{path.formChangeIds.map(id=>{const change=game.formChanges!.find(change=>change.id===id)!;return <li key={id}>Change to {pokemonIdentity(selectionId(change.pokemonId,change.toFormId)).name}.{fusionInstruction(change) && <p>{fusionInstruction(change)}</p>}<RequirementList requirement={change.requirements} />{change.heldItemId && <p>Keep {game.items.find(item=>item.id===change.heldItemId)!.name} held by this Pokémon.</p>}</li>;})}</ul></section>}
      {path.evolutionIds.length>0 && <><h4>{t('acquisition.evolutionSteps')}</h4><ol>{path.evolutionIds.map(id=>{const e=game.evolutions.find(e=>e.id===id)!;return <li key={id}>{pokemonIdentity(selectionId(e.fromPokemonId,e.fromFormId)).name} → {pokemonIdentity(selectionId(path.coProductIds.includes(e.toPokemonId)?path.pokemonId:e.toPokemonId,path.coProductIds.includes(e.toPokemonId)?null:e.toFormId)).name}: {e.trigger==='use-item'?t('acquisition.stepUseItem', { item: game.items.find(i=>i.id===e.itemId)!.name }):e.minimumLevel?t('acquisition.stepLevelAt', { level: e.minimumLevel }):t('acquisition.stepLevel')}.{evolutionItemLabels(game,e).map(label=><p key={label}>{label}.</p>)}{e.conditions.map((c,i)=><p key={i}>{evolutionConditionText(game,c)}</p>)}</li>;})}</ol></>}
      {!!path.choices.length && <><h4>{t('acquisition.playthroughChoices')}</h4><ul>{path.choices.map(choice => {
        const group = game.choices.find(row => row.id === choice.groupId)!;
        const option = (pokemonById.has(choice.optionId) ? pokemonIdentity(choice.optionId).name : undefined)
          ?? game.items.find(item => item.id === choice.optionId)?.name
          ?? game.locations.find(location => location.id === choice.optionId)?.name
          ?? choice.optionId;
        return <li key={choice.groupId + choice.optionId}>{group.name}: {option}</li>;
      })}</ul></>}
    </div>;
}

