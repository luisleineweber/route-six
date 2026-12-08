import { pokemonIdentity } from '../data/dataset';
import { useGameData } from '../features/planner/GameContext';
import type { Requirement } from '../domain/types';
import { useI18n } from '../i18n/use-i18n';

export function RequirementList({ requirement }: { requirement:Requirement }) {
  const { t } = useI18n();
  const game = useGameData();
  if ('requirements' in requirement) {
    const children=requirement.requirements.filter(r=>!('requirements' in r&&r.requirements.length===0));
    if(!children.length)return null;
    return <>{requirement.kind==='any'&&<p>{t('requirements.meetOne')}</p>}<ul>{children.map((r,i)=><li key={i}><RequirementList requirement={r} /></li>)}</ul></>;
  }
  switch(requirement.kind){
    case 'milestone': return <>{t('requirements.reachMilestone', { milestone: game.milestones.find(m=>m.id===requirement.id)!.name })}</>;
    case 'location': return <>{t('requirements.reachLocation', { location: game.locations.find(location=>location.id===requirement.id)!.name })}</>;
    case 'capability': return <>{t('requirements.capability', { capability: game.capabilities.find(c=>c.id===requirement.id)!.name })}</>;
    case 'item': return <>{t(requirement.consumed ? 'requirements.itemConsumed' : 'requirements.itemKept', { item: game.items.find(i=>i.id===requirement.id)!.name, quantity: requirement.quantity })}</>;
    case 'pokemon': return <>{t(requirement.consumed ? 'requirements.pokemonConsumed' : 'requirements.pokemonKept', { pokemon: pokemonIdentity(requirement.id).name, quantity: requirement.quantity })}</>;
  }
}
