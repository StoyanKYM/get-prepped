import { en, type Dictionary, type UiKey } from './en';
import { SITE } from '@/config/site';

const dictionaries = { en } satisfies Record<string, Dictionary>;

export type Locale = keyof typeof dictionaries;

/**
 * Translate a UI key, replacing `{name}` placeholders with values.
 * Example: t('exam.minutes', { n: 45 }) → "45 min"
 */
export function t(
  key: UiKey,
  vars: Record<string, string | number> = {},
  locale: Locale = SITE.defaultLocale,
): string {
  const template = dictionaries[locale][key];
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}
