/**
 * Context-aware translations (see ./README.md).
 *
 *   const { t, locale } = useT('student');
 *   t('Submit')                                   // plain string
 *   t('Live', { ctx: 'class status badge' })      // same English, its own translation
 *   t('Hi, {name}', { name: user.name })          // interpolation
 *   n === 1 ? t('{n} lesson', { n }) : t('{n} lessons', { n })  // one t() per form
 *
 * The English text is the key; `ctx` makes the key `"<text>|<ctx>"` so one English
 * word can be translated differently by meaning. Lookup: namespace catalog, then
 * `common`, then the context-free key, then the English text itself.
 */
import { useCallback, useMemo } from 'react';
import { useLanguage, type Lang } from '../context/LanguageContext';
import { CATALOGS, type Namespace } from './catalogs';

export type { Namespace };
export type TOptions = { ctx?: string } & Record<string, string | number | null | undefined>;

/** BCP 47 locale for Intl / toLocale*String, by app language. */
export const LOCALES: Record<Lang, string> = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' };

// Mirrors LanguageContext for code outside React (hooks' Alerts, API helpers).
let current: Lang = 'en';
export const setI18nLanguage = (l: Lang) => {
  current = l;
};
export const currentLocale = () => LOCALES[current];

function lookup(lang: Lang, ns: Namespace, key: string): string | undefined {
  if (lang === 'en') return undefined;
  const cats = CATALOGS[lang];
  return cats[ns]?.[key] ?? cats.common?.[key];
}

function interpolate(text: string, opts?: TOptions): string {
  if (!opts) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => {
    const v = opts[k];
    return v === undefined || v === null ? m : String(v);
  });
}

export function translateIn(lang: Lang, ns: Namespace, text: string, opts?: TOptions): string {
  const ctx = opts?.ctx;
  const found = (ctx ? lookup(lang, ns, `${text}|${ctx}`) : undefined) ?? lookup(lang, ns, text);
  return interpolate(found ?? text, opts);
}

/** Translate outside React, in the app's current language. */
export const translate = (ns: Namespace, text: string, opts?: TOptions) => translateIn(current, ns, text, opts);

/** Translate inside a component; re-renders when the language changes. */
export function useT(ns: Namespace = 'common') {
  const { language } = useLanguage();
  const t = useCallback((text: string, opts?: TOptions) => translateIn(language, ns, text, opts), [language, ns]);
  return useMemo(() => ({ t, lang: language, locale: LOCALES[language] }), [t, language]);
}

/**
 * Wide letterSpacing (tracked caps) splits Hindi and Telugu letter clusters apart.
 * Spread after a tracked style: `style={[styles.label, untracked(text)]}`.
 * Checks the text itself, so API content in an Indic script is covered too.
 */
export const untracked = (text?: string | null) => (text && /[ऀ-෿]/.test(text) ? { letterSpacing: 0 } : null);
