import type { PlanningTarget } from '../../domain/types';
import type { PlannerAction, PlannerState } from './state';
import { useGameData } from './GameContext';
import { progressCheckpointOptions } from './progress-checkpoints';
import { ProgressSelector } from './ProgressSelector';
import { useI18n } from '../../i18n/use-i18n';

const targets: PlanningTarget[] = ['whole-game', 'current-progress'];

export function PlannerSettings({ state, dispatch }: { state: PlannerState; dispatch: React.Dispatch<PlannerAction> }) {
  const game = useGameData();
  const { t } = useI18n();
  if (game.game.planner === null || state.milestoneId === null) throw new Error('Progress settings need reviewed progress data.');
  const milestone = game.milestones.find(m => m.id === state.milestoneId)!;
  const boss = game.bosses.find(b => b.id === milestone.nextBossId);
  const points = progressCheckpointOptions(game);
  const update = (values: Partial<PlannerState>) => dispatch({ type: 'settings', values });
  return <section className="settings" aria-label={t('settings.label')}>
      <div className="settings-fields">
        <div className="field">
          <label id="milestone-label" htmlFor="milestone">{t('settings.progressPoint')}</label>
          <ProgressSelector value={state.milestoneId} options={points} onChange={milestoneId => update({ milestoneId })} />
          <p id="milestone-hint" className="field-hint">{t('settings.progressPointHint')}</p>
        </div>
        <fieldset className="field segmented" aria-describedby="target-hint">
          <legend>{t('settings.checkTeamFor')}</legend>
          <div className="segments">{targets.map(id => <label key={id} className="segment">
            <input type="radio" name="target" checked={state.target === id} onChange={() => update({ target: id })} />
            <span>{t(id === 'whole-game' ? 'settings.wholeGame' : 'settings.atThisPoint')}</span>
          </label>)}</div>
          <p id="target-hint" className="field-hint">{t(state.target === 'whole-game' ? 'settings.wholeGameHint' : 'settings.atThisPointHint')}</p>
        </fieldset>
        <div className="field">
          <label className="level-label" htmlFor="level-limit">{t('settings.levelLimits')}</label>
          <label className="switch-row" htmlFor="level-limit">
            <span className="switch-value">{boss ? `${boss.name} · ${t('evolutionConditions.level', { level: boss.highestLevel })}` : t('settings.noActiveLevelLimit')}</span>
            <span className="switch-control"><span className="switch-state" aria-hidden="true">{state.respectLevelLimit ? t('common.on') : t('common.off')}</span>
              <input id="level-limit" className="switch" type="checkbox" role="switch" aria-label={t('settings.levelLimits')} aria-describedby="level-limit-hint" checked={state.respectLevelLimit} onChange={e => update({ respectLevelLimit: e.target.checked })} /></span>
          </label>
          <p id="level-limit-hint" className="field-hint">{state.respectLevelLimit
            ? boss ? t('settings.levelLimitPerPoint') : t('settings.noLimitFutureChecks')
            : t('settings.levelRestrictionsOff')}</p>
        </div>
      </div>
  </section>;
}
