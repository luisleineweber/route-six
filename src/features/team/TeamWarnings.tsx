import { Clock3, TriangleAlert } from 'lucide-react';
import { pokemonNames, pokemonIdentity } from '../../data/dataset';
import type { AvailabilitySnapshot, PlanningTarget, TeamCheck } from '../../domain/types';
import { groupTeamWarnings } from './team-warning-summary';

export function TeamWarnings({ snapshot, check, target, onDetails }: {
  snapshot: AvailabilitySnapshot; check: TeamCheck; target: PlanningTarget; onDetails: (id: string) => void;
}) {
  // The slots show each member's access, so a team without a problem needs no visible message.
  if (check.feasible) return <p className="sr-only" role="status">{target === 'whole-game' ? 'Team available over the whole game.' : 'Team available at this point in the game.'}</p>;
  const groups = groupTeamWarnings(snapshot, check.warnings);
  const affected = new Set(check.warnings.flatMap(warning => warning.slotIndexes)).size;
  const heading = check.warnings.every(warning => warning.code === 'later')
    ? `${affected} Pokémon available later`
    : check.warnings.every(warning => warning.code === 'unavailable' || warning.code === 'later')
      ? `${affected} Pokémon unavailable for this plan`
      : 'This team needs a change';
  const laterOnly = check.warnings.every(warning => warning.code === 'later');
  const readable = (message: string) => message.replace(/\b[a-z]+(?:-[a-z]+)*\b/g, word => pokemonNames.get(word) ?? word);
  const members = (ids: string[]) => ids.length > 0 && <div className="team-issue-members">{ids.map(id => <button key={id} type="button" className="chip" onClick={() => onDetails(id)} aria-label={`View ${pokemonIdentity(id).name} access details`} aria-haspopup="dialog">
    {pokemonIdentity(id).name}
  </button>)}</div>;
  const StatusIcon = laterOnly ? Clock3 : TriangleAlert;
  // One group whose title the heading already says, such as "Available later", fits in one row.
  if (groups.length === 1 && heading.toLowerCase().endsWith(groups[0].title.toLowerCase())) {
    const [group] = groups;
    return <div className={`team-access team-access-compact${laterOnly ? ' team-access-later' : ''}`}>
      <div className="team-access-status" role="status">
        <StatusIcon size={16} aria-hidden="true" />
        <div><h3>{heading}</h3>{group.message && <p>{readable(group.message)}</p>}</div>
      </div>
      {members(group.pokemonIds)}
    </div>;
  }
  return <div className={`team-access${laterOnly ? ' team-access-later' : ''}`}>
    <div className="team-access-status" role="status">
      <StatusIcon size={16} aria-hidden="true" />
      <h3>{heading}</h3>
    </div>
    <ul className="team-issue-list">{groups.map(group => <li key={JSON.stringify([group.title, group.message])}>
      <div className="team-issue-reason">
        <h4>{group.title}</h4>
        {group.message && <p>{readable(group.message)}</p>}
      </div>
      {members(group.pokemonIds)}
    </li>)}</ul>
  </div>;
}
