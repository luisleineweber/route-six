import type { TeamWarning } from '../../domain/types';

/** Why a team slot needs attention. A conflict is the member's part in a problem that several members share. */
export type SlotIssue = 'conflict' | 'unavailable' | 'later';

export const slotIssueNames: Record<SlotIssue, string> = {
  conflict: 'Team conflict', unavailable: 'Not available for this plan', later: 'Available later',
};

/** Maps team warnings, which count members only, to the six slots, which can be empty. */
export function slotIssues(team: (string | null)[], warnings: TeamWarning[]): (SlotIssue | null)[] {
  const memberSlots = team.flatMap((id, slot) => id === null ? [] : [slot]);
  const issues: (SlotIssue | null)[] = team.map(() => null);
  for (const { code, slotIndexes } of warnings) {
    const issue = code === 'unavailable' || code === 'later' ? code : 'conflict';
    for (const member of slotIndexes) issues[memberSlots[member]] = issue;
  }
  return issues;
}
