import type { AvailabilitySnapshot, TeamWarning } from '../../domain/types';
import { partnerVersionName } from '../../data/partner-versions';
import { formatBlocker, formatTeamWarning, type DomainText } from '../../i18n/format-domain';

const reasonSummaries = {
  'other-version': { title: 'teamWarnings.titleOtherVersion', message: null },
  'external-connection': { title: 'teamWarnings.titleExternalConnection', message: null },
  'external-event': { title: 'teamWarnings.titleExternalEvent', message: null },
  'player-trade': { title: 'teamWarnings.titlePlayerTrade', message: 'teamWarnings.playerTradeMessage' },
} as const;

interface TeamWarningGroup {
  title: string;
  message: string | null;
  pokemonIds: string[];
}

export function groupTeamWarnings(snapshot: AvailabilitySnapshot, warnings: TeamWarning[], text: DomainText) {
  const groups = new Map<string, TeamWarningGroup>();
  const { t } = text;
  for (const warning of warnings) {
    const id = warning.code === 'unavailable' || warning.code === 'later' ? warning.relatedId : null;
    const blocker = id ? snapshot.entries[id].blockers[0] : undefined;
    let title = t('teamWarnings.titleConflict');
    // Member warnings use their own reason below; only team-wide warnings show the warning text.
    let message: string | null = warning.code === 'unavailable' || warning.code === 'later' ? null
      : formatTeamWarning(warning.detail, text, text.t('teamWarnings.theseMembers'));
    if (warning.code === 'later') {
      title = t('teamWarnings.titleLater');
      message = t('teamWarnings.laterMessage');
    } else if (warning.code === 'unavailable') {
      // The partner index holds only selections without a native source here, whatever their blocker.
      const partner = partnerVersionName(snapshot.query.gameId, id!);
      if (partner && (!blocker || blocker.code === 'other-version')) {
        title = t(reasonSummaries['other-version'].title);
        message = t('teamWarnings.foundIn', { partner });
      } else {
        if (blocker && blocker.code in reasonSummaries) {
          const summary = reasonSummaries[blocker.code as keyof typeof reasonSummaries];
          title = t(summary.title);
          message = summary.message && t(summary.message);
        } else {
          title = t(blocker?.code === 'level-limit' ? 'teamWarnings.titleLevelLimit' : 'teamWarnings.titleRequirement');
          message = blocker ? formatBlocker(blocker.detail, text) : t('teamWarnings.noSource');
        }
        // Keep the blocker's own reason, such as an event, and add where the Pokémon is native.
        if (partner) message = [message, t('teamWarnings.foundIn', { partner })].filter(Boolean).join(' ');
      }
    }
    // A conflict without relatedId comes from several choices or resources together, so the general heading stays.
    else if (warning.code === 'choice-conflict' && warning.relatedId !== null) title = t('teamWarnings.titleChoices');
    else if (warning.code === 'finite-resource' && warning.relatedId !== null) title = t('teamWarnings.titleResources');
    else if (warning.code === 'too-many-members') title = t('teamWarnings.titleTooMany');
    const key = JSON.stringify([title, message]);
    const group = groups.get(key) ?? { title, message, pokemonIds: [] };
    if (id && !group.pokemonIds.includes(id)) group.pokemonIds.push(id);
    groups.set(key, group);
  }
  return [...groups.values()];
}
