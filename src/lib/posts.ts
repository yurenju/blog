import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { resolveCover } from './images/cover';
import type { Locale } from './i18n';
import { inferLocaleFromFilename, computeAvailableLocales, resolvePostDate } from './locale-helpers';
import { extractExcerpt } from './excerpt';

export type PostEntry = CollectionEntry<'posts'>;

export interface PostMeta {
  entry: PostEntry;
  slug: string;
  group: string;
  archived: boolean;
  category: 'tech' | 'life';
  title: string;
  date: Date;
  description?: string;
  excerpt: string;
  cover: ImageMetadata | null;
  locale: Locale;
  availableLocales: Locale[];
}

/**
 * Resolve category from frontmatter.
 * Posts may use "categories" (array) or "category" (string).
 * Falls back to 'tech' if neither is present or the value is unrecognised.
 */
function resolveCategory(data: PostEntry['data']): 'tech' | 'life' {
  const raw = data as Record<string, unknown>;

  // Prefer the "categories" array field used by most posts
  if (Array.isArray(raw['categories']) && raw['categories'].length > 0) {
    const first = String(raw['categories'][0]).toLowerCase();
    if (first === 'life') return 'life';
    return 'tech';
  }

  // Fall back to the "category" string field (spec default)
  if (typeof raw['category'] === 'string') {
    const c = raw['category'].toLowerCase();
    if (c === 'life') return 'life';
    return 'tech';
  }

  return 'tech';
}

/**
 * Derive PostMeta from a Content Collection entry.
 *
 * The main (zh) file is `<group>/<dirname>/content.md`:
 *   - 2020 onwards: `title`, `slug`, `date` and `categories` are always in frontmatter,
 *     enforced by the format checker in `post-format.ts`.
 *   - `archives/`: not checked, so any of them may be missing.
 *
 * Translations (`content.ja.md` / `content.en.md`) only need `title`: date, slug and
 * category are inherited from the zh file in `getAllPosts()`.
 *
 * Fallbacks when a field is missing: title is the filename, date is the dirname prefix,
 * slug is the dirname. The URL slug is always lowercased with spaces stripped.
 */
/**
 * Parse `<group>/<dirname>/<filename>` segments from the post's source file path.
 *
 * Astro's glob loader on Windows occasionally falls back to using `entry.id` as the
 * frontmatter slug (single segment) for paths containing special chars like `[` or `?`.
 * `entry.filePath` is the project-relative source path and remains accurate, so we prefer it.
 */
function parsePathSegments(entry: PostEntry):
  | { group: string; dirname: string; filename: string }
  | null {
  // Posix-normalize the project-relative filePath then locate the loader base prefix.
  const fp = entry.filePath?.replaceAll('\\', '/');
  if (fp) {
    const marker = 'src/content/posts/';
    const i = fp.lastIndexOf(marker);
    if (i >= 0) {
      const rel = fp.slice(i + marker.length).replace(/\.md$/, '');
      const segs = rel.split('/');
      if (segs.length >= 3) {
        return {
          group: segs[0]!,
          dirname: segs[1]!,
          filename: segs[segs.length - 1]!,
        };
      }
    }
  }
  // Fallback to entry.id (used when filePath is unavailable or non-conforming).
  const segs = entry.id.split('/');
  if (segs.length >= 3) {
    return {
      group: segs[0]!,
      dirname: segs[1]!,
      filename: segs[segs.length - 1]!,
    };
  }
  return null;
}

/**
 * Re-derive dirname from an entry, used for grouping translations of the same post.
 */
function dirnameFromEntry(entry: PostEntry): string {
  return parsePathSegments(entry)?.dirname ?? '';
}

async function toMeta(entry: PostEntry, mainDate?: Date): Promise<PostMeta | null> {
  const parsed = parsePathSegments(entry);
  if (!parsed) {
    console.warn(`[posts] Skipping entry with unparseable path: ${entry.id}`);
    return null;
  }
  const { group, dirname, filename } = parsed;
  const locale = inferLocaleFromFilename(filename);

  const rawSlug = entry.data.slug ?? dirname;
  const slug = rawSlug.replaceAll(' ', '').toLowerCase();

  const title = entry.data.title ?? filename;

  const date = resolvePostDate(entry.data.date, mainDate, dirname);
  if (!date) {
    console.warn(`[posts] Skipping entry with no derivable date: ${entry.id}`);
    return null;
  }

  const cover = await resolveCover(entry);
  const excerpt = extractExcerpt(entry.body ?? '', entry.data.description);

  return {
    entry,
    slug,
    group,
    archived: group === 'archives',
    category: resolveCategory(entry.data),
    title,
    date,
    description: entry.data.description,
    excerpt,
    cover,
    locale,
    availableLocales: [locale],
  };
}

