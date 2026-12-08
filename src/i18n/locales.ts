/** English is the source language. Its text lives in the data and in messages/en.json. */
export const sourceLocale = 'en';
export const translationLocales = ['de', 'es', 'fr'] as const;
export const locales = [sourceLocale, ...translationLocales] as const;
export type Locale = typeof locales[number];
export type TranslationLocale = typeof translationLocales[number];

export const localeNames: Record<Locale, string> = { en: 'English', de: 'Deutsch', es: 'Español', fr: 'Français' };

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (locales as readonly string[]).includes(value);
}

/** The first supported language in the browser's list. English when none matches. */
export function preferredLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const base = language.toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }
  return sourceLocale;
}
