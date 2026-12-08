import { useSyncExternalStore } from 'react';
import { sourceLocale } from './locales';
import { activeLocale, subscribeLocale, translate } from './runtime';

/**
 * The active locale and its translate function. Components that call it render
 * again when the language changes. The prerendered page is always English.
 */
export function useI18n() {
  const locale = useSyncExternalStore(subscribeLocale, activeLocale, () => sourceLocale);
  return { locale, t: translate() };
}
