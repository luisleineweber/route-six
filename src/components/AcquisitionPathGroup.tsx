import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { assetUrl } from '../data/asset-url';
import { useGameData } from '../features/planner/GameContext';
import type { AvailabilitySnapshot } from '../domain/types';
import { AcquisitionPathBody } from './AcquisitionPathBody';
import { distinctPathOptions, groupAcquisitionPaths, pathOptionName, breedingParentName } from './acquisition-presentation';
import { useI18n } from '../i18n/use-i18n';

type PathGroup = ReturnType<typeof groupAcquisitionPaths>[number];

export function AcquisitionPathGroup({ group, snapshot }: { group: PathGroup; snapshot: AvailabilitySnapshot }) {
  const { t } = useI18n();
  const game = useGameData();
  const [count, setCount] = useState(6);
  const options = distinctPathOptions(group.paths, snapshot);
  const minimumLevel = Math.min(...group.paths.map(path => path.minimumLevel));
  return <details className="path-details">
    <summary>
      <span className="path-title">{group.title}<span className="path-subtitle path-method">{group.iconSrc && <img className="method-icon" src={assetUrl(group.iconSrc)} alt="" width={24} height={24} />}<span>{group.method}{options.length > 1 && ` · ${t('acquisition.optionCount', { count: options.length })}`}</span></span></span>
      {group.methodLevel !== minimumLevel && <span className="path-meta">{t('acquisition.fromLevel', { level: minimumLevel })}</span>}
      <ChevronDown className="chevron" size={18} aria-hidden="true" />
    </summary>
    {options.length === 1 ? <AcquisitionPathBody path={options[0]} snapshot={snapshot} /> : <div className="path-options">
      {options.slice(0, count).map((path, index) => <details className="path-option" key={path.id} open={index === 0}>
        <summary><span>{!path.evolutionIds.length && path.breedingSteps.length
          ? path.breedingSteps[0].parents.map(parent => breedingParentName(parent,snapshot)).join(' + ')
          : pathOptionName(game, path)}<span className="path-subtitle">{t('acquisition.optionFromLevel', { index: index + 1, level: path.minimumLevel })}</span></span><ChevronDown className="chevron" size={16} aria-hidden="true" /></summary>
        <AcquisitionPathBody path={path} snapshot={snapshot} />
      </details>)}
      {options.length > count && <button className="secondary-button" onClick={() => setCount(count + 6)}>{t('acquisition.showMoreOptions', { count: options.length - count })}</button>}
    </div>}
  </details>;
}