export async function getAllPosts(): Promise<PostMeta[]> {
  const entries = await getCollection('posts');

  // Translations take their date from the zh sibling, so collect those first.
  const mainDates = new Map<string, Date>();
  for (const entry of entries) {
    const parsed = parsePathSegments(entry);
    if (!parsed || !entry.data.date) continue;
    if (inferLocaleFromFilename(parsed.filename) !== 'zh') continue;
    mainDates.set(`${parsed.group}::${parsed.dirname}`, entry.data.date);
  }
  const resolved = await Promise.all(
    entries.map((entry) => {
      const parsed = parsePathSegments(entry);
      return toMeta(entry, parsed ? mainDates.get(`${parsed.group}::${parsed.dirname}`) : undefined);
    }),
  );
  const sorted = resolved
    .filter((p): p is PostMeta => p !== null)
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  // Compute availableLocales by (group, dirname).
  const rows = sorted.map((p) => ({
    group: p.group,
    dirname: dirnameFromEntry(p.entry),
    locale: p.locale,
  }));
  const localeMap = computeAvailableLocales(rows);
  for (const p of sorted) {
    const key = `${p.group}::${dirnameFromEntry(p.entry)}`;
    p.availableLocales = localeMap.get(key) ?? [p.locale];
  }

  // Translations (content.ja.md / content.en.md) typically only carry `title` in
  // frontmatter. Inherit `category` and `slug` from the zh sibling so that
  // ja/en list pages categorise correctly and language switching reaches the
  // same canonical URL across locales.
  const zhByDir = new Map<string, PostMeta>();
  for (const p of sorted) {
    if (p.locale === 'zh') {
      zhByDir.set(`${p.group}::${dirnameFromEntry(p.entry)}`, p);
    }
  }
  for (const p of sorted) {
    if (p.locale === 'zh') continue;
    const zh = zhByDir.get(`${p.group}::${dirnameFromEntry(p.entry)}`);
    if (!zh) continue;
    p.category = zh.category;
    // Only override slug if the translation didn't define its own.
    if (!p.entry.data.slug) p.slug = zh.slug;
  }

  // Slug uniqueness assertion: (locale, slug) pairs must be unique.
  const seen = new Map<string, string>();
  for (const post of sorted) {
    const key = `${post.locale}::${post.slug}`;
    const prev = seen.get(key);
    if (prev) {
      throw new Error(
        `[posts] Duplicate (locale=${post.locale}, slug="${post.slug}") in entries: ${prev} and ${post.entry.id}`,
      );
    }
    seen.set(key, post.entry.id);
  }

  return sorted;
}

export async function getActivePosts(locale: Locale): Promise<PostMeta[]> {
  return (await getAllPosts()).filter((p) => !p.archived && p.locale === locale);
}

export async function getPostsByCategory(
  category: 'tech' | 'life',
  locale: Locale,
): Promise<PostMeta[]> {
  return (await getActivePosts(locale)).filter((p) => p.category === category);
}

/**
 * Archives are zh-only by design (no translations exist for pre-2020 posts).
 */
export async function getArchivedPosts(): Promise<PostMeta[]> {
  return (await getAllPosts()).filter((p) => p.archived && p.locale === 'zh');
}

export async function getArchivedPostsByCategory(
  category: 'tech' | 'life',
): Promise<PostMeta[]> {
  return (await getArchivedPosts()).filter((p) => p.category === category);
}

export function groupByYear(posts: PostMeta[]): Map<number, PostMeta[]> {
  const map = new Map<number, PostMeta[]>();
  for (const post of posts) {
    const year = post.date.getFullYear();
    const list = map.get(year) ?? [];
    list.push(post);
    map.set(year, list);
  }
  return map;
}

export async function getPostBySlug(
  locale: Locale,
  slug: string,
): Promise<PostMeta | null> {
  const all = await getAllPosts();
  return all.find((p) => p.locale === locale && p.slug === slug) ?? null;
}
