import type { PlanningTarget } from '../../domain/types';
import type { PlannerAction, PlannerState } from './state';
import { useGameData } from './GameContext';
import { progressCheckpointOptions } from './progress-checkpoints';
import { ProgressSelector } from './ProgressSelector';

const targets: { id: PlanningTarget; name: string; description: string }[] = [
  { id: 'current-progress', name: 'At this point', description: 'Check which Pokémon are available at the selected point.' },
  { id: 'whole-game', name: 'Whole game', description: 'Check which Pokémon you can get in this game.' },
];

export function PlannerSettings({ state, dispatch }: { state: PlannerState; dispatch: React.Dispatch<PlannerAction> }) {
  const game = useGameData();
  if (game.game.planner === null || state.milestoneId === null) throw new Error('Progress settings need reviewed progress data.');
  const milestone = game.milestones.find(m => m.id === state.milestoneId)!;
  const boss = game.bosses.find(b => b.id === milestone.nextBossId);
  const target = targets.find(t => t.id === state.target)!;
  const points = progressCheckpointOptions(game, state.ownsExpansions);
  const expansions = game.game.expansions ?? [];
  const update = (values: Partial<PlannerState>) => dispatch({ type: 'settings', values });
  return <section className="settings" aria-label="Planner settings">
    <div>
      <label id="milestone-label" className="sr-only" htmlFor="milestone">Progress point</label>
      <ProgressSelector value={state.milestoneId} options={points} onChange={milestoneId => update({ milestoneId })} />
      <p id="milestone-hint" hidden>Choose the point you want to plan for.</p>
    </div>
    <fieldset aria-describedby="target-hint">
      <legend className="sr-only">Check team for</legend>
      <div className="segments">{targets.map(option => <label key={option.id} className="segment" title={option.description}>
        <input type="radio" name="target" checked={state.target === option.id} onChange={() => update({ target: option.id })} />
        <span>{option.name}</span>
      </label>)}</div>
      <p id="target-hint" hidden>{target.description}</p>
    </fieldset>
    <SettingSwitch id="level-limit" name="Use level limits" detail={boss ? `${boss.name} · Lv. ${boss.highestLevel}` : 'No limit at this point'}
      checked={state.respectLevelLimit} onChange={respectLevelLimit => update({ respectLevelLimit })}
      hint={state.respectLevelLimit
        ? boss ? "Each progress point uses its next boss's level limit." : 'No limit applies at this point. Future checks use their own limits.'
        : 'Level restrictions are off. Other access rules still apply.'} />
    {expansions.length > 0 && <SettingSwitch id="expansions" name="Include expansions" detail={expansions.map(expansion => expansion.name).join(' · ')}
      checked={state.ownsExpansions} onChange={ownsExpansions => update(ownsExpansions || !milestone.expansionId ? { ownsExpansions }
        : { ownsExpansions, milestoneId: game.game.planner!.defaultMilestoneId })}
      hint={state.ownsExpansions ? 'Pokémon from the expansions count as available.' : 'Turn this on if you own the expansions.'} />}
  </section>;
}

function SettingSwitch({ id, name, detail, hint, checked, onChange }: {
  id: string; name: string; detail: string; hint: string; checked: boolean; onChange: (checked: boolean) => void;
}) {
  return <label className="setting-switch" htmlFor={id} title={hint}>
    <span className="two-line"><strong>{name}</strong><span>{detail}</span></span>
    <input id={id} className="switch" type="checkbox" role="switch" aria-label={name} aria-describedby={`${id}-hint`} checked={checked} onChange={event => onChange(event.target.checked)} />
    <span id={`${id}-hint`} hidden>{hint}</span>
  </label>;
}
