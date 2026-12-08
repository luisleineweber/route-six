import { CheckCircle2, Clock3, Info, TriangleAlert } from 'lucide-react';
import { pokemonIdentity } from '../../data/dataset';
import { useDomainText } from '../../i18n/domain-text';
import { checkTeam } from '../../domain/team/check-team';
import type { AvailabilitySnapshot, PlanningTarget } from '../../domain/types';
import { groupTeamWarnings } from './team-warning-summary';
import { useI18n } from '../../i18n/use-i18n';

export function TeamWarnings({ snapshot, team, target, onDetails }: {
  snapshot: AvailabilitySnapshot; team: string[]; target: PlanningTarget; onDetails: (id: string) => void;
}) {
  const domain = useDomainText();
  const { t } = useI18n();
  if (!team.length) return <div className="team-access team-access-summary" role="status"><Info size={18} aria-hidden="true" /><p>{t('teamWarnings.addPokemon')}</p></div>;
  const check = checkTeam(snapshot, team, target);
  const later = team.filter(id => snapshot.entries[id].status === 'later');
  if (check.feasible) return <div className="team-access team-access-summary team-access-success" role="status">
    <CheckCircle2 size={18} aria-hidden="true" />
    <p>{t(target === 'whole-game' ? 'teamWarnings.availableWholeGame' : 'teamWarnings.availableAtPoint')}
      {later.length > 0 && <> <span>{t('teamWarnings.laterMembers', { count: later.length, members: later.map(id => pokemonIdentity(id).name).join(', ') })}</span></>}</p>
  </div>;
  const groups = groupTeamWarnings(snapshot, check.warnings, domain);
  const affected = new Set(check.warnings.flatMap(warning => warning.slotIndexes)).size;
  const heading = check.warnings.every(warning => warning.code === 'later')
    ? t('teamWarnings.laterCount', { count: affected })
    : check.warnings.every(warning => warning.code === 'unavailable' || warning.code === 'later')
      ? t('teamWarnings.unavailableCount', { count: affected })
      : t('teamWarnings.changeNeeded');
  const laterOnly = check.warnings.every(warning => warning.code === 'later');
  const members = (ids: string[]) => ids.length > 0 && <div className="team-issue-members">{ids.map(id => <button key={id} type="button" className="team-issue-details" onClick={() => onDetails(id)} aria-label={t('teamWarnings.accessDetails', { pokemon: pokemonIdentity(id).name })} aria-haspopup="dialog">
    {pokemonIdentity(id).name}
  </button>)}</div>;
  const StatusIcon = laterOnly ? Clock3 : TriangleAlert;
  // One group whose title the heading already says, such as "Available later", fits in one row.
  if (groups.length === 1 && heading.toLowerCase().endsWith(groups[0].title.toLowerCase())) {
    const [group] = groups;
    return <div className={`team-access team-access-issues team-access-compact${laterOnly ? ' team-access-later' : ''}`}>
      <div className="team-access-status" role="status">
        <StatusIcon size={18} aria-hidden="true" />
        <div><h3>{heading}</h3>{group.message && <p>{group.message}</p>}</div>
      </div>
      {members(group.pokemonIds)}
    </div>;
  }
  const hasDetails = groups.some(group => group.pokemonIds.length > 0);
  return <div className={`team-access team-access-issues${laterOnly ? ' team-access-later' : ''}`}>
    <div className="team-access-heading">
      <div className="team-access-status" role="status">
        <StatusIcon size={18} aria-hidden="true" />
        <h3>{heading}</h3>
      </div>
      {hasDetails && <p className="team-access-hint">{t('teamWarnings.selectForDetails')}</p>}
    </div>
    <ul className="team-issue-list">{groups.map(group => <li key={JSON.stringify([group.title, group.message])}>
      <div className="team-issue-reason">
        <h4>{group.title}</h4>
        {group.message && <p>{group.message}</p>}
      </div>
      {members(group.pokemonIds)}
    </li>)}</ul>
  </div>;
}
