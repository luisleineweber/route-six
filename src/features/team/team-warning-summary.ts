import type { AvailabilitySnapshot, TeamWarning } from '../../domain/types';
import { partnerVersionName } from '../../data/partner-versions';

export const externalConnectionTitle = 'External connection required';

const reasonSummaries = {
  'other-version': { title: 'Not obtainable in this game', message: null },
  'external-connection': { title: externalConnectionTitle, message: null },
  'external-event': { title: 'External event required', message: null },
  'player-trade': { title: 'Player trade required', message: 'Player trades are excluded from this plan.' },
} as const;

interface TeamWarningGroup {
  title: string;
  message: string | null;
  pokemonIds: string[];
}

export function groupTeamWarnings(snapshot: AvailabilitySnapshot, warnings: TeamWarning[]) {
  const groups = new Map<string, TeamWarningGroup>();
  for (const warning of warnings) {
    const id = warning.code === 'unavailable' || warning.code === 'later' ? warning.relatedId : null;
    const blocker = id ? snapshot.entries[id].blockers[0] : undefined;
    let title = 'Team requirements conflict';
    let message: string | null = warning.message;
    if (warning.code === 'later') {
      title = 'Available later';
      message = 'Choose a later progress point or plan for the whole game.';
    } else if (warning.code === 'unavailable') {
      // The partner index holds only selections without a native source here, whatever their blocker.
      const partner = partnerVersionName(snapshot.query.gameId, id!);
      if (partner && (!blocker || blocker.code === 'other-version')) {
        title = reasonSummaries['other-version'].title;
        message = `Found in ${partner}.`;
      } else {
        if (blocker && blocker.code in reasonSummaries) {
          ({ title, message } = reasonSummaries[blocker.code as keyof typeof reasonSummaries]);
        } else {
          title = blocker?.code === 'level-limit' ? 'Above the level limit' : 'Requirement not met';
          message = blocker?.message ?? 'No source meets the selected progress and level limit.';
        }
        // Keep the blocker's own reason, such as an event, and add where the Pokémon is native.
        if (partner) message = [message, `Found in ${partner}.`].filter(Boolean).join(' ');
      }
    }
    // A conflict without relatedId comes from several choices or resources together, so the general heading stays.
    else if (warning.code === 'choice-conflict' && warning.relatedId !== null) title = 'Conflicting team choices';
    else if (warning.code === 'finite-resource' && warning.relatedId !== null) title = 'Not enough shared resources';
    else if (warning.code === 'too-many-members') title = 'Too many team members';
    const key = JSON.stringify([title, message]);
    const group = groups.get(key) ?? { title, message, pokemonIds: [] };
    if (id && !group.pokemonIds.includes(id)) group.pokemonIds.push(id);
    groups.set(key, group);
  }
  return [...groups.values()];
}
