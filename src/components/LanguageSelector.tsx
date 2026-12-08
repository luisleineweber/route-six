import { useState } from 'react';
import { Languages } from 'lucide-react';
import { isLocale, localeNames, locales } from '../i18n/locales';
import { setLocale } from '../i18n/runtime';
import { useI18n } from '../i18n/use-i18n';

/**
 * Native select, so keyboards, screen readers and phones get their own picker.
 * The URL stays the same; the choice is stored like the colour theme.
 * `gameIds` are the games whose text must be ready before the switch.
 */
export function LanguageSelector({ gameIds }: { gameIds: string[] }) {
  const { locale, t } = useI18n();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const change = async (value: string) => {
    if (!isLocale(value) || value === locale) return;
    setLoading(true); setFailed(false);
    try { await setLocale(value, gameIds); }
    catch (error) { console.error('Language failed:', error); setFailed(true); }
    finally { setLoading(false); }
  };
  return <div className="language-selector">
    <label>
      <Languages size={18} aria-hidden="true" />
      <span className="sr-only">{t('language.label')}</span>
      <select value={locale} disabled={loading} aria-busy={loading} onChange={event => void change(event.target.value)}>
        {locales.map(option => <option key={option} value={option} lang={option}>{localeNames[option]}</option>)}
      </select>
    </label>
    {failed && <p className="language-error" role="alert">{t('language.loadFailed')}</p>}
  </div>;
}
