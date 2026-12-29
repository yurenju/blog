// src/lib/locale-helpers.ts
import { LOCALES, type Locale } from './i18n';

/**
 * Infer post locale from the source filename (without extension).
 * `content.ja` -> ja, `content.en` -> en, anything else -> zh.
 */
export function inferLocaleFromFilename(filename: string): Locale {
  if (filename === 'content.ja') return 'ja';
  if (filename === 'content.en') return 'en';
  return 'zh';
}

/**
 * Group rows by `${group}::${dirname}` and produce the sorted locale list per group.
 * Locales are sorted to follow LOCALES order (zh, ja, en) so the output is stable.
 */
export function computeAvailableLocales(
  rows: { group: string; dirname: string; locale: Locale }[],
): Map<string, Locale[]> {
  const sets = new Map<string, Set<Locale>>();
  for (const row of rows) {
    const key = `${row.group}::${row.dirname}`;
    let set = sets.get(key);
    if (!set) {
      set = new Set();
      sets.set(key, set);
    }
    set.add(row.locale);
  }
  const result = new Map<string, Locale[]>();
  for (const [key, set] of sets) {
    result.set(key, LOCALES.filter((l) => set.has(l)));
  }
  return result;
}

/**
 * A post's date: its own frontmatter, else the main (zh) file's, else the
 * YYYY-MM-DD prefix of the directory name. Returns null when none gives a date.
 */
export function resolvePostDate(
  own: Date | undefined,
  main: Date | undefined,
  dirname: string,
): Date | null {
  if (own) return own;
  if (main) return main;
  const prefix = /^(\d{4}-\d{2}-\d{2})_/.exec(dirname)?.[1];
  return prefix ? new Date(prefix) : null;
}
