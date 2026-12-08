import { Check, Clock3, LockKeyhole, CircleMinus } from 'lucide-react';
import type { AvailabilityEntry } from '../domain/types';
import type { Translate } from '../i18n/messages';
import type { MessageKey } from '../i18n/messages';
import { useI18n } from '../i18n/use-i18n';

export const statusKey = { available: 'status.available', later: 'status.later', blocked: 'status.blocked', unavailable: 'status.unavailable' } as const;
export const statusName = (t: Translate, status: AvailabilityEntry['status']) => t(statusKey[status] as MessageKey);
export const statusIcons = { available: Check, later: Clock3, blocked: LockKeyhole, unavailable: CircleMinus };
export function StatusLabel({ status }: { status: AvailabilityEntry['status'] }) {
  const { t } = useI18n();
  const Icon = statusIcons[status];
  return <span className={`status-label status-${status}`}><Icon size={15} aria-hidden="true" />{statusName(t, status)}</span>;
}
