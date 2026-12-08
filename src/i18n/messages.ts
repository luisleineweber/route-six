import type en from './messages/en.json';
import type { Locale } from './locales';

/** The English messages define the keys and the structure of every locale file. */
export type Messages = typeof en;
type Plural = { one: string; other: string };

type Leaves<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string | Plural ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>
}[keyof T & string];
export type MessageKey = Leaves<Messages>;
export type MessageParams = Record<string, string | number>;
export type Translate = (key: MessageKey, params?: MessageParams) => string;

function lookup(messages: Messages, key: string): string | Plural {
  let node: unknown = messages;
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  if (typeof node === 'string') return node;
  if (node && typeof node === 'object' && 'other' in node) return node as Plural;
  throw new Error(`Missing message: ${key}`);
}

/**
 * A translate function for one locale. `{name}` inserts a parameter.
 * A message with `one` and `other` forms uses the plural rule for `count`.
 */
export function createTranslate(locale: Locale, messages: Messages): Translate {
  const plural = new Intl.PluralRules(locale);
  return (key, params = {}) => {
    const entry = lookup(messages, key);
    let template: string;
    if (typeof entry === 'string') template = entry;
    else {
      if (typeof params.count !== 'number') throw new Error(`Message ${key} needs a numeric count.`);
      template = plural.select(params.count) === 'one' ? entry.one : entry.other;
    }
    return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
      if (!(name in params)) throw new Error(`Message ${key} needs the parameter ${name}.`);
      return String(params[name]);
    });
  };
}
