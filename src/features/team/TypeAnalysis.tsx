import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { analyzeTypes, damageMultiplier } from '../../domain/team/analyze-types';
import { pokemonIdentity } from '../../data/dataset';
import { useGameData } from '../planner/GameContext';
import { TypeIcon } from '../../components/PokemonIdentity';
import { useI18n } from '../../i18n/use-i18n';
import { typeName as formatTypeName } from '../../i18n/format-domain';

const markSymbols: Record<number, string> = { 0: '0', 0.25: '¼', 0.5: '½', 1: '', 2: '2', 4: '4' };
const markSymbol = (multiplier: number) => markSymbols[multiplier] ?? `${multiplier}`;

/** Matches the narrow-screen rule for `.analysis-unsettled` in analysis.css. */
const narrowScreen = '(max-width: 30rem)';

export function TypeAnalysis({ team }: { team: (string | null)[] }) {
  // Server and client render the same open panel, so wide screens do not shift
  // after hydration. Narrow screens start closed: CSS hides the content of the
  // unsettled panel, and this effect closes it before the first client paint.
  const details = useRef<HTMLDetailsElement>(null);
  const [settled, setSettled] = useState(false);
  useLayoutEffect(() => {
    if (window.matchMedia(narrowScreen).matches) details.current!.open = false;
    setSettled(true);
  }, []);
  const game = useGameData();
  const { t } = useI18n();
  const typeName = (type: string) => formatTypeName(t, type);
  const members = team.filter((id): id is string => id !== null);
  const analysis = analyzeTypes(game, members);
  const covered = new Set(analysis.coveredTypes);
  return <details ref={details} className={`analysis${settled ? '' : ' analysis-unsettled'}`} open>
    <summary><h2>{t('teamAnalysis.title')}</h2><ChevronDown size={20} aria-hidden="true" /></summary>
    {!members.length ? <p className="muted">{t('teamAnalysis.empty')}</p> : <>
      <div className="defense-chart">
        <h3>{t('teamAnalysis.defense')}</h3>
        <ul className="defense-grid" aria-label={t('teamAnalysis.defenseAgainstTypes')}>{game.typeChart.typeIds.map(type => {
          const summary = t('teamAnalysis.defenseSummary', { type: typeName(type), weak: analysis.weaknesses[type], resist: analysis.resistances[type], immune: analysis.immunities[type] });
          const risk = analysis.weaknesses[type] >= 2 && analysis.weaknesses[type] > analysis.resistances[type] + analysis.immunities[type];
          return <li key={type} className={`defense-type${risk ? ' defense-risk' : ''}`}>
            <TypeIcon type={type} size={28} />
            <span className="sr-only">{summary}.</span>
            <span className="sr-only">{team.map((id, index) => id ? t('teamAnalysis.slotDamage', { slot: index + 1, pokemon: pokemonIdentity(id).name, multiplier: damageMultiplier(game, type, id) }) : t('teamAnalysis.slotEmpty', { slot: index + 1 })).join(' ')}</span>
            <span className="defense-marks" aria-hidden="true" title={summary}>{Array.from({length:6}, (_, index) => {
              const id = team[index];
              const multiplier = id ? damageMultiplier(game, type, id) : 1;
              const status = !id ? 'empty' : multiplier === 0 ? 'immune' : multiplier < 1 ? 'resist' : multiplier > 1 ? 'weak' : 'neutral';
              return <span key={index} className={`defense-mark defense-${status}${multiplier >= 4 ? ' defense-double' : ''}`} title={id ? t('teamAnalysis.slotTypeDamage', { pokemon: pokemonIdentity(id).name, multiplier, type: typeName(type) }) : t('teamAnalysis.emptySlot')}>{id ? markSymbol(multiplier) : ''}</span>;
            })}</span>
          </li>;
        })}</ul>
        <ul className="defense-legend" aria-hidden="true">
          <li><span className="defense-mark defense-weak">2</span>{t('teamAnalysis.weak')}</li>
          <li><span className="defense-mark defense-weak defense-double">4</span>{t('teamAnalysis.veryWeak')}</li>
          <li><span className="defense-mark defense-resist">½</span>{t('teamAnalysis.resists')}</li>
          <li><span className="defense-mark defense-immune">0</span>{t('teamAnalysis.immune')}</li>
          <li><span className="defense-mark defense-neutral" />{t('teamAnalysis.neutral')}</li>
          <li className="defense-hint">{t('teamAnalysis.slotOrder')}</li>
        </ul>
      </div>
      <div className="attack-chart"><h3>{t('teamAnalysis.attackCoverage')} <span className="count">{covered.size} / {analysis.totalTypes}</span></h3>
        <ul className="coverage-strip">{game.typeChart.typeIds.map(type => <li key={type} className={covered.has(type) ? 'covered' : 'uncovered'} title={t(covered.has(type) ? 'teamAnalysis.coveredType' : 'teamAnalysis.uncoveredType', { type: typeName(type) })}>
          <TypeIcon type={type} size={28} /><span className="sr-only">{t(covered.has(type) ? 'teamAnalysis.coveredType' : 'teamAnalysis.uncoveredType', { type: typeName(type) })}</span></li>)}</ul>
        {covered.size < analysis.totalTypes && <p className="coverage-gaps" aria-hidden="true">{t('teamAnalysis.notCovered', { types: game.typeChart.typeIds.filter(type => !covered.has(type)).map(typeName).join(', ') })}</p>}
      </div>
      <p className="analysis-note">{t('teamAnalysis.note')}</p>
    </>}
  </details>;
}
